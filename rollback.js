/* Keeps an online fight the same on both sides without waiting for every press of the friend.
   Two games run here. `safe` has only used presses both sides know. `now` is what the player sees: it runs ahead of `safe`
   and guesses that the friend keeps doing nothing new. When a real press turns out different, `now` starts again
   from `safe` and catches up within the same frame. That is the rollback. */

/* ---------- one input as one number ---------- */
const packInput = r => (ELEMENTS.indexOf(r.throw) + 1) + 5 * (ELEMENTS.indexOf(r.hold) + 1) + 25 * (r.up ? 1 : 0) + 50 * (r.down ? 1 : 0) + 100 * (r.ult ? 1 : 0);
const readInput = n => { n = Number.isInteger(n) && n > 0 && n < 200 ? n : 0; return { throw: ELEMENTS[n % 5 - 1] || null, hold: ELEMENTS[(n / 5 | 0) % 5 - 1] || null, up: (n / 25 | 0) % 2, down: (n / 50 | 0) % 2 && !((n / 25 | 0) % 2) ? 1 : 0, ult: n >= 100 ? 1 : 0 }; };

/* ---------- rollback ---------- */
const AHEAD = 20; // frames to run on guesses before waiting for the friend
const copyGame = g => ({ ...g, dead: [...g.dead], ev: [], shots: g.shots.map(s => ({ ...s })), p: g.p.map(p => ({ ...p, mix: p.mix && { ...p.mix } })), s: g.s.map(r => r.map(s => ({ ...s }))) });
const copySide = x => ({ g: copyGame(x.g), press: x.press.map(b => ({ ...b })) });
const guess = last => 5 * ((last / 5 | 0) % 5); // the friend keeps holding what they hold and presses nothing new
/* What I do, and what reaches me, can be shown at once: the friend can no longer change it. What becomes of my shots over there waits until it is certain. */
const showNow = (e, me) => e.k !== 'fall' && (e.i === undefined || e.i === me || e.k === 'counter');
const evKey = e => [e.k, e.i, e.lane, e.el, e.lost, e.combo].join();
class Rollback { // me: 0 the host, 1 the guest. delay: frames my own presses wait, the same on both sides
  constructor(delay, me, send) { Object.assign(this, { delay, me, send, part: 0, later: {}, old: null, deepest: 0, redone: 0 }); }
  /* a round starts */
  begin(g) { if (this.now) { this.old = { part: this.part, mine: this.mine }; this.part++; } this.safe = { g: copyGame(g), press: [newPress(), newPress()] }; this.now = copySide(this.safe);
    Object.assign(this, { f: 0, s: 0, mine: Array(this.delay).fill(0), theirs: Array(this.delay).fill(0), used: [], sent: 0, shown: [], ev: [], sums: [], over: false, lead: 0, gap: 0, rest: 0 });
    const early = this.later[this.part] || []; for (const p in this.later) if (p <= this.part) delete this.later[p]; for (const m of early) this.take(m); }
  run(x, a, b) { step(x.g, (this.me ? [b, a] : [a, b]).map((n, i) => lastPress(x.press[i], readInput(n)))); usedPress(x.press, x.g.ev); return x.g.ev; }
  /* one frame. Returns 'run', 'wait' (too far ahead of the friend), 'rest' (a short stop so that the friend can catch up) or 'over'; what to show is in now.g and ev */
  frame(sample) { this.ev = []; this.settle(); if (this.over) return 'over';
    if (this.f - this.theirs.length >= AHEAD) return 'wait';
    if (this.rest > 0) this.rest--; else if (this.lead > 2) { this.rest = 10; this.lead -= 1; return 'rest'; }
    this.mine.push(sample()); const n = this.used[this.f] = this.theirs[this.f] ?? guess(this.theirs.at(-1));
    for (const e of this.run(this.now, this.mine[this.f], n)) if (showNow(e, this.me)) { const k = evKey(e), old = this.shown.find(x => x.loose && x.k === k && Math.abs(x.f - this.f) < 12);
      if (old) { old.f = this.f; old.loose = false; } else { this.shown.push({ k, f: this.f }); this.ev.push(e); } }
    this.f++; this.flush(); return 'run'; }
  /* bring `safe` up to date with the friend's presses, and correct `now` if a guess was wrong */
  settle() { const to = Math.min(this.f, this.theirs.length), from = this.s; let wrong = false;
    while (this.s < to && !this.over) { const n = this.theirs[this.s]; if (n !== this.used[this.s]) wrong = true;
      for (const e of this.run(this.safe, this.mine[this.s], n)) { const k = evKey(e), i = showNow(e, this.me) ? this.shown.findIndex(x => x.k === k && Math.abs(x.f - this.s) < 12) : -1; if (i >= 0) this.shown.splice(i, 1); else this.ev.push(e); }
      this.sure?.(this.safe.g); this.s++; if (this.s % 120 === 0) this.sums.push([this.s, fingerprint(this.safe.g)]); if (this.safe.g.over !== null) this.over = true; }
    if (this.over) { this.now = copySide(this.safe); this.flush(); return; }
    if (this.s !== from) this.shown = this.shown.filter(x => x.f > this.s - 12);
    if (!wrong) return; this.now = copySide(this.safe); for (const x of this.shown) if (x.f >= this.s) x.loose = true;
    this.redone++; this.deepest = Math.max(this.deepest, this.f - from);
    for (let j = this.s; j < this.f; j++) this.run(this.now, this.mine[j], this.used[j] = guess(this.theirs.at(-1))); }
  /* my presses the friend has not confirmed yet; k: how many of theirs I have, f: my frame, a: how far I seem to be ahead */
  flush() { this.send({ t: 'in', p: this.part, b: this.sent, i: this.mine.slice(this.sent, this.sent + 240), k: this.theirs.length, f: this.f, a: this.gap, ...(this.over && { e: 1 }) }); }
  get(m) { if (!Number.isInteger(m.p) || !Number.isInteger(m.b) || !Array.isArray(m.i) || m.i.length > 240) return;
    if (m.p === this.part) { this.take(m); if (this.over && !m.e) this.flush(); } else if (m.p > this.part && m.p < this.part + 3) { const l = this.later[m.p] ||= []; if (l.length < 400) l.push(m); }
    else if (this.old && m.p === this.old.part && !m.e && m.k < this.old.mine.length) this.send({ t: 'in', p: m.p, b: m.k, i: this.old.mine.slice(m.k, m.k + 240), k: 0, e: 1 }); } // they still need the end of the last round
  take(m) { m.i.forEach((n, j) => { if (m.b + j === this.theirs.length) this.theirs.push(n); }); if (m.k > this.sent && m.k <= this.mine.length) this.sent = m.k;
    if (Number.isInteger(m.f) && Number.isFinite(m.a)) { this.gap = this.f - m.f; this.lead += ((this.gap - m.a) / 2 - this.lead) * .1; } }
}
/* short fingerprint, to notice at once if the two games ever differ */
const fingerprint = x => { const s = typeof x === 'string' ? x : JSON.stringify(x); let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h; };
const gameVersion = () => fingerprint(['net 3', step, newRound, counterWon, hurtShrine].join() + JSON.stringify([RULES, THROW, CLANS, COUNTERS]));
/* the same fight from the other side: each player sees themselves on the left */
const seenFrom = (g, side) => !side ? g : { ...g, p: [g.p[1], g.p[0]], s: [g.s[1], g.s[0]], over: g.over === null || g.over === 2 ? g.over : 1 - g.over,
  shots: g.shots.map(s => ({ ...s, o: 1 - s.o, x: 1000 - s.x, v: -s.v })), ev: g.ev.map(e => ({ ...e, ...('i' in e && { i: 1 - e.i }), ...('x' in e && { x: 1000 - e.x }) })) };
/* a short press counts for a few frames, exactly as when playing alone, but worked out the same way on both sides */
const newPress = () => ({ up: 0, down: 0, ult: 0 });
function lastPress(b, r) { if (r.up) { b.up = 9; b.down = 0; } if (r.down) { b.down = 9; b.up = 0; } if (r.ult) b.ult = 9;
  const q = { throw: r.throw, hold: r.hold }; for (const k of ['up', 'down', 'ult']) { q[k] = b[k] > 0; if (b[k] > 0) b[k]--; } return q; }
const usedPress = (b, ev) => ev.forEach(e => { if (e.k === 'hop') b[e.i].up = b[e.i].down = 0; if (e.k === 'mix') b[e.i].ult = 0; });

if (typeof module !== 'undefined') module.exports = { packInput, readInput, Rollback, fingerprint, seenFrom, newPress, lastPress, usedPress, evKey, showNow };
