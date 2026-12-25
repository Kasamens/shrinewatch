/* Online play between two browsers. No server of our own: PeerJS introduces the two players, then the inputs go directly
   from one to the other. Only button presses are sent. Both sides run the same rules (sim.js) on the same inputs. */

/* ---------- one input as one number ---------- */
const packInput = r => (ELEMENTS.indexOf(r.throw) + 1) + 5 * (ELEMENTS.indexOf(r.hold) + 1) + 25 * (r.up ? 1 : 0) + 50 * (r.down ? 1 : 0) + 100 * (r.ult ? 1 : 0);
const readInput = n => { n = Number.isInteger(n) && n > 0 && n < 200 ? n : 0; return { throw: ELEMENTS[n % 5 - 1] || null, hold: ELEMENTS[(n / 5 | 0) % 5 - 1] || null, up: (n / 25 | 0) % 2, down: (n / 50 | 0) % 2 && !((n / 25 | 0) % 2) ? 1 : 0, ult: n >= 100 ? 1 : 0 }; };

/* ---------- lockstep: a frame runs only when both inputs for it are known ----------
   My input is used `delay` frames after I press it, which gives it time to travel. A new part starts with every round. */
class Lockstep {
  constructor(delay, send) { this.delay = delay; this.send = send; this.part = 0; this.later = {}; this.old = null; this.begin(); }
  begin() { this.f = 0; this.mine = Array(this.delay).fill(0); this.theirs = Array(this.delay).fill(0); this.sent = 0; this.sums = {}; for (const m of this.later[this.part] || []) this.take(m); }
  nextPart() { this.old = { part: this.part, mine: this.mine }; delete this.later[this.part]; this.part++; this.begin(); }
  /* returns [mine, theirs] for this frame, or null while the other side's input has not arrived */
  frame(sample) { if (this.theirs[this.f] === undefined) return null; this.mine.push(sample()); const r = [this.mine[this.f], this.theirs[this.f]]; this.f++; this.flush(); return r; }
  flush() { this.send({ t: 'in', p: this.part, b: this.sent, i: this.mine.slice(this.sent, this.sent + 240), k: this.theirs.length }); }
  get(m) { if (!Number.isInteger(m.p) || !Number.isInteger(m.b) || !Array.isArray(m.i) || m.i.length > 240) return;
    if (m.p === this.part) this.take(m); else if (m.p > this.part && m.p < this.part + 3) (this.later[m.p] ||= []).push(m);
    else if (this.old && m.p === this.old.part && m.k < this.old.mine.length) this.send({ t: 'in', p: m.p, b: m.k, i: this.old.mine.slice(m.k, m.k + 240), k: 0 }); } // they still need the end of the last round
  take(m) { m.i.forEach((n, j) => { const f = m.b + j; if (f === this.theirs.length) this.theirs.push(n); }); if (m.k > this.sent && m.k <= this.mine.length) this.sent = m.k; }
}
/* short fingerprint, to notice at once if the two games ever differ */
const fingerprint = x => { const s = typeof x === 'string' ? x : JSON.stringify(x); let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h; };
const gameVersion = () => fingerprint([step, newRound, counterWon, hurtShrine].join() + JSON.stringify([RULES, THROW, CLANS, COUNTERS]));
/* the same fight from the other side: each player sees themselves on the left */
const seenFrom = (g, side) => !side ? g : { ...g, p: [g.p[1], g.p[0]], s: [g.s[1], g.s[0]], over: g.over === null || g.over === 2 ? g.over : 1 - g.over,
  shots: g.shots.map(s => ({ ...s, o: 1 - s.o, x: 1000 - s.x, v: -s.v })), ev: g.ev.map(e => ({ ...e, ...('i' in e && { i: 1 - e.i }), ...('x' in e && { x: 1000 - e.x }) })) };
/* a short press counts for a few frames, exactly as when playing alone, but worked out the same way on both sides */
const newPress = () => ({ up: 0, down: 0, ult: 0 });
function lastPress(b, r) { if (r.up) { b.up = 9; b.down = 0; } if (r.down) { b.down = 9; b.up = 0; } if (r.ult) b.ult = 9;
  const q = { throw: r.throw, hold: r.hold }; for (const k of ['up', 'down', 'ult']) { q[k] = b[k] > 0; if (b[k] > 0) b[k]--; } return q; }
const usedPress = (b, ev) => ev.forEach(e => { if (e.k === 'hop') b[e.i].up = b[e.i].down = 0; if (e.k === 'ult') b[e.i].ult = 0; });

/* ---------- finding each other ---------- */
const PEER_NAME = 'schreinwacht-duel-';
const newCode = () => String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000);
class Link { // tell(kind, data): 'waiting', 'open', 'message', 'lost', 'trouble'
  constructor(code, host, tell) { Object.assign(this, { code, host, tell, conn: null, peer: null, dead: false, heard: 0, rtt: [], away: false }); this.start();
    this.timer = setInterval(() => this.beat(), 1000); this.wake = () => { if (!document.hidden && !this.dead) this.revive(); }; document.addEventListener('visibilitychange', this.wake); addEventListener('online', this.wake); }
  static load() { return Link.loading ||= new Promise((ok, no) => { if (window.Peer) return ok(); const s = document.createElement('script'); s.src = 'peerjs.min.js'; s.onload = ok; s.onerror = () => { Link.loading = null; no(); }; document.head.append(s); }); }
  async start() { try { await Link.load(); } catch { return this.again(); } if (this.dead) return;
    const o = window.SCHREINWACHT_BROKER || {}, p = this.peer = this.host ? new Peer(PEER_NAME + this.code, o) : new Peer(o);
    p.on('open', () => { if (this.host) this.tell('waiting'); else this.call(); });
    p.on('connection', c => { if (this.conn && this.conn.open) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 500); }); return; } this.use(c); });
    p.on('error', e => { if (p !== this.peer || this.conn?.open) return; this.tell('trouble', e.type); this.again(); });
    p.on('disconnected', () => { if (!this.dead && p === this.peer && !p.destroyed && !document.hidden) setTimeout(() => this.revive(), 1500); }); }
  /* try again in a moment: the friend is not there yet, the code is still held by our own last visit, or the network is down */
  again() { clearTimeout(this.retry); if (this.dead) return; this.retry = setTimeout(() => { if (this.dead || this.conn?.open) return; const p = this.peer; if (!this.host && p && p.open && !p.destroyed) return this.call(); this.peer = null; p?.destroy(); this.start(); }, 2500); }
  revive() { const p = this.peer; if (!p || this.conn?.open) return; if (p.destroyed) this.again(); else if (p.disconnected) p.reconnect(); }
  call() { if (this.dead || this.conn?.open) return; const c = this.peer.connect(PEER_NAME + this.code, { reliable: false, serialization: 'json' }); if (c) this.use(c); clearTimeout(this.slow); this.slow = setTimeout(() => { if (!c?.open) { this.tell('trouble', 'slow'); c?.close(); this.again(); } }, 12000); }
  use(c) { if (this.conn && this.conn !== c) { const old = this.conn; this.conn = null; old.close(); } this.conn = c;
    c.on('open', () => { if (this.conn !== c) return; clearTimeout(this.slow); this.heard = performance.now(); this.rtt = []; this.away = false; this.tell('open'); for (let i = 0; i < 6; i++) setTimeout(() => this.ping(), i * 80); });
    c.on('data', m => { if (this.conn !== c || !m || typeof m !== 'object') return; this.heard = performance.now();
      if (m.t === 'ping') return this.send({ t: 'pong', x: m.x }); if (m.t === 'pong') { this.rtt.push(performance.now() - m.x); if (this.rtt.length > 12) this.rtt.shift(); return; }
      if (m.t === 'away') this.away = !!m.on; this.tell('message', m); });
    c.on('close', () => { if (this.conn === c) this.drop(); }); c.on('error', () => { if (this.conn === c && c.open) this.drop(); }); }
  drop() { const c = this.conn; this.conn = null; c?.close(); if (!this.dead) this.tell('lost'); }
  ping() { this.send({ t: 'ping', x: performance.now() }); }
  beat() { if (!this.conn?.open) return; this.ping(); if (!document.hidden && performance.now() - this.heard > (this.away ? 90000 : 12000)) this.drop(); }
  send(m) { if (this.conn?.open) try { this.conn.send(m); } catch { } }
  /* frames of delay that cover the usual trip, from the slower of the recent measurements */
  delay() { const a = [...this.rtt].sort((x, y) => x - y), t = a.length ? a[Math.floor(a.length * .75)] : 120; return Math.max(3, Math.min(14, Math.ceil(t / 2 / 16.7) + 2)); }
  end() { this.dead = true; clearInterval(this.timer); clearTimeout(this.retry); clearTimeout(this.slow); document.removeEventListener('visibilitychange', this.wake); removeEventListener('online', this.wake); this.send({ t: 'bye' }); const p = this.peer; setTimeout(() => p?.destroy(), 300); }
}
if (typeof module !== 'undefined') module.exports = { packInput, readInput, Lockstep, fingerprint, seenFrom, newPress, lastPress, usedPress };
