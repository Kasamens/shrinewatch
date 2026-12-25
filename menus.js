/* The menus. Every page has a title on top, its Back button at the bottom left and the way forward at the bottom right.
   Every choice is a labelled row of buttons, made by rows() and carried out by choose(). */
const CONTROLS = ['Joystick + swipe', 'Joystick + tap', 'One-handed'], MODES = {
  arcade: ['Arcade', 'Beat all four fighters in a row. Each fight is harder than the last.', 'Fight'], cpu: ['Duel', 'One match against the computer.', 'Fight'],
  two: ['Two players', 'Pick a fighter each.', 'Fight'], online: ['Play online', 'Pick your fighter, then invite your friend.', 'Next'], train: ['Training', 'Ten short lessons, then free practice.', 'Start'] };
const pics = {}, pic = e => imagesLeft ? '' : pics[e] ||= `<img src="${iconURL(e)}" alt="">`;
const list = names => names.map((n, i) => [i, n]), heroes = () => ELEMENTS.map(e => [e, pic(e) + CLANS[e].hero]);
const button = (k, now) => ([v, n]) => `<button data-set="${k}" data-v="${v}" aria-pressed="${String(v) === String(now)}">${n}</button>`;
const rows = all => all.filter(Boolean).map(([name, k, options, now]) => `<div data-row="${k}"><b>${name}</b><div role="group" aria-label="${name}">${options.map(button(k, now)).join('')}</div></div>`).join('');
const ROW = { level: () => ['Computer', 'level', list(LEVELS), pick.level], arena: () => ['Arena', 'arena', list(AK.map(k => ARENAS[k][0])), pick.arena], sound: () => ['Sound', 'sound', [[1, 'On'], [0, 'Off']], audio.muted ? 0 : 1],
  pads: () => touch && ['Controls', 'pads', list(CONTROLS), pick.pads], stats: () => statsURL && ['Match stats', 'stats', [[1, 'On'], [0, 'Off']], statsOn() ? 1 : 0] };

/* choosing fighters: you on the left, your rival on the right, each with their own four buttons */
function side(k, name) { const e = pick[k], f = CLANS[e], u = CLAN_SUPERS[e];
  return `<div><div class="who ${k}" style="--c:${EC[e][1]}"><span><canvas data-side="${k}"></canvas></span><div><i>${name}</i><b>${f.hero}</b><u>${f.name}</u><p><em>${f.perk}.</em> ${f.text}</p><p><em>Ultimate, ${u.name}.</em> ${u.text}</p></div></div><div class="chips" role="group" aria-label="${name}">${heroes().map(button(k, e)).join('')}</div></div>`; }
function menuSelect() { const m = pick.mode, two = m === 'two'; [$('selTitle').textContent, $('selNote').textContent, $('go').textContent] = MODES[m];
  $('sides').innerHTML = side('a', two ? 'Player 1' : 'You') + (m === 'arcade' ? `<div class="info"><b>You will face</b><ol>${newLadder().list.map(e => `<li>${pic(e)}${CLANS[e].hero}</li>`).join('')}</ol></div>` : m === 'online' ? '<div class="info"><b>Your friend</b><p>They pick their own fighter on their own screen.</p></div>' : side('b', two ? 'Player 2' : 'Rival'));
  $('opts').innerHTML = rows([m === 'cpu' && ROW.level(), m !== 'arcade' && !(m === 'online' && joinCode) && ROW.arena()]); drawCards(); }
function drawCards() { if (imagesLeft) return; document.querySelectorAll('#sides canvas').forEach(q => { const w = q.clientWidth, h = q.clientHeight; if (!w || !h) return; if (q.width !== w || q.height !== h) { q.width = w; q.height = h; }
  const x = q.getContext('2d'), b = q.dataset.side === 'b', e = pick[q.dataset.side], A = SPR[e].throw, n = tick / 6 % (A.length + 22), still = n >= A.length; x.imageSmoothingEnabled = false; x.clearRect(0, 0, w, h); frame(x, e, still ? 'idle' : 'throw', still ? tick / 8 % SPR[e].idle.length : n, w * (b ? .54 : .46), h - 10, Math.max(2, Math.round(Math.min(h / 62, w / 46))), b); }); }

/* the rows of the page that is open now */
function menuRows() {
  if (state === 'select') menuSelect();
  if (state === 'settings') $('setRows').innerHTML = rows([ROW.sound(), ROW.pads(), ROW.stats()]) + (statsURL ? '<div><b></b><div><button id="statsMore">What is sent</button></div></div>' : '');
  if (state === 'privacy') $('statRows').innerHTML = rows([ROW.stats()]);
  if (state === 'pause') $('msgRows').innerHTML = rows([...T ? trainRows() : [], pick.mode !== 'two' && ROW.pads(), ROW.sound()]); if (state === 'pause' && T) arrows();
  if (state === 'over') $('msgRows').innerHTML = net?.link.conn ? rows([['You', 'a', heroes(), pick.a]]) : '';
  $('change').hidden = !!(net || T || state === 'over' && ladder?.won);
}
function choose(k, v) { play('ui');
  if (k === 'sound') { setMute(v === '0'); muteText(); } else if (k === 'stats') setStats(v === '1');
  else if (k in ROW) pick[k] = +v; else if (k === 'a' || k === 'b') pick[k] = v; else trainSet(k, v);
  save(); if (k === 'arena') { arena = AK[pick.arena]; paintArena(); }
  if (k === 'pads') { clearInput(); size(); }
  if (T && state === 'pause') { if (k === 'a' || k === 'b') { statsEnd('quit'); startRound(); statsStart(); } said = ''; coach(); render(); }
  if (k === 'a' && state === 'over' && net?.meReady) netHello(true);
  menuRows(); const open = '.panel:not([hidden]) '; (document.querySelector(`${open}[data-set="${k}"][data-v="${v}"]:not(:disabled)`) || document.querySelector(open + '[data-set=step]'))?.focus({ preventScroll: true }); }
$('stage').addEventListener('click', e => { const b = e.target.closest('[data-set]'); if (b) choose(b.dataset.set, b.dataset.v); if (e.target.id === 'statsMore') { from = 'settings'; show('privacy'); }; });

/* going from page to page */
let from = 'title'; const link = (id, to) => $(id).onclick = () => { from = state; show(to); };
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { pick.mode = b.dataset.mode; save(); show('select'); });
if (touch) $('twoHint').textContent = 'One screen';
link('howBtn', 'how'); link('setBtn', 'settings'); link('privacyBtn', 'privacy'); link('howBack', 'title'); link('back', 'title'); link('setBack', 'title'); $('privacyBack').onclick = () => show(from === 'title' ? 'title' : 'settings');
$('privacyLine').hidden = !statsURL;
$('go').onclick = () => { if (pick.mode === 'online') return netLobby(); T = pick.mode === 'train' ? newTraining() : null; ladder = pick.mode === 'arcade' ? newLadder() : null; inRow = 0; startMatch(); };
const leave = to => { statsEnd('quit'); netLeave(); joinCode = ''; ladder = T = null; wins = [0, 0]; round = 1; show(to); startRound(); };
$('again').onclick = again; $('pause').onclick = togglePause; $('quit').onclick = () => leave('title'); $('change').onclick = () => leave('select');
const muteText = () => $('mute').textContent = audio.muted ? 'Unmute' : 'Mute'; $('mute').onclick = () => { setMute(!audio.muted); muteText(); $('mute').blur(); }; muteText();
/* the arrow keys move between buttons on every page */
addEventListener('keydown', e => { const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code]; if (!d || state === 'fight' || e.ctrlKey || e.metaKey || e.altKey) return;
  const at = document.activeElement?.closest('.panel button'); if (!at) return; const mid = b => { const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, [x, y] = mid(at); let best = null, far = Infinity;
  for (const b of document.querySelectorAll('.panel:not([hidden]) button:not(:disabled)')) { if (b === at || !b.offsetParent) continue; const [p, q] = mid(b), on = (p - x) * d[0] + (q - y) * d[1], off = Math.abs((p - x) * d[1]) + Math.abs((q - y) * d[0]); if (on > 8 && on + off * (d[0] ? 6 : .6) < far) { far = on + off * (d[0] ? 6 : .6); best = b; } }
  if (best) { e.preventDefault(); best.focus(); } });

/* how to play */
const tab = n => { document.querySelectorAll('#tabs button').forEach((b, i) => b.setAttribute('aria-pressed', i === n)); document.querySelectorAll('.tab').forEach((t, i) => t.hidden = i !== n); document.querySelector('#how .body').scrollTop = 0; };
$('tabs').onclick = e => { const n = e.target.dataset.tab; if (n) { play('ui'); tab(+n); } }; tab(0);
const row = (r, h) => `<tr>${r.map(x => `<${h || 'td'}>${x}</${h || 'td'}>`).join('')}</tr>`;
function fillHow() { const pic = Object.fromEntries(ELEMENTS.map(e => [e, `<img src="${iconURL(e)}" alt="">${NAME(e)}`]));
  $('beats').innerHTML = ELEMENTS.map(e => row([pic[e], 'counters', pic[COUNTERS[e]]])).join('');
  $('combos').innerHTML = row(['Attack', 'Made of', 'Stopped by'], 'th') + Object.keys(COMBOS).map(k => { const E = k.split('+'); return row([COMBOS[k], E.map(e => pic[e]).join(' '), E.map(e => pic[answerTo(e)]).join(' ')]); }).join('');
  $('clanSupers').innerHTML = row(['Clan ultimate', 'Made of', 'Stopped by'], 'th') + ELEMENTS.map(e => row([`${CLANS[e].hero}: ${CLAN_SUPERS[e].name}`, `${pic[e]} twice`, CLAN_SUPERS[e].quake ? 'Nothing' : pic[answerTo(e)]])).join('');
  $('keys').innerHTML = touch ? row(['', 'Joystick', 'One-handed'], 'th') + [['Move', 'Left thumb up or down', 'Swipe up or down'], [pic.air, 'Swipe or tap up', 'Swipe up and left'], [pic.fire, 'Swipe or tap right', 'Swipe up and right'], [pic.earth, 'Swipe or tap down', 'Swipe down and right'], [pic.water, 'Swipe or tap left', 'Swipe down and left']].map(r => row(r)).join('')
      + '<tr><td colspan="3"><b>Charge:</b> keep your finger down, then let go. <b>Feint:</b> move during your wind-up. <b>Ultimate:</b> when the bar is full, draw a full circle or double tap, then two elements. Two players on one phone use one-handed swipes, each on one half. Change your controls in the settings or on the pause screen.</td></tr>'
    : row(['Action', 'One player', 'Two: player 1', 'Two: player 2'], 'th') + [['Move', 'W, S', 'W, S', 'I, K'], [pic.air, 'Up arrow', 'T', 'Up arrow'], [pic.fire, 'Right arrow', 'H', 'Right arrow'], [pic.earth, 'Down arrow', 'G', 'Down arrow'], [pic.water, 'Left arrow', 'F', 'Left arrow'], ['Ultimate, then two elements', 'Space', 'Q', 'Enter'], ['Pause', 'P', 'P', 'P']].map(r => row(r)).join('') + '<tr><td colspan="4">Hold a throw key to charge it. Press W or S during your wind-up to feint.</td></tr>';
}

/* training: the lesson card, and the settings on the pause screen */
let said = '';
function coach() { const L = lesson(T), text = L ? (touch && (padsOn() && (pick.pads ? L.tap : L.slide) || L.swipe) || L.key) : T.rival === 'fights' ? 'Your rival fights back. Shrines repair themselves.' : 'Try anything. Shrines repair themselves.', head = L ? `${T.step + 1} of ${LESSONS.length}: ${L.name}` : 'Free practice', note = L ? (T.done ? 'Done!' : `${T.count} of ${L.need}`) : '';
  const now = head + text + note; if (now === said) return; said = now; $('ch').textContent = head; $('ct').textContent = text; $('cn').textContent = note; $('coach').classList.toggle('done', !!T.done); $('skip').hidden = !L; }
$('skip').onclick = () => { $('skip').blur(); if (tally) tally.skipped++; T.step++; T.count = T.done = T.t = 0; T.seen.clear(); coach(); };
$('swap').onclick = () => { $('swap').blur(); togglePause(); };
/* what the pause page adds in training: both fighters, the lesson, and for free practice how the rival behaves */
let at = 0; // the lesson in the picker; free practice keeps it
const trainRows = () => { if (lesson(T)) at = T.step; return [['You', 'a', heroes(), pick.a], ['Rival', 'b', heroes(), pick.b], ['Lesson', 'step', [[at, `${at + 1} of ${LESSONS.length}: ${LESSONS[at].name}`], [LESSONS.length, 'Free practice']], T.step],
  ...lesson(T) ? [] : [['Rival does', 'rival', Object.entries(RIVALS), T.rival], ['Energy', 'energy', [[1, 'Endless'], [0, 'Normal']], +T.energy], ['Ultimate', 'ult', [[1, 'Always ready'], [0, 'Normal']], +T.ult]]]; };
const arrows = () => { const b = document.querySelector('#msgRows [data-set=step]'), arrow = (v, sign, name) => `<button data-set="turn" data-v="${v}" aria-label="${name}" ${LESSONS[at + v] ? '' : 'disabled'}>${sign}</button>`; b.insertAdjacentHTML('beforebegin', arrow(-1, '&lt;', 'Lesson before')); b.insertAdjacentHTML('afterend', arrow(1, '&gt;', 'Next lesson')); };
function trainSet(k, v) { if (k === 'turn') { k = 'step'; v = at + +v; } if (k === 'rival') T.rival = v; else if (k === 'step') { if (tally) tally.skipped += Math.max(0, v - T.step); T.step = +v; T.seen.clear(); } else T[k] = v === '1'; T.count = T.done = T.t = 0; if (k === 'ult' && v === '0') g.p[0].ult = 0; }
