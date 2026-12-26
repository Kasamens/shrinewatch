/* The online match as the player meets it: codes, invitations, waiting, start, rematch, a lost friend.
   The connection is in online.js, keeping both games the same is in rollback.js. */

const online = !!document.querySelector('meta[name=online]'); // only the website has this tag; online play works nowhere else
let joinCode = (location.search.match(/[?&](?:play|room)=(\d{6})\b/) || [])[1] || ''; // from an invitation link
let typed = '';           // the digits typed so far
let nextCode = newCode(); // the code of the next invitation

/* `net` (declared in state.js) is the online match, or null:
     room           the code of the room this fight belongs to, if any (room.js)
     link           the connection (Link in online.js)
     host, side     did I make the code? side is 0 for the host, 1 for the guest
     practice       training together in a room: nobody wins (practiceStep in sim.js)
     halt           stops the timer that keeps the game going on a covered page
     on             a match is running
     match          number of the match, 1 for the first; a rematch counts up
     els, arena     both fighters, host first, and the arena
     statsId        for the anonymous match stats, or null
     rollback       keeps both games the same (Rollback in rollback.js)
     fingerprints   of this round, by round and frame, to compare with the friend's
     wait           frames we have been waiting for the friend
     early          presses for a match that has not started here yet
     meReady        I want to start
     theirs         what the friend told us: { el: fighter, ready, stats }, or null
     startTimer     runs shortly before the host starts the match
     friendPaused   the friend paused or left the page */

const isElement = value => ELEMENTS.includes(value);


/* ---------- during the fight ---------- */

/* A new round. Both devices work out the same shrine layout from the round and match number. */
function netRound() {
  const lastGame = round > 1 ? net.rollback.safe.g : null;
  const layoutNumber = (round * 3 + net.match) % 8;
  const game = newRound(net.els[0], net.els[1], layoutNumber, lastGame);
  net.rollback.begin(net.practice ? startPractice(game) : game);
  net.fingerprints = {};
  net.wait = 0;
  netView();
}

/* Puts the game as I see it into g, which the drawing uses. A round is only over when that is certain. */
function netView() {
  const { now, events, over } = net.rollback;
  g = seenFrom({ ...now.g, ev: events, over: over ? now.g.over : null }, net.side);
}

/* Reads my controls as one number and marks them as used. */
function netInput() {
  const pressed = buf[0];
  const input = { throw: thrown[0], hold: held[0], up: pressed.up > 0, down: pressed.down > 0, ult: pressed.ult > 0 };
  thrown[0] = null;
  buf[0] = {};
  return packInput(input);
}

/* One frame of an online fight. Returns false when nothing moved, so that the clock on screen waits too. */
function netStep() {
  const rollback = net.rollback;
  const result = rollback.playFrame(netInput);

  for (const [frame, mine] of rollback.fingerprints.splice(0)) {
    const key = rollback.roundIndex + ':' + frame;
    net.link.send({ t: 'sum', n: net.match, k: key, h: mine });
    netCompare(key, mine);
    if (!net?.on) return false;
  }

  if (result === 'wait') {
    if (tally) tally.waits++;
    net.wait++;
    if (net.wait % 6 === 0) rollback.sendInputs(); // my last message may be what got lost
  } else net.wait = 0;

  netView();
  return result === 'run' || result === 'over' || rollback.events.length > 0;
}

/* Called for my fingerprint and for the friend's. Whichever comes second is compared with the first. */
function netCompare(key, value) {
  const other = net.fingerprints[key];
  if (other === undefined) net.fingerprints[key] = value;
  else if (other !== value) netEnd('Out of step', 'The two games no longer matched, so the fight was stopped.');
}

/* The banner over the fight while the friend is missing. */
function netNote() {
  const paused = net.friendPaused && net.on;
  const text = paused ? 'Your friend paused the game' : net.wait > 40 ? 'Waiting for your friend...' : '';
  if (!text || state !== 'fight') return;
  c.fillStyle = '#17141fd0';
  c.fillRect(0, H / 2 - 44, W, 80);
  label(c, text, W / 2, H / 2 + 8, fit(text, 40), '#fff3d0', 'center');
}


/* ---------- the page where friends meet ---------- */

/* Play online opens at once, with the fighter played last. Somebody who has never played gets any of the four. */
function netLobby() {
  if (newcomer && !pick.known) {
    pick.a = ELEMENTS[Math.floor(Math.random() * 4)];
    pick.known = true;
    save();
  }
  ladder = T = null;
  typed = '';
  nextCode = newCode();
  sendRows(nextCode);
  show('online');
  if (joinCode) openCode(joinCode);
  else netShow('choose');
}

/* My fighter and the arena, at the top of the page. */
function netRows() {
  $('onHero').innerHTML = `${pic(pick.a)}${CLANS[pick.a].hero}<i>Change fighter</i>`;
  $('onRows').innerHTML = rows([ROW.arena()]);
}

/* Back from choosing another fighter. If the friend came in the meantime, the fight starts now. */
function netHeroDone() {
  show('online');
  if (net?.link.conn?.open) netHello(true);
}

/* A match or a room, whichever the code belongs to. */
function openCode(code) {
  if (isRoomCode(code)) roomOpen(code);
  else netOpen(code, false);
}

/* part: 'choose' (invite or type a code), 'invite' (my code and waiting) or 'join' (looking for the friend) */
function netShow(part, note) {
  $('onChoose').hidden = part !== 'choose';
  $('onCode').hidden = part !== 'invite';
  $('onNote').textContent = note || '';
  $('typed').textContent = typed.padEnd(6, '_').split('').join(' ');
  $('join').disabled = typed.length < 6;
}

const netShowWaiting = note => netShow(net.host ? 'invite' : 'join', note);

/* Opens the connection for a code, as host or as guest. */
function netOpen(code, host) {
  netLeave();
  const link = new Link(code, host, (kind, data) => {
    if (net?.link === link) netHear(kind, data); // not from a link we have already left
  });
  net = {
    room: room?.code,
    link, host, side: host ? 0 : 1,
    halt: every(() => keepGoing(), 16),
    on: false, match: 0,
    fingerprints: {}, wait: 0, early: [],
    meReady: false, theirs: null, friendPaused: false,
  };
  if (host) {
    sendRows(code);
    $('code').textContent = code.slice(0, 3) + ' ' + code.slice(3);
    netShow('invite', 'Getting your code ready...');
  } else netShow('join', 'Looking for your friend...');
}


/* ---------- news from the connection ---------- */

const TROUBLE = {
  'browser-incompatible': 'This browser cannot connect to another player. Try a current Safari, Chrome, Edge or Firefox.',
  'peer-unavailable': 'Your friend is not there yet. Ask them to keep the game open. Still trying...',
  'unavailable-id': 'Reopening your code...',
  slow: 'Found your friend, but the connection is slow to open. Still trying...',
};

/* What Link reports, see there. */
function netHear(kind, data) {
  switch (kind) {
    case 'waiting':
      return netShow('invite', 'Waiting for your friend. Come back here after sending the link and keep this page open.');
    case 'trouble':
      if (state === 'online') netShowWaiting(TROUBLE[data] || 'No connection yet. Still trying...');
      return;
    case 'open':
      net.theirs = null;
      netShowWaiting('Friend found. Starting...');
      return netHello(state === 'online' || !!room); // in a room both have already pressed Ready
    case 'lost':
      if (net.on || state === 'over') return netEnd('Connection lost', 'Your friend is no longer connected.');
      netShowWaiting('Connection lost. Still trying...');
      if (!net.host) net.link.tryAgain();
      return;
    case 'message':
      return netMessage(data);
  }
}

/* A message from the friend. It comes from outside, so everything in it is checked before use. */
function netMessage(message) {
  const thisMatch = message.n === net.match;
  switch (message.t) {
    case 'hi': // fighter, version, and whether they are ready
      if (isElement(message.el)) netHeardHello(message);
      return;
    case 'start': // only the host sends this
      if (!net.host && validStart(message)) netStart(message);
      return;
    case 'in': // presses
      if (net.rollback && thisMatch) net.rollback.receive(message);
      else if (message.n === net.match + 1) net.early.push(message);
      return;
    case 'sum': // fingerprint of the friend's game
      if (net.on && thisMatch) netCompare(String(message.k), message.h);
      return;
    case 'pause':
    case 'away':
      net.friendPaused = !!message.on;
      return;
    case 'full':
      if (room) return;
      netLeave();
      show('online');
      netShow('choose', 'Someone else is already playing with this code.');
      joinCode = '';
      return;
    case 'bye':
      return netEnd('Your friend left', 'The match is over.');
  }
}


/* ---------- starting a match ----------
   Both say hello with their fighter. Once both are ready, the host sends 'start', and both begin. */

function netHello(ready) {
  net.meReady = ready;
  net.link.send({ t: 'hi', v: gameVersion(), el: pick.a, ready, stats: statsOn() });
  netTry();
}

function netHeardHello(message) {
  if (message.v !== gameVersion()) return netEnd('Different versions', 'One of you has an older version of the game. Both close it, open it again, then try once more.');
  net.theirs = { el: message.el, ready: !!message.ready, stats: message.stats === true };
  if (state === 'over' && net.theirs.ready && !net.meReady) $('mp').textContent = 'Your friend wants a rematch.';
  netTry();
}

/* The host starts once both are ready, after a moment in which the trip time is measured. */
function netTry() {
  const bothReady = () => net.meReady && net.theirs?.ready;
  if (!net.host || net.on || net.startTimer || !bothReady()) return;

  const match = net;
  match.startTimer = setTimeout(() => {
    match.startTimer = 0;
    if (net !== match || !net.link.conn?.open || !bothReady()) return;
    const arena = room?.state ? room.state.arena : pick.arena;
    const start = { t: 'start', a: pick.a, b: net.theirs.el, arena, delay: net.link.inputDelay(), match: net.match + 1 };
    if (statsOn() && net.theirs.stats && !net.practice) start.id = statsId(); // counted only if both players have match stats on
    net.link.send(start);
    netStart(start);
  }, 900);
}

const validStart = message => isElement(message.a) && isElement(message.b)
  && wholeNumber(message.arena, 0, 2) && wholeNumber(message.delay, 2, 20) && message.match === net.match + 1;

function netStart(start) {
  if (net.practice) T = trainTogether(); else met(); // no longer a newcomer
  const { link } = net, matchNumber = start.match;
  net.match = matchNumber;
  net.els = [start.a, start.b];
  net.arena = start.arena;
  net.on = true;
  net.statsId = statsOn() && /^[0-9a-z]{16}$/.test(start.id) ? start.id : null;
  net.meReady = false;
  net.theirs = null;
  net.friendPaused = false;

  net.rollback = new Rollback(start.delay, net.side, message => link.send({ ...message, n: matchNumber }));
  const rollback = net.rollback;
  rollback.onCertainFrame = game => {
    statsStep(game);
    tipStep(game, net.side);
    roomCertainFrame(rollback, game); // for those who watch
  };
  if (room) roomFightStarts(start);
  startMatch(); // this also begins the first round, see netRound
  if (tally) tally.via = net.link.conn?.relay;

  for (const message of net.early) if (message.n === matchNumber) net.rollback.receive(message);
  net.early = [];
}


/* ---------- after a match ---------- */

/* The match was played to its end. */
function netOver() {
  net.on = false;
  if (net.theirs?.ready) $('mp').textContent += ' Your friend wants a rematch.';
  $('again').textContent = 'Rematch';
  menuRows();
}

/* The rematch button. After a fight in a room it leads back there. Without a connection it goes back to waiting with the same code. */
function netAgain() {
  if (net.room) return roomReturn();
  if (!net.link.conn?.open) {
    const { code, host } = net.link;
    show('online');
    return netOpen(code, host);
  }
  $('mp').textContent = 'Waiting for your friend...';
  netHello(true);
}

/* The match or the search ends before its time. */
function netEnd(title, text) {
  if (!net) return;
  if (room) return roomFightBroke(title);

  if (state === 'online' || state === 'hero') { // still on the page where friends meet, or choosing a fighter there
    netLeave();
    nextCode = newCode();
    sendRows(nextCode);
    netShow('choose', title + '. ' + text);
    return;
  }

  statsEnd(title === 'Your friend left' ? 'left' : 'lost');
  net.on = false;
  net.link.end();
  net.link.conn = null;
  cut = null;
  if (state !== 'over') $('mt').textContent = title; // otherwise the result stays up
  $('mp').textContent = text;
  $('again').textContent = net.room ? 'Back to the room' : net.host ? 'Invite again' : 'Join again';
  show('over');
}

/* Leaves the online match for good. */
function netLeave() {
  if (!net) return;
  const { halt, startTimer, link } = net;
  net = null;
  halt();
  clearTimeout(startTimer);
  link.end();
}

document.addEventListener('visibilitychange', () => net?.link.send({ t: 'away', on: document.hidden ? 1 : 0 }));
addEventListener('pagehide', () => net?.link.send({ t: 'bye' })); // closed the page: tell the friend at once


/* ---------- typing a code ---------- */

const canType = () => state === 'online' && !$('onChoose').hidden;

function typeDigit(key) { // a digit, or 'x' to delete the last one
  typed = key === 'x' ? typed.slice(0, -1) : (typed + key).slice(0, 6);
  netShow('choose');
}

$('keypad').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(n => `<button data-n="${n}">${n}</button>`).join('')
  + '<button data-n="x" aria-label="Delete last digit">Del</button>';
$('keypad').onclick = event => {
  const key = event.target.dataset.n;
  if (key) typeDigit(key);
};

addEventListener('keydown', event => {
  if (!canType() || event.ctrlKey || event.metaKey) return;
  if (/^\d$/.test(event.key)) typeDigit(event.key);
  else if (event.key === 'Backspace') typeDigit('x');
});

addEventListener('paste', event => {
  if (!canType()) return;
  const text = event.clipboardData?.getData('text') || '';
  const code = text.replace(/\s/g, '').match(/\d{6}/);
  if (!code) return;
  typed = code[0];
  netShow('choose');
});

$('join').onclick = () => { if (typed.length === 6) openCode(typed); };
$('onBack').onclick = () => {
  netLeave();
  joinCode = '';
  show('title');
};
$('onHero').onclick = () => {
  play('ui');
  openHero(ELEMENTS);
};


/* ---------- sending an invitation: to a match or to a room ---------- */

function linkFor(code) {
  const page = location.href.split(/[?#]/)[0];
  return page + (isRoomCode(code) ? '?room=' : '?play=') + code;
}
const inviteWords = code => isRoomCode(code) ? 'Join my Shrinewatch room! Fight, or watch the others.' : 'Fight me in Shrinewatch!';
const sendButtons = code => `<button data-send data-code="${code}">Share link</button>`;

/* Fills every row for send buttons on this page. */
function sendRows(code) {
  document.querySelectorAll('.send').forEach(row => { row.innerHTML = sendButtons(code); });
}

/* Opens the device's own choice of apps. A browser without one copies the link.
   The first press also opens the match, so that the friend can join as soon as they tap the link. */
async function sendLink(button) {
  const { code } = button.dataset, forRoom = isRoomCode(code);

  // Browsers allow sharing and copying only right after the press, so this comes before anything else
  const sent = navigator.share ? shareLink(button) : copyLink(button);
  if (!forRoom && net?.link.code !== code) netOpen(code, true); // this draws the button again
  await sent;
}

async function shareLink(button) {
  const { code } = button.dataset;
  try {
    await navigator.share({ title: 'Shrinewatch', text: inviteWords(code), url: linkFor(code) });
  } catch (error) {
    const closedByPlayer = error.name === 'AbortError';
    if (!closedByPlayer) await copyLink(button);
  }
}

async function copyLink(button) {
  const { code } = button.dataset, forRoom = isRoomCode(code), url = linkFor(code);
  try {
    await navigator.clipboard.writeText(url);
    const shown = forRoom ? button : document.querySelector('#onCode [data-send]'); // the button pressed was drawn again
    shown.textContent = 'Link copied';
    setTimeout(() => { shown.textContent = 'Share link'; }, 2500);
  } catch {
    $(forRoom ? 'roomNews' : 'onNote').textContent = url; // copying is not allowed: show the link instead
  }
}

sendRows(nextCode);
$('online').addEventListener('click', event => {
  const button = event.target.closest('[data-send]');
  if (button) sendLink(button);
});

if (online) document.querySelector('[data-mode=online]').hidden = false;
