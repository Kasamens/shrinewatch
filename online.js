/* Online play between two browsers. No server of our own: PeerJS introduces the two players, then the inputs go directly
   from one to the other. Where the networks do not allow that, a public message relay passes them on (Relay, below). Only button presses are sent. Both sides run the same rules (sim.js) on the same inputs. */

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
const gameVersion = () => fingerprint(['net 2', step, newRound, counterWon, hurtShrine].join() + JSON.stringify([RULES, THROW, CLANS, COUNTERS]));
/* the same fight from the other side: each player sees themselves on the left */
const seenFrom = (g, side) => !side ? g : { ...g, p: [g.p[1], g.p[0]], s: [g.s[1], g.s[0]], over: g.over === null || g.over === 2 ? g.over : 1 - g.over,
  shots: g.shots.map(s => ({ ...s, o: 1 - s.o, x: 1000 - s.x, v: -s.v })), ev: g.ev.map(e => ({ ...e, ...('i' in e && { i: 1 - e.i }), ...('x' in e && { x: 1000 - e.x }) })) };
/* a short press counts for a few frames, exactly as when playing alone, but worked out the same way on both sides */
const newPress = () => ({ up: 0, down: 0, ult: 0 });
function lastPress(b, r) { if (r.up) { b.up = 9; b.down = 0; } if (r.down) { b.down = 9; b.up = 0; } if (r.ult) b.ult = 9;
  const q = { throw: r.throw, hold: r.hold }; for (const k of ['up', 'down', 'ult']) { q[k] = b[k] > 0; if (b[k] > 0) b[k]--; } return q; }
const usedPress = (b, ev) => ev.forEach(e => { if (e.k === 'hop') b[e.i].up = b[e.i].down = 0; if (e.k === 'ult') b[e.i].ult = 0; });

/* ---------- a timer that keeps its pace ----------
   Browsers slow a covered page down to one timer a second and stop its drawing, and then the friend has to wait. Timers in a worker keep going. every(f, gap) returns a function that stops it. */
const every = (() => { const jobs = new Set(); let w = null;
  const run = () => { const now = performance.now(); for (const j of [...jobs]) if (jobs.has(j) && now >= j.due) { j.due = Math.max(j.due + j.gap, now); j.f(); } };
  const start = () => { if (w) return; try { const url = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 8)'])), k = new Worker(url); k.onmessage = () => { URL.revokeObjectURL(url); k.onmessage = run; run(); }; w = { stop: () => k.terminate() }; k.onerror = plain; } catch { plain(); } };
  const plain = () => { w?.stop(); const t = setInterval(run, 8); w = { stop: () => clearInterval(t) }; };
  return (f, gap) => { const j = { f, gap, due: performance.now() + gap }; jobs.add(j); start(); return () => { jobs.delete(j); if (!jobs.size && w) { w.stop(); w = null; } }; }; })();

/* ---------- the relays, for when a direct connection does not open ----------
   First our own (relay/ in the repository, a Cloudflare Worker with one room per code). If that does not answer, a public one:
   a very small MQTT client over a secure WebSocket. The two players meet under their code: the host listens on .../h, the guest on .../g.
   Everything on a public relay can be read by others, so nothing personal may go in here: only button presses and fighters do.
   The public relay drops messages above about ten a second, so everything is collected and sent in one message per gap. */
const RELAY = { url: 'wss://broker.emqx.io:8084/mqtt', topic: 'schreinwacht/2/', gap: 108 };
const OWN_RELAY = { url: 'wss://schreinwacht-net.kam247.workers.dev', gap: 33 }; // our own Cloudflare Worker (relay/); empty = not used
const relayURL = own => own ? window.SCHREINWACHT_OWN_RELAY ?? OWN_RELAY.url : window.SCHREINWACHT_RELAY || RELAY.url;
class RoomLine { // our own relay, used like Mqtt below
  constructor(url, hear, ready) { Object.assign(this, { url, hear, ready, dead: false, tries: 0 }); this.connect(); this.timer = setInterval(() => { if (this.up) this.ws.send('ping'); }, 25000); }
  connect() { if (this.dead) return; let ws; try { ws = this.ws = new WebSocket(this.url); } catch { return; }
    ws.onopen = () => { this.up = true; this.tries = 0; this.ready(); }; ws.onmessage = e => { if (e.data !== 'pong') this.hear(e.data); };
    ws.onclose = () => { if (this.ws !== ws) return; this.up = false; clearTimeout(this.retry); if (!this.dead) this.retry = setTimeout(() => this.connect(), Math.min(30000, 1000 * 2 ** this.tries++)); }; }
  say(topic, text) { if (this.up) this.ws.send(text); }
  end() { this.dead = true; clearInterval(this.timer); clearTimeout(this.retry); const ws = this.ws; setTimeout(() => ws?.close(), 400); }
}
class Mqtt { // hear(text)
  constructor(url, topic, hear, ready) { Object.assign(this, { url, topic, hear, ready, dead: false }); this.connect(); this.timer = setInterval(() => this.raw(0xc0, []), 25000); }
  static text(s) { const b = new TextEncoder().encode(s); return [b.length >> 8, b.length & 255, ...b]; }
  connect() { if (this.dead) return; let ws; try { ws = this.ws = new WebSocket(this.url, 'mqtt'); } catch { return; } ws.binaryType = 'arraybuffer'; let rest = new Uint8Array(0);
    ws.onopen = () => this.raw(0x10, [...Mqtt.text('MQTT'), 4, 2, 0, 60, ...Mqtt.text('s' + crypto.getRandomValues(new Uint32Array(2)).join('x'))]);
    ws.onclose = () => { if (this.ws !== ws) return; this.up = false; clearTimeout(this.retry); if (!this.dead) this.retry = setTimeout(() => this.connect(), 1500); };
    ws.onmessage = e => { const all = new Uint8Array(rest.length + e.data.byteLength); all.set(rest); all.set(new Uint8Array(e.data), rest.length); let at = 0;
      for (;;) { let n = 0, m = 1, i = at + 1, d; do { if (i >= all.length || i > at + 4) { rest = all.slice(at); return; } d = all[i++]; n += (d & 127) * m; m *= 128; } while (d & 128);
        if (i + n > all.length) { rest = all.slice(at); return; } this.packet(all[at], all.subarray(i, i + n)); at = i + n; } }; }
  packet(h, b) { const kind = h >> 4; if (kind === 2) { if (b[1]) return this.ws.close(); this.raw(0x82, [0, 1, ...Mqtt.text(this.topic), 0]); } else if (kind === 9) { this.up = true; this.ready(); }
    else if (kind === 3) this.hear(new TextDecoder().decode(b.subarray(2 + (b[0] << 8 | b[1])))); }
  raw(h, body) { if (this.ws?.readyState !== 1) return; const l = []; let n = body.length; do { l.push(n % 128 | (n > 127 ? 128 : 0)); n = n / 128 | 0; } while (n); this.ws.send(new Uint8Array([h, ...l, ...body])); }
  say(topic, text) { if (this.up) this.raw(0x30, [...Mqtt.text(topic), ...new TextEncoder().encode(text)]); }
  end() { this.dead = true; clearInterval(this.timer); clearTimeout(this.retry); const ws = this.ws; setTimeout(() => ws?.close(), 400); }
}
/* one player at the other end of the relay; used like a PeerJS connection. Inputs repeat themselves until they are confirmed
   (Lockstep), so only the newest is sent. Pings may get lost. Everything else is numbered and repeated until the other side has it. */
class RelayConn {
  constructor(out, gap = RELAY.gap) { Object.assign(this, { out, gap, relay: gap === RELAY.gap ? 'public' : 'own', again: Math.ceil(430 / gap), open: false, when: {}, inputs: new Map(), loose: [], wait: [], next: 1, seen: 0, owe: false, n: 0 }); this.halt = every(() => this.push(), gap); }
  on(k, f) { this.when[k] = f; if (k === 'open' && this.open) f(); }
  start() { if (this.open || this.gone) return; this.open = true; this.when.open?.(); }
  send(m) { if (m.t === 'in') this.inputs.set(m.p, m); else if (m.t === 'ping' || m.t === 'pong') { if (this.loose.length < 8) this.loose.push(m); } else this.wait.push({ q: this.next++, m, at: 0 }); }
  push() { if (this.gone) return; this.n++; const d = {}, m = [...this.loose, ...this.inputs.values()], c = this.wait.slice(0, 8).filter(x => this.n - x.at > this.again || !x.at);
    if (m.length) d.m = m; if (c.length) { d.c = c.map(x => ({ q: x.q, m: x.m })); for (const x of c) x.at = this.n; } if (this.owe) d.a = this.seen;
    this.loose = []; this.inputs.clear(); this.owe = false; if (d.m || d.c || 'a' in d) this.out(d); }
  get(d) { if (this.gone) return; if (d.a > 0) this.wait = this.wait.filter(x => x.q > d.a);
    if (Array.isArray(d.c)) { this.owe = true; for (const x of d.c) if (x && x.q === this.seen + 1) { this.seen = x.q; this.when.data?.(x.m); if (this.gone) return; } }
    if (Array.isArray(d.m)) for (const m of d.m.slice(0, 12)) if (!this.gone) this.when.data?.(m); }
  stop() { this.gone = true; this.open = false; this.halt(); }
  close() { if (this.gone) return; for (const x of this.wait) x.at = 0; this.push(); this.out({ bye: 1 }); this.stop(); this.when.close?.(); }
}
/* both sides of the meeting under a code; give(conn) hands over a connection that is about to open */
class Relay {
  constructor(code, host, give, own) { Object.assign(this, { host, give, gap: own ? OWN_RELAY.gap : RELAY.gap, me: String(crypto.getRandomValues(new Uint32Array(1))[0]), conns: new Map() }); const base = RELAY.topic + code; this.to = base + (host ? '/g' : '/h');
    this.net = own ? new RoomLine(`${relayURL(true)}/room/${code}?side=${host ? 'h' : 'g'}`, t => this.hear(t), () => this.knock()) : new Mqtt(relayURL(false), base + (host ? '/h' : '/g'), t => this.hear(t), () => this.knock()); if (!host) this.timer = setInterval(() => this.knock(), 1000); }
  out(id, d) { this.net.say(this.to, JSON.stringify({ g: id, ...d })); }
  knock() { if (!this.host && !this.conns.get(this.me)) this.out(this.me, { knock: 1 }); }
  conn(id) { const c = new RelayConn(d => this.out(id, d), this.gap); this.conns.set(id, c); this.give(c); return c; }
  hear(t) { let d; try { d = JSON.parse(t); } catch { return; } if (!d || typeof d.g !== 'string' || d.g.length > 12 || !this.host && d.g !== this.me) return;
    let c = this.conns.get(d.g);
    if (this.host ? d.knock : d.yes) { if (this.host) this.out(d.g, { yes: 1 }); if (!c && this.conns.size < 40) { c = this.conn(d.g); c.start(); } return; }
    if (!c || c.gone) return; if (d.bye) { c.stop(); c.when.close?.(); } else c.get(d); }
  end() { clearInterval(this.timer); for (const c of this.conns.values()) c.stop(); this.net.end(); }
}

/* ---------- finding each other ---------- */
const PEER_NAME = 'schreinwacht-duel-';
const newCode = () => String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000);
class Link { // tell(kind, data): 'waiting', 'open', 'message', 'lost', 'trouble'
  constructor(code, host, tell) { Object.assign(this, { code, host, tell, conn: null, peer: null, dead: false, heard: 0, rtt: [], away: false }); this.start();
    this.timer = setInterval(() => this.beat(), 1000); this.wake = () => { if (!document.hidden && !this.dead) this.revive(); }; document.addEventListener('visibilitychange', this.wake); addEventListener('online', this.wake); this.useRelays(); }
  /* the host listens on both relays from the start; the guest turns to ours when the direct way has not opened after a few seconds, then to the public one */
  useRelays(first = 3500) { this.relays ||= []; clearTimeout(this.plan); const go = own => { if (!this.dead && !this.conn?.open) this.relays.push(new Relay(this.code, this.host, c => this.offer(c), own)); }, own = !!relayURL(true);
    if (this.host) { if (own) go(true); go(false); } else this.plan = setTimeout(() => { if (own) go(true); else return go(false); this.plan = setTimeout(() => go(false), 5000); }, own ? first : first + 2500); }
  endRelays() { clearTimeout(this.plan); for (const r of this.relays || []) r.end(); this.relays = []; }
  offer(c) { if (this.conn?.open) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 1500); }); return; } this.use(c); }
  static load() { return Link.loading ||= new Promise((ok, no) => { if (window.Peer) return ok(); const s = document.createElement('script'); s.src = 'peerjs.min.js'; s.onload = ok; s.onerror = () => { Link.loading = null; no(); }; document.head.append(s); }); }
  async start() { try { await Link.load(); } catch { return this.again(); } if (this.dead) return;
    const o = window.SCHREINWACHT_BROKER || { config: { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] } }, p = this.peer = this.host ? new Peer(PEER_NAME + this.code, o) : new Peer(o);
    p.on('open', () => { if (this.host) this.tell('waiting'); else this.call(); });
    p.on('connection', c => this.offer(c));
    p.on('error', e => { if (p !== this.peer || this.conn?.open) return; this.tell('trouble', e.type); this.again(); });
    p.on('disconnected', () => { if (!this.dead && p === this.peer && !p.destroyed && !document.hidden) setTimeout(() => this.revive(), 1500); }); }
  /* try again in a moment: the friend is not there yet, the code is still held by our own last visit, or the network is down */
  again() { clearTimeout(this.retry); if (this.dead) return; this.retry = setTimeout(() => { if (this.dead || this.conn?.open) return; const p = this.peer; if (!this.host && p && p.open && !p.destroyed) return this.call(); this.peer = null; p?.destroy(); this.start(); }, 2500); }
  revive() { const p = this.peer; if (!p || this.conn?.open) return; if (p.destroyed) this.again(); else if (p.disconnected) p.reconnect(); }
  call() { if (this.dead || this.conn?.open) return; const c = this.peer.connect(PEER_NAME + this.code, { reliable: false, serialization: 'json' }); if (c && !this.conn?.relay) this.use(c); else if (c) return c.close(); clearTimeout(this.slow); this.slow = setTimeout(() => { if (!c?.open) { this.tell('trouble', 'slow'); c?.close(); this.again(); } }, 12000); }
  use(c) { if (this.conn && this.conn !== c) { const old = this.conn; this.conn = null; old.close(); } this.conn = c;
    c.on('open', () => { if (this.conn !== c) return; clearTimeout(this.slow); clearTimeout(this.plan); this.heard = performance.now(); this.rtt = []; this.away = false; this.tell('open'); for (let i = 0; i < 6; i++) setTimeout(() => this.ping(), i * 80); });
    c.on('data', m => { if (this.conn !== c || !m || typeof m !== 'object') return; this.heard = performance.now();
      if (m.t === 'ping') return this.send({ t: 'pong', x: m.x }); if (m.t === 'pong') { this.rtt.push(performance.now() - m.x); if (this.rtt.length > 12) this.rtt.shift(); return; }
      if (m.t === 'away') this.away = !!m.on; this.tell('message', m); });
    c.on('close', () => { if (this.conn === c) this.drop(); }); c.on('error', () => { if (this.conn === c && c.open) this.drop(); }); }
  drop() { const c = this.conn; this.conn = null; c?.close(); if (this.dead) return; if (!this.host) { this.endRelays(); this.useRelays(1500); } this.tell('lost'); }
  ping() { this.send({ t: 'ping', x: performance.now() }); }
  beat() { if (!this.conn?.open) return; this.ping(); if (!document.hidden && performance.now() - this.heard > (this.away ? 90000 : 12000)) this.drop(); }
  send(m) { if (this.conn?.open) try { this.conn.send(m); } catch { } }
  /* frames of delay that cover the usual trip, from the slower of the recent measurements */
  delay() { const a = [...this.rtt].sort((x, y) => x - y), t = a.length ? a[Math.floor(a.length * .75)] : 120; return Math.max(3, Math.min(20, Math.ceil(t / 2 / 16.7) + (this.conn?.relay === 'public' ? 4 : this.conn?.relay ? 3 : 2))); }
  end() { this.dead = true; clearInterval(this.timer); clearTimeout(this.plan); clearTimeout(this.retry); clearTimeout(this.slow); document.removeEventListener('visibilitychange', this.wake); removeEventListener('online', this.wake); this.send({ t: 'bye' }); const p = this.peer; setTimeout(() => { p?.destroy(); this.endRelays(); }, 400); }
}
if (typeof module !== 'undefined') module.exports = { RelayConn, packInput, readInput, Lockstep, fingerprint, seenFrom, newPress, lastPress, usedPress };
