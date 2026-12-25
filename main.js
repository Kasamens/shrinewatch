{
const $ = i => document.getElementById(i), cv = $('cv'), c = cv.getContext('2d');
let W = 1280, H = 720, LY = [286, 460, 634], turned = false; // the view: 16:9 on a computer, the shape of the screen on a phone
let edge = 0; // room kept free at both sides for the joystick and the buttons
const X = x => edge + x * (W - 2 * edge) / 1000;
const lerp = (a, b, k) => a + (b - a) * k;
const AK = Object.keys(ARENAS), LEVELS = ['Gentle', 'Steady', 'Sharp', 'Fierce'], NAME = e => THROW[e].name;
let pick = { mode: 'arcade', a: 'fire', b: 'water', level: 0, arena: 0, pads: 0 };
try { Object.assign(pick, JSON.parse(localStorage.esPick2 || '{}')); } catch { }
const save = () => { try { localStorage.esPick2 = JSON.stringify(pick); } catch { } };

let net = null; // the online match, when there is one (see the end of this file)
let state = 'title', arena = 'dusk', ladder = null, T = null; // T: training, when it is on
let g, brains, wins = [0, 0], round = 1, phase = 'intro', phaseT = 0, view, tick = 0, freeze = 0, shake = 0, cut = null, drop = [0, 0, 0], shiftFlash = 0;
const touch = matchMedia('(pointer:coarse)').matches || /[?&]touch/.test(location.search);
const padsOn = () => touch && pick.pads !== 2 && pick.mode !== 'two' && !demo(); // on phones, pads: 0 joystick + swipe, 1 joystick + tap, 2 one-handed swipes
const demo = () => state === 'title' || state === 'select' || state === 'how' || state === 'online';
const isHuman = i => !demo() && (i === 0 || pick.mode === 'two');

/* ---------- input: keyboard ---------- */
const ARROWS = { ArrowUp: 'air', ArrowRight: 'fire', ArrowDown: 'earth', ArrowLeft: 'water' };
const KEYS1 = { KeyW: [0, 'up'], KeyS: [0, 'down'], Space: [0, 'ult'] }, KEYS2 = { KeyW: [0, 'up'], KeyS: [0, 'down'], KeyT: [0, 'air'], KeyH: [0, 'fire'], KeyG: [0, 'earth'], KeyF: [0, 'water'], KeyQ: [0, 'ult'], KeyI: [1, 'up'], KeyK: [1, 'down'], Slash: [1, 'ult'], Enter: [1, 'ult'] };
for (const k in ARROWS) { KEYS1[k] = [0, ARROWS[k]]; KEYS2[k] = [1, ARROWS[k]]; }
const buf = [{}, {}], held = [null, null], thrown = [null, null];
const press = (i, k) => { if (state !== 'fight') return; if (THROW[k]) { held[i] = thrown[i] = k; return; } buf[i][k] = 9; if (k === 'up') buf[i].down = 0; if (k === 'down') buf[i].up = 0; };
const release = (i, k) => { if (held[i] === k) held[i] = null; };
const clearInput = () => { for (const i of [0, 1]) { buf[i] = {}; held[i] = thrown[i] = null; } };
function human(i) { const b = buf[i], r = { throw: thrown[i], hold: held[i] }; thrown[i] = null; for (const k of ['up', 'down', 'ult']) { r[k] = b[k] > 0; if (b[k] > 0) b[k]--; } return r; }
const who = code => (pick.mode === 'two' ? KEYS2 : KEYS1)[code];
addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) { if (state === 'fight' || state === 'pause') togglePause(); else if (e.code === 'Escape' && (state === 'select' || state === 'how')) show('title'); else if (e.code === 'Escape' && state === 'online') $('onBack').click(); } return; }
  const k = who(e.code); if (!k || state !== 'fight') return; e.preventDefault(); if (!e.repeat) press(...k); });
addEventListener('keyup', e => { const k = who(e.code); if (k) release(...k); });
const stop = () => { if (net) clearInput(); else if (state === 'fight') togglePause(); };
addEventListener('blur', stop); document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, wakeAudio);

/* ---------- input: fingers (the reading of strokes is in touch.js) ---------- */
let lastTap = [0, 0]; const fingers = {}, ultReady = i => g && g.p[i].ult >= 100;
addEventListener('pointerdown', e => { if (state !== 'fight' || e.target.closest('button') || e.pointerType === 'mouse' && !touch) return; e.preventDefault();
  const [x, y] = local(e.clientX, e.clientY), now = performance.now();
  if (padsOn()) { const z = W / $('stage').clientWidth, P = padSpot(), k = pick.pads === 1 && padAt(x * z - P.x, y * z - P.y, P.r);
    if (k) { toss(k); fingers[e.pointerId] = { i: 0, pad: k }; return; }
    if (x * z < W * .4) { fingers[e.pointerId] = { i: 0, stick: newStick(x, y), x, y, t0: now, len: 0 }; return; } }
  if (padsOn()) steady();
  fingers[e.pointerId] = Object.assign(newStroke(x, y, now), { four: padsOn(), i: pick.mode === 'two' && x > $('stage').clientWidth / 2 ? 1 : 0 }); });
addEventListener('pointermove', e => { const f = fingers[e.pointerId]; if (!f || f.pad) return; const many = e.getCoalescedEvents?.() || [], [x, y] = local(e.clientX, e.clientY);
  if (f.stick) { f.len = Math.max(f.len, Math.hypot(x - f.x, y - f.y)); const k = stickMove(f.stick, x, y, performance.now()); if (k) press(0, k); return; }
  for (const q of many.length ? many : [e]) { const k = strokeMove(f, ...local(q.clientX, q.clientY), performance.now(), ultReady(f.i)); if (k) swiped(f, k); }
  if (ultReady(f.i) || f.k === 'ult') trail(x, y);
  if ((f.k === 'up' || f.k === 'down') && Math.hypot(f.cx - f.x, f.cy - f.y) > 96) { const i = f.i; Object.assign(f, newStroke(x, y, performance.now()), { i }); } }); // keep sliding to hop again
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { const f = fingers[e.pointerId]; if (!f) return; delete fingers[e.pointerId]; if (f.pad) { release(0, f.pad); return; } const k = n === 'pointerup' && !f.stick && strokeEnd(f), now = performance.now(); if (k) swiped(f, k);
  if (n === 'pointerup' && !k && !f.k && f.len < 14 && now - f.t0 < 260) { if (now - lastTap[f.i] < 340) { press(f.i, 'ult'); lastTap[f.i] = 0; } else lastTap[f.i] = now; } // double tap also fires the ultimate
  if (k || f.k) release(f.i, k || f.k); });
const settle = () => { for (const id in fingers) { const f = fingers[id], t = performance.now(); if (f.pad) continue; if (f.stick) { const k = stickMove(f.stick, f.stick.cx, f.stick.cy, t); if (k) press(0, k); continue; } const k = strokeRead(f, t, ultReady(f.i)); if (k) swiped(f, k); } };
const steady = () => { for (const id in fingers) if (fingers[id].stick) fingers[id].stick.at = Infinity; }; // the right thumb is busy: no repeat hops, they would cancel the throw
const toss = k => { steady(); press(0, k); };
const swiped = (f, k) => { if (!padsOn() || k === 'ult') press(f.i, k); else if (pick.pads === 0) toss(k); }; // with the buttons on, a stroke in the middle can only be the ultimate
const trail = (x, y) => { const z = W / $('stage').clientWidth; add({ t: 'd', x: x * z, y: y * z, vx: 0, vy: 0, s: 10, col: '#ffd25a', l: 22 }); };
document.addEventListener('touchmove', e => { if (state === 'fight') e.preventDefault(); }, { passive: false });
addEventListener('contextmenu', e => { if (state === 'fight') e.preventDefault(); });

/* ---------- match flow ---------- */
function startRound() { if (net?.on && !demo()) netRound(); else g = newRound(pick.a, ladder && !demo() ? ladder.list[ladder.at] : pick.b, (round * 3 + (ladder ? ladder.at : 0)) % 8);
  brains = [newBrain(2), newBrain(demo() ? 2 : ladder ? ladder.at : pick.level)];
  view = [0, 1].map(() => ({ an: 'idle', t: 0, act: null, block: 0, white: 0, empty: 0 })); fx = []; drop = [0, 0, 0]; freeze = 0; cut = null; if (T && !demo()) T = Object.assign(newTraining(), { step: T.step, rival: T.rival, energy: T.energy, ult: T.ult }); phase = demo() || T ? 'play' : 'intro'; phaseT = 0; shake = 0; clearInput(); }
function startMatch() { wins = [0, 0]; round = 1; arena = net?.on ? AK[net.arena] : ladder ? AK[ladder.at % 3] : AK[pick.arena]; paintArena(); show('fight'); startRound(); }
function endRound() { if (g.over < 2) wins[g.over]++; else { wins[0]++; wins[1]++; } phase = 'done'; phaseT = 0; if (!demo()) play('win', .5); }
const matchOver = () => Math.max(...wins) >= RULES.roundsToWin;
function afterRound() { if (demo()) { wins = [0, 0]; startRound(); return; }
  if (!matchOver()) { round++; startRound(); return; }
  const w = wins[0] === wins[1] ? 2 : wins[0] > wins[1] ? 0 : 1, foe = CLANS[g.p[1].clan].hero;
  let t, p, b = 'Rematch';
  if (w === 2) { t = 'Draw'; p = 'Both sides fell together.'; }
  else if (pick.mode === 'two') { t = `Player ${w + 1} wins`; p = `${CLANS[g.p[w].clan].hero} takes it ${wins[w]} to ${wins[1 - w]}.`; }
  else if (!w) { t = 'You win'; p = `${foe} is beaten, ${wins[0]} to ${wins[1]}.`; } else { t = 'You lose'; p = `${foe} takes it, ${wins[1]} to ${wins[0]}.`; }
  if (ladder) { if (!w) { if (ladder.at === 3) { t = 'Champion'; p = `${CLANS[pick.a].hero} has beaten all four fighters.`; b = 'Play again'; ladder.at = -1; } else { b = 'Next fight'; p += ` ${3 - ladder.at} to go.`; } } else b = 'Try again'; ladder.won = !w; }
  $('mt').textContent = t; $('mp').textContent = p; $('again').textContent = b; show('over'); if (net) netOver(); }
const newLadder = () => ({ at: 0, list: [...ELEMENTS.filter(e => e !== pick.a), pick.a] });
function again() { if (state === 'pause') return togglePause(); if (net) return netAgain(); if (ladder) { if (ladder.won) ladder.at++; ladder.won = false; } startMatch(); }
function padMenu() { $('padOpts').hidden = !touch || pick.mode === 'two' || state !== 'pause'; $('padOpts').innerHTML = CONTROLS.map((n, i) => `<button data-pads="${i}" aria-pressed="${pick.pads === i}">${n}</button>`).join(''); }
function togglePause() { if (net) net.link.send({ t: 'pause', on: state === 'fight' ? 1 : 0 }); if (state === 'fight') { $('mt').textContent = 'Paused'; $('mp').textContent = net ? 'Your friend waits until you resume.' : T ? 'Training settings' : 'Break two of three shrines to win the round.'; trainMenu(); $('again').textContent = 'Resume'; show('pause'); } else if (state === 'pause') { clearInput(); show('fight'); } }

/* ---------- events to effects ---------- */
const quake = n => { shake = Math.max(shake, n); };
const act = (i, an, len, from = 0) => { view[i].act = { an, len, from }; view[i].t = 0; };
function react(e) {
  const P = g.p[e.i], px = i => X(RULES.playerX[i]), sx = i => X(RULES.shrineX[i]), y = l => LY[l] - 60, dir = e.i ? -1 : 1, v = view[e.i], hum = (n, vol, r) => demo() || play(n, vol, r);
  if (e.k === 'hop') { hum('hop', .4); buf[e.i].up = buf[e.i].down = 0; v.act = null; }
  if (e.k === 'wind') { v.act = null; hum('hop', .25, .7); }
  if (e.k === 'empty') { v.empty = 24; hum('ui', .5, .6); }
  if (e.k === 'feint') { spark(px(e.i) + dir * 44, y(P.from), EC[e.el][0], 8, 4); floatText(px(e.i), y(P.from) - 70, 'Feint', '#c9c4d4', 22); }
  if (e.k === 'block') { v.act = null; v.block = 30; v.white = .6; hum('clash', .6, .6); freeze = Math.max(freeze, 4); quake(3); impact(e.el, px(e.i) + dir * 78, y(e.lane), 2.6, !e.i); spark(px(e.i) + dir * 46, y(e.lane), '#fff', 10, 6); floatText(px(e.i), y(e.lane) - 74, 'Blocked', '#d8e4f4', 22); }
  if (e.k === 'throw') { hum('shoot_' + e.el, e.big ? .8 : .5, e.big ? .8 : 1.1); act(e.i, 'throw', e.rec + 4, .3); spark(px(e.i) + dir * 56, y(P.lane), EC[e.el][2], e.big ? 14 : 5, e.big ? 8 : 4); if (e.big) quake(5); }
  if (e.k === 'charged') { hum('charged', .4); spark(px(e.i) + dir * 30, y(P.lane), EC[e.el][2], 14); }
  if (e.k === 'counter') { const x = X(e.x), yy = y(e.lane); impact(e.lost, x, yy, e.perfect ? 3 : 2.3, !e.i);
    if (e.perfect) { hum('reflect', .7); freeze = Math.max(freeze, 4); quake(5); spark(x, yy, '#fff', 12, 8); floatText(x + dir * 40, yy - 46, 'Perfect counter!', '#ffd25a', 30); } else { hum('clash', .4, 1.2); floatText(x, yy - 40, `${NAME(e.el)} beats ${NAME(e.lost)}`, EC[e.el][2], 22); } }
  if (e.k === 'clash') { const x = X(e.x); hum('clash', .5, .85); impact(e.el, x - 14, y(e.lane), 2.3); impact(e.el2 || e.el, x + 14, y(e.lane), 2.3, true); spark(x, y(e.lane), '#fff', 7); floatText(x, y(e.lane) - 40, e.win ? (e.win === 'charged' ? 'Charge breaks through!' : 'Ultimate breaks through!') : 'Cancelled', e.win ? '#ffd25a' : '#fff3d0', 22); }
  if (e.k === 'heal') { const x = sx(e.i); hum('heal', .3); for (let i = 0; i < 5; i++) add({ t: 'd', x: x + rand(-36, 36), y: LY[e.lane] - rand(10, 100), vx: 0, vy: -1.4, s: 6, col: EC.water[2], l: 30 }); }
  if (e.k === 'ult') { act(e.i, 'ult', 60); buf[e.i].ult = 0; hum('ult', .9); if (!demo()) cut = { i: e.i, el: e.el, t: 0 }; }
  if (e.k === 'quake') { hum('quake', .9); quake(18); for (const l of liveLanes(g)) for (const o of [-20, 70]) anim('earth_spike', sx(1 - e.i) + dir * -o, LY[l] - BASE.earth_spike * 2.6, 2.6, 0, 8, 4, !!e.i); }
  if (e.k === 'hit') { v.white = 1; v.act = null; hum('hit', .7); freeze = Math.max(freeze, e.heavy ? 8 : 4); quake(e.heavy ? 10 : 5); floatText(px(e.i), y(e.lane) - 74, e.combo > 1 ? `${e.combo} hit combo!` : e.why === 'crush' ? 'Guard broken!' : 'Punished!', e.i && isHuman(0) ? '#ffd25a' : '#ff8a5a', 32); impact(e.el, px(e.i) + dir * 50, y(e.lane), e.heavy ? 4 : 3, !e.i); spark(px(e.i), y(e.lane), EC[e.el][2], 8); }
  if (e.k === 'shrine') { const x = sx(e.i), big = e.dmg > 11, yy = LY[e.lane] - 82; hum('shrine', big ? .8 : .5, e.rate > 1 ? .8 : e.rate < 1 ? 1.3 : 1); quake(2 + e.dmg * .35); if (big) freeze = Math.max(freeze, 4);
    impact(e.el, x + dir * 22, yy, 2.2 + e.dmg * .06, !e.i); for (let i = 0; i < 2 + e.dmg / 5; i++) chunk(x, yy, g.s[e.i][e.lane].el);
    if (T && !demo()) floatText(x + dir * 40, yy - 30, `${Math.round(e.dmg)} damage`, '#fff3d0', 22);
    if (e.rate !== 1) floatText(x + dir * 40, yy - 56, e.rate > 1 ? 'Weak spot!' : 'Resisted', e.rate > 1 ? '#ffd25a' : '#c9c4d4', e.rate > 1 ? 26 : 22); }
  if (e.k === 'fall') { const x = sx(e.i), yy = LY[e.lane] - 70; hum('fall', 1); quake(20); freeze = 14; anim('explosion', x, yy, 4.5, 0, 6, 5); for (let i = 0; i < 14; i++) { chunk(x + rand(-30, 30), yy, g.s[e.i][e.lane].el, 13); chunk(x + rand(-60, 100) * dir, LY[e.lane], null, 9); } floatText(x + dir * 100, LY[e.lane] - 110, 'Shrine broken', '#ff8a5a', 32); }
  if (e.k === 'shift') { shiftFlash = 1; hum('shift', .6); for (const i of [0, 1]) for (const l of liveLanes(g)) spark(sx(i), LY[l] - 82, EC[g.s[i][l].el][2], 14, 7); }
}

/* ---------- one 60 Hz tick ---------- */
function update() {
  if (state === 'pause') return;
  tick++; shake = shake < .4 ? 0 : shake * .86;
  if (state === 'over') { stepFx(); pose(); return; }
  if (cut) { if (++cut.t > 48) cut = null; return; }
  if (freeze > 0) { freeze--; return; }
  phaseT++; stepFx(); shiftFlash = Math.max(0, shiftFlash - .03);
  g.dead.forEach((d, l) => { if (d) drop[l] = Math.min(1, drop[l] + .012); });
  if (phase === 'intro') { if (phaseT > 105) { phase = 'play'; phaseT = 0; clearInput(); } }
  else if (phase === 'play') {
    settle(); const tr = T && !demo(); if (tr) trainBefore(T, g);
    if (net?.on && !demo()) { if (!netStep()) { phaseT--; return; } } else step(g, [0, 1].map(i => isHuman(i) ? human(i) : tr ? trainRival(T, g, brains[1]) : think(brains[i], g, i))); g.ev.forEach(react);
    if (tr) { if (trainAfter(T, g)) play('heal', .7); coach(); }
    if (tick % 4 === 0) for (const s of g.shots) add({ t: 'd', x: X(s.x) - Math.sign(s.v) * 24, y: LY[s.lane] - 60 + rand(-8, 8), vx: 0, vy: s.el === 'earth' ? 1 : -.4, s: s.kind === 'shot' ? 5 : 8, col: EC[s.el][tick % 8 ? 0 : 2], l: 14 });
    if (tick % 10 === 0) for (const i of [0, 1]) g.s[i].forEach((s, l) => { if (s.burn > 0 && s.hp > 0) add({ t: 'd', x: X(RULES.shrineX[i]) + rand(-28, 28), y: LY[l] - rand(30, 90), vx: 0, vy: -1.6, s: 8, col: EC.fire[Math.random() < .5 ? 0 : 2], l: 24 }); });
    if (g.over !== null) endRound();
  } else if (phaseT > (demo() ? 100 : 150)) afterRound();
  pose();
}
const HOLD = { fire: [2, 7], water: [3, 9], air: [1, 4], earth: [3, 9] };
/* guard goes up when a shot this fighter can block is about to land */
const bracing = (p, i) => phase === 'play' && !p.wind && !p.rec && !p.quake && p.energy >= RULES.blockCost * CLANS[p.clan].block && g.shots.some(s => { const t = (RULES.playerX[i] - s.x) / s.v; return s.o !== i && !s.hit && s.lane === p.lane && s.kind === 'shot' && t > 0 && t < 30; });
/* choose each fighter's animation and frame */
function pose() { g.p.forEach((p, i) => { const v = view[i]; v.white = Math.max(0, v.white - .1); v.t++;
  const set = (an, n) => { if (v.an !== an) { v.an = an; v.t = 0; } v.n = n(SPR[p.clan][an].length); };
  if (phase === 'done' && g.over === 1 - i) set('death', N => Math.min(N - 1, v.t / 6));
  else if (p.stun > 0) v.block = 0, set('hit', N => Math.min(N - 1, v.t / 3.5));
  else if (p.mv > 0) set(p.mv > p.mvT / 2 ? 'up' : 'down', N => (v.t / 4) % N);
  else if (v.block > 0 || bracing(p, i)) { // the pack's own block poses: raise, hold while the shot comes in, lower after
    const N = SPR[p.clan].guard.length, [a, b] = HOLD[p.clan]; v.act = null; if (v.an !== 'guard') { v.an = 'guard'; v.t = 0; }
    v.n = v.block > 12 ? a + (tick >> 2) % (b - a + 1) : v.block > 0 ? Math.min(N - 1, b + (12 - v.block) / 12 * (N - b)) : Math.min(a, v.t / 3 * a / 2); if (v.block > 0) v.block--; }
  else if (v.act) { const a = v.act; if (v.an !== a.an) v.an = a.an; const k = a.from + (1 - a.from) * v.t / a.len, N = SPR[p.clan][a.an].length; v.n = k * N; if (k >= 1) v.act = null; }
  else if (p.wind) set('throw', N => Math.min(1, p.wt / THROW[p.wind].start) * N * .28);
  else if (phase === 'play' && p.rec > 0 && !p.quake) set('idle', () => 0);
  else set('idle', N => (v.t / 7) % N); }); }

/* ---------- drawing ---------- */
let bg, bgFor;
function paintArena() { if (imagesLeft) return; bg = document.createElement('canvas'); bg.width = Math.min(1800, cv.width || W); bg.height = Math.round(bg.width * H / W); const b = bg.getContext('2d'); b.scale(bg.width / W, bg.height / H); bgFor = W + 'x' + H; backdrop(b, W, H, arena); }
function render() {
  if (!g || imagesLeft) return; if (!bg) paintArena(); const S = cv.width / W;
  c.setTransform(S, 0, 0, S, 0, 0); c.globalAlpha = 1; c.drawImage(bg, 0, 0, W, H);
  c.save(); if (shake && !calm) c.translate(rand(-shake, shake) | 0, rand(-shake, shake) * .7 | 0);
  const fallY = l => LY[l] + drop[l] ** 2 * 620;
  for (let l = 0; l < 3; l++) if (drop[l] < 1) { ledge(c, fallY(l), false, W, edge); ledge(c, fallY(l), true, W, edge); }
  for (const i of [0, 1]) for (let l = 0; l < 3; l++) { if (drop[l] >= 1) continue; const s = g.s[i][l], x = X(RULES.shrineX[i]), y = fallY(l), k = s.hp / s.max, warn = g.shift < RULES.shiftWarn && phase === 'play';
    plinth(c, x, y, i); if (s.hp <= 0) continue; icon(c, s.el, x, y - 20, 32); const low = k < .35 && !calm ? rand(-2, 2) : 0;
    c.globalAlpha = warn && tick % 16 < 6 ? .35 : 1; crystal(c, s.el, x + low, y - 84 + Math.sin(tick / 26 + l) * 4, tick / (3 + 4 * k) + l * 7, 96 * (1 + shiftFlash * .4)); c.globalAlpha = 1; }
  for (const i of [0, 1]) for (const l of liveLanes(g)) plate(i, l, g.s[i][l]);
  g.p.forEach((p, i) => { const v = view[i], k = p.mv ? 1 - p.mv / p.mvT : 1, y = lerp(LY[p.from], LY[p.lane], k * k * (3 - 2 * k)) - (p.mv ? Math.sin(k * Math.PI) * 26 : 0), x = X(RULES.playerX[i]);
    if (g.dead[p.lane] && !p.mv) return;
    frame(c, p.clan, v.an, v.n || 0, x - (i ? -1 : 1) * 16 * (v.block / 30) ** 2 + (p.stun && !calm ? Math.sin(tick * 1.9) * 2 : 0), y + 2, 3, !!i, v.white > .4);
    if (p.wind) { const T = THROW[p.wind], z = .5 + Math.min(1, p.wt / T.start) * 1.2 + Math.min(1, p.charge / RULES.chargeTime) * 1.5; // the tell: which element, and how big
      frame(c, 'magic', BOLT[p.wind], (tick / 4 | 0) % 5, x + (i ? -46 : 46), y - 60, z, !!i); icon(c, p.wind, x, y - 158, 36); if (p.charge >= RULES.chargeTime && tick % 8 < 4) { c.fillStyle = '#fff'; c.fillRect(x - 22, y - 180, 44, 3); c.fillRect(x - 22, y - 139, 44, 3); } }
    if (!demo() && phase === 'play') orbs(p, v, x, y - 126); });
  for (const s of g.shots) shot(c, s, X(s.x), LY[s.lane] - 60, LY[s.lane] + 4, tick);
  drawFx(c); c.restore();
  if (!demo()) { hud(); banner(); if (cut) cutIn(); if (net) netNote(); }
}
/* energy: three pips above the head, one per throw */
function orbs(p, v, x, y) { if (v.empty > 0) v.empty--; for (let n = 0; n < RULES.energy; n++) { const k = Math.max(0, Math.min(1, p.energy - n)), q = x + (n - 1) * 20 - 8; c.fillStyle = v.empty > 0 && v.empty % 8 > 3 ? '#ff5a3a' : INK; c.fillRect(q - 2, y - 2, 18, 12); c.fillStyle = '#4b4459'; c.fillRect(q, y, 14, 8); c.fillStyle = k === 1 ? '#ffe28a' : '#a58a4a'; c.fillRect(q, y, Math.round(14 * k), 8); } }
const weakTo = el => ELEMENTS.filter(e => beats(e, el));
const bar = (x, y, w, h, k, col, light, right) => { c.fillStyle = INK; c.fillRect(x - 4, y - 4, w + 8, h + 8); c.fillStyle = '#3b3548'; c.fillRect(x, y, w, h); const n = Math.round(w * Math.max(0, Math.min(1, k))), a = right ? x + w - n : x; c.fillStyle = col; c.fillRect(a, y, n, h); c.fillStyle = light; c.fillRect(a, y, n, 4); };
function plate(i, l, s) { const x = X(RULES.shrineX[i]), y = LY[l] + 26, k = s.hp / s.max, E = EC[s.el]; bar(x - 56, y, 112, 12, k, k < .35 && tick % 20 < 10 ? '#fff' : E[0], E[2], i);
  if (demo() || !isHuman(1 - i)) return; weakTo(s.el).forEach(e => { const q = x + (i ? -84 : 152); c.fillStyle = INK; c.fillRect(q - 17, y - 11, 34, 34); icon(c, e, q, y + 6, 32); label(c, 'weak to', i ? q - 24 : x + 66, y + 12, 18, '#fff3d0', i ? 'right' : 'left'); }); }
const helped = () => isHuman(0) && pick.mode !== 'two' && !net && (!!T || brains[1].level === 0); // light up the right counter
const ARROW = { fire: 0, earth: 1, water: 2, air: 3 }; // quarter turns, 0 = right
function arrow(x, y, turn, col, big = 0) { c.save(); c.translate(x, y); c.rotate(turn * Math.PI / 2 - (touch && !big ? Math.PI / 4 : 0)); if (big) c.scale(big, big); c.fillStyle = col; for (const [a, b, w, h] of [[-9, -2, 12, 4], [3, -8, 3, 16], [6, -5, 3, 10], [9, -2, 3, 4]]) c.fillRect(a, b, w, h); c.restore(); }
/* the joystick on the left and the four buttons on the right, laid out like the arrow keys */
const padSpot = () => ({ x: W - edge / 2 - 4, y: H - 190, r: 82 });
function pads(inc) { const P = padSpot(), f = Object.values(fingers).find(f => f.stick), z = W / $('stage').clientWidth, sx = f ? f.stick.x * z : edge / 2 + 4, sy = f ? f.stick.y * z : P.y, dy = f ? Math.max(-STICK.reach, Math.min(STICK.reach, f.stick.cy - f.stick.y)) * z : 0;
  c.save(); c.fillStyle = '#17141f99'; c.fillRect(sx - 44, sy - 118, 88, 236); c.fillStyle = '#4b4459'; c.fillRect(sx - 4, sy - 70, 8, 140);
  arrow(sx, sy - 94, 3, '#fff3d0', 1.4); arrow(sx, sy + 94, 1, '#fff3d0', 1.4);
  c.fillStyle = INK; c.fillRect(sx - 40, sy + dy - 40, 80, 80); c.fillStyle = f ? '#ffd25a' : '#d8d2e2'; c.fillRect(sx - 34, sy + dy - 34, 68, 68); c.fillStyle = f ? '#c98a2a' : '#8d869c'; c.fillRect(sx - 34, sy + dy + 22, 68, 12);
  if (pick.pads === 0) { c.fillStyle = '#17141f99'; c.fillRect(P.x - 36, P.y - 112, 72, 224); c.fillRect(P.x - 112, P.y - 36, 224, 72); }
  for (const [e, a, b] of [['air', 0, -1], ['fire', 1, 0], ['earth', 0, 1], ['water', -1, 0]]) { const x = P.x + a * P.r, y = P.y + b * P.r, on = held[0] === e, low = g.p[0].energy < 1;
    if (pick.pads === 0) { if (on || inc && beats(e, inc.el)) { c.fillStyle = on ? '#fff' : '#ffd25a'; c.fillRect(x - 30, y - 30, 60, 60); c.fillStyle = '#2b2636'; c.fillRect(x - 26, y - 26, 52, 52); } if (low) c.globalAlpha = .45; icon(c, e, x, y, 44); arrow(P.x + a * 36, P.y + b * 36, ARROW[e], EC[e][2], 1.2); c.globalAlpha = 1; continue; } // swiping: a guide, not buttons
    c.fillStyle = inc && beats(e, inc.el) ? '#ffd25a' : on ? '#fff' : INK; c.fillRect(x - 42, y - 42, 84, 84); c.fillStyle = on ? EC[e][1] : '#2b2636'; c.fillRect(x - 37, y - 37, 74, 74); icon(c, e, x, y, 56); if (low) { c.fillStyle = '#17141f99'; c.fillRect(x - 37, y - 37, 74, 74); } }
  c.restore(); }
function compass() { const inc = helped() && g.shots.filter(s => s.o === 1 && !s.hit && s.lane === g.p[0].lane).sort((a, b) => a.x - b.x)[0];
  if (padsOn()) return pads(inc); c.save(); c.translate(W / 2, H - 40);
  ['water', 'air', 'earth', 'fire'].forEach((e, n) => { const x = (n - 1.5) * 72, y = 0, on = held[0] === e, low = g.p[0].energy < 1, tip = inc && beats(e, inc.el); c.fillStyle = tip ? '#ffd25a' : on ? '#fff' : INK; c.fillRect(x - 33, y - 24, 66, 48); c.fillStyle = '#2b2636'; c.fillRect(x - 29, y - 20, 58, 40); icon(c, e, x + 11, y, 36); arrow(x - 17, y, ARROW[e], EC[e][2]); if (low) { c.fillStyle = '#17141f99'; c.fillRect(x - 29, y - 20, 58, 40); } }); c.restore(); }
function hud() {
  for (const i of [0, 1]) { const p = g.p[i], E = EC[p.clan], f = CLANS[p.clan], x = i ? W - 24 : 24, d = i ? -1 : 1, al = i ? 'right' : 'left', full = p.ult >= 100;
    label(c, f.hero, x, 46, 38, E[0], al); const nw = c.measureText(f.hero).width + 14;
    label(c, pick.mode === 'two' ? `player ${i + 1}` : i ? net ? 'friend' : 'rival' : 'you', x + d * nw, 46, 20, '#fff3d0', al); if (!full && !(T && touch)) label(c, f.name, x + d * 300, 106, 20, E[2], i ? 'left' : 'right');
    if (!T) for (let k = 0; k < RULES.roundsToWin; k++) { const q = x + d * (292 + k * 28); c.fillStyle = INK; c.fillRect(q - 12, 22, 24, 24); c.fillStyle = k < wins[i] ? '#ffd25a' : '#4b4459'; c.fillRect(q - 7, 27, 14, 14); }
    bar(i ? x - 300 : x, 64, 300, 14, p.ult / 100, full && tick % 16 < 8 ? '#fff' : E[0], E[2], i);
    label(c, full ? f.ult + (isHuman(i) ? touch ? ': draw a circle' : pick.mode === 'two' ? (i ? ': Enter' : ': Q') : ': Space' : ' ready') : f.ult, x, 108, 22, full ? '#ffd25a' : '#d8d2e2', al); }
  if (T) { compass(); return; }
  const sd = g.t < RULES.suddenDeath; label(c, Math.ceil(g.t / 60), W / 2, 58, 56, sd ? '#ff6a4a' : '#fff3d0', 'center');
  const warn = g.shift < RULES.shiftWarn; bar(W / 2 - 96, 74, 192, 8, g.shift / RULES.shiftEvery, warn && tick % 14 < 7 ? '#fff' : '#ffb84a', '#ffe0a0');
  label(c, sd ? `Sudden death: damage x${sudden(g).toFixed(1)}` : warn ? 'Shrines are shifting!' : 'Next shrine shift', W / 2, 112, 22, sd ? '#ff9a7a' : '#fff3d0', 'center');
  if (pick.mode !== 'two') compass();
}
const TIPS = ['Standing still guards your lane. It costs half a pip.', 'Watch the wind-up: it shows which element is coming.', 'Hit a rival who is winding up and the shot reaches the shrine too.', 'Hold a throw to break a guard.', 'Start a throw, then move, to fake them out.', 'Keep one pip back for a counter.'];
const fit = (s, size) => { c.font = `600 ${size}px "Pixelify Sans",monospace`; return Math.min(size, size * (W - 50) / c.measureText(s).width); };
function banner() { if (T) return; let s = '', sub = ''; c.save(); c.translate(0, (H - 720) / 2);
  if (phase === 'intro') { if (phaseT < 70) { s = ladder ? `Fight ${ladder.at + 1}, round ${round}` : `Round ${round}`; sub = `${CLANS[g.p[0].clan].hero} v ${CLANS[g.p[1].clan].hero}`; } else s = 'Fight!'; label(c, TIPS[(round - 1 + (ladder ? ladder.at * 2 : 0)) % TIPS.length], W / 2, 480, fit(TIPS[(round - 1 + (ladder ? ladder.at * 2 : 0)) % TIPS.length], 28), '#fff3d0', 'center'); }
  if (phase === 'done') { s = g.over === 2 ? 'Double break' : pick.mode === 'two' ? `Player ${g.over + 1} takes it` : g.over ? 'Round lost' : 'Round won'; sub = g.t <= 0 ? 'Time up: most shrine health wins' : 'Two shrines broken'; }
  if (!s) { c.restore(); return; } c.fillStyle = INK; c.fillRect(0, 296, W, 136); c.fillStyle = '#ffb84a'; c.fillRect(0, 302, W, 4); c.fillRect(0, 422, W, 4);
  label(c, s, W / 2, sub ? 368 : 388, fit(s, 72), '#fff3d0', 'center'); if (sub) label(c, sub, W / 2, 408, 28, '#ffd25a', 'center'); c.restore(); }
function cutIn() { const { i, el, t } = cut, E = EC[el], k = calm ? 1 : Math.min(1, t / 7), out = calm ? 0 : Math.max(0, (t - 41) / 7), d = i ? -1 : 1; c.save(); c.fillStyle = '#17141fb0'; c.fillRect(0, 0, W, H); c.translate(-d * (1 - k) * W + d * out * W | 0, (H - 720) / 2);
  c.fillStyle = INK; c.fillRect(-20, 196, W + 40, 328); c.fillStyle = E[1]; c.fillRect(-20, 208, W + 40, 304); c.beginPath(); c.rect(-20, 208, W + 40, 304); c.clip(); c.fillStyle = E[0]; for (let n = 0; n < 14; n++) { const o = (n * 173 + t * 60) % (W + 420) - 420; c.fillRect(i ? W - o - 300 : o, 216 + n * 22, 300, 8); }
  frame(c, el, 'idle', t / 7 % SPR[el].idle.length, i ? W - 320 : 320, 570, 8, !!i); label(c, CLANS[el].ult, i ? W * .31 : W * .69, 392, 96, '#fff', 'center'); c.restore(); }

/* ---------- layout and menus ---------- */
/* Phones always play sideways. If the app keeps the page upright, the page turns itself and the player turns the phone. */
const local = (x, y) => turned ? [y, innerWidth - x] : [x, y];
function shape() { const st = $('stage'); turned = touch && innerHeight > innerWidth; document.documentElement.classList.toggle('turned', turned);
  const w = st.clientWidth, h = st.clientHeight; if (!touch || !w || !h) return [w, h]; const a = w / h;
  const on = padsOn(); edge = on ? 250 : 0; W = Math.max(on ? 1500 : 1280, Math.round(720 * a)); H = Math.round(W / a); const gap = 174 + Math.min(60, (H - 720) * .2); LY = [0, 1, 2].map(l => Math.round(H - 86 - gap * (2 - l) - (H - 720) * .2)); return [w, h]; }
function size() { const [sw, sh] = shape(); if (!sw || !sh) return;
  const w = touch ? sw : demo() ? Math.max(sw, sh * W / H) : Math.max(200, Math.min(sw, sh * W / H));
  cv.style.width = w + 'px'; cv.style.height = w * H / W + 'px'; const px = Math.round(Math.min(1920, Math.max(640, w * Math.min(2.5, devicePixelRatio || 1)))), py = Math.round(px * H / W);
  if (cv.width !== px || cv.height !== py) { cv.width = px; cv.height = py; } if (bgFor !== W + 'x' + H || bg && bg.width !== Math.min(1800, px)) paintArena(); render(); }
addEventListener('resize', size);
function show(s) { state = s; const f = s === 'fight' || s === 'pause' || s === 'over'; document.body.className = (f ? 'fight' : 'menu') + (touch ? ' touch' : '') + (T && f ? ' training' : '');
  for (const k of ['title', 'select', 'how', 'online']) $(k).hidden = s !== k; $('msg').hidden = !(s === 'pause' || s === 'over'); $('tools').hidden = s !== 'fight'; padMenu(); netFighters(); $('coach').hidden = !(T && s === 'fight'); $('trainOpts').hidden = !(T && s === 'pause');
  const b = { title: '[data-mode]', select: '#go', how: '#howBack', online: '#invite', pause: '#again', over: '#again' }[s]; if (b) document.querySelector(b).focus({ preventScroll: true }); else document.activeElement?.blur(); requestAnimationFrame(size); }
let who2 = 0; const CONTROLS = ['Joystick + swipe', 'Joystick + tap', 'One-handed'];
function menuSelect() { const two = pick.mode === 'two', onl = pick.mode === 'online', arc = pick.mode === 'arcade' || onl; $('go').textContent = onl ? 'Next' : 'Fight';
  $('selTitle').textContent = two ? `Player ${who2 + 1}, choose your fighter` : who2 ? 'Choose your rival' : 'Choose your fighter';
  $('cards').innerHTML = ELEMENTS.map(e => { const f = CLANS[e], on = pick[who2 ? 'b' : 'a'] === e, tag = arc ? (pick.a === e ? 'You' : '') : [pick.a === e ? (two ? 'P1' : 'You') : '', pick.b === e ? (two ? 'P2' : 'Rival') : ''].filter(Boolean).join(' + '); return `<button data-el="${e}" aria-pressed="${on}" style="--c:${EC[e][1]}"><canvas width="260" height="190"></canvas>${tag ? `<i>${tag}</i>` : ''}<b>${f.hero}</b><u>${f.name}</u><span><em>${f.perk}.</em> ${f.text}</span></button>`; }).join(''); drawCards();
  const seg = (k, list) => `<div>${list.map((n, i) => `<button data-opt="${k}" data-v="${i}" aria-pressed="${pick[k] === i}">${n}</button>`).join('')}</div>`;
  $('opts').innerHTML = (touch && !two ? seg('pads', CONTROLS) : '') + (arc ? onl && !joinCode ? seg('arena', AK.map(k => ARENAS[k][0])) : '' : `<div>${[0, 1].map(i => `<button data-who="${i}" aria-pressed="${who2 === i}">${two ? 'Player ' + (i + 1) : i ? 'Pick rival' : 'Pick yours'}</button>`).join('')}</div>` + (two || pick.mode === 'train' ? '' : seg('level', LEVELS)) + seg('arena', AK.map(k => ARENAS[k][0]))); }
function drawCards() { if (imagesLeft) return; document.querySelectorAll('#cards canvas').forEach((q, i) => { const x = q.getContext('2d'), e = ELEMENTS[i], on = pick[who2 ? 'b' : 'a'] === e, A = SPR[e][on ? 'throw' : 'idle'], n = on ? Math.max(0, (tick / 6) % (A.length + 8) - 8) : (tick / 8) % A.length; x.clearRect(0, 0, 260, 190); frame(x, e, on ? 'throw' : 'idle', n, 112, 184, 3); }); }
$('cards').onclick = e => { const b = e.target.closest('[data-el]'); if (!b) return; const el = b.dataset.el; pick[who2 ? 'b' : 'a'] = el; play('ui'); if (pick.mode !== 'arcade' && pick.mode !== 'online' && !who2) who2 = 1; save(); menuSelect(); document.querySelector(`[data-el=${el}]`).focus(); };
$('opts').onclick = e => { const d = e.target.dataset; if (d.who) who2 = +d.who; else if (d.opt) pick[d.opt] = +d.v; else return; play('ui'); save(); if (d.opt === 'arena') { arena = AK[pick.arena]; paintArena(); } menuSelect(); document.querySelector(d.who ? `[data-who="${d.who}"]` : `[data-opt=${d.opt}][data-v="${d.v}"]`).focus(); };
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { pick.mode = b.dataset.mode; who2 = 0; save(); menuSelect(); show('select'); });
$('howBtn').onclick = () => show('how'); $('howBack').onclick = $('back').onclick = () => show('title');
$('go').onclick = () => { if (pick.mode === 'online') return netLobby(); T = pick.mode === 'train' ? newTraining() : null; ladder = pick.mode === 'arcade' ? newLadder() : null; startMatch(); };
$('again').onclick = again; $('pause').onclick = togglePause; $('quit').onclick = () => { netLeave(); joinCode = ''; ladder = T = null; wins = [0, 0]; round = 1; show('title'); startRound(); };
const muteText = () => $('mute').textContent = audio.muted ? 'Unmute' : 'Mute'; $('mute').onclick = () => { setMute(!audio.muted); muteText(); $('mute').blur(); }; muteText();
const row = (r, h) => `<tr>${r.map(x => `<${h || 'td'}>${x}</${h || 'td'}>`).join('')}</tr>`;
function fillHow() { const pic = Object.fromEntries(ELEMENTS.map(e => [e, `<img src="${iconURL(e)}" alt="">${NAME(e)}`]));
  $('beats').innerHTML = ELEMENTS.map(e => row([pic[e], 'counters', pic[COUNTERS[e]]])).join('');
  $('keys').innerHTML = touch ? row(['', 'Joystick', 'One-handed'], 'th') + [['Move', 'Left thumb up or down', 'Swipe up or down'], [pic.air, 'Swipe or tap up', 'Swipe up and left'], [pic.fire, 'Swipe or tap right', 'Swipe up and right'], [pic.earth, 'Swipe or tap down', 'Swipe down and right'], [pic.water, 'Swipe or tap left', 'Swipe down and left']].map(r => row(r)).join('')
      + '<tr><td colspan="3"><b>Charge:</b> keep your finger down, then let go. <b>Feint:</b> move during your wind-up. <b>Ultimate:</b> when the bar is full, draw a full circle or double tap. Two players on one phone use one-handed swipes, each on one half. Pick your controls before a fight or on the pause screen.</td></tr>'
    : row(['Action', 'One player', 'Two: player 1', 'Two: player 2'], 'th') + [['Move', 'W, S', 'W, S', 'I, K'], [pic.air, 'Up arrow', 'T', 'Up arrow'], [pic.fire, 'Right arrow', 'H', 'Right arrow'], [pic.earth, 'Down arrow', 'G', 'Down arrow'], [pic.water, 'Left arrow', 'F', 'Left arrow'], ['Ultimate', 'Space', 'Q', 'Enter'], ['Pause', 'P', 'P', 'P']].map(r => row(r)).join('') + '<tr><td colspan="4">Hold a throw key to charge it. Press W or S during your wind-up to feint.</td></tr>';
}
if (touch) document.querySelector('[data-mode=two]').textContent = 'Two players, one screen';
$('padOpts').onclick = e => { const n = e.target.dataset.pads; if (n === undefined) return; pick.pads = +n; save(); play('ui'); clearInput(); padMenu(); if (T) { said = ''; coach(); } size(); document.querySelector(`[data-pads="${n}"]`).focus(); };
/* training: the lesson card, and the settings on the pause screen */
let said = '';
function coach() { const L = lesson(T), text = L ? (touch && (padsOn() && (pick.pads ? L.tap : L.slide) || L.swipe) || L.key) : T.rival === 'fights' ? 'Your rival fights back. Shrines repair themselves.' : 'Try anything. Shrines repair themselves.', head = L ? `${T.step + 1} of ${LESSONS.length}: ${L.name}` : 'Free practice', note = L ? (T.done ? 'Done!' : `${T.count} of ${L.need}`) : '';
  const now = head + text + note; if (now === said) return; said = now; $('ch').textContent = head; $('ct').textContent = text; $('cn').textContent = note; $('coach').classList.toggle('done', !!T.done); $('skip').textContent = L ? 'Skip' : 'Settings'; }
$('skip').onclick = () => { $('skip').blur(); if (!lesson(T)) return togglePause(); T.step++; T.count = T.done = T.t = 0; T.seen.clear(); coach(); };
function trainMenu() { if (!T) return; const b = (k, v, on, n) => `<button data-t="${k}" data-v="${v}" aria-pressed="${on}">${n}</button>`;
  $('trainOpts').innerHTML = `<div><b>Rival</b>${Object.keys(RIVALS).map(k => b('rival', k, !lesson(T) && T.rival === k, RIVALS[k])).join('')}</div><div><b>Your energy</b>${b('energy', 1, T.energy, 'Endless')}${b('energy', '', !T.energy, 'Normal')}</div><div><b>Your ultimate</b>${b('ult', 1, T.ult, 'Always ready')}${b('ult', '', !T.ult, 'Normal')}</div><div>${b('lessons', 1, false, 'Restart lessons')}</div>`; }
$('trainOpts').onclick = e => { const d = e.target.dataset; if (!d.t) return; play('ui'); if (d.t === 'lessons') { T.step = 0; startRound(); return togglePause(); }
  if (d.t === 'rival') T.rival = d.v; else T[d.t] = !!d.v; T.step = LESSONS.length; T.count = T.done = T.t = 0; if (d.t === 'ult' && !d.v) g.p[0].ult = 0; coach(); trainMenu(); document.querySelector(`[data-t=${d.t}][data-v="${d.v}"]`).focus(); }; // changing a setting starts free practice

/* ---------- online: play a friend (the connection and the lockstep are in online.js) ---------- */
let joinCode = (location.search.match(/[?&]play=(\d{6})\b/) || [])[1] || '', typed = '';
const online = !!document.querySelector('meta[name=online]'), okEl = e => ELEMENTS.includes(e);
/* net: link, host, side (0 host, 1 guest), on (a match runs), lock, real (the game as the host sees it), els, arena */
function netRound() { net.real = newRound(net.els[0], net.els[1], (round * 3 + net.match) % 8); net.presses = [newPress(), newPress()]; if (round > 1 || net.lock.f) net.lock.nextPart(); net.sums = {}; net.wait = 0; g = seenFrom(net.real, net.side); }
const netInput = () => { const r = { throw: thrown[0], hold: held[0], up: buf[0].up > 0, down: buf[0].down > 0, ult: buf[0].ult > 0 }; thrown[0] = null; buf[0] = {}; return packInput(r); };
function netStep() { const r = net.lock.frame(netInput); if (!r) { if (++net.wait % 6 === 0) net.lock.flush(); return false; } net.wait = 0;
  const both = net.side ? [r[1], r[0]] : r; step(net.real, both.map((n, i) => lastPress(net.presses[i], readInput(n)))); usedPress(net.presses, net.real.ev); g = seenFrom(net.real, net.side);
  if (net.lock.f % 120 === 0) { const f = net.lock.f, h = fingerprint(net.real), k = net.lock.part + ':' + f; net.link.send({ t: 'sum', n: net.match, k, h }); netSum(k, h); } return true; }
function netSum(k, h) { if (net.sums[k] === undefined) net.sums[k] = h; else if (net.sums[k] !== h) netEnd('Out of step', 'The two games no longer matched, so the fight was stopped.'); }
function netLobby() { ladder = T = null; typed = ''; show('online'); if (joinCode) netOpen(joinCode, false); else netShow('choose'); }
function netShow(k, note) { $('onChoose').hidden = k !== 'choose'; $('onCode').hidden = k !== 'invite'; $('onNote').textContent = note || ''; $('typed').textContent = (typed + '______').slice(0, 6).split('').join(' '); $('join').disabled = typed.length < 6; }
const netURL = () => location.href.split(/[?#]/)[0] + '?play=' + net.link.code;
function netOpen(code, host) { netLeave(); const link = new Link(code, host, (k, d) => { if (net?.link === link) netHear(k, d); }); net = { early: [], link, host, side: host ? 0 : 1, on: false, match: 0, theirs: null, meReady: false, sums: {}, wait: 0, friendPaused: false, halt: every(() => keepGoing(), 16) };
  if (host) { $('code').textContent = code.slice(0, 3) + ' ' + code.slice(3); netShow('invite', 'Getting your code ready...'); } else netShow('join', 'Looking for your friend...'); }
function netHear(k, d) {
  if (k === 'waiting') netShow('invite', 'Waiting for your friend. Keep this page open.');
  if (k === 'trouble' && state === 'online') { if (d === 'browser-incompatible') return netShow(net.host ? 'invite' : 'join', 'This browser cannot connect to another player. Try a current Safari, Chrome, Edge or Firefox.');
    netShow(net.host ? 'invite' : 'join', d === 'peer-unavailable' ? 'Your friend is not there yet. Ask them to keep the game open. Still trying...' : d === 'unavailable-id' ? 'Reopening your code...' : d === 'slow' ? 'Found your friend, but the connection is slow to open. Still trying...' : 'No connection yet. Still trying...'); }
  if (k === 'open') { net.theirs = null; netShow(net.host ? 'invite' : 'join', 'Friend found. Starting...'); netHello(state === 'online'); }
  if (k === 'lost' && (net.on || state === 'over')) netEnd('Connection lost', 'Your friend is no longer connected.'); else if (k === 'lost') { netShow(net.host ? 'invite' : 'join', 'Connection lost. Still trying...'); if (!net.host) net.link.again(); }
  if (k !== 'message') return;
  if (d.t === 'hi' && okEl(d.el)) { if (d.v !== gameVersion()) return netEnd('Different versions', 'One of you has an older version of the game. Both reload the page, then try again.'); net.theirs = { el: d.el, ready: !!d.ready }; if (state === 'over' && net.theirs.ready && !net.meReady) $('mp').textContent = 'Your friend wants a rematch.'; netTry(); }
  if (d.t === 'start' && !net.host && okEl(d.a) && okEl(d.b) && d.arena >= 0 && d.arena < 3 && d.arena % 1 === 0 && d.delay >= 3 && d.delay <= 20 && d.delay % 1 === 0 && d.match === net.match + 1) netStart(d);
  if (d.t === 'in' && net.lock && d.n === net.match) net.lock.get(d); else if (d.t === 'in' && d.n === net.match + 1) net.early.push(d);
  if (d.t === 'sum' && net.on && d.n === net.match) netSum(String(d.k), d.h);
  if (d.t === 'pause' || d.t === 'away') net.friendPaused = !!d.on;
  if (d.t === 'full') { netLeave(); show('online'); netShow('choose', 'Someone else is already playing with this code.'); joinCode = ''; }
  if (d.t === 'bye') netEnd('Your friend left', 'The match is over.'); }
function netHello(ready) { net.meReady = ready; net.link.send({ t: 'hi', v: gameVersion(), el: pick.a, ready }); netTry(); }
/* the host starts once both are ready and the trip time has been measured */
function netTry() { if (!net.host || net.on || !net.meReady || !net.theirs?.ready || net.soon) return; const n = net; n.soon = setTimeout(() => { n.soon = 0; if (net !== n || !n.link.conn?.open || !n.meReady || !n.theirs?.ready) return;
  const d = { t: 'start', a: pick.a, b: n.theirs.el, arena: pick.arena, delay: n.link.delay(), match: n.match + 1 }; n.link.send(d); netStart(d); }, 900); }
function netStart(d) { net.match = d.match; net.els = [d.a, d.b]; net.arena = d.arena; net.on = true; net.meReady = false; net.theirs = null; net.friendPaused = false; const n = net, m = d.match;
  net.lock = new Lockstep(d.delay, x => n.link.send({ ...x, n: m })); startMatch(); for (const x of net.early || []) if (x.n === m) net.lock.get(x); net.early = []; }
function netOver() { net.on = false; $('mp').textContent += net.theirs?.ready ? ' Your friend wants a rematch.' : ''; $('again').textContent = 'Rematch'; netFighters(); }
function netFighters() { const on = !!net && state === 'over' && !!net.link.conn; $('netOpts').hidden = !on; if (on) $('netOpts').innerHTML = ELEMENTS.map(e => `<button data-hero="${e}" aria-pressed="${pick.a === e}">${CLANS[e].hero}</button>`).join(''); }
$('netOpts').onclick = e => { const h = e.target.dataset.hero; if (!h || !net) return; pick.a = h; save(); play('ui'); netFighters(); if (net.meReady) netHello(true); };
function netAgain() { if (!net.link.conn?.open) { const { code, host } = net.link; show('online'); return netOpen(code, host); } $('mp').textContent = 'Waiting for your friend...'; netHello(true); }
function netEnd(t, p) { if (!net) return; const n = net; if (state === 'online') { netLeave(); netShow('choose', t + '. ' + p); return; } n.on = false; n.link.end(); n.link.conn = null; cut = null; if (state === 'over') $('mp').textContent = p; else { $('mt').textContent = t; $('mp').textContent = p; } $('again').textContent = n.host ? 'Invite again' : 'Join again'; show('over'); }
function netLeave() { if (!net) return; const n = net; net = null; n.halt(); clearTimeout(n.soon); n.link.end(); }
function netNote() { const away = net.friendPaused && net.on, s = away ? 'Your friend paused the game' : net.wait > 40 ? 'Waiting for your friend...' : ''; if (!s || state !== 'fight') return; c.fillStyle = '#17141fd0'; c.fillRect(0, H / 2 - 44, W, 80); label(c, s, W / 2, H / 2 + 8, fit(s, 40), '#fff3d0', 'center'); }
document.addEventListener('visibilitychange', () => net?.link.send({ t: 'away', on: document.hidden ? 1 : 0 }));
addEventListener('pagehide', () => net?.link.send({ t: 'bye' })); // closed the page: tell the friend at once
$('keypad').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(n => `<button data-n="${n}">${n}</button>`).join('') + '<button data-n="x" aria-label="Delete last digit">Del</button>';
const digit = n => { typed = n === 'x' ? typed.slice(0, -1) : (typed + n).slice(0, 6); netShow('choose'); };
$('keypad').onclick = e => { const n = e.target.dataset.n; if (n) digit(n); };
addEventListener('keydown', e => { if (state !== 'online' || $('onChoose').hidden || e.ctrlKey || e.metaKey) return; if (/^\d$/.test(e.key)) digit(e.key); else if (e.key === 'Backspace') digit('x'); });
addEventListener('paste', e => { if (state !== 'online' || $('onChoose').hidden) return; const m = (e.clipboardData?.getData('text') || '').replace(/\s/g, '').match(/\d{6}/); if (m) { typed = m[0]; netShow('choose'); } });
$('invite').onclick = () => netOpen(newCode(), true); $('join').onclick = () => { if (typed.length === 6) netOpen(typed, false); };
$('onBack').onclick = () => { netLeave(); joinCode = ''; menuSelect(); show('select'); };
$('share').onclick = async () => { const url = netURL(); if (navigator.share && touch) { try { await navigator.share({ title: 'Schreinwacht', text: 'Fight me in Schreinwacht!', url }); } catch { } return; } try { await navigator.clipboard.writeText(url); $('share').textContent = 'Link copied'; } catch { $('onNote').textContent = url; } setTimeout(() => { $('share').textContent = shareText; }, 2500); };
const shareText = $('share').textContent = touch && navigator.share ? 'Send the link' : 'Copy the link';
if (online) document.querySelector('[data-mode=online]').hidden = false;

let last = 0, acc = 0, drawn = 0;
const advance = t => { acc += Math.max(0, Math.min(100, t - last)); last = t; while (acc >= 1000 / 60) { update(); acc -= 1000 / 60; } };
/* an online match goes on when the browser stops drawing a covered page; a page that knows it is hidden tells the friend and waits */
const keepGoing = () => { const t = performance.now(); if (net?.on && !document.hidden && t - drawn > 60) advance(t); };
function loop(t) { drawn = performance.now(); advance(t); render(); if (state === 'select' && tick % 3 === 0) drawCards(); requestAnimationFrame(loop); }
const boot = d => { if (d?.pick) Object.assign(pick, d.pick); if (d?.ladder !== undefined) { ladder = d.ladder; T = pick.mode === 'train' ? newTraining() : null; startMatch(); wins = d.wins; round = d.round; startRound(); togglePause(); } else { startRound(); if (joinCode && online) { pick.mode = 'online'; menuSelect(); show('select'); } else show('title'); for (let i = 0; i < 260; i++) step(g, [think(brains[0], g, 0), think(brains[1], g, 1)]); if (g.over !== null) startRound(); }
  const ready = () => { fillHow(); paintArena(); render(); drawCards(); }; if (imagesLeft) onArt.push(ready); else ready();
  new ResizeObserver(size).observe($('stage')); requestAnimationFrame(t => { last = t; loop(t); }); };
const hot = window.claude?.hot; hot?.snapshot?.(() => state === 'fight' || state === 'pause' ? { pick, ladder, wins, round } : { pick }); hot?.ready ? hot.ready(boot) : boot(hot?.data);
/* small hook for automated play tests */
window.__es = { get net() { return net; }, get g() { return g; }, get state() { return state; }, get phase() { return phase; }, get pick() { return pick; }, get wins() { return wins; }, get ladder() { return ladder; }, get T() { return T; }, tick(n, quiet) { for (let i = 0; i < n; i++) update(); if (!quiet) render(); }, press, release };
}
