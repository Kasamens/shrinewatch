/* A room as its members meet it: opening and joining, the page with everyone in it, fighting in turns, and watching.
   Who may fight when is decided in room-hub.js, which runs on our own relay (relay/src/hall.js), so no member's device can
   hold the room up. The owner is a member like any other, who may also change the room's settings.

   A fight inside the room gets a code of its own and runs exactly like any other online match (online-match.js). Its first
   fighter also sends the certain presses of both to the relay, which passes them on. Watchers play the fight from those, a
   moment later. */

const isRoomCode = code => code[0] === '0'; // match codes never start with 0, so one field takes both
const newRoomCode = () => '0' + newCode().slice(1);
const RUN_FRAMES = 12;         // the fighter sends the record in pieces of a fifth of a second
const WATCH = { start: 18, hurry: 60, jump: 240, rest: 24 }; // frames in hand: to begin with, to play at double speed, to skip ahead, and after skipping
const ASK_EVERY = 5000;        // the relay answers a ping without waking the room up
const LINE_QUIET = 6000;       // no answer for so long: tell the player
const LINE_DEAD = 12000;       // and make a new connection. A phone may keep a dead one that looks alive

/* `room` and `watching` are declared in state.js.
   room:      code, me (my id), key (proves that I am me, only the relay gets it), open (see hall.js: 1 for a new room, 2 to open mine
              again, 0 to join), empty (I was here before, and the room is gone), line (the connection to the relay), state (the newest
              from the relay), askedAt, renewedAt, aliveAt (the relay's last sign of life), note, fight (number of the fight I am in or was in last), feed (the record I send), log (the record I receive),
              skipped (a fight I chose not to watch), chosen (one I chose to watch)
   watching:  n, els, arena, names, fight (the rules and the short presses), at (next run), presses and left (the run being played),
              frames (how many are in hand), waiting, idle */


/* ---------- my name ---------- */

let myName = '';
try { myName = cleanName(localStorage.esName); } catch { }

function askName() {
  $('nickText').value = myName;
  $(state).hidden = true; // the room's page or its settings, and back to the same one
  $('nick').hidden = false;
  $('nickText').focus({ preventScroll: true });
}

function setName() {
  const name = cleanName($('nickText').value);
  if (!name) return $('nickText').focus();
  myName = name;
  try { localStorage.esName = name; } catch { }
  roomHello();
  show(state);
  roomChanged();
}


/* ---------- opening, joining and leaving ---------- */

let lastRoom = null; // { code, me, key } of the room I was in last, for the way back

const randomName = length => [...crypto.getRandomValues(new Uint8Array(length))].map(b => (b % 36).toString(36)).join('');

function roomOpen(code, open = 0) {
  const before = lastRoom?.code === code ? lastRoom : null; // coming back: the relay still knows me
  roomLeave();
  netLeave();
  ladder = T = null;
  const me = before?.me || randomName(10), key = before?.key || randomName(24);
  lastRoom = { code, me, key };
  room = { code, me, key, open, back: !!before, empty: false, line: null, state: null, askedAt: 0, renewedAt: 0, aliveAt: performance.now(), note: open ? 'Creating the room...' : 'Looking for the room...', fight: 0, feed: null, log: null, skipped: 0, chosen: 0 };
  room.stop = every(roomTick, 250); // keeps its pace on a covered page
  roomConnect();
  $('roomCode').textContent = code.slice(0, 3) + ' ' + code.slice(3);
  $('roomSend').innerHTML = sendButtons(code);
  show('room');
  if (!myName) askName();
}

function roomConnect() {
  const mine = room, old = room.line;
  room.line = null;
  old?.end();
  room.renewedAt = performance.now();
  const line = room.line = new RoomLine(`${ownRelayURL()}/hall/${room.code}`, text => {
    if (room !== mine || mine.line !== line) return;
    let message;
    try { message = JSON.parse(text); } catch { return; }
    if (message && typeof message === 'object') roomHear(message);
  }, () => { if (room === mine) roomHello(); });
}

/* To the relay. */
function roomSay(message) {
  room.line?.say('', JSON.stringify(message));
}

function roomHello() {
  room.helloAt = performance.now();
  room.saidHere = onRoomPage();
  if (myName) roomSay({ t: 'hello', id: room.me, key: room.key, open: room.open, r: ROOM_VERSION, v: gameVersion(), name: myName, el: pick.a, arena: pick.arena, here: room.saidHere });
}

/* aside: the page is only put away for now, so an owner stays the owner for a while. */
function roomLeave(aside = false) {
  if (!room) return;
  const { line, stop } = room;
  roomSay({ t: 'bye', left: !aside });
  room = watching = null;
  roomNextUp();
  stop();
  line?.end();
}

/* Out of the room, back to the page where friends meet. */
function roomQuit(note = '') {
  const fighting = net || state !== 'room';
  if (net) { statsEnd('quit'); netLeave(); }
  roomLeave();
  joinCode = '';
  show('online');
  netShow('choose', note);
  $('returnRoom').hidden = !lastRoom;
  if (fighting) startRound(); // the fight behind the menus
}

/* The room I left, under the same code. */
function roomReturn() {
  if (net) { statsEnd('quit'); netLeave(); }
  if (lastRoom) roomOpen(lastRoom.code);
}

function roomTick() {
  if (!room) return;
  const now = performance.now(), { line } = room;
  if (room.saidHere !== onRoomPage()) roomHello();
  if (room.slow?.length) roomPage(); // the countdown
  if (now - room.askedAt > ASK_EVERY) { room.askedAt = now; line?.check(); }

  room.aliveAt = Math.max(room.aliveAt, line?.aliveAt || 0);
  const silence = now - room.aliveAt;
  if (silence > LINE_DEAD && now - room.renewedAt > LINE_DEAD) roomConnect();
  if (silence > LINE_QUIET && state === 'room') {
    room.note = 'No connection to the room. Trying again...';
    roomPage();
  } else if (room.note && room.state && line?.up && silence < LINE_QUIET) { room.note = ''; roomPage(); }
}


/* ---------- news from the relay ---------- */

const REFUSED = { version: 'This room uses another version of the game. Everyone reload the page, then try again.', none: 'That room was not found. Check the code, or ask for a new link.', full: `This room is full. It holds ${ROOM_SIZE} people.` };

const validMatch = m => m && wholeNumber(m.n, 1, 1e9) && /^\d{6}$/.test(m.code)
  && (!m.begun || m.begun.els?.length === 2 && m.begun.els.every(isElement) && wholeNumber(m.begun.arena, 0, 2));
const validState = s => typeof s.owner === 'string' && READY_WAITS.includes(s.wait) && wholeNumber(s.arena, 0, 2) && Array.isArray(s.members) && s.members.length <= ROOM_SIZE && Array.isArray(s.line)
  && s.members.every(m => m && typeof m.id === 'string' && isElement(m.el))
  && Array.isArray(s.slow) && s.slow.every(x => x && typeof x.id === 'string' && Number.isFinite(x.left))
  && Array.isArray(s.matches) && s.matches.length <= ROOM_SIZE / 2 && s.matches.every(validMatch);

function roomHear(message) {
  if (message.t === 'no') return roomRefused(message.why);
  if (message.t === 'feed') return roomRecord(message);
  if (message.t !== 'room' || !validState(message)) return;
  for (const m of message.members) m.name = cleanName(m.name) || 'Guest';
  room.state = message;
  room.open = 0;
  room.slow = message.slow.map(({ id, left }) => ({ id, until: performance.now() + left }));
  room.note = '';
  if (!memberOf(room.me) && performance.now() - room.helloAt > 2000) roomHello(); // my device slept, and I was taken off the list
  roomChanged();
}

function roomRefused(why) {
  if (why === 'used') return roomOpen(newRoomCode(), 1); // somebody else has a room with the code I drew
  if (why !== 'none' || !room.back && !room.state) return roomQuit(REFUSED[why] || 'You could not join this room.');
  if (room.state && !room.open) { room.open = 2; return roomHello(); } // my device slept so long that the room was closed
  room.empty = true;
  room.note = 'Nobody is in this room any more. You can open it again.';
  roomPage();
}

const matchNames = match => [0, 1].map(i => cleanName(match.names?.[i]) || 'Guest');
const memberOf = id => room.state?.members.find(m => m.id === id);

const nameOf = id => memberOf(id)?.name || 'Guest';
const inMatch = (match, id) => match.a === id || match.b === id;
const fightsOn = () => (room.state?.matches || []).filter(match => !match.train);
const matchNumber = n => room.state?.matches.find(match => match.n === n);

/* Somebody who would like to train with me. */
const whoAsks = () => room.state?.members.find(m => m.asks === room.me);

/* Who I am to fight next, as soon as we are both ready. */
function myRival() {
  const pair = room.state && roomPairs(room.state).find(ids => ids.includes(room.me));
  return pair ? memberOf(pair[pair[0] === room.me ? 1 : 0]) : null;
}

/* The fight to watch: the one I chose, or else the only one there is, unless it is my turn soon. Nobody is taken to a training without asking. */
function fightToWatch() {
  if (watching) return matchNumber(watching.n);
  const matches = fightsOn(), chosen = matchNumber(room.chosen);
  if (chosen) return chosen.begun ? chosen : null;
  return matches.length === 1 && matches[0].begun && matches[0].n !== room.skipped && !myRival() ? matches[0] : null;
}

function roomChanged() {
  const mine = room.state?.matches.find(match => inMatch(match, room.me)), match = mine || fightToWatch();
  if (mine) {
    if (match.n > room.fight && !match.begun) roomFight(match);
    else if (match.n > room.fight) { room.fight = match.n; roomOutcome({ t: 'broken' }); } // I came back too late for it
    else if (!net && room.outcome?.n === match.n) roomSay(room.outcome); // it is over for me, but the message got lost with my connection
    if (room.feed?.n === match.n && match.length < room.feed.sent) { room.feed.sent = match.length; roomFeed(); } // the relay was restarted, or something got lost
  } else if (match) {
    if (room.log?.n !== match.n) room.log = { n: match.n, runs: [], match, names: matchNames(match) };
    if (room.log.runs.length < match.length) roomSay({ t: 'log', n: match.n, from: room.log.runs.length });
    roomMayWatch();
  }
  roomPage();
}


/* ---------- my turn to fight ---------- */

function roomFight(match) {
  room.fight = match.n;
  room.trained = '';
  room.names = matchNames(match);
  room.feed = null;
  if (watching) watchEnd();
  if (!$('nick').hidden) show('room');
  netOpen(match.code, match.a === room.me);
  net.practice = !!match.train;
}

/* The match has started, called from netStart. The first fighter begins the record. */
function roomFightStarts(start) {
  if (net.side) return;
  room.feed = { n: room.fight, runs: [], sent: 0, part: -1, presses: null, frames: 0 };
  roomSay({ t: 'begin', n: room.fight, els: [start.a, start.b], arena: start.arena });
}

/* After every frame that can no longer change. rollback is the Rollback of this match. */
function roomCertainFrame(rollback, G) {
  const feed = room?.feed;
  if (!feed || net.side) return;
  if (feed.part !== rollback.roundIndex) { feed.part = rollback.roundIndex; feed.runs.push([-1, rollback.roundIndex]); }
  const presses = rollback.myInputs[rollback.safeFrame] * 200 + rollback.friendInputs[rollback.safeFrame], newest = feed.runs.at(-1);
  if (presses === feed.presses) newest[1]++; else { feed.runs.push([presses, 1]); feed.presses = presses; }
  if (++feed.frames % RUN_FRAMES && G.over === null) return;
  roomFeed();
}

function roomFeed() {
  room.feed.presses = null; // what has been sent stays as it is, so the next frame starts a new run
  const { n, runs } = room.feed;
  room.feed.presses = null; // what has been sent stays as it is, so the next frame starts a new run
  while (room.feed.sent < runs.length) {
    const from = room.feed.sent, piece = runs.slice(from, from + RUNS_PER_MESSAGE);
    room.feed.sent += piece.length;
    roomSay({ t: 'feed', n, from, runs: piece });
  }
}

/* How my fight ended. It is kept, and said again if the room still counts the fight as running (see roomChanged). */
function roomOutcome(message) {
  room.outcome = { ...message, n: room.fight };
  roomSay(room.outcome);
}

/* The last round is over and shown. winner as I see it: 0 me, 1 the other, 2 a draw. */
function roomFightOver(winner) {
  const mine = net.side, seen = [...wins];
  roomOutcome({ t: 'result', winner: winner === 2 ? 2 : winner ^ mine, score: mine ? seen.reverse() : seen });
  // The connection stays a little longer: the other side may still need my last presses
  const old = net;
  net = null;
  setTimeout(() => { old.halt(); clearTimeout(old.startTimer); old.link.end(); }, 3000);
  roomBack();
}

/* The connection to the other fighter ended, called from netEnd. */
function roomFightBroke(title) {
  if (net.on && phase === 'done' && matchOver()) return roomFightOver(wins[0] === wins[1] ? 2 : wins[0] > wins[1] ? 0 : 1);
  if (net.practice) room.trained = title === 'Your friend left' ? `${room.names[1 - net.side]} ended the training. ` : 'The training broke off. ';
  statsEnd(title === 'Your friend left' ? 'left' : 'lost');
  tally = null; // this fight can't go on, so it must not be sent again later with the round and the connection already gone
  netLeave();
  roomOutcome({ t: 'broken' });
  roomBack();
}

/* "Give up" on the pause screen: the other one wins. Leaving a training costs nothing. */
function roomGiveUp() {
  if (net.practice) {
    roomOutcome({ t: 'result', winner: 2, score: null });
    room.trained = `Your training with ${room.names[1 - net.side]} is over. `;
    netLeave();
    return roomBack();
  }
  statsEnd('quit');
  roomOutcome({ t: 'result', winner: 1 - net.side, score: null });
  netLeave();
  roomBack();
}

function roomBack() {
  cut = T = null;
  wins = [0, 0];
  round = 1;
  show('room');
  startRound(); // the fight behind the menus
  roomChanged();
}


/* ---------- watching ---------- */

function roomRecord({ n, from, runs }) {
  const log = room.log;
  if (log?.n !== n || !Array.isArray(runs) || from > log.runs.length) return; // the next state asks for what is missing
  const fresh = runs.slice(log.runs.length - from).filter(run => Array.isArray(run) && Number.isInteger(run[0]) && wholeNumber(run[1], 0, 600));
  log.runs.push(...fresh);
  if (watching?.n === n) for (const [presses, frames] of fresh) if (presses >= 0) watching.frames += frames;
  roomMayWatch();
}

/* Everyone on the room's page is taken to a fight as soon as all of it so far is here. */
function roomMayWatch() {
  const log = room.log, match = fightToWatch();
  if (state !== 'room' || !$('nick').hidden || !match || inMatch(match, room.me) || log?.n !== match.n) return;
  if (log.runs.length >= match.length) watchStart();
}

function watchStart() {
  const { n, runs, match, names } = room.log;
  room.skipped = room.chosen = 0;
  watching = { n, names, train: match.train, els: match.begun.els, arena: match.begun.arena, fight: null, at: 0, presses: 0, left: 0, waiting: true, idle: 0,
    frames: runs.reduce((sum, [presses, frames]) => sum + (presses >= 0 ? frames : 0), 0) };
  startMatch();
  if (watching.train || watching.frames > WATCH.jump) phase = 'play'; // no introduction to a training, or for those who come late
  roomNextUp();
}

/* A new round, worked out exactly as netRound does it. A fight in a room is always match 1 of its connection. */
function watchRound() {
  const last = round > 1 ? watching.fight.g : null;
  watching.fight = { g: newRound(watching.els[0], watching.els[1], (round * 3 + 1) % 8, last), press: [newPress(), newPress()] };
  g = watching.fight.g;
  if (watching.train) startPractice(g);
}

/* One frame from the record. Returns false when there is none. */
function watchFrame() {
  const W = watching, { runs } = room.log;
  while (!W.left) {
    if (W.at >= runs.length) return false;
    const [presses, frames] = runs[W.at++];
    if (presses >= 0) { W.presses = presses; W.left = frames; }
  }
  W.left--;
  W.frames--;
  const inputs = [Math.floor(W.presses / 200), W.presses % 200].map((n, i) => lastPress(W.fight.press[i], readInput(n)));
  stepFight(W.fight.g, inputs);
  usedPress(W.fight.press, W.fight.g.ev);
  return true;
}

/* Skips ahead without showing anything, over the ends of rounds too. */
function watchJump() {
  while (watching.frames > WATCH.rest) {
    if (g.over !== null) {
      if (g.over < 2) wins[g.over]++; else { wins[0]++; wins[1]++; }
      if (matchOver()) return;
      round++;
      watchRound();
    }
    if (!watchFrame()) return;
  }
  drop = g.dead.map(dead => dead ? 1 : 0);
  fx = [];
  g.ev = [];
}

/* Takes the place of the rules in update(). Returns false when nothing moved. */
function watchStep() {
  const W = watching;
  if (W.frames > WATCH.jump) { watchJump(); return true; }
  const ended = !matchNumber(W.n);
  if (W.waiting && W.frames < WATCH.start && !(W.frames && W.idle > 30)) {
    if (++W.idle > 90 && ended) watchEnd(); // it broke off, and there is nothing more to see
    return false;
  }
  W.waiting = false;
  W.idle = 0;
  if (!watchFrame()) { W.waiting = true; return false; }
  if (W.frames > WATCH.hurry && g.over === null) { g.ev.forEach(react); watchFrame(); }
  return true;
}

/* Back to the room's page: the fight is over, or I have seen enough. */
function watchEnd(enough = false) {
  if (enough) room.skipped = watching.n;
  watching = null;
  roomBack();
}

/* The banner over the fight while nothing new arrives. */
function watchNote() {
  if (state !== 'fight' || phase !== 'play' || !watching.waiting || watching.idle < 40) return;
  c.fillStyle = '#17141fd0';
  c.fillRect(0, H / 2 - 44, W, 80);
  label(c, 'Waiting for the fighters...', W / 2, H / 2 + 8, 40, '#fff3d0', 'center');
}

/* The names over the bars, left and right, as this device shows them. */
function roomNames() {
  if (watching) return watching.names;
  return room && net ? ['you', room.names[1 - net.side]] : null;
}


/* ---------- the room's page ---------- */

/* Chosen on the page with all four fighters (menus.js). It counts from the next fight on. */
function roomFighter(el) {
  pick.a = el;
  save();
  roomHello();
  show('room');
  roomChanged();
}

/* Is the room's page in front of me? The countdown for "Ready" waits until it is. */
const onRoomPage = () => state === 'room' && $('nick').hidden && !document.hidden;

/* Whose time for "Ready" is running, and how many seconds are left: mine, or my rival's, or anybody's. */
function roomCountdown() {
  const slow = room.slow || [], rival = myRival()?.id;
  const one = slow.find(x => x.id === room.me) || slow.find(x => x.id === rival) || slow[0];
  return one && { id: one.id, seconds: Math.max(0, Math.ceil((one.until - performance.now()) / 1000)) };
}

/* What the two buttons at the bottom right do now: [action, label, disabled]. */
function roomButtons() {
  const { state: S, me } = room, place = S?.line.indexOf(me) ?? -1;
  if (room.empty) return [null, ['reopen', 'Open it again']];
  if (!S || !memberOf(me)) return [null, ['none', 'Ready', true]];
  const step = place < 0 ? ['join', 'AFK', false, true] : ['stepOut', 'AFK', false, false]; // a switch: the last one says whether it is on
  if (S.matches.some(match => inMatch(match, me))) return [null, ['none', 'Connecting...', true]];
  if (myRival()) return [step, memberOf(me).ready ? ['unready', 'Not yet'] : ['ready', 'Ready']];
  return [step, ['none', place < 0 || S.line.length < 2 ? 'Ready' : waitingPlace(me), true]];
}

function roomNews() {
  const S = room.state;
  if (room.note) return room.note;
  if (!myName || !S) return 'One moment...';
  const { line, last } = S, matches = fightsOn(), rival = myRival(), asker = whoAsks(), asked = memberOf(memberOf(room.me)?.asks);
  const ended = room.trained ? room.trained : !last ? '' : last.winner === null || !Array.isArray(last.names) ? 'The last fight broke off. ' : last.winner === 2 ? 'The last fight was a draw. '
    : `${cleanName(last.names[last.winner])} beat ${cleanName(last.names[1 - last.winner])}${last.score ? ` ${last.score[last.winner]} to ${last.score[1 - last.winner]}` : ''}. `;
  if (S.members.length < 2) return (room.trained || '') + 'Send your friends the link, then come back here.';
  const countdown = roomCountdown();
  if (countdown?.id === room.me) return `Your turn! Press Ready within ${countdown.seconds} s, or you go AFK.`;
  if (countdown && (!rival || rival.id === countdown.id)) return `Waiting for ${nameOf(countdown.id)}: ${countdown.seconds} s.`;
  if (asker) return `${asker.name} wants to train with you. Press Train beside their name.`;
  if (asked) return `Waiting for ${asked.name} to press Train beside your name.`;
  if (rival) return `${ended}Your next rival is ${rival.name}. It starts when you are both ready.`;
  if (matches.length) return ended + (matches.length > 1 ? 'Two fights are on.' : 'A fight is on.');
  if (line.length < 2) return ended + 'A fight needs two people who are not AFK.';
  return ended + 'Waiting for the next fighters to be ready.';
}

/* The place of somebody who has no rival yet. */
function waitingPlace(id) {
  const { line, matches } = room.state, paired = roomPairs(room.state).flat();
  const place = line.filter(x => !paired.includes(x) && !matches.some(match => inMatch(match, x))).indexOf(id);
  return place ? `Number ${place + 1} in line` : 'Next in line';
}

function memberStatus(m) {
  if (!room.state.line.includes(m.id)) return 'AFK';
  const pair = roomPairs(room.state).find(ids => ids.includes(m.id));
  if (!pair) return waitingPlace(m.id);
  return `${m.ready ? 'Ready' : 'Next'} against ${nameOf(pair[pair[0] === m.id ? 1 : 0])}`;
}

/* The way to train together, beside everyone who is free. It starts when both have pressed it. */
function trainButton(m) {
  const button = document.createElement('button'), asked = memberOf(room.me).asks === m.id;
  button.dataset.train = m.id;
  button.textContent = asked ? 'Asked' : 'Train';
  button.setAttribute('aria-label', asked ? `Take back the question to train with ${m.name}` : `Train with ${m.name}`);
  button.classList.toggle('hot', m.asks === room.me);
  if (asked) button.setAttribute('aria-pressed', true);
  return button;
}

/* One line for a fight or a training: who against whom, and the way to it. */
function fightRow(match) {
  const row = document.createElement('li'), names = document.createElement('b'), button = document.createElement('button');
  row.className = 'match';
  names.textContent = matchNames(match).join(match.train ? ' and ' : ' v ') + (match.train ? ', training' : '');
  button.dataset.watch = match.n;
  button.textContent = match.begun ? 'Watch' : 'Starting';
  button.disabled = !match.begun || inMatch(match, room.me);
  row.append(names, button);
  return row;
}

/* Over a fight I watch: it is my turn soon, and I can say that I am ready without leaving. Or somebody would like to train with me. */
function roomNextUp() {
  const rival = watching && room?.state ? myRival() : null, me = rival && memberOf(room.me);
  const asker = watching && !rival && whoAsks();
  $('nextUp').hidden = !rival && !asker;
  if (asker) {
    $('nextUp').dataset.act = 'train';
    $('nextUp').dataset.train = asker.id;
    $('nextUp').textContent = `Train with ${asker.name}?`;
  }
  if (!rival) return;
  $('nextUp').dataset.act = me.ready ? 'unready' : 'ready';
  $('nextUp').textContent = me.ready ? `Waiting for ${rival.name}` : `Ready for ${rival.name}?`;
}

/* Everybody sees the settings and may change their own name. The rest is up to the owner. */
function roomSettings() {
  if (!room) return;
  const S = room.state, name = document.createElement('i');
  name.textContent = myName;
  const row = (title, key, options, now) => room.state.owner === room.me ? rows([[title, key, options, now]])
    : `<div><b>${title}</b><i>${options.find(([value]) => value === now)[1]}, set by the owner</i></div>`;
  const html = `<div><b>Name</b>${name.outerHTML}<button id="roomName">Change</button></div>`
    + (S ? row('Player wait time', 'roomWait', READY_WAITS.map(n => [n, n + ' s']), S.wait) + row('Arena', 'roomArena', list(AK.map(k => ARENAS[k][0])), S.arena) : '');
  if ($('roomRows').dataset.html !== html) { $('roomRows').innerHTML = html; $('roomRows').dataset.html = html; }
}

function roomPage() {
  roomNextUp();
  if (state === 'roomSet') roomSettings();
  if (state !== 'room' || !room) return;
  $('roomNews').textContent = roomNews();
  const S = room.state, order = m => { const at = S.line.indexOf(m.id); return at < 0 ? 99 : at; };
  const idle = (S?.members || []).filter(m => !S.matches.some(match => inMatch(match, m.id)));
  $('people').replaceChildren(...(S?.matches || []).map(fightRow), ...idle.sort((a, b) => order(a) - order(b)).map(m => {
    const row = document.createElement('li'), name = document.createElement('b'), status = document.createElement('span');
    row.innerHTML = pic(m.el);
    name.textContent = m.name;
    status.textContent = [m.id === room.me && 'You', memberStatus(m), m.wins && (m.wins === 1 ? '1 win' : m.wins + ' wins')].filter(Boolean).join(', ');
    row.classList.toggle('ready', m.ready);
    row.append(name, status);
    if (m.id !== room.me && memberOf(room.me) && !S.matches.some(match => inMatch(match, room.me))) row.append(trainButton(m));
    return row;
  }));
  $('roomHero').querySelector('canvas').dataset.el = pick.a;
  $('roomHero').querySelector('b').textContent = CLANS[pick.a].hero;
  $('roomHero').style.setProperty('--c', EC[pick.a][1]);
  const [second, main] = roomButtons();
  for (const [button, use] of [[$('roomSecond'), second], [$('roomMain'), main]]) {
    button.hidden = !use;
    if (!use) continue;
    button.dataset.act = use[0];
    button.textContent = use[1];
    button.disabled = !!use[2];
    if (use.length > 3) button.setAttribute('aria-pressed', use[3]); else button.removeAttribute('aria-pressed');
  }
}

/* Asks somebody to train with me, or takes the question back. */
const roomTrain = id => roomSay({ t: 'train', with: memberOf(room.me)?.asks === id ? null : id });

const ROOM_ACTIONS = {
  join: () => roomSay({ t: 'line', on: true }),
  stepOut: () => roomSay({ t: 'line', on: false }),
  ready: () => roomSay({ t: 'ready', on: true }),
  unready: () => roomSay({ t: 'ready', on: false }),
  train: ({ train }) => roomTrain(train),
  reopen: () => roomOpen(room.code, 2),
};
$('roomSecond').onclick = $('roomMain').onclick = $('nextUp').onclick = event => { play('ui'); ROOM_ACTIONS[event.currentTarget.dataset.act]?.(event.currentTarget.dataset); };
$('people').onclick = event => {
  const train = event.target.closest('[data-train]');
  if (train) { play('ui'); return roomTrain(train.dataset.train); }
  const button = event.target.closest('[data-watch]');
  if (!button) return;
  play('ui');
  room.chosen = +button.dataset.watch;
  roomChanged();
};
$('roomBack').onclick = () => roomQuit();
$('roomSetBtn').onclick = () => { play('ui'); show('roomSet'); };
$('roomSetBack').onclick = () => { show('room'); roomChanged(); };
$('roomRows').onclick = event => { if (event.target.id === 'roomName') askName(); };
$('roomHow').onclick = () => show('how');
$('nickOk').onclick = setName;
$('nickBack').onclick = () => myName ? show(state) : roomQuit();
$('nickText').maxLength = NAME_LENGTH;
$('nickText').onkeydown = event => { if (event.key === 'Enter') setName(); };
$('returnRoom').onclick = roomReturn;
$('roomHero').onclick = () => { play('ui'); openHero(ELEMENTS); };
$('openRoom').onclick = () => roomOpen(newRoomCode(), 1);
$('roomSend').onclick = event => { const button = event.target.closest('[data-send]'); if (button) sendLink(button); };

/* Closed the page, or the phone put it aside: tell the others at once. When the page comes back, or is loaded again in the
   same tab, it starts afresh and goes straight back into the room. */
const RETURN_WITHIN = 10 * 60000;
let closedInRoom = false;
addEventListener('pagehide', () => {
  if (!room) return;
  closedInRoom = true;
  try { sessionStorage.esRoom = JSON.stringify({ code: room.code, me: room.me, key: room.key, at: Date.now() }); } catch { }
  roomLeave(true);
});
const startAfresh = () => { if (closedInRoom) location.reload(); };
addEventListener('pageshow', startAfresh);
addEventListener('load', () => {
  let kept = null;
  try { kept = JSON.parse(sessionStorage.esRoom || 'null'); sessionStorage.removeItem('esRoom'); } catch { }
  if (!online || !kept || !isRoomCode(String(kept.code)) || !/^\d{6}$/.test(kept.code) || Date.now() - kept.at > RETURN_WITHIN) return;
  if (joinCode && joinCode !== kept.code) return; // another invitation
  lastRoom = { code: kept.code, me: String(kept.me), key: String(kept.key || randomName(24)) };
  pick.mode = 'online';
  roomReturn();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (closedInRoom) return startAfresh();
  if (room) { roomHello(); if (!room.line?.up) roomConnect(); }
});
