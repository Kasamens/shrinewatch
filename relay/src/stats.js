/* Anonymous match summaries. One row per match and one per fighter in it. No names, no addresses, nothing that tells players apart. */
import { DurableObject } from 'cloudflare:workers';
import { Notes } from './feedback.js';

const EL = ['fire', 'water', 'air', 'earth'], MODES = ['arcade', 'cpu', 'two', 'online', 'train', 'first'], ENDS = ['finished', 'quit', 'left', 'lost'], VIA = ['direct', 'own', 'public'];
export const COUNTS = ['fire', 'water', 'air', 'earth', 'charged', 'counter', 'perfect', 'block', 'hit', 'crush', 'feint', 'ult', 'empty', 'hop'];
/* newer numbers, in the order the game sends them (MORE in the game's stats.js explains each); empty for matches from before they existed */
export const MORE = [...['ans', 'blk', 'hit', 'dmg', 'brk'].flatMap(k => EL.map(e => k + '_' + e)), 'dmg_burn', 'brk_burn', 'brk_ult', 'u_behind', 'u_even', 'u_ahead', 'u_secs', 'u_land', 'u_count', 'u_dmg', 'switched'];
const OLDER = MORE.length - 1; // games from before the first fight was counted send all but the last of these
const AT = ['won_1', 'won_2', 'broken_1', 'broken_2']; // the score when the match ended: rounds won, and shrines lost in the open round
const SCORE = '((m.won_1 - m.won_2) * 10 + m.broken_2 - m.broken_1)'; // above 0: side 1 is ahead
/* The free plan allows 100,000 written and 5 million read rows a day for the whole account, and past that the match relay would stop too. So this keeps well below. */
const MAX_PER_MINUTE = 60, MAX_PER_DAY = 5000, MAX_READ = 2e6;

/* takes only what a real game can send; anything else is dropped */
export function clean(x) {
  const one = (v, list) => list.includes(v), int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi, maybe = (v, lo, hi) => v === null || v === undefined ? null : int(v, lo, hi) ? v : NaN;
  if (!x || typeof x !== 'object' || !/^[0-9a-z]{16}$/.test(x.id) || !/^[0-9a-z]{1,12}$/.test(x.ver) || !one(x.mode, MODES) || !one(x.end, ENDS) || !int(x.secs, 3, 3600) || !int(x.rounds, 1, 9) || !Array.isArray(x.sides) || x.sides.length !== 2) return null;
  const m = { id: x.id, ver: x.ver, mode: x.mode, end: x.end, secs: x.secs, rounds: x.rounds, win: maybe(x.win, 0, 2), level: maybe(x.level, 0, 3), step: maybe(x.step, 0, 3), lesson: maybe(x.lesson, 0, 16), skipped: maybe(x.skipped, 0, 200),
    via: x.via === undefined || x.via === null ? null : one(x.via, VIA) ? x.via : NaN, trip: maybe(x.trip, 0, 5000), wait: maybe(x.wait, 0, 1000), sides: [] };
  m.run = maybe(x.run, 0, 99); m.at = m.r = null; const more = x.r !== undefined;
  if (more) { if (m.run === null || !Array.isArray(x.r) || x.r.length > 5 || !Array.isArray(x.at) || x.at.length !== 4 || x.at.some(v => !int(v, 0, 3))) return null; m.at = x.at; m.r = [];
    for (const r of x.r) { if (!Array.isArray(r) || r.length !== 4 || !int(r[0], 0, 2) || !int(r[1], 0, 200) || !int(r[2], 0, 1)) return null; const first = maybe(r[3], 0, 2); if (Number.isNaN(first)) return null; m.r.push([r[0], r[1], r[2], first]); } }
  if ((x.end === 'finished') !== (m.win !== null) || (x.mode === 'online') !== (m.via !== null)) return null;
  if (Object.values(m).some(v => typeof v === 'number' && Number.isNaN(v))) return null;
  for (const s of x.sides) { if (!s || !one(s.clan, EL) || !int(s.human, 0, 1) || !Array.isArray(s.n) || s.n.length !== COUNTS.length || s.n.some(v => !int(v, 0, 6 * x.secs + 20))) return null;
    const pads = maybe(s.pads, 0, 3), fps = maybe(s.fps, 0, 250), slow = maybe(s.slow, 0, 1000); if ([pads, fps, slow].some(Number.isNaN)) return null;
    if (more && (!Array.isArray(s.x) || s.x.length !== MORE.length && s.x.length !== OLDER || s.x.some((v, i) => !int(v, 0, /^(dmg|u_dmg|u_secs)/.test(MORE[i]) ? 40 * x.secs + 1000 : 6 * x.secs + 20)))) return null;
    m.sides.push({ clan: s.clan, human: s.human, pads, fps, slow, n: s.n, x: more ? s.x : null }); }
  return m;
}

export class Stats extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.sql = ctx.storage.sql; this.minute = [0, 0]; this.wrong = [0, 0];
    this.sql.exec(`CREATE TABLE IF NOT EXISTS matches (id TEXT PRIMARY KEY, hour INTEGER, ver TEXT, mode TEXT, end TEXT, secs INTEGER, rounds INTEGER, win INTEGER, level INTEGER, step INTEGER, lesson INTEGER, skipped INTEGER, via TEXT, trip INTEGER, wait INTEGER) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS sides (id TEXT, side INTEGER, clan TEXT, human INTEGER, pads INTEGER, ${COUNTS.map(c => c + ' INTEGER').join(', ')}, PRIMARY KEY (id, side)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS usage (day INTEGER PRIMARY KEY, saves INTEGER, reads INTEGER);
      CREATE TABLE IF NOT EXISTS rounds (id TEXT, nr INTEGER, win INTEGER, secs INTEGER, sudden INTEGER, first INTEGER, PRIMARY KEY (id, nr)) WITHOUT ROWID;`);
    const add = (table, cols) => { const have = this.sql.exec(`SELECT name FROM pragma_table_info('${table}')`).toArray().map(r => r.name); for (const c of cols) if (!have.includes(c)) this.sql.exec(`ALTER TABLE ${table} ADD COLUMN ${c} INTEGER`); };
    add('matches', ['run', ...AT]); add('sides', ['fps', 'slow', ...MORE]); this.ready = new Map(); this.notes = new Notes(this); }
  all(q, ...a) { const c = this.sql.exec(q, ...a), rows = c.toArray(); this.read = (this.read || 0) + c.rowsRead; return rows; }
  used(day) { return this.all('SELECT saves, reads FROM usage WHERE day = ?', day)[0] || { saves: 0, reads: 0 }; }
  use(day, saves, reads) { this.sql.exec('INSERT INTO usage VALUES (?1, ?2, ?3) ON CONFLICT (day) DO UPDATE SET saves = saves + ?2, reads = reads + ?3', day, saves, reads); }
  /* the same match may be reported twice: by both players, or first as left and later as finished. The better known end wins, in the order of ENDS */
  save(m, now = Date.now()) {
    const min = Math.floor(now / 60000), day = Math.floor(now / 864e5), hour = Math.floor(now / 36e5);
    if (this.minute[0] !== min) this.minute = [min, 0]; if (++this.minute[1] > MAX_PER_MINUTE) return 'busy';
    if (this.used(day).saves >= MAX_PER_DAY) return 'full';
    const old = this.all('SELECT end, secs FROM matches WHERE id = ?', m.id)[0], rank = e => ENDS.length - ENDS.indexOf(e), known = this.all('SELECT side, pads, fps, slow FROM sides WHERE id = ? ORDER BY side', m.id), put = (table, row) => { const k = Object.keys(row); this.sql.exec(`INSERT OR REPLACE INTO ${table} (${k.join()}) VALUES (${k.map(() => '?').join()})`, ...Object.values(row)); };
    this.ctx.storage.transactionSync(() => {
      if (!old || rank(m.end) > rank(old.end) || m.end === old.end && m.end !== 'finished' && m.secs >= old.secs) {
        const { id, ver, mode, end, secs, rounds, win, level, step, lesson, skipped, via, trip, wait, run } = m, named = (keys, v) => Object.fromEntries(keys.map((k, i) => [k, v?.[i] ?? null]));
        put('matches', { id, hour, ver, mode, end, secs, rounds, win, level, step, lesson, skipped, via, trip, wait, run, ...named(AT, m.at) });
        m.sides.forEach((s, side) => put('sides', { id, side, clan: s.clan, human: s.human, pads: s.pads ?? known[side]?.pads ?? null, fps: s.fps ?? known[side]?.fps ?? null, slow: s.slow ?? known[side]?.slow ?? null, ...named(COUNTS, s.n), ...named(MORE, s.x) }));
        (m.r || []).forEach(([win, secs, sudden, first], nr) => put('rounds', { id, nr, win, secs, sudden, first }));
      } else m.sides.forEach((s, i) => { if (s.pads !== null && known[i]?.pads === null || s.fps !== null && known[i]?.fps === null) this.sql.exec('UPDATE sides SET pads = coalesce(pads, ?), fps = coalesce(fps, ?), slow = coalesce(slow, ?) WHERE id = ? AND side = ?', s.pads, s.fps, s.slow, m.id, i); });
    });
    this.use(day, 1, 0); return 'saved';
  }
  mayRead(day) { return this.used(day).reads <= MAX_READ; }
  /* what players wrote (feedback.js) */
  addNote(m, who) { return this.notes.add(m, who); }
  listNotes(from, count) { return this.notes.list(from, count); }
  removeNotes(ids) { return this.notes.remove(ids); }
  /* wrong passwords: a pause after 20 in ten minutes */
  mayTry(now = Date.now()) { const t = Math.floor(now / 6e5); if (this.wrong[0] !== t) this.wrong = [t, 0]; return this.wrong[1] < 20; }
  missed() { this.wrong[1]++; }
  /* a report is kept for ten minutes, and there is a daily limit on how much may be read for them */
  lookup(key, make, now = Date.now()) { const old = this.ready.get(key), day = Math.floor(now / 864e5); if (old && now - old.at < 6e5) return old.x; if (!this.mayRead(day)) return old?.x ?? null;
    this.read = 0; const x = make(); this.use(day, 0, this.read); this.ready.set(key, { at: now, x }); return x; }
  report(days, mode) { return this.lookup(days + mode, () => this.count(days, mode)); }
  csv() { return this.lookup('csv', () => this.table()); }
  count(days, mode, now = Date.now()) {
    const from = days ? Math.floor(now / 36e5) - days * 24 : 0, one = MODES.includes(mode), A = one ? [from, mode] : [from], W = `m.hour >= ?${one ? ' AND m.mode = ?' : ''}`, fight = W + " AND m.mode NOT IN ('train', 'first')", J = 'FROM sides s JOIN matches m ON m.id = s.id', q = (s, ...a) => this.all(s, ...(a.length ? a : A));
    const mid = (col, w) => { const n = q(`SELECT count(*) n FROM matches m WHERE ${w} AND ${col} IS NOT NULL`)[0].n; return n ? q(`SELECT ${col} v FROM matches m WHERE ${w} AND ${col} IS NOT NULL ORDER BY ${col} LIMIT 1 OFFSET ${n >> 1}`)[0].v : null; };
    const per = `count(*) n, sum(m.secs) secs, ${COUNTS.map(c => `sum(s.${c}) ${c}`).join(', ')}, sum(s.switched) switched, sum(CASE WHEN s.switched IS NOT NULL THEN s.perfect END) switchable`;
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
      first: q(`SELECT m.lesson k, count(*) n, sum(m.end = 'finished' AND m.win = 0) won, sum(m.end = 'finished' AND m.win <> 0) lost, sum(m.end <> 'finished') stopped, sum(m.run > 0) again FROM matches m WHERE ${W} AND m.mode = 'first' GROUP BY 1 ORDER BY 1`),
      online: q(`SELECT m.via k, count(*) n, sum(m.end = 'lost') lost, avg(m.wait) wait, avg(m.trip) trip FROM matches m WHERE ${W} AND m.mode = 'online' GROUP BY 1 ORDER BY 2 DESC`),
      /* from here on only matches that have the newer numbers */
      again: q(`SELECT m.mode k, sum(m.end = 'finished') done, sum(m.run > 0) again, max(m.run) + 1 longest FROM matches m WHERE ${fight} AND m.run IS NOT NULL GROUP BY 1 ORDER BY 2 DESC`),
      rounds: q(`SELECT m.mode k, count(*) n, avg(r.secs) secs, sum(r.sudden) sudden, sum(r.nr = 0) firsts, sum(r.nr = 2) thirds, sum(r.first < 2 AND r.win < 2) broke, sum(r.first < 2 AND r.win < 2 AND r.first = r.win) back, sum(r.nr = 0 AND r.win < 2 AND m.win < 2) opened, sum(r.nr = 0 AND r.win < 2 AND m.win < 2 AND r.win <> m.win) turned
        FROM rounds r JOIN matches m ON m.id = r.id WHERE ${fight} AND m.end = 'finished' GROUP BY 1 ORDER BY 2 DESC`),
      dealt: q(`SELECT ${[...COUNTS.slice(0, 4), ...MORE.filter(k => /^(hit|dmg|brk)_/.test(k))].map(k => `sum(s.${k}) ${k}`).join(', ')} ${J} WHERE ${fight} AND s.human = 1 AND s.dmg_burn IS NOT NULL`)[0],
      faced: q(`SELECT ${EL.map(e => `sum(o.${e}) n_${e}, sum(s.ans_${e}) ans_${e}, sum(s.blk_${e}) blk_${e}, sum(o.hit_${e}) hit_${e}`).join(', ')} ${J} JOIN sides o ON o.id = s.id AND o.side = 1 - s.side WHERE ${fight} AND s.human = 1 AND s.dmg_burn IS NOT NULL`)[0],
      ults: q(`SELECT s.clan k, sum(s.ult) n, ${MORE.filter(k => /^u_/.test(k)).map(k => `sum(s.${k}) ${k}`).join(', ')} ${J} WHERE ${fight} AND s.human = 1 AND s.dmg_burn IS NOT NULL GROUP BY 1`),
      stops: q(`SELECT m.rounds k, count(*) n, sum(m.mode IN ('arcade', 'cpu')) solo, sum(m.mode IN ('arcade', 'cpu') AND ${SCORE} < 0) behind, sum(m.mode IN ('arcade', 'cpu') AND ${SCORE} = 0) even, sum(m.mode IN ('arcade', 'cpu') AND ${SCORE} > 0) ahead FROM matches m WHERE ${fight} AND m.end IN ('quit', 'left') AND m.won_1 IS NOT NULL GROUP BY 1 ORDER BY 1`),
      smooth: q(`SELECT s.pads = 3 k, count(*) n, avg(s.fps) fps, sum(s.slow < 50) good, sum(s.slow >= 50 AND s.slow < 300) some, sum(s.slow >= 300) bad ${J} WHERE ${W} AND s.fps IS NOT NULL AND s.pads IS NOT NULL GROUP BY 1 ORDER BY 1`),
    };
  }
  /* two queries put together here, because a query may return at most 100 columns */
  table() { const rows = this.all('SELECT * FROM matches ORDER BY hour DESC LIMIT 20000'); if (!rows.length) return 'no matches yet\n';
    const sides = {}, rounds = {}; for (const s of this.all('SELECT * FROM sides')) (sides[s.id] ||= [])[s.side] = s; for (const r of this.all('SELECT * FROM rounds ORDER BY id, nr')) (rounds[r.id] ||= []).push(`${['1', '2', 'draw'][r.win]} in ${r.secs}s${r.sudden ? ' sudden' : ''}`);
    const k = Object.keys(rows[0]).filter(x => x !== 'id' && x !== 'hour'), S = Object.keys(Object.values(sides)[0][0]).filter(x => x !== 'id' && x !== 'side');
    return ['time_utc', ...k, 'round_results', ...[1, 2].flatMap(i => S.map(x => `${x === 'pads' ? 'controls' : x}_${i}`))].join() + '\n' + rows.map(r => [new Date(r.hour * 36e5).toISOString().slice(0, 13) + ':00', ...k.map(x => r[x] ?? ''), (rounds[r.id] || []).join(' / '), ...[0, 1].flatMap(i => S.map(x => sides[r.id]?.[i]?.[x] ?? ''))].join()).join('\n') + '\n'; }
}
