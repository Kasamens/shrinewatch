/* Everything drawn on top of the fight: names, bars, clock, controls, round banner, ultimate cut-in. */
const helped = () => isHuman(0) && pick.mode !== 'two' && (!!T || !net && brains[1].level === 0); // light up the right counter
const ROW4 = ['water', 'air', 'earth', 'fire']; // the elements at the bottom, when there are no controls on the right
const ARROW = { fire: 0, earth: 1, water: 2, air: 3 }; // quarter turns, 0 = right
function arrow(x, y, turn, col, big = 0) { c.save(); c.translate(x, y); c.rotate(turn * Math.PI / 2 - (touch && !big ? Math.PI / 4 : 0)); if (big) c.scale(big, big); c.fillStyle = col; for (const [a, b, w, h] of [[-9, -2, 12, 4], [3, -8, 3, 16], [6, -5, 3, 10], [9, -2, 3, 4]]) c.fillRect(a, b, w, h); c.restore(); }
/* the joystick on the left and the four buttons on the right, laid out like the arrow keys */
const padSpot = () => ({ x: W - edge / 2 - 4, y: H - 190, r: 82 }), stickSpot = () => ({ x: edge / 2 + 4, y: H - 190 });
/* a pixel circle, or a pill when it is taller than wide */
function pill(x, y, r, tall, col) { c.fillStyle = col; for (let i = 0; i < 5; i++) { const q = Math.round(r * [1, .92, .8, .62, .38][i]), h = Math.round(r * [.38, .62, .8, .92, 1][i]) + tall; c.fillRect(x - q, y - h, 2 * q, 2 * h); } }
/* the joystick: a knob on a rail that follows the thumb up and down and slides back to the middle when let go */
let knob = 0;
function stick(z) { const { x, y } = stickSpot(), s = Object.values(fingers).find(f => f.stick)?.stick, far = STICK.reach * z, to = s ? Math.max(-far, Math.min(far, s.cy * z - y)) : 0; knob = Math.abs(to - knob) < 1 ? to : lerp(knob, to, s ? .7 : .3);
  const k = Math.round(knob), on = s ? to < -STICK.push * z ? -1 : to > STICK.push * z ? 1 : 0 : 0;
  pill(x, y, 54, far, INK); pill(x, y, 48, far, '#2b2636'); c.fillStyle = INK; c.fillRect(x - 8, y - far - 14, 16, 2 * far + 28); // the rail
  for (const d of [-1, 1]) arrow(x, y + d * (far + 26), d < 0 ? 3 : 1, on === d ? '#ffd25a' : '#8d869c', 1.2);
  c.fillStyle = '#6b6478'; c.fillRect(x - 7, Math.min(y, y + k), 14, Math.abs(k)); // the stick, from the middle to the knob
  pill(x, y + k + 5, 44, 0, INK); pill(x, y + k + 4, 39, 0, s ? '#c98a2a' : '#8d869c'); pill(x, y + k - 3, 37, 0, s ? '#ffd25a' : '#d8d2e2'); pill(x - 11, y + k - 15, 11, 0, s ? '#ffe9ad' : '#f4f1f8'); }
function pads(inc) { const P = padSpot(); c.save(); stick(W / $('stage').clientWidth);
  if (pick.pads === 0) { c.fillStyle = '#17141f99'; c.fillRect(P.x - 36, P.y - 112, 72, 224); c.fillRect(P.x - 112, P.y - 36, 224, 72); }
  for (const [e, a, b] of [['air', 0, -1], ['fire', 1, 0], ['earth', 0, 1], ['water', -1, 0]]) { const x = P.x + a * P.r, y = P.y + b * P.r, on = held[0] === e, low = g.p[0].energy < 1;
    if (pick.pads === 0) { if (on || inc && inc.includes(e)) { c.fillStyle = on ? '#fff' : '#ffd25a'; c.fillRect(x - 30, y - 30, 60, 60); c.fillStyle = '#2b2636'; c.fillRect(x - 26, y - 26, 52, 52); } if (low) c.globalAlpha = .45; icon(c, e, x, y, 44); arrow(P.x + a * 36, P.y + b * 36, ARROW[e], EC[e][2], 1.2); c.globalAlpha = 1; continue; } // swiping: a guide, not buttons
    c.fillStyle = inc && inc.includes(e) ? '#ffd25a' : on ? '#fff' : INK; c.fillRect(x - 42, y - 42, 84, 84); c.fillStyle = on ? EC[e][1] : '#2b2636'; c.fillRect(x - 37, y - 37, 74, 74); icon(c, e, x, y, 56); if (low) { c.fillStyle = '#17141f99'; c.fillRect(x - 37, y - 37, 74, 74); } }
  c.restore(); }
/* the finger of fingerAt (training.js): it swipes from the middle to an element, or taps the button. x, y = its tip */
function finger({ el, t }) { const P = padSpot(), four = padsOn(), [a, b] = { air: [0, -1], fire: [1, 0], earth: [0, 1], water: [-1, 0] }[el], go = calm ? 1 : Math.min(1, Math.max(0, (t - .15) / .35)), k = go * go * (3 - 2 * go), taps = four ? pick.pads === 1 : true;
  const x0 = four ? P.x : W / 2 + (ROW4.indexOf(el) - 1.5) * 72 + 11, y0 = four ? P.y : H - 40, x = x0 + (four ? a * P.r * (taps ? 1 : k) : 0), y = y0 + (four ? b * P.r * (taps ? 1 : k) : 0) + (taps ? (1 - k) * -30 : 0);
  c.save(); c.globalAlpha = Math.min(1, t / .1, (1 - t) / .12);
  if (!taps) for (let n = 0; n < 6; n++) { c.fillStyle = EC[el][n % 2 ? 2 : 0]; const q = n / 6 * k, s = 6 + n; c.fillRect(x0 + (x - x0) * q / (k || 1) - s / 2, y0 + (y - y0) * q / (k || 1) - s / 2, s, s); }
  c.imageSmoothingEnabled = false; c.translate(Math.round(x), Math.round(y)); if (!four) c.scale(1, -1); c.drawImage(IMG.finger, -32, -4, 96, 96); c.restore(); // at the bottom edge the hand comes from above
  }
function compass() { const L = T && lesson(T), near = helped() && g.shots.filter(s => s.o === 1 && !s.hit && s.lane === g.p[0].lane).sort((a, b) => a.x - b.x)[0], inc = L?.lit ? L.lit(g) : near && [near, ...(near.pair ? [mateOf(g, near)] : [])].filter(Boolean).map(s => answerTo(s.el)) || T?.first && !lesson(T)?.real && g.p[1].wind && g.p[1].lane === g.p[0].lane && [answerTo(g.p[1].wind)]; // both answers light up against a combination
  const F = touch && phase === 'play' && (T || ladder && isHuman(0) && !g.p[0].mix) && g.p[0].energy >= 1 && !Object.values(fingers).some(f => !f.stick) && (T ? fingerAt(T, inc || null) : arcadeFinger(view[0].quiet, inc || null)), show = F && F.t > .45 && F.t < .8 ? [F.el] : inc;
  if (padsOn()) { pads(show); if (F) finger(F); return; } c.save(); c.translate(W / 2, H - 40);
  ROW4.forEach((e, n) => { const x = (n - 1.5) * 72, y = 0, on = held[0] === e, low = g.p[0].energy < 1, tip = show && show.includes(e); c.fillStyle = tip ? '#ffd25a' : on ? '#fff' : INK; c.fillRect(x - 33, y - 24, 66, 48); c.fillStyle = '#2b2636'; c.fillRect(x - 29, y - 20, 58, 40); icon(c, e, x + 11, y, 36); arrow(x - 17, y, ARROW[e], EC[e][2]); if (low) { c.fillStyle = '#17141f99'; c.fillRect(x - 29, y - 20, 58, 40); } }); c.restore(); if (F) finger(F); }
/* a short hint beside a beginner's own fighter: when they keep throwing without energy, and until they have launched two ultimates */
function hint() { if (!helped() || T || phase !== 'play') return; const p = g.p[0], v = view[0], short = v.lack > 1 && tick - v.lackAt < 120;
  const s = p.mix ? ulted > 1 || p.mix.b ? '' : p.mix.a ? 'Now a second element' : 'Pick two elements' : short ? 'Out of energy. Wait for the bars to refill' : p.ult >= 100 && ulted < 2 ? `Ultimate ready! ${touch ? 'Draw a circle' : 'Press Space'}` : ''; if (!s) return;
  const x = X(RULES.playerX[0]) + 44, y = v.y - 121, col = short && !p.mix ? '#ff8a5a' : '#ffd25a'; c.font = '600 26px "Pixelify Sans",monospace'; const w = Math.ceil(c.measureText(s).width) + 28;
  c.fillStyle = col; c.fillRect(x - 8, y - 4, 8, 8); c.fillRect(x, y - 22, w, 44); c.fillStyle = '#2b2636'; c.fillRect(x + 3, y - 19, w - 6, 38); label(c, s, x + 14, y + 8, 26, '#fff3d0', 'left'); }
function hud() { hint(); const names = roomNames();
  for (const i of [0, 1]) { const p = g.p[i], E = EC[p.clan], f = CLANS[p.clan], x = i ? W - 24 : 24, d = i ? -1 : 1, al = i ? 'right' : 'left', full = p.ult >= 100;
    label(c, f.hero, x, 46, 38, E[0], al); const nw = c.measureText(f.hero).width + 14;
    label(c, names ? names[i] : pick.mode === 'two' ? `player ${i + 1}` : i ? net ? 'friend' : 'rival' : 'you', x + d * nw, 46, 20, '#fff3d0', al); if (!full && !(T && touch)) label(c, f.name, x + d * 300, 106, 20, E[2], i ? 'left' : 'right');
    if (!T && !g.practice) for (let k = 0; k < RULES.roundsToWin; k++) { const q = x + d * (292 + k * 28); c.fillStyle = INK; c.fillRect(q - 12, 22, 24, 24); c.fillStyle = k < wins[i] ? '#ffd25a' : '#4b4459'; c.fillRect(q - 7, 27, 14, 14); }
    bar(i ? x - 300 : x, 64, 300, 14, p.ult / 100, full && tick % 16 < 8 ? '#fff' : E[0], E[2], i);
    label(c, p.mix ? isHuman(i) ? p.mix.b ? superName(comboKey(p.mix.a, p.mix.b)) : p.mix.a ? p.mix.a === p.clan ? `${NAME(p.clan)} again: ${CLAN_SUPERS[p.clan].name}` : 'Pick a second element' : 'Pick two elements' : 'Calling the elements' : full ? 'Ultimate' + (isHuman(i) ? touch ? ': draw a circle' : pick.mode === 'two' ? (i ? ': Enter' : ': Q') : ': Space' : ' ready') : 'Ultimate', x, 108, 22, full ? '#ffd25a' : '#d8d2e2', al); }
  if (g.practice) { label(c, 'Free training', W / 2, 112, 30, '#ffd25a', 'center'); if (T) compass(); return; } // two people in a room
  if (T) { compass(); return; }
  const sd = g.t < RULES.suddenDeath; label(c, Math.ceil(g.t / 60), W / 2, 58, 56, sd ? '#ff6a4a' : '#fff3d0', 'center');
  const warn = g.shift < RULES.shiftWarn; bar(W / 2 - 96, 74, 192, 8, g.shift / RULES.shiftEvery, warn && tick % 14 < 7 ? '#fff' : '#ffb84a', '#ffe0a0');
  label(c, sd ? `Sudden death: damage x${sudden(g).toFixed(1)}` : warn ? 'Shrines are shifting!' : 'Next shrine shift', W / 2, 112, 22, sd ? '#ff9a7a' : '#fff3d0', 'center');
  if (pick.mode !== 'two' && !watching) compass();
}
const TIPS = ['Your own element twice makes your clan ultimate. It is faster than a combination.', 'Counter both halves of an ultimate, or the other half still hits.', 'Standing still guards your lane. It costs half a pip.', 'Watch the wind-up: it shows which element is coming.', 'Hit a rival who is winding up and the shot reaches the shrine too.', 'Hold a throw to break a guard.', 'Let a charge go just as it is full. Holding longer makes it weaker.', 'Charge the element of your own shrine in your lane: it is ready sooner.', 'Start a throw, then move, to fake them out.', 'Keep one pip back for a counter.'];
const fit = (s, size) => { c.font = `600 ${size}px "Pixelify Sans",monospace`; return Math.min(size, size * (W - 50) / c.measureText(s).width); };
function banner() { if (T && !opening() && !(T.first && phase === 'done')) return; let s = '', sub = ''; c.save(); c.translate(0, (H - 720) / 2);
  if (opening()) [s, sub] = openingWords();
  else if (phase === 'intro') { if (phaseT < 70) { s = ladder ? `Fight ${ladder.at + 1}, round ${round}` : `Round ${round}`; sub = `${CLANS[g.p[0].clan].hero} v ${CLANS[g.p[1].clan].hero}`; } else s = 'Fight!'; label(c, TIPS[(round - 1 + (ladder ? ladder.at * 2 : 0)) % TIPS.length], W / 2, 480, fit(TIPS[(round - 1 + (ladder ? ladder.at * 2 : 0)) % TIPS.length], 28), '#fff3d0', 'center'); }
  if (phase === 'done') { s = g.over === 2 ? 'Double break' : watching ? `${watching.names[g.over]} takes it` : pick.mode === 'two' ? `Player ${g.over + 1} takes it` : g.over ? 'Round lost' : 'Round won'; sub = g.t <= 0 ? 'Time up: most shrine health wins' : 'Two shrines broken'; }
  if (!s) { c.restore(); return; } c.fillStyle = INK; c.fillRect(0, 296, W, 136); c.fillStyle = '#ffb84a'; c.fillRect(0, 302, W, 4); c.fillRect(0, 422, W, 4);
  if (opening()) { c.save(); c.translate(0, (720 - H) / 2); openingShrines(); c.restore(); }
  label(c, s, W / 2, sub ? 368 : 388, fit(s, 72) * (opening() ? .8 : 1), '#fff3d0', 'center'); if (sub) label(c, sub, W / 2, 408, 28, '#ffd25a', 'center'); c.restore(); }
