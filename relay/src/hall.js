/* A room for friends, kept running by the relay itself, so that nobody's device can hold it up. Its rules are in
   room-hub.js, the same file as in the game's folder. This file gives them what they need here: the members'
   connections, the time, and a memory.

   The object sleeps whenever nobody says anything and nothing is about to happen. Sleeping, or being restarted by
   Cloudflare or by an update, wipes its variables. So the places, wins and settings are written down (KEPT below), and read
   again on waking. Nicknames are never written down: they stay with the connection of whoever typed them, and disappear with
   it. The records of running fights are not written down either, the first fighter sends them again. */
import { DurableObject } from 'cloudflare:workers';
import { RoomHub, ROOM_VERSIONS } from './room-hub.js';

globalThis.ELEMENTS = ['fire', 'water', 'air', 'earth']; // room-hub.js finds them in data.js on a page

const SECONDS = 1000, MINUTES = 60 * SECONDS;
const MAX_CONNECTIONS = 20;      // eight members, and room for those who reconnect
const MAX_SIZE = 8000, MAX_PER_SECOND = 90;
const TICK = 250;                // while something is going on
const LOOK_ROUND = MINUTES;      // otherwise: has a connection died without a word?
const EMPTY_ROOM = 10 * MINUTES; // a room without people is kept this long, so everyone may come back
const MAX_KEYS = 60;             // people who were ever in this room

const newMatchCode = () => String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000);

export class Hall extends DurableObject {
  counts = new WeakMap();
  hub = null;
  keys = {};       // id: the secret its owner's device made up. Ids are known to the whole room, keys only to that device
  emptySince = 0;
  written = '';

  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); // answered without waking the room
    const kept = ctx.storage.kv.get('room');
    if (!ROOM_VERSIONS.includes(kept?.r)) return;
    this.written = JSON.stringify(kept);
    this.keys = kept.keys;
    this.emptySince = kept.emptySince;
    this.open(kept.version, kept.r, kept.state);
    for (const ws of ctx.getWebSockets()) {
      const { id, name } = ws.deserializeAttachment() || {}, member = this.hub.member(id);
      if (member) member.name = name;
    }
    this.goOn();
  }

  open(version, r, before = null, arena = 0) {
    this.hub = new RoomHub({ version, r, before, arena, newMatchCode, now: Date.now(), send: message => this.send(message) });
  }

  fetch() {
    if (this.ctx.getWebSockets().length >= MAX_CONNECTIONS) return new Response('Room full', { status: 429 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  send(message) {
    const text = JSON.stringify(message);
    for (const ws of this.ctx.getWebSockets()) {
      const id = ws.deserializeAttachment()?.id;
      if (id && (!message.to || message.to === id)) try { ws.send(text); } catch { }
    }
  }

  webSocketMessage(ws, text) {
    if (typeof text !== 'string' || text.length > MAX_SIZE) return ws.close(1009, 'too big');
    const now = Date.now(), count = this.counts.get(ws) || { at: now, n: 0 };
    if (now - count.at > SECONDS) { count.at = now; count.n = 0; }
    this.counts.set(ws, count);
    if (++count.n > MAX_PER_SECOND) return ws.close(1008, 'too fast');

    let message;
    try { message = JSON.parse(text); } catch { return; }
    if (!message || typeof message !== 'object') return;
    if (message.t === 'hello') { if (!this.welcome(ws, message)) return; }
    else if (!this.hub) return;
    const { id } = ws.deserializeAttachment() || {}; // whoever this connection belongs to, whatever the message claims
    if (!id) return;
    this.hub.now = now;
    this.hub.hear(id, message);
    this.goOn();
  }

  /* The first message of a connection says whose it is. message.open: 1 opens a new room, 2 also takes one that is there. */
  welcome(ws, { id, key, open, v, r, name, arena }) {
    const no = why => { ws.send(JSON.stringify({ t: 'no', why })); return false; };
    if (!/^[a-z0-9]{6,16}$/.test(id) || !/^[a-z0-9]{16,40}$/.test(key)) return no('version');
    if (typeof v !== 'number' && !(typeof v === 'string' && v.length <= 40)) return no('version');
    if (!ROOM_VERSIONS.includes(r)) return no('version');
    const known = Object.hasOwn(this.keys, id);
    if (known && this.keys[id] !== key) return no('taken');
    if (!this.hub && !open) return no('none');
    if (this.hub && open === 1 && !known) return no('used');
    if (!this.hub) this.open(v, r, null, [0, 1, 2].includes(arena) ? arena : 0);
    if (!this.hub.members.length) Object.assign(this.hub, { version: v, r }); // nobody else is here, so a newer game is fine
    if (!known) {
      const old = Object.keys(this.keys).find(other => !this.hub.member(other) && other !== this.hub.owner);
      if (Object.keys(this.keys).length >= MAX_KEYS && old) delete this.keys[old];
      this.keys[id] = key;
    }
    ws.serializeAttachment({ id, name: String(name ?? '').slice(0, 12), at: Date.now() });
    this.hub.changed = true; // they may have missed something
    return true;
  }

  webSocketClose(ws, code) {
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch { }
    const member = this.hub?.member(ws.deserializeAttachment()?.id);
    if (member) { member.seen = Date.now(); this.goOn(ws); }
  }
  webSocketError() { }

  /* A member is here as long as one of their connections answers. Returns whether somebody has none. */
  lookRound(closing) {
    const seen = {};
    for (const ws of this.ctx.getWebSockets()) {
      const { id, at } = ws.deserializeAttachment() || {};
      if (!id || ws === closing || ws.readyState !== WebSocket.OPEN) continue;
      seen[id] = Math.max(seen[id] || 0, at, +this.ctx.getWebSocketAutoResponseTimestamp(ws) || 0);
    }
    for (const member of this.hub.members) {
      member.offline = !seen[member.id];
      if (!member.offline) member.seen = seen[member.id];
    }
    return this.hub.members.some(member => !seen[member.id]);
  }

  /* After everything that happened, and four times a second while something is going on. */
  goOn(closing) {
    if (!this.hub) return;
    const now = Date.now(), away = this.lookRound(closing);
    this.hub.tick(now);
    this.emptySince = this.hub.members.length ? 0 : this.emptySince || now;
    if (this.emptySince && now - this.emptySince >= EMPTY_ROOM) return this.close();
    this.write();

    const busy = away || this.hub.busy();
    if (busy && !this.timer) this.timer = setInterval(() => this.goOn(), TICK);
    if (!busy && this.timer) { clearInterval(this.timer); this.timer = null; } // now the room may sleep
  }

  /* KEPT: no nicknames, and nothing at all once the room is closed. */
  write() {
    const { t, slow, last, ...state } = this.hub.state();
    state.ownerAway = this.hub.ownerAway;
    state.oldWins = Object.fromEntries(Object.entries(this.hub.oldWins).filter(([id]) => this.keys[id]));
    state.members = state.members.map(({ name, ...member }) => member);
    state.matches = state.matches.map(({ names, length, ...match }) => match);
    const kept = { r: this.hub.r, version: this.hub.version, keys: this.keys, emptySince: this.emptySince, state }, text = JSON.stringify(kept);
    if (text === this.written) return;
    const first = !this.written;
    this.written = text;
    this.ctx.storage.kv.put('room', kept);
    if (first) this.setAlarm();
  }

  setAlarm() { this.ctx.storage.setAlarm(Date.now() + LOOK_ROUND); }

  alarm() {
    if (!this.hub) return;
    this.goOn();
    if (this.hub) this.setAlarm();
  }

  async close() {
    clearInterval(this.timer);
    this.timer = this.hub = null;
    this.keys = {};
    this.written = '';
    this.emptySince = 0;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }
}
