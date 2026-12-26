/* Draws the free sprite packs (see README for authors). Nothing here is hand-drawn: it only cuts, scales and tints. */
const INK = '#17141f', EC = { // element colours for text, bars and sparks: main, dark, light
  fire: ['#ff7a2e', '#a83218', '#ffd27a'], water: ['#4fb0ff', '#1f58a8', '#c4ecff'], air: ['#7fe3b4', '#23795c', '#e0fff0'], earth: ['#d9a05a', '#754a26', '#f6dcae'] };
const ARENAS = { dusk: ['Dusk', '#ff9a6e', 0.62], day: ['Day', '#fff3dc', 0.12], night: ['Night', '#6479c4', 0.82] };
const IMG = {}; let imagesLeft = 0; const onArt = [];
for (const n of [...ELEMENTS, 'magic', 'super', 'meteor', 'own', 'crystals', 'stone', 'finger', 'temple1', 'temple2', 'temple3', 'temple4']) { imagesLeft++; const im = IMG[n] = new Image(); im.onload = () => { if (!--imagesLeft) onArt.forEach(f => f()); }; im.src = `assets/${n}.png`; }

function frame(c, sheet, anim, n, x, y, scale, flip, white) { // x, y = feet for fighters, centre for magic
  const f = SPR[sheet][anim][Math.max(0, Math.min(SPR[sheet][anim].length - 1, n | 0))]; if (!f || !f[2]) return;
  c.save(); c.translate(Math.round(x), Math.round(y)); c.scale(flip ? -scale : scale, scale); c.imageSmoothingEnabled = false;
  if (white) c.filter = 'brightness(2.6) saturate(.4)';
  c.drawImage(IMG[sheet], f[0], f[1], f[2], f[3], f[4], f[5], f[2], f[3]); c.restore(); }

const ICON = { fire: 0, earth: 1, water: 2, air: 3 };
const icon = (c, el, x, y, size) => frame(c, 'magic', 'icons', ICON[el], x, y, size / 32);
function iconURL(el) { const q = document.createElement('canvas'); q.width = q.height = 64; icon(q.getContext('2d'), el, 32, 32, 64); return q.toDataURL(); }

const BASE = {}; for (const k of ['water_geyser', 'tornado', 'earth_spike']) BASE[k] = Math.max(...SPR.magic[k].map(f => f[5] + f[3]));
const BOLT = { fire: 'fire_ball', water: 'water', air: 'wind', earth: 'rocks' };
/* the glow of a perfect charge: the same picture again, larger and added as light */
function shine(c, anim, n, x, y, z, flip, tick) { const beat = calm ? .5 : .5 + .5 * Math.sin(tick / 3); c.save(); c.globalCompositeOperation = 'lighter';
  for (const [size, a] of [[1, .7], [1.35, .4 + .15 * beat], [1.8 + .15 * beat, .22]]) { c.globalAlpha = a; frame(c, 'magic', anim, n, x, y, z * size, flip); } c.restore(); }
function shot(c, s, x, y, ground, tick) {
  const flip = s.v < 0;
  if (s.kind === 'combo') return combo(c, s, x, ground, tick);
  const z = s.kind === 'charged' ? 3.4 : 2.3;
  frame(c, 'magic', BOLT[s.el], (tick / 4 | 0) % 5, x, y, z * (s.perfect && !s.sw ? 1.25 : 1), flip); if (s.prime) shine(c, BOLT[s.el], (tick / 4 | 0) % 5, x, y, z, flip, tick); }

function crystal(c, el, x, y, t, size) { const row = ELEMENTS.indexOf(el); c.save(); c.imageSmoothingEnabled = false; c.drawImage(IMG.crystals, (Math.floor(t) % 24) * 64, row * 64, 64, 64, Math.round(x - size / 2), Math.round(y - size / 2), size, size); c.restore(); }
const plinth = (c, x, y, flip) => { c.save(); c.translate(x, y); if (flip) c.scale(-1, 1); c.imageSmoothingEnabled = false; c.drawImage(IMG.stone, 310, 0, 110, 64, -42, -46, 84, 49); c.restore(); };
function ledge(c, y, right, W, edge = 0) { c.save(); if (right) { c.translate(W, 0); c.scale(-1, 1); } c.imageSmoothingEnabled = false; c.translate(edge, 0); if (edge) c.drawImage(IMG.stone, 0, 0, 270, 62, -350, y - 3, 338, 78); // stone runs on under the touch controls
  c.drawImage(IMG.stone, 0, 73, 150, 57, 96, y + 62, 188, 71); c.drawImage(IMG.stone, 0, 0, 304, 62, -34, y - 3, 380, 78); c.restore(); }

function backdrop(c, W, H, key) { const [, tint, a] = ARENAS[key];
  c.imageSmoothingEnabled = true; const z = Math.max(W / 1280, H / 720); // fill any shape
  for (const n of [1, 2, 3]) c.drawImage(IMG['temple' + n], W / 2 - 640 * z, H / 2 - 360 * z, 1280 * z, 720 * z);
  c.globalCompositeOperation = 'multiply'; c.globalAlpha = a; c.fillStyle = tint; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; }
