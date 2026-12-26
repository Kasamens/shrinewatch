/* What the player sees and hears of the rules: sim.js reports events, react() turns them into sounds, sparks and shaking, pose() picks each fighter's animation. */
/* ---------- events to effects ---------- */
const quake = n => { shake = Math.max(shake, n); };
const act = (i, an, len, from = 0) => { view[i].act = { an, len, from }; view[i].t = 0; };
function react(e) {
  const P = g.p[e.i], px = i => X(RULES.playerX[i]), sx = i => X(RULES.shrineX[i]), y = l => LY[l] - 60, dir = e.i ? -1 : 1, v = view[e.i], hum = (n, vol, r) => demo() || play(n, vol, r);
  if (e.k === 'hop') { hum('hop', .4); buf[e.i].up = buf[e.i].down = 0; v.act = null; }
  if (e.k === 'wind') { v.act = null; hum('hop', .25, .7); }
  if (e.k === 'empty') { v.empty = 24; v.lack = tick - v.lackAt < 180 ? v.lack + 1 : 1; v.lackAt = tick; hum('ui', .5, .6); }
  if (e.k === 'feint') { spark(px(e.i) + dir * 44, y(P.from), EC[e.el][0], 8, 4); floatText(px(e.i), y(P.from) - 70, 'Feint', '#c9c4d4', 22); }
  if (isHuman(e.i)) { if (e.k === 'block') buzz(18); if (e.k === 'hit') buzz(e.heavy ? 70 : 40); if (e.k === 'counter' && e.perfect || e.k === 'half') buzz(30); if (e.k === 'charged') buzz(12); if (e.k === 'launch') buzz([30, 30, 60]); }
  if (e.k === 'block') { v.act = null; v.block = 30; v.white = .6; hum('clash', .6, .6); freeze = Math.max(freeze, 4); quake(3); impact(e.el, px(e.i) + dir * 78, y(e.lane), 2.6, !e.i); spark(px(e.i) + dir * 46, y(e.lane), '#fff', 10, 6); floatText(px(e.i), y(e.lane) - 74, 'Blocked', '#d8e4f4', 22); }
  if (e.k === 'throw') { v.quiet = 0; if (isHuman(e.i)) threwOne(); hum('shoot_' + e.el, e.big ? .8 : .5, e.big ? .8 : 1.1); act(e.i, 'throw', e.rec + 4, .3); spark(px(e.i) + dir * 56, y(P.lane), EC[e.el][2], e.big ? 14 : 5, e.big ? 8 : 4); if (e.big) quake(5);
    if (e.prime) { hum('reflect', .5, 1.3); spark(px(e.i) + dir * 56, y(P.lane), '#fff', 14, 9); floatText(px(e.i) + dir * 30, y(P.lane) - 100, 'Perfect charge!', '#ffd25a', 28); if (isHuman(e.i)) buzz(35); } }
  if (e.k === 'charged') { hum('charged', e.shrine ? .55 : .4, e.shrine ? 1.25 : 1); spark(px(e.i) + dir * 30, y(P.lane), EC[e.el][2], 14); }
  if (e.k === 'counter') { const x = X(e.x), yy = y(e.lane); impact(e.lost, x, yy, e.perfect ? 3 : 2.3, !e.i);
    if (e.perfect) { hum('reflect', .7); freeze = Math.max(freeze, 4); quake(5); spark(x, yy, '#fff', 12, 8); floatText(x + dir * 40, yy - 104, 'Perfect counter!', '#ffd25a', 30); } else { hum('clash', .4, 1.2); floatText(x, yy - 40, `${NAME(e.el)} beats ${NAME(e.lost)}`, EC[e.el][2], 22); } }
  if (e.k === 'switch') { const x = X(e.x), yy = y(e.lane); fx = fx.filter(q => q.text !== 'Perfect counter!'); hum('charged', .7, 1.3); hum('shoot_' + e.el, .7, .8); freeze = Math.max(freeze, 4); quake(6); impact(e.from, x, yy, 3, !!e.i); spark(x, yy, EC[e.el][2], 18, 9); spark(x, yy, '#fff', 8, 7); floatText(x, yy - 56, e.from === e.el ? `Charged ${NAME(e.el)}!` : `Switched to ${NAME(e.el)}!`, EC[e.el][2], 30); if (isHuman(e.i)) buzz(40); }
  if (e.k === 'clash') { const x = X(e.x); hum('clash', .5, .85); impact(e.el, x - 14, y(e.lane), 2.3); impact(e.el2 || e.el, x + 14, y(e.lane), 2.3, true); spark(x, y(e.lane), '#fff', 7); floatText(x, y(e.lane) - 40, e.win ? (e.win === 'charged' ? 'Charge breaks through!' : e.win === 'half' ? `${NAME(e.el)} beats ${NAME(e.el2)}` : e.win === 'combo' ? 'Swallowed!' : 'Ultimate breaks through!') : 'Cancelled', e.win ? '#ffd25a' : '#fff3d0', 22); }
  if (e.k === 'heal') { const x = sx(e.i); hum('heal', .3); for (let i = 0; i < 5; i++) add({ t: 'd', x: x + rand(-36, 36), y: LY[e.lane] - rand(10, 100), vx: 0, vy: -1.4, s: 6, col: EC.water[2], l: 30 }); }
  if (e.k === 'mix') { v.act = null; hum('charged', .5, .7); buf[e.i].ult = 0; }
  if (e.k === 'pick') { hum('charged', .5, 1.2); spark(px(e.i), y(P.lane), EC[e.el][2], 10); }
  if (e.k === 'ult') { act(e.i, 'ult', 60); hum('ult', .9); if (!demo()) cut = { ...e, t: 0 }; }
  if (e.k === 'quake') { if (!demo()) layer(landing('earth+earth')); quake(18); buzz(120); for (const l of liveLanes(g)) for (const o of [-20, 70]) anim('earth_spike', sx(1 - e.i) + dir * -o, LY[l] - BASE.earth_spike * 2.6, 2.6, 0, 8, 4, !!e.i); }
  if (e.k === 'launch' && isHuman(e.i) && pick.mode !== 'two') launched();
  if (e.k === 'launch' && !demo()) layer(LAUNCH[e.key]);
  if (e.k === 'launch' && e.key !== 'earth+earth') { for (const el of new Set(e.key.split('+'))) { spark(px(e.i) + dir * 60, y(P.lane), EC[el][2], 16, 9); } if (e.key === 'fire+fire') shiftFlash = Math.max(shiftFlash, .4); quake(12); }
  if (e.k === 'slide') { hum('shoot_air', .6, .6); spark(X(e.x), y(e.lane), EC.air[2], 14, 8); }
  if (e.k === 'half') { const x = X(e.x), yy = y(e.lane) - 20; hum('reflect', .8, e.left ? 1 : 1.3); freeze = Math.max(freeze, 7); quake(9); impact(e.lost, x, yy, 4.5, !e.i); spark(x, yy, EC[e.lost][2], 22, 11); spark(x, yy, '#fff', 10, 8);
    floatText(x, yy - 70, e.left ? `${NAME(e.lost)} destroyed!` : 'Fully countered!', e.left ? EC[e.el][2] : '#ffd25a', e.left ? 30 : 38); if (e.left) floatText(x, yy - 40, `${NAME(e.left)} still flies: use ${NAME(answerTo(e.left))}`, '#fff3d0', 22); }
  if (e.k === 'hit') { v.white = 1; v.act = null; hum('hit', .7); freeze = Math.max(freeze, e.heavy ? 8 : 4); quake(e.heavy ? 10 : 5); floatText(px(e.i), y(e.lane) - 74, e.combo > 1 ? `${e.combo} hit combo!` : e.why === 'crush' ? 'Guard broken!' : 'Punished!', e.i && isHuman(0) ? '#ffd25a' : '#ff8a5a', 32); impact(e.el, px(e.i) + dir * 50, y(e.lane), e.heavy ? 4 : 3, !e.i); spark(px(e.i), y(e.lane), EC[e.el][2], 8); }
  if (e.k === 'shrine') { const x = sx(e.i), big = e.dmg > 11, yy = LY[e.lane] - 82; hum('shrine', big ? .8 : .5, e.rate > 1 ? .8 : e.rate < 1 ? 1.3 : 1); quake(2 + e.dmg * .35); if (big) freeze = Math.max(freeze, 4);
    if (e.combo && g.ev.find(q => q.k === 'shrine' && q.combo && q.i === e.i && q.lane === e.lane) === e) { burstOn(e.combo, x, LY[e.lane], dir); quake(16); if (!demo()) layer(landing(e.combo)); if (isHuman(e.i)) buzz(80); }
    if (!e.combo) impact(e.el, x + dir * 22, yy, 2.2 + e.dmg * .06, !e.i); for (let i = 0; i < 2 + e.dmg / 5; i++) chunk(x, yy, g.s[e.i][e.lane].el);
    if (T && !demo() || guideOn() && guidePage().damage) floatText(x + dir * 40, yy - 30, `${Math.round(e.dmg)} damage`, '#fff3d0', 22);
    if (e.rate !== 1) floatText(x + dir * 40, yy - 56, e.rate > 1 ? 'Weak spot!' : 'Resisted', e.rate > 1 ? '#ffd25a' : '#c9c4d4', e.rate > 1 ? 26 : 22); }
  if (e.k === 'fall') { const x = sx(e.i), yy = LY[e.lane] - 70; hum('fall', 1); quake(20); freeze = 14; if (!demo()) slow = g.over !== null ? 75 : net?.on || watching ? 0 : 39; buzz(isHuman(e.i) ? [90, 40, 140] : [50, 30, 90]); anim('explosion', x, yy, 4.5, 0, 6, 5); for (let i = 0; i < 14; i++) { chunk(x + rand(-30, 30), yy, g.s[e.i][e.lane].el, 13); chunk(x + rand(-60, 100) * dir, LY[e.lane], null, 9); } floatText(x + dir * 100, LY[e.lane] - 110, 'Shrine broken', '#ff8a5a', 32); }
  if (e.k === 'shift') { shiftFlash = 1; hum('shift', .6); for (const i of [0, 1]) for (const l of liveLanes(g)) spark(sx(i), LY[l] - 82, EC[g.s[i][l].el][2], 14, 7); }
}

/* sparks stream from a shrine to its fighter while it helps them charge */
function lend() { if (tick % (calm ? 8 : 3)) return; g.p.forEach((p, i) => { if (!lends(i, p.lane)) return; const a = X(RULES.shrineX[i]), b = X(RULES.playerX[i]) + (i ? -46 : 46), n = 16, x = a + rand(-14, 14), y = LY[p.lane] - 84 + rand(-20, 20);
  add({ t: 'd', x, y, vx: (b - x) / n, vy: (LY[p.lane] - 60 - y) / n, s: 8, col: EC[p.wind][tick % 2 ? 0 : 2], l: n }); }); }

/* ---------- fighter animation ---------- */
const HOLD = { fire: [2, 7], water: [3, 9], air: [1, 4], earth: [3, 9] };
/* guard goes up when a shot this fighter can block is about to land */
const bracing = (p, i) => phase === 'play' && !p.wind && !p.rec && !p.mix && !p.quake && p.energy >= RULES.blockCost * CLANS[p.clan].block && g.shots.some(s => { const t = (RULES.playerX[i] - s.x) / s.v; return s.o !== i && !s.hit && s.lane === p.lane && s.kind === 'shot' && t > 0 && t < 30; });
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
  else if (p.mix) set('throw', N => N * (.14 + .1 * Math.sin(tick / 9)));
  else if (p.wind) set('throw', N => Math.min(1, p.wt / THROW[p.wind].start) * N * .28);
  else if (phase === 'play' && p.rec > 0 && !p.quake) set('idle', () => 0);
  else set('idle', N => (v.t / 7) % N); }); }
