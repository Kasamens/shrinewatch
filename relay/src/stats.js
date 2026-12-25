/* Anonymous match summaries. One row per match and one per fighter in it. No names, no addresses, nothing that tells players apart. */
import { DurableObject } from 'cloudflare:workers';

const EL = ['fire', 'water', 'air', 'earth'], MODES = ['arcade', 'cpu', 'two', 'online', 'train'], ENDS = ['finished', 'quit', 'left', 'lost'], VIA = ['direct', 'own', 'public'];
export const COUNTS = ['fire', 'water', 'air', 'earth', 'charged', 'counter', 'perfect', 'block', 'hit', 'crush', 'feint', 'ult', 'empty', 'hop'];
/* The free plan allows 100,000 written and 5 million read rows a day for the whole account, and past that the match relay would stop too. So this keeps well below. */
const MAX_PER_MINUTE = 60, MAX_PER_DAY = 5000, MAX_READ = 2e6;

/* takes only what a real game can send; anything else is dropped */
export function clean(x) {
  const one = (v, list) => list.includes(v), int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi, maybe = (v, lo, hi) => v === null || v === undefined ? null : int(v, lo, hi) ? v : NaN;
  if (!x || typeof x !== 'object' || !/^[0-9a-z]{16}$/.test(x.id) || !/^[0-9a-z]{1,12}$/.test(x.ver) || !one(x.mode, MODES) || !one(x.end, ENDS) || !int(x.secs, 3, 3600) || !int(x.rounds, 1, 9) || !Array.isArray(x.sides) || x.sides.length !== 2) return null;
  const m = { id: x.id, ver: x.ver, mode: x.mode, end: x.end, secs: x.secs, rounds: x.rounds, win: maybe(x.win, 0, 2), level: maybe(x.level, 0, 3), step: maybe(x.step, 0, 3), lesson: maybe(x.lesson, 0, 9), skipped: maybe(x.skipped, 0, 200),
    via: x.via === undefined || x.via === null ? null : one(x.via, VIA) ? x.via : NaN, trip: maybe(x.trip, 0, 5000), wait: maybe(x.wait, 0, 1000), sides: [] };
  if ((x.end === 'finished') !== (m.win !== null) || (x.mode === 'online') !== (m.via !== null)) return null;
  if (Object.values(m).some(v => typeof v === 'number' && Number.isNaN(v))) return null;
  for (const s of x.sides) { if (!s || !one(s.clan, EL) || !int(s.human, 0, 1) || !Array.isArray(s.n) || s.n.length !== COUNTS.length || s.n.some(v => !int(v, 0, 6 * x.secs + 20))) return null;
    const pads = maybe(s.pads, 0, 3); if (Number.isNaN(pads)) return null; m.sides.push({ clan: s.clan, human: s.human, pads, n: s.n }); }
  return m;
}

export class Stats extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.sql = ctx.storage.sql; this.minute = [0, 0]; this.wrong = [0, 0];
    this.sql.exec(`CREATE TABLE IF NOT EXISTS matches (id TEXT PRIMARY KEY, hour INTEGER, ver TEXT, mode TEXT, end TEXT, secs INTEGER, rounds INTEGER, win INTEGER, level INTEGER, step INTEGER, lesson INTEGER, skipped INTEGER, via TEXT, trip INTEGER, wait INTEGER) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS sides (id TEXT, side INTEGER, clan TEXT, human INTEGER, pads INTEGER, ${COUNTS.map(c => c + ' INTEGER').join(', ')}, PRIMARY KEY (id, side)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS usage (day INTEGER PRIMARY KEY, saves INTEGER, reads INTEGER);`); this.ready = new Map(); }
  all(q, ...a) { const c = this.sql.exec(q, ...a), rows = c.toArray(); this.read = (this.read || 0) + c.rowsRead; return rows; }
  used(day) { return this.all('SELECT saves, reads FROM usage WHERE day = ?', day)[0] || { saves: 0, reads: 0 }; }
  use(day, saves, reads) { this.sql.exec('INSERT INTO usage VALUES (?1, ?2, ?3) ON CONFLICT (day) DO UPDATE SET saves = saves + ?2, reads = reads + ?3', day, saves, reads); }
  /* the same match may be reported twice: by both players, or first as left and later as finished. The better known end wins, in the order of ENDS */
  save(m, now = Date.now()) {
    const min = Math.floor(now / 60000), day = Math.floor(now / 864e5), hour = Math.floor(now / 36e5);
    if (this.minute[0] !== min) this.minute = [min, 0]; if (++this.minute[1] > MAX_PER_MINUTE) return 'busy';
    if (this.used(day).saves >= MAX_PER_DAY) return 'full';
    const old = this.all('SELECT end, secs FROM matches WHERE id = ?', m.id)[0], rank = e => ENDS.length - ENDS.indexOf(e), pads = Object.fromEntries(this.all('SELECT side, pads FROM sides WHERE id = ?', m.id).map(r => [r.side, r.pads]));
    this.ctx.storage.transactionSync(() => {
      if (!old || rank(m.end) > rank(old.end) || m.end === old.end && m.end !== 'finished' && m.secs >= old.secs) {
        this.sql.exec('INSERT OR REPLACE INTO matches VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', m.id, hour, m.ver, m.mode, m.end, m.secs, m.rounds, m.win, m.level, m.step, m.lesson, m.skipped, m.via, m.trip, m.wait);
        m.sides.forEach((s, i) => this.sql.exec(`INSERT OR REPLACE INTO sides VALUES (${Array(5 + COUNTS.length).fill('?').join()})`, m.id, i, s.clan, s.human, s.pads ?? pads[i] ?? null, ...s.n));
      } else m.sides.forEach((s, i) => { if (s.pads !== null && (pads[i] ?? null) === null) this.sql.exec('UPDATE sides SET pads = ? WHERE id = ? AND side = ?', s.pads, m.id, i); });
    });
    this.use(day, 1, 0); return 'saved';
  }
  /* wrong passwords: a pause after 20 in ten minutes */
  mayTry(now = Date.now()) { const t = Math.floor(now / 6e5); if (this.wrong[0] !== t) this.wrong = [t, 0]; return this.wrong[1] < 20; }
  missed() { this.wrong[1]++; }
  /* a report is kept for ten minutes, and there is a daily limit on how much may be read for them */
  lookup(key, make, now = Date.now()) { const old = this.ready.get(key), day = Math.floor(now / 864e5); if (old && now - old.at < 6e5) return old.x; if (this.used(day).reads > MAX_READ) return old?.x ?? null;
    this.read = 0; const x = make(); this.use(day, 0, this.read); this.ready.set(key, { at: now, x }); return x; }
  report(days, mode) { return this.lookup(days + mode, () => this.count(days, mode)); }
  csv() { return this.lookup('csv', () => this.table()); }
  count(days, mode, now = Date.now()) {
    const from = days ? Math.floor(now / 36e5) - days * 24 : 0, one = MODES.includes(mode), A = one ? [from, mode] : [from], W = `m.hour >= ?${one ? ' AND m.mode = ?' : ''}`, fight = W + " AND m.mode <> 'train'", J = 'FROM sides s JOIN matches m ON m.id = s.id', q = (s, ...a) => this.all(s, ...(a.length ? a : A));
    const mid = (col, w) => { const n = q(`SELECT count(*) n FROM matches m WHERE ${w} AND ${col} IS NOT NULL`)[0].n; return n ? q(`SELECT ${col} v FROM matches m WHERE ${w} AND ${col} IS NOT NULL ORDER BY ${col} LIMIT 1 OFFSET ${n >> 1}`)[0].v : null; };
    const per = `count(*) n, sum(m.secs) secs, ${COUNTS.map(c => `sum(s.${c}) ${c}`).join(', ')}`;
    return {
      total: q(`SELECT count(*) n FROM matches m WHERE ${W}`)[0].n, first: this.all('SELECT min(hour) h FROM matches')[0].h,
      days: q(`SELECT m.hour / 24 d, count(*) n FROM matches m WHERE ${W} GROUP BY 1 ORDER BY 1`),
      modes: q(`SELECT m.mode k, count(*) n FROM matches m WHERE ${W} GROUP BY 1 ORDER BY 2 DESC`),
      ends: q(`SELECT m.mode k, count(*) n, sum(m.end = 'finished') finished, sum(m.end = 'quit') quit, sum(m.end = 'left') "left", sum(m.end = 'lost') lost FROM matches m WHERE ${fight} GROUP BY 1 ORDER BY 2 DESC`),
      length: mid('m.secs', fight + " AND m.end = 'finished'"),
      pads: q(`SELECT s.pads k, count(*) n ${J} WHERE ${W} AND s.human = 1 AND s.pads IS NOT NULL GROUP BY 1 ORDER BY 2 DESC`),
      levels: q(`SELECT m.level k, count(*) n, sum(m.end = 'finished') done, sum(m.win = 0) won FROM matches m WHERE ${W} AND m.mode = 'cpu' GROUP BY 1 ORDER BY 1`),
      arcade: q(`SELECT m.step k, count(*) n, sum(m.end = 'finished') done, sum(m.win = 0) won FROM matches m WHERE ${W} AND m.mode = 'arcade' GROUP BY 1 ORDER BY 1`),
      clans: q(`SELECT s.clan k, sum(s.human) picked, sum(m.end = 'finished' AND s.human = 1 AND o.human = 0) cpuN, sum(m.end = 'finished' AND s.human = 1 AND o.human = 0 AND m.win = s.side) cpuWon,
        sum(m.end = 'finished' AND s.human = 1 AND o.human = 1 AND o.clan <> s.clan) n, sum(m.end = 'finished' AND s.human = 1 AND o.human = 1 AND o.clan <> s.clan AND m.win = s.side) won ${J} JOIN sides o ON o.id = s.id AND o.side = 1 - s.side WHERE ${fight} GROUP BY 1`),
      moves: q(`SELECT CASE WHEN m.win = s.side THEN 'won' ELSE 'lost' END k, ${per} ${J} WHERE ${fight} AND s.human = 1 AND m.end = 'finished' AND m.win < 2 GROUP BY 1`),
      training: q(`SELECT m.lesson k, count(*) n, sum(m.skipped) skipped FROM matches m WHERE ${W} AND m.mode = 'train' GROUP BY 1 ORDER BY 1`),
      online: q(`SELECT m.via k, count(*) n, sum(m.end = 'lost') lost, avg(m.wait) wait, avg(m.trip) trip FROM matches m WHERE ${W} AND m.mode = 'online' GROUP BY 1 ORDER BY 2 DESC`),
    };
  }
  table() { const rows = this.all(`SELECT m.*, a.clan clan_1, a.human human_1, a.pads controls_1, ${COUNTS.map(c => `a.${c} ${c}_1`).join(', ')}, b.clan clan_2, b.human human_2, b.pads controls_2, ${COUNTS.map(c => `b.${c} ${c}_2`).join(', ')} FROM matches m JOIN sides a ON a.id = m.id AND a.side = 0 JOIN sides b ON b.id = m.id AND b.side = 1 ORDER BY m.hour DESC LIMIT 20000`);
    if (!rows.length) return 'no matches yet\n'; const k = Object.keys(rows[0]).filter(x => x !== 'id' && x !== 'hour'); return ['time_utc', ...k].join() + '\n' + rows.map(r => [new Date(r.hour * 36e5).toISOString().slice(0, 13) + ':00', ...k.map(x => r[x] ?? '')].join()).join('\n') + '\n'; }
}
