/* The rules of a room: who is in it, whose turn it is, and the records of the running fights for those who watch.
   It runs on our relay (relay/src/hall.js, which has a copy of this file: change both). It knows nothing of the network:
   messages come in through hear(), and go out through the function it was given. room.js is the other half, on every
   member's device. The pages load this file too, for the sizes, the waits and roomPairs().

   Everyone is in line unless they are AFK. Up to two fights run at the same time. The line decides who meets whom: the
   first two who are free are a pair, the next two as well if there is place for a second fight. A pair starts when both
   have pressed "ready"; until then it may still change. The winner goes to the front of the line, the loser to the end.
   Winners stay in the order they won, so when both fights are over the two winners meet each other.

   Training together is a match too, with `train` set, but it stands beside all that: it starts when two people have asked
   each other, in line or not, takes no place away from the fights, and changes neither the line nor the wins. It goes on
   until one of them leaves it.

   The record (log) of a fight is a list of runs [presses, frames]: both fighters' presses as one number, and for how many
   frames they stayed the same. [-1, round] starts a round. The rules of the game contain no chance, so whoever plays
   the record from its beginning sees exactly the same fight. */

const ROOM_VERSION = 4;       // raise it when the messages below or practiceStep (sim.js) change
const ROOM_VERSIONS = [3, 4];  // what the relay understands. A room speaks the version of whoever opened it, so an update of the relay closes no room
const ROOM_SIZE = 8;          // people, see also MAX_CONNECTIONS in hall.js
const FIGHTS = 2;             // at the same time
const NAME_LENGTH = 12;
const RUNS_PER_MESSAGE = 450; // the relay takes at most 8,000 characters
const MOST_RUNS = 60000;
const SECONDS = 1000;
const ROOM_TIMES = {
  gone: 60 * SECONDS,         // a member without a connection is taken off the list. A phone has none while another app is open
  ownerAway: 300 * SECONDS,   // then somebody else gets the settings. Long enough to send the link to friends
  goneInFight: 120 * SECONDS,
  connect: 45 * SECONDS,      // for two fighters to find each other
  broken: 3 * SECONDS,        // one fighter lost the other: does the other one still have a result?
  skipElsewhere: 30 * SECONDS, // see READY_WAITS, while you still read a result, choose a fighter or have another app open
};

// The opponent is ready and others are waiting: after so many seconds on the room's page you are set to AFK. The owner chooses
const READY_WAITS = [5, 10, 20, 30];

const cleanName = text => String(text ?? '').replace(/[^\p{L}\p{N} ._'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, NAME_LENGTH);
const wholeNumber = (value, from, to) => Number.isInteger(value) && value >= from && value <= to;

/* Who meets whom next, as [id, id]. Every device works this out for itself from the state. */
function roomPairs({ line, matches }) {
  const free = line.filter(id => !matches.some(match => match.a === id || match.b === id)), pairs = [];
  const fights = matches.filter(match => !match.train).length;
  for (let i = 0; i + 1 < free.length && fights + pairs.length < FIGHTS; i += 2) pairs.push([free[i], free[i + 1]]);
  return pairs;
}

class RoomHub {
  /* send(message) goes to everyone in the room, or to one member if it has a `to`.
     before: the last known state, after a restart. The owner is whoever came first. They choose the settings, nothing else. */
  constructor({ version, r = ROOM_VERSION, send, newMatchCode, now, before = null, arena = 0 }) {
    Object.assign(this, { version, send, r, newMatchCode, now });
    this.owner = before?.owner || null;
    this.ownerAway = before?.ownerAway || 0; // since when
    this.wait = before?.wait || READY_WAITS[0];
    this.arena = before?.arena ?? arena;
    this.members = (before?.members || []).map(m => ({ name: '', ...m, seen: now }));
    this.line = (before?.line || []).filter(id => this.member(id));
    this.matches = (before?.matches || []).map(match => ({ ...match, since: now, brokenAt: 0, log: [] })); // the fighters send the record again, see `length` in state()
    this.count = before?.count || 0;  // fights so far, the number of the newest
    this.last = before?.last || null; // the newest result
    this.oldWins = before?.oldWins || {}; // of members who left, in case they come back
    this.slow = {};                   // who keeps the others waiting, by id: since, and hereSince on the room's page
    this.changed = true;
  }

  member(id) { return this.members.find(m => m.id === id); }
  matchOf(id) { return this.matches.find(match => match.a === id || match.b === id); }

  state() {
    const counting = Object.entries(this.slow).filter(([, { hereSince }]) => hereSince !== null);
    return {
      t: 'room', r: this.r, owner: this.owner, wait: this.wait, arena: this.arena, count: this.count, last: this.last, line: this.line,
      slow: counting.map(([id, { hereSince }]) => ({ id, left: Math.max(0, hereSince + this.wait * SECONDS - this.now) })),
      members: this.members.map(({ id, name, el, ready, wins, champion, asks }) => ({ id, name, el, ready, wins, champion, asks: asks || null })),
      matches: this.matches.map(({ a, b, n, train, code, begun, log }) => ({ a, b, n, train, names: this.names(a, b), code, begun, length: log.length })),
    };
  }

  names(...ids) { return ids.map(id => this.member(id)?.name || 'Guest'); }

  /* Is something going on that needs tick() soon, even if nobody says anything? */
  busy() { return this.matches.length > 0 || Object.keys(this.slow).length > 0; }

  /* ----- messages from members ----- */

  hear(id, message) {
    if (typeof id !== 'string' || !/^[a-z0-9]{6,16}$/.test(id)) return;
    if (message.t === 'hello') return this.hello(id, message);
    const member = this.member(id);
    if (!member) return;
    member.seen = this.now;
    const match = this.matches.find(match => match.n === message.n), isA = match?.a === id, fights = isA || match?.b === id;

    switch (message.t) {
      case 'bye': return this.remove(id, !!message.left);
      case 'wait': if (id === this.owner && READY_WAITS.includes(message.seconds)) { this.wait = message.seconds; this.changed = true; } return;
      case 'arena': if (id === this.owner && wholeNumber(message.arena, 0, 2)) { this.arena = message.arena; this.changed = true; } return;
      case 'line': return this.setLine(member, !!message.on);
      case 'ready': member.ready = !!message.on && this.line.includes(id); this.changed = true; return;
      case 'train': member.asks = message.with !== id && this.member(message.with) ? message.with : null; this.changed = true; return;
      case 'log': if (match) this.sendLog(match, id, message.from); return;
      case 'begin': if (isA && !match.begun) this.begin(match, message); return;
      case 'feed': if (isA) this.feed(match, message); return;
      case 'result': if (fights && wholeNumber(message.winner, 0, 2)) this.finish(match, message.winner, message.score); return;
      case 'broken': if (fights) match.brokenAt ||= this.now; return;
    }
  }

  hello(id, message) {
    let member = this.member(id);
    if (!member) {
      const same = message.r === this.r && message.v === this.version;
      const old = same ? this.lostNamesake(message.name) : null;
      const why = !same ? 'version' : this.members.length >= ROOM_SIZE && !old ? 'full' : null;
      if (why) return this.send({ to: id, t: 'no', why });
      member = { id, name: '', el: 'fire', ready: false, wins: this.oldWins[id] || 0, champion: false };
      if (old) this.comeBack(old, member);
      else {
        this.members.push(member);
        this.line.push(id);
      }
      this.owner ||= id;
      this.changed = true;
    }
    member.seen = this.now;
    member.here = !!message.here;
    const name = cleanName(message.name) || 'Guest', el = ELEMENTS.includes(message.el) ? message.el : member.el;
    if (name !== member.name || el !== member.el) this.changed = true;
    member.name = name;
    member.el = el;
  }

  /* A browser that crashed or was closed knows nothing of the room when the link is opened again, and says a new id. The old
     one has no connection any more (`offline`, see hall.js), so somebody of the same name is taken to be the same person. */
  lostNamesake(name) { return this.members.find(m => m.offline && m.name === (cleanName(name) || 'Guest') && m.name !== 'Guest'); }

  comeBack(old, member) {
    const match = this.matchOf(old.id);
    if (match) this.fighterGone(match, old.id);
    member.wins = old.wins;
    member.champion = old.champion;
    this.members[this.members.indexOf(old)] = member;
    const at = this.line.indexOf(old.id);
    if (at >= 0) this.line[at] = member.id; else this.line.push(member.id);
    if (this.owner === old.id) this.owner = member.id;
  }

  /* Out of line is what the players see as AFK. */
  setLine(member, on) {
    const at = this.line.indexOf(member.id);
    if (on && at < 0) this.line.push(member.id);
    if (!on && at >= 0) this.line.splice(at, 1);
    if (!on) member.ready = member.champion = false;
    this.changed = true;
  }

  /* left: on purpose, so not only for a moment. */
  remove(id, left = false) {
    const member = this.member(id);
    if (!member) return;
    this.oldWins[id] = member.wins;
    const match = this.matchOf(id);
    if (match) this.fighterGone(match, id);
    this.members = this.members.filter(m => m.id !== id);
    if (left && id === this.owner && this.members.length) this.owner = this.members[0].id;
    this.line = this.line.filter(x => x !== id);
    this.changed = true;
  }

  /* ----- a fight ----- */

  startWhoIsReady() {
    // One at a time, because every start leaves other people for the next pair
    for (let pair; pair = roomPairs(this).find(ids => ids.every(id => this.member(id).ready));) {
      const [a, b] = pair.map(id => this.member(id));
      a.champion = b.champion = false;
      this.startMatch(a, b, false);
    }
  }

  startMatch(a, b, train) {
    this.count++;
    this.matches.push({ n: this.count, a: a.id, b: b.id, train, code: this.newMatchCode(), begun: null, since: this.now, brokenAt: 0, log: [] });
    a.asks = b.asks = null;
    this.changed = true;
  }

  /* Two people who have asked each other. A question to somebody who left or is busy now, or from somebody busy, is dropped. */
  startTraining() {
    if (this.r < 4) return;
    for (const m of this.members) {
      if (!m.asks) continue;
      const other = this.member(m.asks);
      if (!other || this.matchOf(m.id) || this.matchOf(other.id)) { m.asks = null; this.changed = true; }
      else if (other.asks === m.id) {
        m.ready = other.ready = false;
        this.startMatch(m, other, true);
      }
    }
  }

  /* One of a pair is ready and the other is not. If somebody else would like to play, the turn passes on after a while. */
  passOverTheSlow() {
    const pairs = roomPairs(this), before = this.slow;
    this.slow = {};
    for (const pair of pairs) {
      const [a, b] = pair.map(id => this.member(id));
      if (a.ready === b.ready) continue;
      const late = a.ready ? b : a, paired = id => pairs.some(ids => ids.includes(id));
      const wanted = this.line.some(id => !pair.includes(id) && !this.matchOf(id) && (!paired(id) || this.member(id).ready));
      if (!wanted) continue;
      const slow = before[late.id] || { since: this.now, hereSince: null };
      if (late.here !== (slow.hereSince !== null)) slow.hereSince = late.here ? this.now : null;
      if (late.here ? this.now - slow.hereSince > this.wait * SECONDS : this.now - slow.since > ROOM_TIMES.skipElsewhere) {
        this.setLine(late, false); // probably away. The AFK button brings them back
      } else this.slow[late.id] = slow;
    }
    const counting = slow => Object.entries(slow).map(([id, { hereSince }]) => id + hereSince).join();
    const shown = counting(this.slow);
    if (shown !== this.slowShown) this.changed = true;
    this.slowShown = shown;
  }

  /* Both fighters are connected. The first one tells what the watchers need to set up the same fight. */
  begin(match, { els, arena }) {
    if (!Array.isArray(els) || els.length !== 2 || !els.every(el => ELEMENTS.includes(el)) || !wholeNumber(arena, 0, 2)) return;
    match.begun = { els: [...els], arena };
    this.changed = true;
  }

  /* More of the record. `from` is the place of the first run in it, so nothing is added twice or left out. */
  feed(match, { from, runs }) {
    const { log } = match;
    if (!match.begun || !Array.isArray(runs) || !Number.isInteger(from) || from < 0) return;
    if (from > log.length) { this.changed = true; return; } // something is missing: `length` in the state asks for it
    const fresh = runs.slice(log.length - from);
    const valid = fresh.every(run => Array.isArray(run) && run.length === 2 && wholeNumber(run[0], -1, 39999) && wholeNumber(run[1], 0, 600));
    if (!fresh.length || !valid || log.length + fresh.length > MOST_RUNS) return;
    const at = log.length;
    log.push(...fresh);
    this.send({ t: 'feed', n: match.n, from: at, runs: fresh });
  }

  /* Somebody came later, or missed something. */
  sendLog({ n, log }, id, from) {
    if (!wholeNumber(from, 0, log.length)) return;
    for (let at = from; at < log.length; at += RUNS_PER_MESSAGE) {
      this.send({ to: id, t: 'feed', n, from: at, runs: log.slice(at, at + RUNS_PER_MESSAGE) });
    }
  }

  /* winner: 0 for a, 1 for b, 2 for a draw, null when the fight broke off. */
  finish(match, winner, score) {
    const { a, b, n } = match, names = this.names(a, b), pair = [a, b].map(id => this.member(id));
    const validScore = Array.isArray(score) && score.length === 2 && score.every(x => wholeNumber(x, 0, 9));
    this.changed = true;
    this.matches = this.matches.filter(other => other !== match);
    if (match.train) return; // nobody won, and everybody keeps their place
    this.last = { n, names, winner, score: validScore ? [...score] : null };
    for (const m of pair) if (m) m.ready = false;
    if (winner === 0 || winner === 1) {
      const [stays, leaves] = winner ? [b, a] : [a, b], champion = this.member(stays);
      if (champion) {
        champion.wins++;
        champion.champion = this.line.includes(stays);
      }
      const others = this.line.filter(id => id !== a && id !== b), waits = id => this.member(id).champion, still = id => this.line.includes(id) ? [id] : [];
      this.line = [...others.filter(waits), ...still(stays), ...others.filter(id => !waits(id)), ...still(leaves)];
    }
  }

  /* A fighter left the room. The other one wins, if the fight had begun. */
  fighterGone(match, id) { this.finish(match, match.begun ? (match.a === id ? 1 : 0) : null, null); }

  /* ----- time passes. Called after every message, and several times a second while busy() ----- */

  tick(now) {
    this.now = now;
    for (const m of [...this.members]) if (now - m.seen > (this.matchOf(m.id) ? ROOM_TIMES.goneInFight : ROOM_TIMES.gone)) this.remove(m.id);

    for (const match of [...this.matches]) {
      const broken = match.brokenAt && now - match.brokenAt > ROOM_TIMES.broken, stuck = !match.begun && now - match.since > ROOM_TIMES.connect;
      if (broken || stuck) this.finish(match, null, null);
    }
    this.ownerAway = this.member(this.owner) ? 0 : this.ownerAway || now;
    if (this.members.length && this.ownerAway && now - this.ownerAway > ROOM_TIMES.ownerAway) {
      this.owner = this.members[0].id;
      this.ownerAway = 0;
      this.changed = true;
    }
    this.passOverTheSlow();
    this.startWhoIsReady();
    this.startTraining();

    if (!this.changed) return;
    this.changed = false;
    this.send(this.state());
  }
}

if (typeof module !== 'undefined') module.exports = { RoomHub, roomPairs, cleanName, ROOM_SIZE, ROOM_VERSION, ROOM_VERSIONS };
