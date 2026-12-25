/* Everything drawn on top of the fight: names, bars, clock, controls, round banner, ultimate cut-in. */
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
