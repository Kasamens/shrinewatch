/* Keyboard and fingers. Everything ends up in press(player, what) and release(player, what); human(player) hands it to the rules. */
/* ---------- input: keyboard ---------- */
const ARROWS = { ArrowUp: 'air', ArrowRight: 'fire', ArrowDown: 'earth', ArrowLeft: 'water' };
const KEYS1 = { KeyW: [0, 'up'], KeyS: [0, 'down'], Space: [0, 'ult'] }, KEYS2 = { KeyW: [0, 'up'], KeyS: [0, 'down'], KeyT: [0, 'air'], KeyH: [0, 'fire'], KeyG: [0, 'earth'], KeyF: [0, 'water'], KeyQ: [0, 'ult'], KeyI: [1, 'up'], KeyK: [1, 'down'], Slash: [1, 'ult'], Enter: [1, 'ult'] };
for (const k in ARROWS) { KEYS1[k] = [0, ARROWS[k]]; KEYS2[k] = [1, ARROWS[k]]; }
const buf = [{}, {}], held = [null, null], thrown = [null, null];
const press = (i, k) => { if (state !== 'fight') return; if (THROW[k]) { held[i] = thrown[i] = k; return; } buf[i][k] = 9; if (k === 'up') buf[i].down = 0; if (k === 'down') buf[i].up = 0; };
const release = (i, k) => { if (held[i] === k) held[i] = null; };
let tapped = null; // a tap on an element that waits, because a second tap would make it the ultimate
const clearInput = () => { tapped = null; for (const i of [0, 1]) { buf[i] = {}; held[i] = thrown[i] = null; } };
function human(i) { const b = buf[i], r = { throw: thrown[i], hold: held[i] }; thrown[i] = null; for (const k of ['up', 'down', 'ult']) { r[k] = b[k] > 0; if (b[k] > 0) b[k]--; } return r; }
const who = code => (pick.mode === 'two' ? KEYS2 : KEYS1)[code];
addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) { if (state === 'fight' || state === 'pause') togglePause(); else if (e.code === 'Escape' && (state === 'select' || state === 'hero' || state === 'roomSet' || state === 'how' || state === 'settings' || state === 'install' || state === 'privacy')) $({ select: 'back', hero: 'heroBack', roomSet: 'roomSetBack', how: 'howBack', settings: 'setBack', privacy: 'privacyBack', install: 'appBack' }[state]).click(); else if (e.code === 'Escape' && state === 'online') $('onBack').click(); } return; }
  const k = who(e.code); if (!k || state !== 'fight') return; e.preventDefault(); if (!e.repeat) press(...k); });
addEventListener('keyup', e => { const k = who(e.code); if (k) release(...k); });
const stop = () => { if (net || watching) clearInput(); else if (state === 'fight') togglePause(); };
addEventListener('blur', stop); document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, wakeAudio);

/* ---------- input: fingers (the reading of strokes is in touch.js) ---------- */
let lastTap = [0, 0]; const fingers = {}, ultReady = i => g && g.p[i].ult >= 100 && !g.p[i].mix;
addEventListener('pointerdown', e => { if (state !== 'fight' || e.target.closest('button') || e.pointerType === 'mouse' && !touch) return; e.preventDefault();
  const [x, y] = local(e.clientX, e.clientY), now = performance.now();
  if (padsOn()) { const z = W / $('stage').clientWidth, P = padSpot(), k = pick.pads === 1 && padAt(x * z - P.x, y * z - P.y, P.r);
    if (k) { toss(k); fingers[e.pointerId] = { i: 0, pad: k }; return; }
    if (x * z < W * .4) { fingers[e.pointerId] = { i: 0, stick: newStick(stickSpot().y / z, x, y), x, y, t0: now, len: 0 }; return; } }
  if (padsOn()) steady();
  fingers[e.pointerId] = Object.assign(newStroke(x, y, now), { four: padsOn(), i: pick.mode === 'two' && x > $('stage').clientWidth / 2 ? 1 : 0 }); });
addEventListener('pointermove', e => { const f = fingers[e.pointerId]; if (!f || f.pad) return; const many = e.getCoalescedEvents?.() || [], [x, y] = local(e.clientX, e.clientY);
  if (f.stick) { f.len = Math.max(f.len, Math.hypot(x - f.x, y - f.y)); push(f, x, y); return; }
  for (const q of many.length ? many : [e]) { const k = strokeMove(f, ...local(q.clientX, q.clientY), performance.now(), ultReady(f.i)); if (k) swiped(f, k); }
  if (ultReady(f.i) || f.k === 'ult') trail(x, y);
  if ((f.k === 'up' || f.k === 'down') && Math.hypot(f.cx - f.x, f.cy - f.y) > 96) { const i = f.i; Object.assign(f, newStroke(x, y, performance.now()), { i }); } }); // keep sliding to hop again
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { const f = fingers[e.pointerId]; if (!f) return; delete fingers[e.pointerId]; if (f.pad) { release(0, f.pad); return; } const k = n === 'pointerup' && !f.stick && strokeEnd(f), now = performance.now(); if (k) swiped(f, k);
  const still = n === 'pointerup' && !k && !f.k && !f.used && f.len < 14, el = still && elementAt(f.x, f.y);
  if (el && !ultReady(0)) { if (now - f.t0 < SLOW) tap(el); lastTap[0] = 0; }
  else if (still && now - f.t0 < 260) { const twice = now - lastTap[f.i] < TWICE, other = tapped && el && el !== tapped.el; if (other) tap(tapped.el); // two different elements are two throws
    if (twice && !other) { press(f.i, 'ult'); lastTap[f.i] = 0; tapped = null; } // double tap also fires the ultimate
    else { lastTap[f.i] = now; if (el) tapped = { el, at: now + TWICE }; } }
  else if (el && now - f.t0 < SLOW) tap(el);
  if (k || f.k) release(f.i, k || f.k); });
const push = (f, x, y) => { const k = stickMove(f.stick, x, y, performance.now()); if (k) { f.used = true; press(0, k); } };
const settle = () => { if (tapped && performance.now() >= tapped.at) tap(tapped.el); for (const id in fingers) { const f = fingers[id], t = performance.now(); if (f.pad) continue; if (f.stick) { push(f, f.stick.cx, f.stick.cy); continue; } const k = strokeRead(f, t, ultReady(f.i)); if (k) swiped(f, k); } };
const steady = () => { for (const id in fingers) if (fingers[id].stick) fingers[id].stick.at = Infinity; }; // the right thumb is busy: no repeat hops, they would cancel the throw
const toss = k => { steady(); press(0, k); };
/* a tap on one of the elements on the screen throws it. With a full bar it waits for a second tap first */
const TWICE = 340, SLOW = 600;
function elementAt(x, y) { if (pick.mode === 'two') return null; const z = W / $('stage').clientWidth;
  if (padsOn()) { const P = padSpot(); return pick.pads === 0 ? padAt(x * z - P.x, y * z - P.y, P.r) : null; }
  const n = Math.floor((x * z - W / 2) / 72 + 2); return y * z > H - 76 && ROW4[n] || null; }
const tap = k => { tapped = null; toss(k); release(0, k); };
const swiped = (f, k) => { tapped = null; if (!padsOn() || k === 'ult') press(f.i, k); else if (pick.pads === 0) toss(k); }; // with the buttons on, a stroke in the middle can only be the ultimate
const trail = (x, y) => { const z = W / $('stage').clientWidth; add({ t: 'd', x: x * z, y: y * z, vx: 0, vy: 0, s: 10, col: '#ffd25a', l: 22 }); };
document.addEventListener('touchmove', e => { if (state === 'fight') e.preventDefault(); }, { passive: false });
addEventListener('contextmenu', e => { if (state === 'fight') e.preventDefault(); });
