/* Draws one frame of the fight: arena, shrines, fighters, shots, effects. */
/* ---------- drawing ---------- */
/* a shrine that helps its fighter charge: once the wind-up is over and the throw is really being charged, the crystal shines and grows until the charge is ready (sparks: see lend in reactions.js) */
const lends = (i, l) => phase === 'play' && g.p[i].lane === l && boosted(g.p[i]) && g.p[i].charge > 0 && g.p[i].charge < g.p[i].need + goldTime(g.p[i]);
function lending(p, el, x, y, t) { const k = Math.min(1, p.charge / p.need), beat = calm ? .5 : .5 + .5 * Math.sin(tick / 3); c.save(); c.globalCompositeOperation = 'lighter';
  c.globalAlpha = .55 + .35 * beat; crystal(c, el, x, y, t, 96 * (1.05 + .1 * k)); c.globalAlpha = .25 + .25 * k; crystal(c, el, x, y, t, 96 * (1.35 + .35 * k + .08 * beat)); c.restore(); }
let bg, bgFor, mood = 0;
function paintArena() { if (imagesLeft) return; bg = document.createElement('canvas'); bg.width = Math.min(1800, cv.width || W); bg.height = Math.round(bg.width * H / W); const b = bg.getContext('2d'); b.scale(bg.width / W, bg.height / H); bgFor = W + 'x' + H; backdrop(b, W, H, arena); }
function render() {
  if (!g || imagesLeft) return; if (!bg) paintArena(); const S = cv.width / W;
  c.setTransform(S, 0, 0, S, 0, 0); c.globalAlpha = 1; c.drawImage(bg, 0, 0, W, H);
  mood += ((g.shots.some(s => s.kind === 'combo') || g.p.some(p => p.mix) ? .42 : 0) - mood) * .08; if (mood > .01) { c.globalAlpha = mood; c.fillStyle = INK; c.fillRect(0, 0, W, H); c.globalAlpha = 1; } // the arena darkens for an ultimate
  c.save(); if (shake && !calm) c.translate(rand(-shake, shake) | 0, rand(-shake, shake) * .7 | 0);
  const fallY = l => LY[l] + (drop[l] && Math.min(1, drop[l] + .012 * late)) ** 2 * 620;
  for (let l = 0; l < 3; l++) if (drop[l] < 1) { ledge(c, fallY(l), false, W, edge); ledge(c, fallY(l), true, W, edge); }
  for (const i of [0, 1]) for (let l = 0; l < 3; l++) { if (drop[l] >= 1) continue; const s = g.s[i][l], x = X(RULES.shrineX[i]), y = fallY(l), k = s.hp / s.max, warn = g.shift < RULES.shiftWarn && phase === 'play';
    plinth(c, x, y, i); if (s.hp <= 0) continue; icon(c, s.el, x, y - 20, 32); const low = k < .35 && !calm ? rand(-2, 2) : 0;
    c.globalAlpha = warn && tick % 16 < 6 ? .35 : 1; crystal(c, s.el, x + low, y - 84 + Math.sin(tick / 26 + l) * 4, tick / (3 + 4 * k) + l * 7, 96 * (1 + shiftFlash * .4)); c.globalAlpha = 1; if (lends(i, l)) lending(g.p[i], s.el, x + low, y - 84 + Math.sin(tick / 26 + l) * 4, tick / (3 + 4 * k) + l * 7); }
  for (const i of [0, 1]) for (const l of liveLanes(g)) plate(i, l, g.s[i][l]);
  g.p.forEach((p, i) => { const v = view[i], k = p.mv ? 1 - (p.mv - late) / p.mvT : 1, at = lerp(LY[p.from], LY[p.lane], k * k * (3 - 2 * k)) - (p.mv ? Math.sin(k * Math.PI) * 26 : 0), x = X(RULES.playerX[i]), y = v.y = net?.on && i && v.y !== undefined ? lerp(v.y, at, .5) : at; // the friend's hops show up late, so ease them in
    if (g.dead[p.lane] && !p.mv) return;
    frame(c, p.clan, v.an, v.n || 0, x - (i ? -1 : 1) * 16 * (v.block / 30) ** 2 + (p.stun && !calm ? Math.sin(tick * 1.9) * 2 : 0), y + 2, 3, !!i, v.white > .4);
    if (p.wind) { const T = THROW[p.wind], z = .5 + Math.min(1, p.wt / T.start) * 1.2 + (p.charge < p.need ? p.charge / p.need : .35 + .65 * (chargePower(p) - RULES.chargeLow) / (RULES.chargePow - RULES.chargeLow)) * 1.5, now = primed(p); // the tell: which element, and how big
      frame(c, 'magic', BOLT[p.wind], (tick / 4 | 0) % 5, x + (i ? -46 : 46), y - 60, z, !!i); if (now) shine(c, BOLT[p.wind], (tick / 4 | 0) % 5, x + (i ? -46 : 46), y - 60, z, !!i, tick); icon(c, p.wind, x, y - 158, 36); if (p.charge > 0 && p.charge < p.need + goldTime(p)) { const r = 24 + 30 * (1 - Math.min(1, p.charge / p.need)), h = now ? 6 : 3; c.fillStyle = now ? '#ffd25a' : '#fff3d0'; for (const e of [-r, r - h]) { c.fillRect(x - r, y - 158 + e, 2 * r, h); c.fillRect(x + e, y - 158 - r, h, 2 * r); } } /* a frame closes in on the icon and turns gold: let go now */ }
    if (p.mix) mixing(c, p, i, x, y, tick);
    if ((!demo() || guideOn()) && phase === 'play') orbs(p, v, x, y - 126); });
  for (const s of g.shots) shot(c, s, X(s.x + s.v * late), LY[s.lane] - 60, LY[s.lane] + 4, tick);
  g.p.forEach((p, i) => { const s = p.swT > 0 && g.shots.find(s => s.id === p.swId); if (s) canSwitch(s, p, isHuman(i) || guideOn() && !i); });
  drawFx(c); c.restore();
  if (guideOn()) guidePicture();
  if (!demo()) { openingDark(); hud(); if (state === 'fight') banner(); if (cut) cutIn(); if (net) netNote(); if (watching) watchNote(); }
}
/* after a perfect counter: my own shot shows the element to press and the time left, the rival's only glints, as a warning that it may change */
function canSwitch(s, p, mine) { const x = X(s.x + s.v * late), y = LY[s.lane] - 60, on = tick % 8 < 4; c.fillStyle = on ? '#fff' : '#ffd25a';
  if (!mine) { for (const [a, b] of [[-38, -38], [28, -38], [-38, 28], [28, 28]]) c.fillRect(x + a, y + b, 10, 10); return; }
  const q = y - 78; c.fillRect(x - 32, q - 32, 64, 64); c.fillStyle = '#2b2636'; c.fillRect(x - 27, q - 27, 54, 54); icon(c, p.clan, x, q, 46); bar(x - 28, q + 38, 56, 6, p.swT / RULES.switchTime, '#ffd25a', '#fff3d0'); }
/* energy: three pips above the head, one per throw */
function orbs(p, v, x, y) { if (v.empty > 0) v.empty--; for (let n = 0; n < RULES.energy; n++) { const k = Math.max(0, Math.min(1, p.energy - n)), q = x + (n - 1) * 20 - 8; c.fillStyle = v.empty > 0 && v.empty % 8 > 3 ? '#ff5a3a' : INK; c.fillRect(q - 2, y - 2, 18, 12); c.fillStyle = '#4b4459'; c.fillRect(q, y, 14, 8); c.fillStyle = k === 1 ? '#ffe28a' : '#a58a4a'; c.fillRect(q, y, Math.round(14 * k), 8); } }
const weakTo = el => ELEMENTS.filter(e => beats(e, el));
const bar = (x, y, w, h, k, col, light, right) => { c.fillStyle = INK; c.fillRect(x - 4, y - 4, w + 8, h + 8); c.fillStyle = '#3b3548'; c.fillRect(x, y, w, h); const n = Math.round(w * Math.max(0, Math.min(1, k))), a = right ? x + w - n : x; c.fillStyle = col; c.fillRect(a, y, n, h); c.fillStyle = light; c.fillRect(a, y, n, 4); };
function plate(i, l, s) { const x = X(RULES.shrineX[i]), y = LY[l] + 26, k = s.hp / s.max, E = EC[s.el]; bar(x - 56, y, 112, 12, k, k < .35 && tick % 20 < 10 ? '#fff' : E[0], E[2], i);
  if (guideOn() ? !i || !guidePage().weak : !isHuman(1 - i)) return; weakTo(s.el).forEach(e => { const q = x + (i ? -84 : 152); c.fillStyle = INK; c.fillRect(q - 17, y - 11, 34, 34); icon(c, e, q, y + 6, 32); label(c, 'weak to', i ? q - 24 : x + 66, y + 12, 18, '#fff3d0', i ? 'right' : 'left'); }); }
