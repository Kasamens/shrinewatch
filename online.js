/* The connection between two players online. Nothing about the fight itself is in here: it only carries messages.

   There are three ways to reach the friend, best first:
     1. directly, browser to browser. PeerJS, a free public service, only introduces the two devices.
     2. through our own relay (relay/ in the repository, a Cloudflare Worker with one room per code).
     3. through a public relay, slow but nearly always there.

   Link, at the end of this file, tries them. Of the rest, only rooms (room.js) use anything: RoomLine, their line to the relay.
   A connection through a relay (RelayConn) can be used exactly like a direct one from PeerJS. */

const PEER_NAME = 'schreinwacht-duel-'; // our corner of the public PeerJS server
const STUN_SERVERS = ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478']; // tell a device its own public address

/* gap: milliseconds between two messages. The public relay drops messages above about ten a second. */
const RELAY = { url: 'wss://broker.emqx.io:8084/mqtt', topic: 'schreinwacht/2/', gap: 108 };
const OWN_RELAY = { url: 'wss://schreinwacht-net.kam247.workers.dev', gap: 33 }; // empty url = not used

const ownRelayURL = () => window.SCHREINWACHT_OWN_RELAY ?? OWN_RELAY.url; // the window values are for tests
const publicRelayURL = () => window.SCHREINWACHT_RELAY || RELAY.url;

const FRAME_MS = 16.7;
const newCode = () => String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000);


/* ---------- a timer that keeps its pace ----------
   Browsers slow a covered page down to one timer a second, and then the friend has to wait. Timers in a worker keep going.
   every(job, gap) calls job every gap milliseconds and returns a function that stops it. */

const every = (() => {
  const CHECK_MS = 8;
  const jobs = new Set();
  let ticker = null; // calls runDueJobs every few milliseconds while there are jobs

  function runDueJobs() {
    const now = performance.now();
    for (const job of [...jobs]) {
      if (!jobs.has(job) || now < job.due) continue; // an earlier job may have stopped this one
      job.due = Math.max(job.due + job.gap, now);
      job.run();
    }
  }

  function startTicker() {
    if (ticker) return;
    try {
      const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${CHECK_MS})`]));
      const worker = new Worker(url);
      worker.onmessage = () => { // the first message: the worker has loaded
        URL.revokeObjectURL(url);
        worker.onmessage = runDueJobs;
        runDueJobs();
      };
      worker.onerror = startPlainTicker;
      ticker = { stop: () => worker.terminate() };
    } catch {
      startPlainTicker();
    }
  }

  /* for browsers that refuse the worker */
  function startPlainTicker() {
    ticker?.stop();
    const timer = setInterval(runDueJobs, CHECK_MS);
    ticker = { stop: () => clearInterval(timer) };
  }

  return (run, gap) => {
    const job = { run, gap, due: performance.now() + gap };
    jobs.add(job);
    startTicker();
    return () => {
      jobs.delete(job);
      if (jobs.size || !ticker) return;
      ticker.stop();
      ticker = null;
    };
  };
})();


/* ---------- lines to the two relays ----------
   Both can be used the same way: say(topic, text) sends, hear(text) is called for what arrives,
   ready() when the line is open, also after it had to connect again. */

const KEEP_ALIVE_MS = 25000;
const CLOSE_AFTER_MS = 400; // the last messages still get out

/* Our own relay. The room in the address already says who gets the message, so the topic is not needed. */
class RoomLine {
  constructor(url, hear, ready) {
    this.url = url;
    this.hear = hear;
    this.ready = ready;
    this.up = false;
    this.dead = false;
    this.failedTries = 0;
    this.aliveAt = 0; // when the relay last gave a sign of life
    this.connect();
    this.keepAlive = setInterval(() => this.check(), KEEP_ALIVE_MS);
  }

  /* Asks for a sign of life. The answer, 'pong', moves aliveAt on. */
  check() {
    if (this.up) this.ws.send('ping');
  }

  connect() {
    if (this.dead) return;
    let ws;
    try { ws = this.ws = new WebSocket(this.url); } catch { return; }

    ws.onopen = () => {
      this.up = true;
      this.failedTries = 0;
      this.aliveAt = performance.now();
      this.ready();
    };
    ws.onmessage = event => {
      this.aliveAt = performance.now();
      if (event.data !== 'pong') this.hear(event.data);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.up = false;
      clearTimeout(this.retry);
      if (this.dead) return;
      const pause = Math.min(30000, 1000 * 2 ** this.failedTries++); // 1 s, 2 s, 4 s ... up to 30 s
      this.retry = setTimeout(() => this.connect(), pause);
    };
  }

  say(topic, text) {
    if (this.up) this.ws.send(text);
  }

  end() {
    this.dead = true;
    clearInterval(this.keepAlive);
    clearTimeout(this.retry);
    const ws = this.ws;
    setTimeout(() => ws?.close(), CLOSE_AFTER_MS);
  }
}

/* The public relay: a very small client for MQTT, the protocol it speaks, over a WebSocket.
   A packet is one byte with its kind, then the length of the rest, then the rest. */
const MQTT = {
  // whole first bytes, for sending
  connect: 0x10, publish: 0x30, subscribe: 0x82, ping: 0xc0,
  // the upper half of the first byte, when receiving
  connected: 2, message: 3, subscribed: 9,
};

class Mqtt {
  constructor(url, topic, hear, ready) {
    this.url = url;
    this.topic = topic;
    this.hear = hear;
    this.ready = ready;
    this.up = false;
    this.dead = false;
    this.connect();
    this.keepAlive = setInterval(() => this.sendPacket(MQTT.ping, []), KEEP_ALIVE_MS);
  }

  /* text as MQTT wants it: two bytes for the length, then the text */
  static text(string) {
    const bytes = new TextEncoder().encode(string);
    return [bytes.length >> 8, bytes.length & 255, ...bytes];
  }

  connect() {
    if (this.dead) return;
    let ws;
    try { ws = this.ws = new WebSocket(this.url, 'mqtt'); } catch { return; }
    ws.binaryType = 'arraybuffer';

    ws.onopen = () => {
      const clientId = 's' + crypto.getRandomValues(new Uint32Array(2)).join('x');
      const version = 4, cleanSession = 2, keepAliveSeconds = 60;
      this.sendPacket(MQTT.connect, [...Mqtt.text('MQTT'), version, cleanSession, 0, keepAliveSeconds, ...Mqtt.text(clientId)]);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.up = false;
      clearTimeout(this.retry);
      if (!this.dead) this.retry = setTimeout(() => this.connect(), 1500);
    };

    let unread = new Uint8Array(0); // the start of a packet whose end has not arrived yet
    ws.onmessage = event => {
      const bytes = new Uint8Array(unread.length + event.data.byteLength);
      bytes.set(unread);
      bytes.set(new Uint8Array(event.data), unread.length);
      unread = this.readPackets(bytes);
    };
  }

  /* Handles every complete packet and returns the bytes that are left over. */
  readPackets(bytes) {
    let start = 0;
    for (;;) {
      // The length comes in groups of 7 bits, smallest first. The top bit of a byte says that another one follows
      let length = 0, factor = 1, at = start + 1, byte;
      do {
        if (at >= bytes.length || at > start + 4) return bytes.slice(start);
        byte = bytes[at++];
        length += (byte & 127) * factor;
        factor *= 128;
      } while (byte & 128);

      if (at + length > bytes.length) return bytes.slice(start);
      this.handlePacket(bytes[start], bytes.subarray(at, at + length));
      start = at + length;
    }
  }

  handlePacket(firstByte, body) {
    const kind = firstByte >> 4;
    if (kind === MQTT.connected) {
      const refused = body[1];
      if (refused) this.ws.close();
      else this.sendPacket(MQTT.subscribe, [0, 1, ...Mqtt.text(this.topic), 0]);
    } else if (kind === MQTT.subscribed) {
      this.up = true;
      this.ready();
    } else if (kind === MQTT.message) {
      const topicLength = body[0] << 8 | body[1];
      this.hear(new TextDecoder().decode(body.subarray(2 + topicLength)));
    }
  }

  sendPacket(firstByte, body) {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    const length = [];
    let rest = body.length;
    do {
      const more = rest > 127 ? 128 : 0;
      length.push(rest % 128 | more);
      rest = Math.floor(rest / 128);
    } while (rest);
    this.ws.send(new Uint8Array([firstByte, ...length, ...body]));
  }

  say(topic, text) {
    if (this.up) this.sendPacket(MQTT.publish, [...Mqtt.text(topic), ...new TextEncoder().encode(text)]);
  }

  end() {
    this.dead = true;
    clearInterval(this.keepAlive);
    clearTimeout(this.retry);
    const ws = this.ws;
    setTimeout(() => ws?.close(), CLOSE_AFTER_MS);
  }
}


/* ---------- one friend at the other end of a relay ----------
   Used like a PeerJS connection. Messages are collected and sent together, one parcel per gap. There are three kinds:

     presses     repeat themselves until they are confirmed (rollback.js), so only the newest message is sent
     ping, pong  may get lost
     the rest    is numbered and sent again until the other side has it

   Short names in a parcel, the same on both devices:
     m    presses and pings
     c    numbered messages, each { q: number, m: message }
     a    the last number I have received from you
     bye  I am leaving */

const RESEND_AFTER_MS = 430;

class RelayConn {
  constructor(sendParcel, gap = RELAY.gap) {
    this.sendParcel = sendParcel;
    this.gap = gap;
    this.relay = gap === RELAY.gap ? 'public' : 'own'; // a direct connection has no such field
    this.resendAfter = Math.ceil(RESEND_AFTER_MS / gap); // in parcels

    this.open = false;
    this.gone = false;
    this.handlers = {};        // 'open', 'data' and 'close', set with on()

    this.presses = new Map();  // the newest message of each round
    this.pings = [];
    this.unconfirmed = [];     // numbered messages: { q: number, m: message, sentAt: parcel, 0 for not yet }
    this.nextNumber = 1;
    this.lastReceived = 0;
    this.mustConfirm = false;
    this.parcels = 0;          // how many gaps have passed

    this.stopSending = every(() => this.push(), gap);
  }

  on(name, handler) {
    this.handlers[name] = handler;
    if (name === 'open' && this.open) handler();
  }

  start() {
    if (this.open || this.gone) return;
    this.open = true;
    this.handlers.open?.();
  }

  /* Puts a message in the next parcel. */
  send(message) {
    if (message.t === 'in') this.presses.set(message.p, message);
    else if (message.t === 'ping' || message.t === 'pong') {
      if (this.pings.length < 8) this.pings.push(message);
    } else this.unconfirmed.push({ q: this.nextNumber++, m: message, sentAt: 0 });
  }

  /* Sends the parcel, if there is anything to say. */
  push() {
    if (this.gone) return;
    this.parcels++;
    const parcel = {};

    const unnumbered = [...this.pings, ...this.presses.values()];
    if (unnumbered.length) parcel.m = unnumbered;

    const due = this.unconfirmed.slice(0, 8).filter(x => !x.sentAt || this.parcels - x.sentAt > this.resendAfter);
    if (due.length) parcel.c = due.map(x => ({ q: x.q, m: x.m }));
    for (const x of due) x.sentAt = this.parcels;

    if (this.mustConfirm) parcel.a = this.lastReceived;

    this.pings = [];
    this.presses.clear();
    this.mustConfirm = false;
    if (Object.keys(parcel).length) this.sendParcel(parcel);
  }

  /* A parcel arrived. */
  receive(parcel) {
    if (this.gone) return;
    if (parcel.a > 0) this.unconfirmed = this.unconfirmed.filter(x => x.q > parcel.a);

    if (Array.isArray(parcel.c)) {
      this.mustConfirm = true;
      for (const x of parcel.c) {
        if (x?.q !== this.lastReceived + 1) continue; // had it already, or one before it is still missing
        this.lastReceived = x.q;
        this.handlers.data?.(x.m);
        if (this.gone) return; // the message may have ended the connection
      }
    }
    if (Array.isArray(parcel.m)) {
      for (const message of parcel.m.slice(0, 12)) if (!this.gone) this.handlers.data?.(message);
    }
  }

  /* Ends it without telling the friend. */
  stop() {
    this.gone = true;
    this.open = false;
    this.stopSending();
  }

  /* Ends it and says goodbye, with everything that is still unconfirmed. */
  close() {
    if (this.gone) return;
    for (const x of this.unconfirmed) x.sentAt = 0;
    this.push();
    this.sendParcel({ bye: 1 });
    this.finish();
  }

  finish() {
    this.stop();
    this.handlers.close?.();
  }
}


/* ---------- meeting on a relay ----------
   Both players meet under their code. The guest knocks once a second until the host answers yes. Then both have a RelayConn.
   Every message carries g, the guest's random number, so that several guests under one code are not mixed up.
   Others can read everything on the public relay, so nothing personal may go in here: only button presses and fighters do. */

class Relay {
  /* giveConnection: called with each new RelayConn.  own: our own relay, otherwise the public one */
  constructor(code, isHost, giveConnection, own) {
    this.isHost = isHost;
    this.giveConnection = giveConnection;
    this.gap = own ? OWN_RELAY.gap : RELAY.gap;
    this.myId = String(crypto.getRandomValues(new Uint32Array(1))[0]);
    this.conns = new Map(); // by the guest's number

    const hostTopic = RELAY.topic + code + '/h', guestTopic = RELAY.topic + code + '/g';
    const hear = text => this.hear(text), ready = () => this.knock();
    this.friendTopic = isHost ? guestTopic : hostTopic;
    this.line = own
      ? new RoomLine(`${ownRelayURL()}/room/${code}?side=${isHost ? 'h' : 'g'}`, hear, ready)
      : new Mqtt(publicRelayURL(), isHost ? hostTopic : guestTopic, hear, ready);

    if (!isHost) this.knocking = setInterval(() => this.knock(), 1000);
  }

  say(guestId, content) {
    this.line.say(this.friendTopic, JSON.stringify({ g: guestId, ...content }));
  }

  knock() {
    if (!this.isHost && !this.conns.has(this.myId)) this.say(this.myId, { knock: 1 });
  }

  hear(text) {
    let parcel;
    try { parcel = JSON.parse(text); } catch { return; }
    if (typeof parcel?.g !== 'string' || parcel.g.length > 12) return;
    const guestId = parcel.g;
    if (!this.isHost && guestId !== this.myId) return; // for another guest

    if (this.isHost && parcel.knock) {
      this.say(guestId, { yes: 1 });
      return this.connect(guestId);
    }
    if (!this.isHost && parcel.yes) return this.connect(guestId);

    const conn = this.conns.get(guestId);
    if (!conn || conn.gone) return;
    if (parcel.bye) conn.finish();
    else conn.receive(parcel);
  }

  connect(guestId) {
    if (this.conns.has(guestId) || this.conns.size >= 40) return;
    const conn = new RelayConn(parcel => this.say(guestId, parcel), this.gap);
    this.conns.set(guestId, conn);
    this.giveConnection(conn);
    conn.start();
  }

  end() {
    clearInterval(this.knocking);
    for (const conn of this.conns.values()) conn.stop();
    this.line.end();
  }
}


/* ---------- the link to the friend ----------
   Finds the friend by the code, by whatever way works, and keeps trying when it breaks.
   tell(kind, data) reports what happens:
     'waiting'  the code works, the friend can come
     'open'     connected
     'message'  data is what the friend sent
     'lost'     the connection broke
     'trouble'  not connected yet, data says why. It keeps trying */

const DIRECT_FIRST_MS = 3500;        // the guest gives the direct way this long before asking our own relay,
const PUBLIC_RELAY_AFTER_MS = 5000;  // and our own relay this long before asking the public one
const DIRECT_GIVE_UP_MS = 12000;
const SILENCE_MS = 12000;            // nothing heard for this long: the friend is gone
const SILENCE_AWAY_MS = 90000;       // the same while the friend's page is hidden

class Link {
  constructor(code, host, tell) {
    this.code = code;
    this.host = host;       // true for the player who made the code
    this.tell = tell;
    this.peer = null;       // our PeerJS client
    this.conn = null;       // the connection in use: direct, or a RelayConn
    this.relays = [];
    this.dead = false;      // ended for good
    this.away = false;      // the friend's page is hidden
    this.lastHeard = 0;
    this.rtt = [];          // the last round trips in milliseconds

    this.startPeer();
    this.heartbeat = setInterval(() => this.beat(), 1000);
    this.wake = () => { if (!document.hidden && !this.dead) this.revive(); };
    document.addEventListener('visibilitychange', this.wake);
    addEventListener('online', this.wake);
    this.planRelays();
  }

  /* ----- the direct way, with PeerJS ----- */

  /* Loads PeerJS the first time it is needed. */
  static load() {
    return Link.loading ||= new Promise((loaded, failed) => {
      if (window.Peer) return loaded();
      const script = document.createElement('script');
      script.src = 'peerjs.min.js';
      script.onload = loaded;
      script.onerror = () => { Link.loading = null; failed(); };
      document.head.append(script);
    });
  }

  async startPeer() {
    try { await Link.load(); } catch { return this.tryAgain(); }
    if (this.dead) return;

    const options = window.SCHREINWACHT_BROKER || { config: { iceServers: [{ urls: STUN_SERVERS }] } };
    const peer = this.peer = this.host ? new Peer(PEER_NAME + this.code, options) : new Peer(options);

    peer.on('open', () => {
      if (this.host) this.tell('waiting');
      else this.callHost();
    });
    peer.on('connection', conn => this.offer(conn));
    peer.on('error', error => {
      if (peer !== this.peer || this.conn?.open) return;
      this.tell('trouble', error.type);
      this.tryAgain();
    });
    peer.on('disconnected', () => {
      if (this.dead || peer !== this.peer || peer.destroyed || document.hidden) return;
      setTimeout(() => this.revive(), 1500);
    });
  }

  callHost() {
    if (this.dead || this.conn?.open) return;
    const conn = this.peer.connect(PEER_NAME + this.code, { reliable: false, serialization: 'json' });
    if (conn && this.conn?.relay) return conn.close(); // a relay is already opening
    if (conn) this.use(conn);

    clearTimeout(this.slowTimer);
    this.slowTimer = setTimeout(() => {
      if (conn?.open) return;
      this.tell('trouble', 'slow');
      conn?.close();
      this.tryAgain();
    }, DIRECT_GIVE_UP_MS);
  }

  /* In a moment: the friend is not there yet, the code is still held by our own last visit, or the network is down. */
  tryAgain() {
    clearTimeout(this.retry);
    if (this.dead) return;
    this.retry = setTimeout(() => {
      if (this.dead || this.conn?.open) return;
      const peer = this.peer;
      if (!this.host && peer?.open && !peer.destroyed) return this.callHost();
      this.peer = null;
      peer?.destroy();
      this.startPeer();
    }, 2500);
  }

  /* The page is visible or online again: go back to the PeerJS server if we lost it. */
  revive() {
    const peer = this.peer;
    if (!peer || this.conn?.open) return;
    if (peer.destroyed) this.tryAgain();
    else if (peer.disconnected) peer.reconnect();
  }

  /* ----- the relays ----- */

  /* The host listens on both relays from the start. The guest turns to ours when the direct way has not opened
     after a few seconds, then to the public one. */
  planRelays(wait = DIRECT_FIRST_MS) {
    clearTimeout(this.relayTimer);
    const haveOwn = !!ownRelayURL();

    if (this.host) {
      if (haveOwn) this.joinRelay(true);
      this.joinRelay(false);
    } else if (haveOwn) {
      this.relayTimer = setTimeout(() => {
        this.joinRelay(true);
        this.relayTimer = setTimeout(() => this.joinRelay(false), PUBLIC_RELAY_AFTER_MS);
      }, wait);
    } else {
      this.relayTimer = setTimeout(() => this.joinRelay(false), wait + 2500);
    }
  }

  joinRelay(own) {
    if (this.dead || this.conn?.open) return;
    this.relays.push(new Relay(this.code, this.host, conn => this.offer(conn), own));
  }

  leaveRelays() {
    clearTimeout(this.relayTimer);
    for (const relay of this.relays) relay.end();
    this.relays = [];
  }

  /* ----- the connection in use ----- */

  /* Someone connects under our code. If we are already playing, they are told so. */
  offer(conn) {
    if (!this.conn?.open) return this.use(conn);
    conn.on('open', () => {
      conn.send({ t: 'full' });
      setTimeout(() => conn.close(), 1500);
    });
  }

  use(conn) {
    if (this.conn && this.conn !== conn) {
      const old = this.conn;
      this.conn = null;
      old.close();
    }
    this.conn = conn;

    conn.on('open', () => {
      if (this.conn !== conn) return;
      clearTimeout(this.slowTimer);
      clearTimeout(this.relayTimer);
      this.lastHeard = performance.now();
      this.rtt = [];
      this.away = false;
      this.tell('open');
      for (let i = 0; i < 6; i++) setTimeout(() => this.ping(), i * 80); // a few quick measurements for inputDelay()
    });
    conn.on('data', message => { if (this.conn === conn) this.receive(message); });
    conn.on('close', () => { if (this.conn === conn) this.drop(); });
    conn.on('error', () => { if (this.conn === conn && conn.open) this.drop(); });
  }

  receive(message) {
    if (!message || typeof message !== 'object') return;
    this.lastHeard = performance.now();
    if (message.t === 'ping') return this.send({ t: 'pong', x: message.x });
    if (message.t === 'pong') {
      this.rtt.push(performance.now() - message.x);
      if (this.rtt.length > 12) this.rtt.shift();
      return;
    }
    if (message.t === 'away') this.away = !!message.on;
    this.tell('message', message);
  }

  send(message) {
    if (!this.conn?.open) return;
    try { this.conn.send(message); } catch { }
  }

  ping() {
    this.send({ t: 'ping', x: performance.now() });
  }

  /* Once a second: measure the trip, and notice when the friend has gone silent. */
  beat() {
    if (!this.conn?.open) return;
    this.ping();
    const silence = performance.now() - this.lastHeard;
    if (!document.hidden && silence > (this.away ? SILENCE_AWAY_MS : SILENCE_MS)) this.drop();
  }

  /* The connection is gone. The guest starts looking for the host again. */
  drop() {
    const conn = this.conn;
    this.conn = null;
    conn?.close();
    if (this.dead) return;
    if (!this.host) {
      this.leaveRelays();
      this.planRelays(1500);
    }
    this.tell('lost');
  }

  /* How many frames my own presses should wait, from the slower of the recent trips.
     Rollback hides about seven frames of travel well, so only a longer trip adds more than the usual two. */
  inputDelay() {
    const sorted = [...this.rtt].sort((a, b) => a - b);
    const roundTrip = sorted.length ? sorted[Math.floor(sorted.length * .75)] : 120;
    const spare = { public: 4, own: 3 }[this.conn?.relay] ?? 2; // frames for uneven trips and the wait for the next parcel
    const travel = Math.ceil(roundTrip / 2 / FRAME_MS) + spare;
    return Math.max(2, Math.min(6, travel - 7));
  }

  /* Leaves for good. */
  end() {
    this.dead = true;
    clearInterval(this.heartbeat);
    for (const timer of [this.relayTimer, this.retry, this.slowTimer]) clearTimeout(timer);
    document.removeEventListener('visibilitychange', this.wake);
    removeEventListener('online', this.wake);

    this.send({ t: 'bye' });
    const peer = this.peer;
    setTimeout(() => { // the goodbye still gets out
      peer?.destroy();
      this.leaveRelays();
    }, CLOSE_AFTER_MS);
  }
}

if (typeof module !== 'undefined') module.exports = { RelayConn };
