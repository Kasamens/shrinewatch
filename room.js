/* A room as its members meet it: opening and joining, the page with everyone in it, fighting in turns, and watching.
   Who may fight when is decided in room-hub.js, which runs on the device of the room's owner.

   Room messages travel over our own relay, under the room's code. Its owner takes the host's side there, everybody else a
   guest's, so what the owner says reaches all and what a member says reaches the owner. A fight inside the room gets a code
   of its own and runs exactly like any other online match (online-match.js). Its first fighter also sends the certain
   presses of both to the owner, who passes them on. Watchers play the fight from those, a moment later. */

const isRoomCode = code => code[0] === '0'; // match codes never start with 0, so one field takes both
const newRoomCode = () => '0' + newCode().slice(1);
const RUN_FRAMES = 12;         // the fighter sends the record in pieces of a fifth of a second
const WATCH = { start: 18, hurry: 60, jump: 240, rest: 24 }; // frames in hand: to begin with, to play at double speed, to skip ahead, and after skipping
const OWNER_SILENT = 12000, OWNER_GONE = 120000, EMPTY_AFTER = 8000;

/* `room` and `watching` are declared in state.js.
   room:      code, me (my id), line (the connection to the relay), hub (only at the owner's), state (the newest from the owner),
              heardAt, note, fight (number of the fight I am in or was in last), feed (the record I send), log (the record I receive),
              skipped (a fight I chose not to watch)
   watching:  n, els, arena, names, fight (the rules and the short presses), at (next run), presses and left (the run being played),
              frames (how many are in hand), waiting, idle */


/* ---------- my name ---------- */

let myName = '';
try { myName = cleanName(localStorage.esName); } catch { }

function askName() {
  $('nickText').value = myName;
  $('room').hidden = true;
  $('nick').hidden = false;
  $('nickText').focus({ preventScroll: true });
}

function setName() {
  const name = cleanName($('nickText').value);
  if (!name) return $('nickText').focus();
  myName = name;
  try { localStorage.esName = name; } catch { }
  roomHello();
  show('room');
  roomChanged();
}


/* ---------- opening, joining and leaving ---------- */

let lastRoom = null; // { code, me } of the room I was in last, for the way back

function roomOpen(code, asOwner) {
  const before = lastRoom?.code === code ? lastRoom : null; // coming back: keep my place in the owner's books
  roomLeave();
  netLeave();
  ladder = T = null;
  const me = before?.me || [...crypto.getRandomValues(new Uint8Array(10))].map(b => (b % 36).toString(36)).join('');
  lastRoom = { code, me };
  room = { code, me, back: !!before, openedAt: performance.now(), line: null, hub: null, state: null, heardAt: performance.now(), renewedAt: performance.now(), note: asOwner ? 'Opening the room...' : 'Looking for the room...', fight: 0, feed: null, log: null, skipped: 0 };
  room.stop = every(roomTick, 250); // keeps its pace on a covered page
  if (asOwner) roomOwn();
  roomConnect();
  $('roomCode').textContent = code.slice(0, 3) + ' ' + code.slice(3);
  $('roomSend').innerHTML = sendButtons(code);
  show('room');
  if (!myName) askName();
}

/* This device now runs the room: from the start, or because the owner left. */
function roomOwn(before = null) {
  const mine = room;
  room.hub = new RoomHub({ owner: room.me, version: gameVersion(), before, now: performance.now(), newMatchCode: newCode,
    send: message => {
      if (message.to !== mine.me) mine.line?.say('', JSON.stringify(message));
      if (!message.to || message.to === mine.me) queueMicrotask(() => { if (room === mine) roomHear(message); });
    } });
}

function roomConnect() {
  const mine = room, old = room.line;
  room.line = null;
  old?.end();
  room.renewedAt = performance.now();
  const line = new RoomLine(`${relayURL(true)}/room/${room.code}?side=${room.hub ? 'h' : 'g'}`, text => {
    if (room !== mine || mine.line !== line) return;
    let message;
    try { message = JSON.parse(text); } catch { return; }
    if (!message || typeof message !== 'object') return;
    mine.lineHeardAt = performance.now();
    if (mine.hub) mine.hub.hear(message.id, message);
    else if (!message.to || message.to === mine.me) roomHear(message);
  }, () => { if (room === mine) { if (mine.hub) mine.hub.changed = true; roomHello(); } });
  room.line = line;
}

/* To the owner, which may be this device itself. */
function roomSay(message) {
  if (room.hub) room.hub.hear(room.me, message);
  else room.line?.say('', JSON.stringify({ id: room.me, ...message }));
}

function roomHello() {
  room.helloAt = performance.now();
  if (myName) roomSay({ t: 'hello', r: ROOM_VERSION, v: gameVersion(), name: myName, el: pick.a });
}

function roomLeave() {
  if (!room) return;
  const { hub, line, me, stop } = room;
  if (hub) line?.say('', JSON.stringify({ t: 'bye' }));
  else line?.say('', JSON.stringify({ id: me, t: 'bye' }));
  room = watching = null;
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
  if (lastRoom) roomOpen(lastRoom.code, false);
}

function roomTick() {
  if (!room) return;
  const now = performance.now();
  room.hub?.tick(now);
  if (now - (room.helloAt || 0) > ROOM_TIMES.beat) roomHello();

  const silence = now - (room.hub ? room.lineHeardAt || now : room.heardAt);
  const alone = room.hub && room.hub.members.length < 2;
  // A phone may keep a dead connection that looks alive, so after a silence a new one is made
  if (!document.hidden && !alone && silence > OWNER_SILENT && now - room.renewedAt > OWNER_SILENT) roomConnect();
  if (room.hub) return;
  if (roomEmpty()) roomPage();
  if (state === 'room' && silence > OWNER_SILENT) {
    room.note = room.state ? 'No word from the owner of the room. Still trying...' : 'No room with this code right now. Is it open on your friend\'s device? Still trying...';
    if (roomEmpty()) room.note = 'Nobody is in this room any more. You can open it again.';
    roomPage();
  }
  if (silence > OWNER_GONE && !net?.on) roomQuit(room.state ? 'The room was closed.' : 'That room was not found.');
}

/* I was here before, and nobody answers now: everyone else has left too. */
const roomEmpty = () => room.back && !room.hub && !room.state && performance.now() - room.openedAt > EMPTY_AFTER;

/* The owner left: the member who has been there longest carries on under the same code. */
function roomPassOn() {
  const before = room.state;
  if (!before) return;
  const next = before.members.find(m => m.id !== before.owner);
  room.heardAt = performance.now();
  if (next?.id !== room.me) return; // our hellos reach the new owner as soon as they are there
  roomOwn(before);
  room.lineHeardAt = performance.now();
  roomConnect();
  roomHello();
}


/* ---------- news from the owner ---------- */

const REFUSED = { version: 'This room uses another version of the game. Everyone reload the page, then try again.', full: `This room is full. It holds ${ROOM_SIZE} people.` };

const validState = s => Array.isArray(s.members) && s.members.length <= ROOM_SIZE && Array.isArray(s.line)
  && s.members.every(m => m && typeof m.id === 'string' && okEl(m.el))
  && (!s.match || wholeNumber(s.match.n, 1, 1e9) && /^\d{6}$/.test(s.match.code) && (!s.match.begun || s.match.begun.els?.length === 2 && s.match.begun.els.every(okEl) && wholeNumber(s.match.begun.arena, 0, 2)));

function roomHear(message) {
  room.heardAt = performance.now();
  if (message.t === 'no') return roomQuit(REFUSED[message.why] || 'You could not join this room.');
  if (message.t === 'bye') return roomPassOn();
  if (message.t === 'feed') return roomRecord(message);
  if (message.t !== 'room' || !validState(message)) return;
  for (const m of message.members) m.name = cleanName(m.name) || 'Guest';
  room.state = message;
  room.note = '';
  roomChanged();
}

const matchNames = match => [0, 1].map(i => cleanName(match.names?.[i]) || 'Guest');
const memberOf = id => room.state?.members.find(m => m.id === id);

function roomChanged() {
  const match = room.state?.match;
  if (match && (match.a === room.me || match.b === room.me)) {
    if (match.n > room.fight && !match.begun) roomFight(match);
    else if (match.n > room.fight) { room.fight = match.n; roomSay({ t: 'broken', n: match.n }); } // I came back too late for it
    if (room.feed?.n === match.n && match.length < room.feed.sent) { room.feed.sent = match.length; roomFeed(); } // a new owner, or something got lost
  } else if (match?.begun) {
    if (room.log?.n !== match.n) room.log = { n: match.n, runs: [], match, names: matchNames(match) };
    if (room.log.runs.length < match.length) roomSay({ t: 'log', n: match.n, from: room.log.runs.length });
    roomMayWatch();
  }
  roomPage();
}


/* ---------- my turn to fight ---------- */

function roomFight(match) {
  room.fight = match.n;
  room.names = matchNames(match);
  room.feed = null;
  if (watching) watchEnd();
  if (!$('nick').hidden) show('room');
  netOpen(match.code, match.a === room.me);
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
  if (feed.part !== rollback.part) { feed.part = rollback.part; feed.runs.push([-1, rollback.part]); }
  const presses = rollback.mine[rollback.s] * 200 + rollback.theirs[rollback.s], newest = feed.runs.at(-1);
  if (presses === feed.presses) newest[1]++; else { feed.runs.push([presses, 1]); feed.presses = presses; }
  if (++feed.frames % RUN_FRAMES && G.over === null) return;
  feed.presses = null; // what has been sent stays as it is, so the next frame starts a new run
  roomFeed();
}

function roomFeed() {
  const { n, runs } = room.feed;
  while (room.feed.sent < runs.length) {
    const from = room.feed.sent, piece = runs.slice(from, from + RUNS_PER_MESSAGE);
    room.feed.sent += piece.length;
    roomSay({ t: 'feed', n, from, runs: piece });
  }
}

/* The last round is over and shown. winner as I see it: 0 me, 1 the other, 2 a draw. */
function roomFightOver(winner) {
  const mine = net.side, seen = [...wins];
  roomSay({ t: 'result', n: room.fight, winner: winner === 2 ? 2 : winner ^ mine, score: mine ? seen.reverse() : seen });
  // The connection stays a little longer: the other side may still need my last presses
  const old = net;
  net = null;
  setTimeout(() => { old.halt(); clearTimeout(old.soon); old.link.end(); }, 3000);
  roomBack();
}

/* The connection to the other fighter ended, called from netEnd. */
function roomFightBroke(title) {
  if (net.on && phase === 'done' && matchOver()) return roomFightOver(wins[0] === wins[1] ? 2 : wins[0] > wins[1] ? 0 : 1);
  statsEnd(title === 'Your friend left' ? 'left' : 'lost');
  netLeave();
  roomSay({ t: 'broken', n: room.fight });
  roomBack();
}

/* "Give up" on the pause screen: the other one wins. */
function roomGiveUp() {
  statsEnd('quit');
  roomSay({ t: 'result', n: room.fight, winner: 1 - net.side, score: null });
  netLeave();
  roomBack();
}

function roomBack() {
  cut = null;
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
  const log = room.log, match = room.state?.match;
  if (state !== 'room' || !$('nick').hidden || !match?.begun || log?.n !== match.n || room.skipped === match.n) return;
  if (log.runs.length >= match.length) watchStart();
}

function watchStart() {
  const { n, runs, match, names } = room.log;
  room.skipped = 0;
  watching = { n, names, els: match.begun.els, arena: match.begun.arena, fight: null, at: 0, presses: 0, left: 0, waiting: true, idle: 0,
    frames: runs.reduce((sum, [presses, frames]) => sum + (presses >= 0 ? frames : 0), 0) };
  startMatch();
  if (watching.frames > WATCH.jump) phase = 'play'; // came late: no introduction
}

/* A new round, worked out exactly as netRound does it. A fight in a room is always match 1 of its connection. */
function watchRound() {
  const last = round > 1 ? watching.fight.g : null;
  watching.fight = { g: newRound(watching.els[0], watching.els[1], (round * 3 + 1) % 8, last), press: [newPress(), newPress()] };
  g = watching.fight.g;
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
  step(W.fight.g, inputs);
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
  const ended = room.state?.match?.n !== W.n;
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

/* What the two buttons at the bottom right do now: [action, label, disabled]. */
function roomButtons() {
  const { state: S, me } = room, place = S?.line.indexOf(me) ?? -1, watchable = S?.match?.begun && S.match.a !== me && S.match.b !== me;
  if (roomEmpty()) return [null, ['reopen', 'Open it again']];
  if (!S || !memberOf(me)) return [null, ['none', 'Ready', true]];
  const step = place < 0 ? ['join', 'AFK', false, true] : ['stepOut', 'AFK', false, false]; // a switch: the last one says whether it is on
  if (watchable) return [step, ['watch', 'Watch']];
  if (S.match) return [null, ['none', 'Connecting...', true]];
  if (place < 0) return [step, ['none', 'Ready', true]];
  if (place > 1) return [step, ['none', `Number ${place + 1} in line`, true]];
  if (S.line.length < 2) return [step, ['none', 'Ready', true]];
  return [step, memberOf(me).ready ? ['unready', 'Not yet'] : ['ready', 'Ready']];
}

function roomNews() {
  const S = room.state;
  if (room.note) return room.note;
  if (!myName || !S) return 'One moment...';
  const name = id => memberOf(id)?.name || 'Guest', { match, line, last } = S;
  if (match) return `${name(match.a)} v ${name(match.b)}${match.begun ? ' is on now.' : ': connecting...'}`;
  const ended = !last ? '' : last.winner === null || !Array.isArray(last.names) ? 'The last fight broke off. ' : last.winner === 2 ? 'The last fight was a draw. '
    : `${cleanName(last.names[last.winner])} beat ${cleanName(last.names[1 - last.winner])}${last.score ? ` ${last.score[last.winner]} to ${last.score[1 - last.winner]}` : ''}. `;
  if (S.members.length < 2) return 'Send your friends the link, then come back and keep this page open.';
  if (line.length < 2) return ended + 'A fight needs two people who are not AFK.';
  return `${ended}Next: ${name(line[0])} v ${name(line[1])}. It starts when both are ready.`;
}

function memberStatus(m) {
  const { match, line } = room.state, place = line.indexOf(m.id);
  if (match && (match.a === m.id || match.b === m.id)) return 'Fighting';
  if (place < 0) return 'AFK';
  if (!match && place < 2) return m.ready ? 'Ready' : 'Up next';
  return `Number ${place + 1} in line`;
}

function roomPage() {
  if (state !== 'room' || !room) return;
  $('roomNews').textContent = roomNews();
  const S = room.state, order = m => { const at = S.line.indexOf(m.id); return at < 0 ? 99 : at; };
  $('people').replaceChildren(...[...S?.members || []].sort((a, b) => order(a) - order(b)).map(m => {
    const row = document.createElement('li'), name = document.createElement('b'), status = document.createElement('span');
    row.innerHTML = pic(m.el);
    name.textContent = m.name;
    status.textContent = [m.id === room.me && 'You', memberStatus(m), m.wins && (m.wins === 1 ? '1 win' : m.wins + ' wins')].filter(Boolean).join(', ');
    row.classList.toggle('ready', m.ready);
    row.append(name, status);
    return row;
  }));
  const html = rows([['Fighter', 'a', heroes(), pick.a], ROW.arena()]);
  if ($('roomRows').dataset.html !== html) { $('roomRows').innerHTML = html; $('roomRows').dataset.html = html; }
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

const ROOM_ACTIONS = {
  join: () => roomSay({ t: 'line', on: true }),
  stepOut: () => roomSay({ t: 'line', on: false }),
  ready: () => roomSay({ t: 'ready', on: true }),
  unready: () => roomSay({ t: 'ready', on: false }),
  reopen: () => roomOpen(room.code, true),
  watch: () => { room.skipped = 0; roomChanged(); },
};
$('roomSecond').onclick = $('roomMain').onclick = event => { play('ui'); ROOM_ACTIONS[event.currentTarget.dataset.act]?.(); };
$('roomBack').onclick = () => roomQuit();
$('roomName').onclick = askName;
$('nickOk').onclick = setName;
$('nickBack').onclick = () => myName ? show('room') : roomQuit();
$('nickText').maxLength = NAME_LENGTH;
$('nickText').onkeydown = event => { if (event.key === 'Enter') setName(); };
$('returnRoom').onclick = roomReturn;
$('openRoom').onclick = () => roomOpen(newRoomCode(), true);
$('roomSend').onclick = event => { const button = event.target.closest('[data-send]'); if (button) sendLink(button); };

/* Closed the page, or the phone put it aside: tell the others at once. When the page comes back, or is loaded again in the
   same tab, it starts afresh and goes straight back into the room. */
const RETURN_WITHIN = 10 * 60000;
let closedInRoom = false;
addEventListener('pagehide', () => {
  if (!room) return;
  closedInRoom = true;
  try { sessionStorage.esRoom = JSON.stringify({ code: room.code, me: room.me, at: Date.now() }); } catch { }
  roomLeave();
});
const startAfresh = () => { if (closedInRoom) location.reload(); };
addEventListener('pageshow', startAfresh);
addEventListener('load', () => {
  let kept = null;
  try { kept = JSON.parse(sessionStorage.esRoom || 'null'); sessionStorage.removeItem('esRoom'); } catch { }
  if (!online || !kept || !isRoomCode(String(kept.code)) || !/^\d{6}$/.test(kept.code) || Date.now() - kept.at > RETURN_WITHIN) return;
  if (joinCode && joinCode !== kept.code) return; // another invitation
  lastRoom = { code: kept.code, me: String(kept.me) };
  pick.mode = 'online';
  roomReturn();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (closedInRoom) return startAfresh();
  if (room) { roomHello(); if (!room.line?.up) roomConnect(); }
});
