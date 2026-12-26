/* The rules of a room: who is in it, whose turn it is, and the record of the running fight for those who watch.
   It runs in the browser of the room's owner. It knows nothing of the page or the network: messages come in through
   hear(), and go out through the function it was given. room.js is the other half, on every member's device.

   Everyone is in line unless they are AFK. Members press "ready"; the first two in line fight. The winner stays, the
   loser goes to the end of the line.

   The record (log) of a fight is a list of runs [presses, frames]: both fighters' presses as one number, and for how many
   frames they stayed the same. [-1, round] starts a round. The rules of the game contain no chance, so whoever plays
   the record from its beginning sees exactly the same fight. */

const ROOM_VERSION = 1;       // raise it when the messages below change
const ROOM_SIZE = 5;          // the relay lets 6 connections share a code. One stays free for somebody who reconnects
const NAME_LENGTH = 12;
const RUNS_PER_MESSAGE = 450; // the relay takes at most 8,000 characters
const MOST_RUNS = 60000;
const SECONDS = 1000;
const ROOM_TIMES = {
  beat: 4 * SECONDS,          // the state is repeated this often, and members say hello this often
  gone: 60 * SECONDS,         // a silent member is taken off the list. A phone is silent while another app is open
  goneInFight: 120 * SECONDS,
  connect: 45 * SECONDS,      // for two fighters to find each other
  broken: 3 * SECONDS,        // one fighter lost the other: does the other one still have a result?
  skipElsewhere: 30 * SECONDS, // see READY_WAITS, while you still read a result, choose a fighter or have another app open
};

// The opponent is ready and others are waiting: after so many seconds on the room's page you are set to AFK. The owner chooses
const READY_WAITS = [5, 10, 20, 30];

/* Each new owner counts one higher. If two devices ever think they own the room, everyone follows the higher one. */
const ownerBeats = (x, y) => x.term > y.term || x.term === y.term && x.owner < y.owner;

const cleanName = text => String(text ?? '').replace(/[^\p{L}\p{N} ._'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, NAME_LENGTH);
const wholeNumber = (value, from, to) => Number.isInteger(value) && value >= from && value <= to;

class RoomHub {
  /* send(message) goes to everyone in the room, or to one member if it has a `to`.
     before: the last known state, when this member takes over from another owner.
     ownerLeft: that owner said goodbye. Otherwise they only fell silent, and stay in the room like any silent member. */
  constructor({ owner, version, send, newMatchCode, now, before = null, ownerLeft = false }) {
    Object.assign(this, { owner, version, send, newMatchCode, now });
    this.term = (before?.term || 0) + 1;
    this.wait = before?.wait || READY_WAITS[0];
    this.members = (before?.members || []).filter(m => !ownerLeft || m.id !== before.owner).map(m => ({ ...m, seen: now }));
    this.line = (before?.line || []).filter(id => this.member(id));
    this.match = before?.match ? { ...before.match, since: now, brokenAt: 0 } : null;
    this.count = before?.count || 0;  // fights so far, the number of the newest
    this.last = before?.last || null; // the newest result
    this.log = [];                    // after a takeover the fighter sends it again, see `length` in state()
    this.oldWins = {};                // of members who left, in case they come back
    this.slow = null;                 // who keeps the others waiting: id, since, and hereSince on the room's page
    this.changed = true;
    this.sentAt = -Infinity;
    if (this.match && !(this.member(this.match.a) && this.member(this.match.b))) this.fighterGone(before.owner);
  }

  member(id) { return this.members.find(m => m.id === id); }
  fights(id) { return !!this.match && (this.match.a === id || this.match.b === id); }

  state() {
    const { a, b, n, names, code, begun } = this.match || {}, { id, hereSince } = this.slow || {};
    return {
      t: 'room', r: ROOM_VERSION, owner: this.owner, term: this.term, wait: this.wait, count: this.count, last: this.last, line: this.line,
      slow: hereSince == null ? null : { id, left: Math.max(0, hereSince + this.wait * SECONDS - this.now) },
      members: this.members.map(({ id, name, el, ready, wins }) => ({ id, name, el, ready, wins })),
      match: this.match && { a, b, n, names, code, begun, length: this.log.length },
    };
  }

  /* ----- messages from members ----- */

  hear(id, message) {
    if (typeof id !== 'string' || !/^[a-z0-9]{6,16}$/.test(id)) return;
    if (message.t === 'hello') return this.hello(id, message);
    const member = this.member(id);
    if (!member) return; // they say hello again within a few seconds
    member.seen = this.now;
    const aboutThisFight = this.match && message.n === this.match.n && this.fights(id);

    switch (message.t) {
      case 'bye': return this.remove(id);
      case 'wait': if (id === this.owner && READY_WAITS.includes(message.seconds)) { this.wait = message.seconds; this.changed = true; } return;
      case 'line': return this.setLine(member, !!message.on);
      case 'ready': member.ready = !!message.on && this.line.includes(id); this.changed = true; return;
      case 'log': if (this.match && message.n === this.match.n) this.sendLog(id, message.from); return;
      case 'begin': if (aboutThisFight && id === this.match.a && !this.match.begun) this.begin(message); return;
      case 'feed': if (aboutThisFight && id === this.match.a) this.feed(message); return;
      case 'result': if (aboutThisFight && wholeNumber(message.winner, 0, 2)) this.finish(message.winner, message.score); return;
      case 'broken': if (aboutThisFight) this.match.brokenAt ||= this.now; return;
    }
  }

  hello(id, message) {
    let member = this.member(id);
    if (!member) {
      const why = message.r !== ROOM_VERSION || message.v !== this.version ? 'version' : this.members.length >= ROOM_SIZE ? 'full' : null;
      if (why) return this.send({ to: id, t: 'no', why });
      member = { id, name: '', el: 'fire', ready: false, wins: this.oldWins[id] || 0 };
      this.members.push(member);
      this.line.push(id);
      this.changed = true;
    }
    member.seen = this.now;
    member.here = !!message.here;
    const name = cleanName(message.name) || 'Guest', el = ELEMENTS.includes(message.el) ? message.el : member.el;
    if (name !== member.name || el !== member.el) this.changed = true;
    member.name = name;
    member.el = el;
  }

  /* Out of line is what the players see as AFK. */
  setLine(member, on) {
    const at = this.line.indexOf(member.id);
    if (on && at < 0) this.line.push(member.id);
    if (!on && at >= 0) this.line.splice(at, 1);
    if (!on) member.ready = false;
    this.changed = true;
  }

  remove(id) {
    const member = this.member(id);
    if (!member) return;
    this.oldWins[id] = member.wins;
    if (this.fights(id)) this.fighterGone(id);
    this.members = this.members.filter(m => m.id !== id);
    this.line = this.line.filter(x => x !== id);
    this.changed = true;
  }

  /* ----- a fight ----- */

  startIfReady() {
    const [a, b] = this.line.map(id => this.member(id));
    if (this.match || !b) { this.slow = null; return; }
    if (a.ready && b.ready) {
      this.count++;
      this.match = { n: this.count, a: a.id, b: b.id, names: [a.name, b.name], code: this.newMatchCode(), begun: null, since: this.now, brokenAt: 0 };
      this.log = [];
      this.slow = null;
      this.changed = true;
      return;
    }
    // One is ready and the other is not. If somebody else would like to play, the turn passes on after a while
    const late = this.line.length < 3 ? null : a.ready ? b : b.ready ? a : null;
    if (late?.id !== this.slow?.id) {
      this.slow = late && { id: late.id, since: this.now, hereSince: null };
      this.changed = true;
    }
    if (!late) return;
    const { slow } = this;
    if (late.here !== (slow.hereSince !== null)) {
      slow.hereSince = late.here ? this.now : null;
      this.changed = true;
    }
    if (late.here ? this.now - slow.hereSince > this.wait * SECONDS : this.now - slow.since > ROOM_TIMES.skipElsewhere) {
      this.setLine(late, false); // probably away. The AFK button brings them back
      this.slow = null;
    }
  }

  /* Both fighters are connected. The first one tells what the watchers need to set up the same fight. */
  begin({ els, arena }) {
    if (!Array.isArray(els) || els.length !== 2 || !els.every(el => ELEMENTS.includes(el)) || !wholeNumber(arena, 0, 2)) return;
    this.match.begun = { els: [...els], arena };
    this.changed = true;
  }

  /* More of the record. `from` is the place of the first run in it, so nothing is added twice or left out. */
  feed({ from, runs }) {
    if (!this.match.begun || !Array.isArray(runs) || !Number.isInteger(from) || from < 0) return;
    if (from > this.log.length) { this.changed = true; return; } // something is missing: `length` in the state asks for it
    const fresh = runs.slice(this.log.length - from);
    const valid = fresh.every(run => Array.isArray(run) && run.length === 2 && wholeNumber(run[0], -1, 39999) && wholeNumber(run[1], 0, 600));
    if (!fresh.length || !valid || this.log.length + fresh.length > MOST_RUNS) return;
    const at = this.log.length;
    this.log.push(...fresh);
    this.send({ t: 'feed', n: this.match.n, from: at, runs: fresh });
  }

  /* Somebody came later, or missed something. */
  sendLog(id, from) {
    if (!wholeNumber(from, 0, this.log.length)) return;
    for (let at = from; at < this.log.length; at += RUNS_PER_MESSAGE) {
      this.send({ to: id, t: 'feed', n: this.match.n, from: at, runs: this.log.slice(at, at + RUNS_PER_MESSAGE) });
    }
  }

  /* winner: 0 for a, 1 for b, 2 for a draw, null when the fight broke off. */
  finish(winner, score) {
    const { a, b, n, names } = this.match, pair = [a, b].map(id => this.member(id));
    const validScore = Array.isArray(score) && score.length === 2 && score.every(x => wholeNumber(x, 0, 9));
    this.last = { n, names, winner, score: validScore ? [...score] : null };
    for (const m of pair) if (m) m.ready = false;
    if (winner === 0 || winner === 1) {
      if (pair[winner]) pair[winner].wins++;
      const [stays, leaves] = winner ? [b, a] : [a, b];
      const others = this.line.filter(id => id !== a && id !== b), still = [stays, leaves].filter(id => this.line.includes(id));
      this.line = [...still.filter(id => id === stays), ...others, ...still.filter(id => id === leaves)];
    }
    this.match = null;
    this.changed = true;
  }

  /* A fighter left the room. The other one wins, if the fight had begun. */
  fighterGone(id) { this.finish(this.match.begun ? (this.match.a === id ? 1 : 0) : null, null); }

  /* ----- time passes. Called several times a second ----- */

  tick(now) {
    this.now = now;
    const owner = this.member(this.owner);
    if (owner) owner.seen = now;
    for (const m of [...this.members]) if (now - m.seen > (this.fights(m.id) ? ROOM_TIMES.goneInFight : ROOM_TIMES.gone)) this.remove(m.id);

    if (this.match?.brokenAt && now - this.match.brokenAt > ROOM_TIMES.broken) this.finish(null, null);
    if (this.match && !this.match.begun && now - this.match.since > ROOM_TIMES.connect) this.finish(null, null);
    this.startIfReady();

    if (!this.changed && now - this.sentAt < ROOM_TIMES.beat) return;
    this.changed = false;
    this.sentAt = now;
    this.send(this.state());
  }
}

if (typeof module !== 'undefined') module.exports = { RoomHub, ownerBeats, cleanName, ROOM_SIZE, ROOM_VERSION };
