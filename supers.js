/* How the combination ultimates look. Every piece comes from the free packs (sheet "super" is cut and recoloured by pack-super.py); this file only stacks and moves the pieces. */
const S2 = (c, name, n, x, y, z, flip) => frame(c, 'super', name, n % SPR.super[name].length, x, y, z, flip);
const M2 = (c, name, n, x, y, z, flip) => frame(c, 'magic', name, n, x, y, z, flip);
/* pieces circling the attack: call once for those behind it and once for those in front */
function orbit(c, n, x, y, rx, ry, t, front, draw) { for (let i = 0; i < n; i++) { const a = t / 8 + i * 6.283 / n, s = Math.sin(a); if (s > 0 === front) draw(x + Math.cos(a) * rx, y + s * ry, 1 + .25 * s, s > 0, i); } }
const rock = (c, t, x, y, z) => M2(c, 'rocks', t / 5 % 5, x, y, z);
const fall = (t, len) => (t % len) / len;

/* the puffs that make up the steam cloud: forward, up, size */
const FOG = [[-156, 34, .6], [-134, 58, .8], [-112, 84, .9], [-82, 106, 1], [-52, 128, .95], [-20, 140, 1], [16, 144, 1], [48, 126, 1.05], [78, 104, 1], [104, 78, .95], [126, 48, .8], [146, 24, .5], [-108, 38, 1.1], [-72, 70, 1.35], [-28, 92, 1.45], [24, 96, 1.4], [64, 68, 1.35], [-60, 28, 1.15], [-14, 48, 1.4], [34, 40, 1.3], [84, 32, 1.05], [-6, 18, 1]];
/* x: middle, y: ground, t: time, d: direction of flight, k: size */
const LOOK = {
  'water+air'(c, x, y, t, d, k) { // Typhoon: a blue whirlwind that drags the sea and the rain along
    S2(c, 'rain', 0, x - d * 40 * k, y - 130 * k + fall(t, 14) * 40, 2.2 * k, d < 0); S2(c, 'rain', 0, x + d * 30 * k, y - 150 * k + fall(t + 7, 14) * 40, 2 * k, d > 0);
    S2(c, 'splash', 1 + (t / 6 | 0) % 3, x - d * 34 * k, y + 4, 1.9 * k, d < 0);
    const drop = (f) => orbit(c, 4, x, y - 96 * k, 86 * k, 20 * k, t, f, (a, b, z, fr) => M2(c, 'water', t / 4 % 5, a, b, 1.25 * z * k, fr)); drop(false);
    S2(c, 'typhoon', (t / 5 | 0) % 3, x, y + 2, 3.7 * k, d < 0); S2(c, 'spiral', t / 7 | 0, x, y - 22 * k, 3.2 * k, d < 0); drop(true);
    S2(c, 'splash', (t / 5 | 0) % 2, x + d * 14 * k, y + 6, 1.3 * k, d > 0); },
  'fire+air'(c, x, y, t, d, k) { // Firestorm: a wall of flames that the wind drives forward, tongues curling over the front
    const n = t / 7 | 0, m = y - 70 * k;
    for (let i = 0; i < 4; i++) { const q = fall(t + i * 7, 28); c.globalAlpha = Math.sin(q * 3.14); M2(c, 'wind', t / 4 % 5, x - d * (190 - 300 * q) * k, y - (30 + i * 44) * k, 2.1 * k, d < 0); } c.globalAlpha = 1;
    S2(c, 'flame', n % 2, x - d * 108 * k, y + 4, 1.5 * k, d > 0); S2(c, 'flame', (n + 1) % 2, x - d * 50 * k, y + 4, 1.95 * k, d > 0);
    for (let i = 0; i < 3; i++) S2(c, 'stream', n + i * 2, x - d * (120 - i * 62) * k, y - (34 + i % 2 * 26) * k, 1.7 * k, d < 0);
    S2(c, 'flame', n % 2, x + d * 22 * k, y + 4, 2.25 * k, d > 0); S2(c, 'flame', (n + 1) % 2, x + d * 84 * k, y + 5, 1.35 * k, d < 0);
    for (let i = 0; i < 3; i++) { const q = fall(t + i * 13, 39); S2(c, 'flame', 2, x + d * (60 - 170 * q) * k, y - 40 * k * q, 1.5 * k, i % 2); } },
  'fire+earth'(c, x, y, t, d, k) { // Meteor: a tumbling rock, cracked and glowing, with its fire and its splinters streaming behind
    const m = y - 88 * k; for (let i = 0; i < 3; i++) S2(c, 'stream', (t / 5 + i * 2) | 0, x - d * (96 + i * 44) * k, m + ((i - 1) * 40 + Math.sin(t / 5 + i * 2) * 8) * k, (2 - i * .3) * k, d > 0);
    M2(c, 'fire_ball', t / 4 % 5, x - d * 62 * k, m, 5.6 * k, d < 0);
    for (let i = 0; i < 5; i++) { const q = fall(t + i * 9, 45); frame(c, 'meteor', 'hot', (t / 6 + i) % 4, x - d * (40 + 190 * q) * k, m + ((i - 2) * 30 * (.6 + q) + Math.sin(i * 9) * 8) * k, (1.05 - .6 * q) * k); }
    frame(c, 'meteor', 'hot', (d > 0 ? t / 9 : 400 - t / 9) % 4, x + d * 4 * k, m, 4.9 * k); },
  'fire+water'(c, x, y, t, d, k) { // Steam burst: one scalding cloud, red with heat below and blue with water above, white where the steam breaks out
    const fog = (tone, n, a, b, z) => frame(c, 'meteor', tone, (n + (t / 10 | 0)) % 7, x + d * a * k, y - b * k, z * k, n % 2), B = [];
    FOG.forEach(([a, b, z], i) => B.push([a * .92 + Math.sin(t / 13 + i * 2.3) * 7, b * .95 + Math.cos(t / 10 + i * 1.7) * 6, z * (1.22 + .08 * Math.sin(t / 8 + i * 1.3)), i, Math.sin(a / 42 - b / 30 + 2.2) > 0 ? 'red' : 'blue'])); // the colours lie in slanting bands, like two steams folding together
    for (let i = 0; i < 14; i++) { const q = fall(t + i * i * 13, 56); B.push([-70 - 150 * q, 24 + i % 5 * 24 + 34 * q, 1.25 * (1 - q), i, i % 5 < 2 ? 'red' : 'blue']); } // rags torn off behind
    for (let i = 0; i < 6; i++) { const q = fall(t + i * i * 7, 40); B.push([-90 + i * 40, 110 + i % 3 * 12 + 58 * q, .95 * (1 - q), i + 3, 'blue']); } // and wisps rising off the top
    B.sort((p, q) => p[3] * 7 % 11 - q[3] * 7 % 11); // the two colours lie through each other
    for (const [a, b, z, i, h] of B) fog(h + 1, i, a, b - 3, z * 1.12); // flat tones, darkest first, each one smaller and higher: that shades the whole cloud as one body
    for (const [a, b, z, i, h] of B) fog(h + 2, i, a + 2, b + 2, z);
    for (const [a, b, z, i, h] of B) fog(h + 3, i + 2, a + 4, b + 6 * z, z * .88);
    for (const [a, b, z, i] of B) if (b > 78 || i % 3 === 0) fog('fog4', i + 4, a + 6 + 5 * Math.sin(t / 9 + i), b + 13 * z, z * (b > 105 ? .68 : .42)); }, // white steam breaking out, most of it on top
  'air+earth'(c, x, y, t, d, k) { // Sandstorm: a wall of three whirlwinds full of rocks
    S2(c, 'sandstorm', (t / 5 + 1 | 0) % 3, x - d * 74 * k, y + 2, 2.7 * k, d > 0); S2(c, 'sandstorm', (t / 5 + 2 | 0) % 3, x + d * 66 * k, y + 2, 2.3 * k, d < 0);
    const r = f => orbit(c, 5, x, y - 88 * k, 112 * k, 30 * k, t, f, (a, b, z, fr, i) => rock(c, t + i * 7, a, b - i % 3 * 22 * k, (.8 + i % 2 * .45) * z * k)); r(false);
    S2(c, 'sandstorm', (t / 5 | 0) % 3, x, y + 2, 3.7 * k, d < 0); r(true); },
  'water+earth'(c, x, y, t, d, k) { // Mudslide: a brown wave with stone hands reaching out of it
    const w = Math.sin(t / 9), wob = Math.cos(t / 9) * 5 * k, n = t / 7 | 0;
    S2(c, 'splash', 1 + n % 2, x - d * 96 * k, y + 4, 3.1 * k, d < 0); S2(c, 'mud', 1, x - d * 74 * k, y + 4 + wob, 2.7 * k, d < 0);
    S2(c, 'splash', 1 + (n + 1) % 2, x + d * 14 * k, y + 4 - wob, 3 * k, d > 0);
    S2(c, 'arm', 0, x - d * 30 * k, y - (26 + w * 14) * k, 3.5 * k, d > 0); S2(c, 'mud', 1, x - d * 6 * k, y + 6 - wob, 2.2 * k, d > 0);
    S2(c, 'arm', 0, x + d * 62 * k, y - (8 - w * 14) * k, 3 * k, d > 0);
    for (let i = 0; i < 4; i++) (i % 2 ? (a, b) => M2(c, 'water', t / 4 % 5, a, b, 1.5 * k, d < 0) : (a, b) => rock(c, t + i * 9, a, b, 1.4 * k))(x + d * (112 - i * 58) * k, y - (22 + Math.abs(Math.sin(t / 8 + i * 1.4)) * 52) * k);
    S2(c, 'mud', 0, x - d * 44 * k, y + 6, 2 * k, d < 0); S2(c, 'splash', n % 2 * 1, x + d * 66 * k, y + 6 + wob / 2, 1.7 * k, d > 0); S2(c, 'splash', 0, x - d * 92 * k, y + 6, 1.5 * k, d < 0); } };
/* what is left when one half has been countered */
const ALONE = {
  fire(c, x, y, t, d, k) { S2(c, 'flame', (t / 7 | 0) % 2, x - d * 50 * k, y + 4, 1.3 * k, d < 0); M2(c, 'fire_ball', t / 4 % 5, x, y - 64 * k, 3.8 * k, d < 0); },
  water(c, x, y, t, d, k) { S2(c, 'splash', 1 + (t / 7 | 0) % 2, x, y + 4, 2.4 * k, d < 0); M2(c, 'water_geyser', 4 + (t / 4 | 0) % 5, x, y - BASE.water_geyser * 2.2 * k, 2.2 * k, d < 0); },
  air(c, x, y, t, d, k) { M2(c, 'tornado', 2 + (t / 5 | 0) % 3, x, y - BASE.tornado * 2.8 * k, 2.8 * k, d < 0); S2(c, 'spiral', t / 7 | 0, x, y - 14 * k, 2.6 * k, d < 0); },
  earth(c, x, y, t, d, k) { const m = y - 66 * k; for (let i = 0; i < 3; i++) frame(c, 'meteor', 'cold', (t / 6 + i) % 4, x - d * (70 + i * 34) * k, m + ((i - 1) * 30 + Math.sin(t / 6 + i * 2) * 6) * k, (1.1 - i * .2) * k);
    frame(c, 'meteor', 'cold', (d > 0 ? t / 9 : 400 - t / 9) % 4, x, m, 3.4 * k); } };
function combo(c, s, x, ground, t) { if (s.slide > 0) ground = lerp(ground, LY[s.from] + 4, s.slide / RULES.slideTime); const mate = mateOf(g, s); if (mate && mate.id < s.id) return; // the pair is drawn once
  const d = Math.sign(s.v), k = Math.min(1, .45 + Math.abs(s.x - RULES.playerX[s.o]) / 160);
  (s.clan ? LOOK[comboKey(s.el, s.el)] : mate ? LOOK[comboKey(s.el, mate.el)] : ALONE[s.el])(c, x, ground, t, d, k, s);
  const list = mate ? [s.el, mate.el] : [s.el]; list.forEach((e, i) => badge(c, e, x + (i - (list.length - 1) / 2) * 46, ground - 222, 1)); } // what still has to be countered
function badge(c, e, x, y, on) { c.fillStyle = INK; c.fillRect(x - 21, y - 21, 42, 42); c.fillStyle = on ? '#ffd25a' : '#4b4459'; c.fillRect(x - 18, y - 18, 36, 36); c.fillStyle = '#2b2636'; c.fillRect(x - 15, y - 15, 30, 30); if (e) icon(c, e, x, y, 30); }

/* the call: two empty slots over the fighter, the chosen elements circle closer and melt together */
function mixing(c, p, i, x, y, t) { const m = p.mix, d = i ? -1 : 1, k = m.b ? 1 - m.t / RULES.comboFuse : 0, r = 74 * (1 - k * k), cx = x + d * 70 * k * k, cy = y - 62;
  S2(c, 'spiral', t / 7 | 0, x, y, 2.6, d < 0);
  [m.a, m.b].forEach((e, n) => { badge(c, e, x + (n * 2 - 1) * 24, y - 168, !!e); if (!e) return; const a = t / 7 * (1 + k) + n * 3.14; M2(c, BOLT[e], t / 4 % 5, cx + Math.cos(a) * r, cy + Math.sin(a) * r * .5, 1.7 + k * 1.6, Math.sin(a) > 0); }); }

/* where it lands */
function burstOn(key, x, ground, d) { if (CLAN_BURST[key]) return CLAN_BURST[key](x, ground, d);
  const big = (name, z, rate = 5, dx = 0, flip = d < 0) => add({ t: 'a', sheet: 'super', name, x: x + dx, y: ground + 6, scale: z, a: 0, rate, flip, l: SPR.super[name].length * rate });
  if (key === 'fire+water') { // a bank of steam in both colours, white in the middle
    for (let i = 0; i < 28; i++) { const n = i / 7 | 0; add({ t: 'a', sheet: 'meteor', name: n < 3 ? (i % 2 ? 'red' : 'blue') + (n + 1) : 'fog4', x: x + (i % 7 - 3) * 34 + rand(-10, 10), y: ground - 30 - i * 5 % 7 * 15 - n * 5, vx: (i % 7 - 3) * .5, vy: rand(-2.4, -1), scale: 2.3 - n * .38, a: 3, rate: 15, flip: i % 2 > 0, l: 44 }); }
    spark(x, ground - 80, '#f29384', 20, 10); spark(x, ground - 80, '#93c8f4', 20, 9); return; }
  const E = key.split('+'); if (E.includes('earth')) big(E.includes('fire') ? 'burst' : 'rockburst', 3.1); if (E.includes('water')) big(E.includes('earth') ? 'mud' : E.includes('fire') ? 'steam' : 'splash', 3.2, 6);
  if (E.includes('fire')) big('flame', 2.1, 8, -d * 20); if (E.includes('air')) for (const n of [0, 1]) add({ t: 'a', sheet: 'super', name: 'spiral', x, y: ground - n * 30, scale: 3.4 + n, a: 0, rate: 9, flip: !!n, l: 18, vy: -2 });
  for (const e of E) spark(x, ground - 80, EC[e][2], 16, 10); }

/* the cut-in: both elements share the banner and the attack itself storms across it */
function cutIn() { const { i, el, key, a, b, t } = cut, k = calm ? 1 : Math.min(1, t / 7), out = calm ? 0 : Math.max(0, (t - 41) / 7), d = i ? -1 : 1; c.save(); c.fillStyle = '#17141fb0'; c.fillRect(0, 0, W, H); c.translate(-d * (1 - k) * W + d * out * W | 0, (H - 720) / 2);
  c.fillStyle = INK; c.fillRect(-20, 176, W + 40, 368); c.save(); c.beginPath(); c.rect(-20, 188, W + 40, 344); c.clip();
  [a, b].forEach((e, n) => { c.fillStyle = EC[e][1]; c.fillRect(-20, 188 + n * 172, W + 40, 172); c.fillStyle = EC[e][0]; for (let q = 0; q < 8; q++) { const o = (q * 173 + n * 90 + t * 60) % (W + 420) - 420; c.fillRect(i ? W - o - 300 : o, 196 + n * 172 + q * 21, 300, 8); } });
  LOOK[key](c, i ? W * .34 : W * .66, 500, t + 20, d, 1.35); c.restore();
  frame(c, el, 'idle', t / 7 % SPR[el].idle.length, i ? W - 220 : 220, 560, 7, !!i); label(c, superName(key), i ? W * .34 : W * .66, 590, 88, '#fff', 'center');
  [a, b].forEach((e, n) => icon(c, e, (i ? W * .34 : W * .66) + (n * 2 - 1) * 36, 150, 60)); c.restore(); }
