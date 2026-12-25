/* What players tell us (feedback.js in the game): a thumb, a few words, or both. No name, no address, nothing that links it to a match.
   The words come from strangers. clean() keeps only plain text, and dashboard.js escapes every bit of it.
   Everything here is bounded, because the free plan's daily limits are shared with the relay that online matches need. */
const MODES = ['arcade', 'cpu', 'two', 'online'], MAX_WORDS = 500, PER_SENDER = 5, PER_DAY = 200, KEEP = 2000;
export const PAGE = 50;

/* takes only what the game can send */
export function cleanNote(x) {
  if (!x || typeof x.id !== 'string' || typeof x.ver !== 'string' || !/^[0-9a-z]{16}$/.test(x.id) || !/^[0-9a-z]{1,12}$/.test(x.ver) || ![0, 1, null].includes(x.thumb) || ![0, 1].includes(x.touch) || typeof x.text !== 'string' || x.text.length > MAX_WORDS) return null;
  const mode = x.mode ?? null, won = x.won ?? null; if (mode !== null && !MODES.includes(mode) || ![0, 1, null].includes(won)) return null;
  /* control characters, and invisible ones that can reorder or hide text, go; line breaks stay, at most two in a row */
  const text = x.text.toWellFormed().replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, ' ').replace(/[\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').replace(/\n{3,}/g, '\n\n').trim();
  return x.thumb === null && !text ? null : { id: x.id, ver: x.ver, thumb: x.thumb, text, touch: x.touch, mode, won };
}

/* lives inside the Stats object and shares its database */
export class Notes {
  constructor(stats) { this.stats = stats; this.sql = stats.sql; this.senders = new Map(); this.total = null; // total: how many are kept, counted once
    this.slot = 0; this.salt = crypto.randomUUID();
    this.sql.exec(`CREATE TABLE IF NOT EXISTS notes (id TEXT PRIMARY KEY, hour INTEGER, ver TEXT, thumb INTEGER, text TEXT, touch INTEGER, mode TEXT, won INTEGER) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS note_days (day INTEGER PRIMARY KEY, n INTEGER);`); }
  /* who: the sender's address. Only a scrambled form of it is held, in memory and for an hour at most, to count; it is never stored */
  async add(m, who, now = Date.now()) {
    const slot = Math.floor(now / 36e5); if (this.slot !== slot) { this.slot = slot; this.senders.clear(); this.salt = crypto.randomUUID(); }
    const key = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(this.salt + who)))].slice(0, 12).join(), sent = this.senders.get(key) || 0;
    if (sent >= PER_SENDER || this.senders.size > 5000) return 'busy'; this.senders.set(key, sent + 1);
    const day = Math.floor(now / 864e5), today = this.stats.all('SELECT n FROM note_days WHERE day = ?', day)[0]?.n || 0;
    if (today >= PER_DAY) return 'busy'; if (this.stats.all('SELECT 1 FROM notes WHERE id = ?', m.id).length) return 'saved'; // sent again after a lost answer
    this.total ??= this.stats.all('SELECT count(*) n FROM notes')[0].n; if (this.total >= KEEP) return 'busy';
    this.sql.exec('INSERT INTO notes (id, hour, ver, thumb, text, touch, mode, won) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', m.id, slot, m.ver, m.thumb, m.text, m.touch, m.mode, m.won); this.total++;
    this.sql.exec('INSERT INTO note_days VALUES (?1, 1) ON CONFLICT (day) DO UPDATE SET n = n + 1', day); return 'saved'; }
  /* one page, newest first, and the totals; null when the daily reading limit is reached */
  list(from = 0, count = PAGE, now = Date.now()) { const s = this.stats, day = Math.floor(now / 864e5); if (s.mayRead(day)) { s.read = 0;
      const total = s.all('SELECT count(*) n, coalesce(sum(thumb = 1), 0) up, coalesce(sum(thumb = 0), 0) down FROM notes')[0], rows = s.all('SELECT id, hour, thumb, text, touch, mode, won FROM notes ORDER BY hour DESC, id LIMIT ? OFFSET ?', count, from);
      s.use(day, 0, s.read); return { ...total, full: total.n >= KEEP, from, rows }; } return null; }
  remove(ids) { for (const id of ids.filter(i => /^[0-9a-z]{16}$/.test(i)).slice(0, PAGE)) this.sql.exec('DELETE FROM notes WHERE id = ?', id); this.total = null; }
}
