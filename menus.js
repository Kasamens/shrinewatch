/* The menus. Every page has a title on top, its Back button at the bottom left and the way forward at the bottom right.
   Every choice is a labelled row of buttons, made by rows() and carried out by choose(). */
const CONTROLS = ['Joystick + swipe', 'Joystick + tap', 'One-handed'], MODES = {
  arcade: ['Arcade', 'Beat all four fighters in a row. Each fight is harder than the last.', 'Fight'], cpu: ['Duel', 'One match against the computer.', 'Fight'],
  two: ['Two players', 'Pick a fighter each.', 'Fight'], train: ['Training', 'Basic has six short lessons, Advanced has seven harder ones.', 'Start'] };
const GUIDE = ['basic', 'basic', 'advanced', 'free']; // pick.guide to a course; 1 is the first fight
const pics = {}, pic = e => imagesLeft ? '' : pics[e] ||= `<img src="${iconURL(e)}" alt="">`;
const list = names => names.map((n, i) => [i, n]), heroes = () => ELEMENTS.map(e => [e, pic(e) + CLANS[e].hero]);
const button = (k, now) => ([v, n]) => `<button data-set="${k}" data-v="${v}" aria-pressed="${String(v) === String(now)}">${n}</button>`;
const rows = all => all.filter(Boolean).map(([name, k, options, now]) => `<div data-row="${k}"><b>${name}</b><div role="group" aria-label="${name}">${options.map(button(k, now)).join('')}</div></div>`).join('');
const ROW = { level: () => ['Computer', 'level', list(LEVELS), pick.level], arena: () => ['Arena', 'arena', list(AK.map(k => ARENAS[k][0])), pick.arena], sound: () => ['Sound', 'sound', [[1, 'On'], [0, 'Off']], audio.muted ? 0 : 1],
  guide: () => ['Start with', 'guide', [[1, 'First fight'], [0, 'Basic'], [2, 'Advanced'], [3, 'Free practice']], pick.guide], buzz: () => canBuzz && ['Vibration', 'buzz', [[1, 'On'], [0, 'Off']], pick.buzz],
  pads: () => touch && ['Controls', 'pads', list(CONTROLS), pick.pads], stats: () => statsURL && ['Match stats', 'stats', [[1, 'On'], [0, 'Off']], statsOn() ? 1 : 0] };

/* choosing fighters: you on the left, your rival on the right, each with their own four buttons */
function side(k, name) { const e = pick[k], f = CLANS[e], u = CLAN_SUPERS[e];
  return `<div><div class="who ${k}" style="--c:${EC[e][1]}"><span><canvas data-side="${k}"></canvas></span><div><i>${name}</i><b>${f.hero}</b><u>${f.name}</u><p><em>${f.perk}.</em> ${f.text}</p><p><em>Ultimate, ${u.name}.</em> ${u.text}</p></div></div><div class="chips" role="group" aria-label="${name}">${heroes().map(button(k, e)).join('')}</div></div>`; }
function menuSelect() { const m = pick.mode, two = m === 'two'; [$('selTitle').textContent, $('selNote').textContent, $('go').textContent] = MODES[m];
  $('sides').innerHTML = side('a', two ? 'Player 1' : 'You') + (m === 'arcade' ? `<div class="info"><b>You will face</b><ol>${newLadder().list.map(e => `<li>${pic(e)}${CLANS[e].hero}</li>`).join('')}</ol></div>` : side('b', two ? 'Player 2' : 'Rival'));
  $('opts').innerHTML = rows([m === 'cpu' && ROW.level(), m === 'train' && ROW.guide(), m !== 'arcade' && ROW.arena()]); drawCards(); }
/* a new player's choice before the first fight: all four next to each other, one tap and it starts. The order is new each time, so that no fighter gains from its place */
let line = [], lineAt = 0, changing = false; // changing: the page was opened from Play online or a room, to take another fighter
function openHero(order) { changing = Array.isArray(order); line = changing ? order : ELEMENTS.map(e => [Math.random(), e]).sort((a, b) => a[0] - b[0]).map(x => x[1]); lineAt = performance.now(); show('hero'); }
function menuHero() { $('heroes').innerHTML = line.map(e => { const f = CLANS[e]; return `<button data-hero="${e}"${changing ? ` aria-pressed="${e === pick.a}"` : ''} style="--c:${EC[e][1]}"><span><canvas data-el="${e}"></canvas></span><b>${f.hero}</b><u>${pic(e)}${f.name}</u><i><em>${f.perk}.</em> ${f.text}</i></button>`; }).join(''); drawCards(); }
/* the rival is any of the other three, so that new players don't all learn the game by beating the same one */
$('heroes').onclick = e => { const el = e.target.closest('[data-hero]')?.dataset.hero; if (!el || performance.now() - lineAt < 350) return; // the second half of a double tap on the button before
  play('ui'); if (room) return roomFighter(el); if (changing) { pick.a = el; save(); return netHeroDone(); } const others = ELEMENTS.filter(x => x !== el); pick.a = el; pick.known = true; pick.b = others[Math.floor(Math.random() * others.length)]; save(); startFirst(); };
function drawCards() { if (imagesLeft) return; document.querySelectorAll('.panel:not([hidden]) :is(#sides, #heroes, #roomHero) canvas').forEach(q => { const w = q.clientWidth, h = q.clientHeight; if (!w || !h) return; if (q.width !== w || q.height !== h) { q.width = w; q.height = h; }
  const x = q.getContext('2d'), b = q.dataset.side === 'b', e = q.dataset.el || pick[q.dataset.side], A = SPR[e].throw, n = tick / 6 % (A.length + 22), still = n >= A.length; x.imageSmoothingEnabled = false; x.clearRect(0, 0, w, h); frame(x, e, still ? 'idle' : 'throw', still ? tick / 8 % SPR[e].idle.length : n, w * (q.dataset.el ? .5 : b ? .54 : .46), h - 10, q.dataset.el ? Math.max(1, Math.floor(Math.min(h / 52, w / 54) * 2) / 2) : Math.max(2, Math.round(Math.min(h / 62, w / 46))), b); }); }

/* the rows of the page that is open now */
function menuRows() {
  if (state === 'select') menuSelect(); if (state === 'hero') menuHero(); if (state === 'online') netRows(); if (state === 'roomSet') roomSettings();
  if (state === 'settings') $('setRows').innerHTML = rows([ROW.sound(), ROW.buzz(), ROW.pads(), ROW.stats()]) + (statsURL ? '<div><b></b><div><button id="statsMore">What is sent</button></div></div>' : '');
  if (state === 'privacy') $('statRows').innerHTML = rows([ROW.stats()]);
  if (state === 'pause') $('msgRows').innerHTML = rows([...T && !T.first && !T.duo ? trainRows() : [], pick.mode !== 'two' && ROW.pads(), ROW.sound()]); if (state === 'pause' && T && !T.first && !T.duo) arrows();
  if (state === 'over') $('msgRows').innerHTML = (net?.link.conn ? rows([['You', 'a', heroes(), pick.a]]) : '') + askRow();
  $('change').hidden = !!(net || T || state === 'over' && ladder?.won);
}
function choose(k, v) { play('ui');
  if (k === 'sound') { setMute(v === '0'); muteText(); } else if (k === 'stats') setStats(v === '1');
  else if (k === 'roomWait') roomSay({ t: 'wait', seconds: +v }); else if (k === 'roomArena') { pick.arena = +v; roomSay({ t: 'arena', arena: +v }); } else if (k in ROW) pick[k] = +v; else if (k === 'a' || k === 'b') pick[k] = v; else trainSet(k, v);
  save(); if (k === 'buzz') buzz(40); if (k === 'arena' || k === 'roomArena') { arena = AK[pick.arena]; paintArena(); }
  if (k === 'pads') { clearInput(); size(); }
  if (T && !T.duo && state === 'pause') { if (k === 'a' || k === 'b') { statsEnd('quit'); startRound(); statsStart(); } said = ''; coach(); render(); }
  if (k === 'a' && state === 'over' && net?.meReady) netHello(true); if (k === 'a' && room) roomHello();
  if (state === 'room') roomPage(); menuRows(); const open = '.panel:not([hidden]) '; (document.querySelector(`${open}[data-set="${k}"][data-v="${v}"]:not(:disabled)`) || document.querySelector(open + '[data-set=step]'))?.focus({ preventScroll: true }); }
$('stage').addEventListener('click', e => { const b = e.target.closest('[data-set]'); if (b) choose(b.dataset.set, b.dataset.v); if (e.target.id === 'statsMore') { from = 'settings'; show('privacy'); }; });

/* going from page to page */
let from = 'title'; const link = (id, to) => $(id).onclick = () => { from = state; show(to); };
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { pick.mode = b.dataset.mode; save(); if (pick.mode === 'online') netLobby(); else show('select'); });
document.querySelector('[data-mode=two]').hidden = !TWO_PLAYERS; if (touch) $('twoHint').textContent = 'One screen';
link('howBtn', 'how'); link('setBtn', 'settings'); link('privacyBtn', 'privacy'); $('howBack').onclick = () => show(room ? 'roomSet' : 'title'); link('back', 'title'); $('heroBack').onclick = () => { if (!room) return changing ? netHeroDone() : show('title'); show('room'); roomChanged(); }; link('setBack', 'title'); $('privacyBack').onclick = () => show(from === 'title' ? 'title' : 'settings');
$('privacyLine').hidden = !statsURL;
$('firstBtn').onclick = openHero;
$('go').onclick = () => { met(); if (pick.mode === 'train' && pick.guide === 1) return startFirst(); T = pick.mode === 'train' ? newTraining(GUIDE[pick.guide]) : null; ladder = pick.mode === 'arcade' ? newLadder() : null; inRow = 0; startMatch(); };
const leave = to => { statsEnd('quit'); netLeave(); joinCode = ''; ladder = T = null; wins = [0, 0]; round = 1; show(to); startRound(); };
$('again').onclick = again; $('pause').onclick = togglePause; $('quit').onclick = () => room ? roomGiveUp() : leave('title'); $('change').onclick = () => { if (pick.mode !== 'online') return leave('select'); leave('online'); netLobby(); };
const muteText = () => $('mute').textContent = audio.muted ? 'Unmute' : 'Mute'; $('mute').onclick = () => { setMute(!audio.muted); muteText(); $('mute').blur(); }; muteText();
/* the arrow keys move between buttons on every page */
addEventListener('keydown', e => { const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code]; if (!d || state === 'fight' || e.ctrlKey || e.metaKey || e.altKey) return;
  const at = document.activeElement?.closest('.panel button'); if (!at) { if (state === 'hero') { e.preventDefault(); $('heroes').firstChild.focus(); } return; } // none of the four is marked until a key is pressed
  const mid = b => { const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, [x, y] = mid(at); let best = null, far = Infinity;
  for (const b of document.querySelectorAll('.panel:not([hidden]) button:not(:disabled)')) { if (b === at || !b.offsetParent) continue; const [p, q] = mid(b), on = (p - x) * d[0] + (q - y) * d[1], off = Math.abs((p - x) * d[1]) + Math.abs((q - y) * d[0]); if (on > 8 && on + off * (d[0] ? 6 : .6) < far) { far = on + off * (d[0] ? 6 : .6); best = b; } }
  if (best) { e.preventDefault(); best.focus(); } });

/* training: the lesson card, and the settings on the pause screen */
let said = '';
/* a new player can only skip once they have thrown something */
function coach() { const L = lesson(T), more = !L && T.course === 'basic', text = T.tip && !T.done ? T.tipText : L ? (touch && (padsOn() && (pick.pads ? L.tap : L.slide) || L.swipe) || (L.key.call ? L.key(g.p[0].clan) : L.key)) : T.rival === 'fights' ? 'Your rival fights back. Shrines repair themselves.'  : more ? 'Practise freely here, or go on to the advanced lessons.' : 'Try anything. Shrines repair themselves.', head = L ? `${T.step + 1} of ${lessons(T).length}: ${L.name}`  : { basic: 'Basics done', advanced: 'Advanced done', free: 'Free practice' }[T.course], note = L ? (T.done ? 'Done!' : `${T.count} of ${L.need}`) : '';
  const skip = more || L && !L.real && (!T.first || T.threw), now = head + text + note + skip; if (now === said) return; said = now; $('ch').textContent = head; $('ct').textContent = text; $('cn').textContent = note; $('coach').classList.toggle('done', !!T.done); $('skip').textContent = more ? 'Advanced' : 'Skip'; $('skip').hidden = !skip; $('swap').hidden = T.first; }
$('skip').onclick = () => { $('skip').blur(); if (!lesson(T)) { T.course = 'advanced'; toStep(T, 0); } else { if (tally) tally.skipped++; toStep(T, T.step + 1); } coach(); };
$('swap').onclick = () => { $('swap').blur(); togglePause(); };
/* what the pause page adds in training: both fighters, the lesson, and for free practice how the rival behaves */
const trainRows = () => { const L = lesson(T); return [['You', 'a', heroes(), pick.a], ['Rival', 'b', heroes(), pick.b], ['Training', 'course', [['basic', 'Basic'], ['advanced', 'Advanced'], ['free', 'Free practice']], L ? T.course : 'free'],
  ...L ? [['Lesson', 'step', [[T.step, `${T.step + 1} of ${lessons(T).length}: ${L.name}`]], T.step]] : [['Rival does', 'rival', Object.entries(RIVALS), T.rival], ['Energy', 'energy', [[1, 'Endless'], [0, 'Normal']], +T.energy], ['Ultimate', 'ult', [[1, 'Always ready'], [0, 'Normal']], +T.ult]]]; };
const arrows = () => { const b = document.querySelector('#msgRows [data-set=step]'), arrow = (v, sign, name) => `<button data-set="turn" data-v="${v}" aria-label="${name}" ${lessons(T)[T.step + v] ? '' : 'disabled'}>${sign}</button>`; if (!b) return; b.insertAdjacentHTML('beforebegin', arrow(-1, '&lt;', 'Lesson before')); b.insertAdjacentHTML('afterend', arrow(1, '&gt;', 'Next lesson')); };
function trainSet(k, v) { if (k === 'course') { if (lesson(T) ? v !== T.course : v !== 'free') { T.course = v; toStep(T, 0); } return; }
  if (k === 'turn') { k = 'step'; v = T.step + +v; } if (k === 'step') { if (tally) tally.skipped += Math.max(0, v - T.step); return toStep(T, +v); }
  T[k] = k === 'rival' ? v : v === '1'; T.count = T.done = T.t = 0; if (k === 'ult' && v === '0') g.p[0].ult = 0; }
