/* Game rules only: fixed 60 Hz, no drawing, no randomness, inputs in, events out.
   Input per player: { up, down, ult, throw: element pressed this frame or null, hold: element still held or null } */
if (typeof module !== 'undefined') Object.assign(globalThis, require('./data.js'));

/* Both sides always own the same three shrine elements, in mirrored order, so neither has the better set. */
const layout = k => { const a = [0, 1, 2].map(l => ELEMENTS[(k + l * (k % 2 ? 1 : 3)) % 4]); return [a, [a[2], a[1], a[0]]]; };

/* last: the round before in the same match, whose ultimate bars carry over */
function newRound(c0, c1, start = 0, last = null) {
  const player = clan => ({ clan, lane: 1, from: 1, mv: 0, mvT: 1, wind: null, wt: 0, charge: 0, need: 0, rec: 0, energy: RULES.energy, want: null, wantT: 0, stun: 0, safe: 0, combo: 0, ult: 0, quake: 0, mix: null, swId: 0, swT: 0 });
  const els = layout(start);
  const p = [player(c0), player(c1)]; if (last) p.forEach((q, i) => q.ult = last.p[i].ult * RULES.ultCarry);
  return { t: RULES.roundTime, shift: RULES.shiftEvery, k: start, dead: [0, 0, 0], shots: [], over: null, ev: [], id: 0,
    p,
    s: [c0, c1].map((c, i) => els[i].map(el => { const max = RULES.shrineHp * CLANS[c].hp; return { el, hp: max, max, burn: 0 }; })) };
}

const liveLanes = g => [0, 1, 2].filter(l => !g.dead[l]);
const lost = (g, i) => g.s[i].filter(s => s.hp <= 0).length;
const hpSum = (g, i) => g.s[i].reduce((a, s) => a + Math.max(0, s.hp), 0);
const sudden = g => g.t >= RULES.suddenDeath ? 1 : 1 + (1 - g.t / RULES.suddenDeath) * RULES.suddenMax;
const versus = (el, shrine) => beats(el, shrine) ? RULES.weakShrine : el === shrine ? RULES.sameShrine : 1;
const throwPow = (clan, el) => THROW[el].pow * (clan === el ? RULES.ownElement : 1);
/* frames a fighter has to charge this element: fewer when their own shrine in this lane has it too */
const chargeNeed = (g, i, el) => { const s = g.s[i][g.p[i].lane]; return s.hp > 0 && s.el === el ? Math.round(RULES.chargeTime * RULES.shrineCharge) : RULES.chargeTime; };
const boosted = p => !!p.wind && p.need < RULES.chargeTime;
/* a charge is perfect for a moment after it is full, then it fades */
const goldTime = p => boosted(p) && p.wind === p.clan ? RULES.homeCharge : RULES.perfectCharge; // how long: longer for the clan's own element at a shrine of it
const primed = p => !!p.wind && p.charge >= p.need && p.charge < p.need + goldTime(p);
const chargePower = p => { const R = RULES, late = p.charge - p.need - goldTime(p); return p.charge < p.need ? 1 : late < 0 ? R.chargePow : R.chargePow - (R.chargePow - R.chargeLow) * Math.min(1, late / (R.chargeMax - p.need - goldTime(p))); };
const weakest = (g, i) => g.s[i].filter(s => s.hp > 0).sort((a, b) => a.hp / a.max - b.hp / b.max)[0];

function moveTo(g, i, lane, time) { const p = g.p[i]; p.from = p.lane; p.lane = lane; p.mv = p.mvT = time; p.wind = null; p.mix = null; p.charge = 0; p.rec = 0; g.ev.push({ k: 'hop', i }); }
const gainEnergy = (g, i, n) => { g.p[i].energy = Math.min(RULES.energy, g.p[i].energy + n); };
const open = p => !!p.wind || !!p.mix || p.rec > 0 || p.stun > 0; // caught in the middle of something, so not guarding
const gainUlt = (g, i, n) => { g.p[i].ult = Math.min(100, g.p[i].ult + n); };

function hurtShrine(g, i, lane, dmg, by, rate = 1, combo, was) { // i = shrine owner
  const s = g.s[i][lane];
  if (s.hp <= 0 || g.dead[lane]) return;
  s.hp -= dmg; gainUlt(g, 1 - i, dmg * RULES.ultDeal); gainUlt(g, i, dmg * RULES.ultTake);
  if (by) g.ev.push({ k: 'shrine', i, lane, dmg, el: by, rate, combo, was });
  if (g.train) s.hp = Math.max(1, s.hp); // nothing breaks in training
  if (s.hp > 0) return;
  s.hp = 0; g.dead[lane] = 1; g.ev.push({ k: 'fall', i, lane });
  g.shots = g.shots.filter(q => q.lane !== lane);
  g.p.forEach((p, j) => { if (p.lane !== lane || lost(g, i) >= RULES.shrinesToWin) return;
    const l = liveLanes(g).sort((a, b) => Math.abs(a - lane) - Math.abs(b - lane))[0]; if (l !== undefined) moveTo(g, j, l, 24); });
}

/* a fighter's own element twice: one attack without a second half, or a quake */
function clanSuper(g, i) { const p = g.p[i], U = CLAN_SUPERS[p.clan], dir = i ? -1 : 1;
  if (U.quake) { p.quake = U.quake; return; }
  const l = p.lane, id = ++g.id; g.shots.push({ id, o: i, lane: l, from: l, slide: 0, x: RULES.playerX[i] + dir * 45, v: U.speed * dir, pow: U.pow, el: p.clan, kind: 'combo', clan: p.clan, chase: U.chase || 0, pair: id, hit: 0, won: 0 }); }
/* the tornado slides one lane towards the rival, once */
function chase(g, s) { if (s.slide > 0) s.slide--; const [a, b] = RULES.playerX, way = (s.o ? b - s.x : s.x - a) / (b - a); if (!s.chase || s.hit || way < s.chase) return;
  s.chase = 0; const want = g.p[1 - s.o].lane, d = Math.sign(want - s.lane); let l = s.lane + d; if (g.dead[l]) l += d; if (d && l >= 0 && l < 3 && !g.dead[l]) { s.from = s.lane; s.lane = l; s.slide = RULES.slideTime; g.ev.push({ k: 'slide', i: s.o, x: s.x, lane: l }); } }

function stagger(p, n) { if (p.mix && p.mix.b) p.ult = 50; p.mix = null; p.stun = n; p.safe = n + RULES.safe; p.wind = null; p.charge = 0; p.rec = 0; p.want = null; }

const rank = s => s.kind === 'shot' ? 0 : s.kind === 'charged' ? 1 : 2;
const mateOf = (g, u) => g.shots.find(s => s.pair === u.pair && s !== u && s.pow > 0); // the other half, if it still flies
/* two combinations meet: first the counters, then equal elements cancel, then the rest cancel one for one */
function comboClash(g) { const C = o => g.shots.filter(s => s.o === o && s.kind === 'combo' && s.pow > 0 && !s.hit);
  for (const rule of [(a, b) => beats(a, b) || beats(b, a), (a, b) => a === b, () => true]) for (const a of C(0)) for (const b of C(1)) {
    if (a.pow <= 0 || b.pow <= 0 || a.lane !== b.lane || a.x < b.x - 26 || !rule(a.el, b.el)) continue;
    const w = beats(a.el, b.el) ? a : beats(b.el, a.el) ? b : null; for (const s of [a, b]) s.pow = s === w ? s.pow * RULES.counterKeep : 0;
    g.ev.push({ k: 'clash', x: (a.x + b.x) / 2, lane: a.lane, el: w ? w.el : a.el, el2: w ? (w === a ? b : a).el : b.el, win: w ? 'half' : null }); }
}

function counterWon(g, win, lose) {
  const o = win.o, near = Math.abs(win.x - RULES.playerX[o]) < RULES.perfectRange;
  win.pow = win.pow * RULES.counterKeep; win.won++;
  if (near && !win.perfect) { win.perfect = 1; win.pow *= RULES.perfectPow; win.v = Math.sign(win.v) * Math.min(RULES.maxSpeed, Math.abs(win.v) * RULES.perfectSpeed);
    if (win.el !== g.p[o].clan || win.kind === 'shot') { g.p[o].swId = win.id; g.p[o].swT = RULES.switchTime; } } // the switch: see step()
  gainUlt(g, o, near ? RULES.ultPerfect : RULES.ultCounter);
  gainEnergy(g, o, near ? RULES.perfectEnergy : RULES.counterEnergy);
  const mend = CLANS[g.p[o].clan].mend, s = weakest(g, o);
  if (mend && s && s.hp < s.max) { s.hp = Math.min(s.max, s.hp + mend); g.ev.push({ k: 'heal', i: o, lane: g.s[o].indexOf(s) }); }
  g.ev.push({ k: 'counter', i: o, x: (win.x + lose.x) / 2, lane: win.lane, el: win.el, lost: lose.el, was: lose.was, perfect: near });
}

function step(g, inp) {
  g.ev = [];
  if (g.over !== null) return;
  const R = RULES;
  if (--g.shift <= 0) { g.shift = R.shiftEvery; g.k++; layout(g.k).forEach((row, i) => row.forEach((el, l) => { g.s[i][l].el = el; })); g.ev.push({ k: 'shift' }); }

  g.p.forEach((p, i) => {
    const c = CLANS[p.clan], k = inp[i] || {}, dir = i ? -1 : 1;
    const shoot = (lane, el, pow, v, kind) => g.shots.push({ id: ++g.id, o: i, lane, x: R.playerX[i] + dir * 45, v: v * dir, pow, el, kind, hit: 0, won: 0 });
    if (p.safe > 0) p.safe--;
    let pressed = k.throw;
    if (p.swT > 0) { // a perfect counter just now: the clan's element turns that shot into a charged one, instead of the perfect bonus and instead of a new throw
      const s = g.shots.find(s => s.id === p.swId && s.pow > 0 && !s.hit); p.swT--;
      if (!s || p.stun || p.mix) p.swT = 0;
      else if (pressed === p.clan) { const from = s.el; s.pow = from === p.clan ? Math.max(s.pow, R.switchPow) : R.switchPow; s.el = p.clan; s.kind = 'charged'; s.v = dir * R.switchSpeed; s.sw = s.x; s.was = from; s.prime = 0;
        p.swT = 0; pressed = null; if (p.want === p.clan) { p.want = null; p.wantT = 0; } g.ev.push({ k: 'switch', i, x: s.x, lane: s.lane, el: s.el, from }); }
    }
    if (pressed) { p.want = pressed; p.wantT = 16; } else if (!p.stun && p.wantT > 0 && --p.wantT === 0) p.want = null; // slightly early presses still count
    if (p.quake > 0 && --p.quake === 0) {
      const q = g.p[1 - i]; g.ev.push({ k: 'quake', i });
      if (!q.mv) stagger(q, R.crushStun); // jump as it lands to keep your feet
      for (const l of liveLanes(g)) hurtShrine(g, 1 - i, l, CLAN_SUPERS.earth.pow * sudden(g), 'earth');
    }
    if (p.stun > 0) { if (!--p.stun) p.combo = 0; if (p.mv) p.mv--; return; }
    if (!p.wind && !p.rec && !p.mix && !p.quake) p.energy = Math.min(R.energy, p.energy + 1 / R.energyTime);
    if (p.rec > 0) { p.rec--; return; } // committed: no moving, throwing or guarding until this ends
    const d = (k.down ? 1 : 0) - (k.up ? 1 : 0);
    if (d && !p.quake && !(p.mix && p.mix.b) && (!p.mv || (c.airHop && p.mv < p.mvT - 2))) { let l = p.lane + d; if (g.dead[l]) l += d;
      if (l >= 0 && l < 3 && !g.dead[l]) { if (p.wind) { gainEnergy(g, i, c.feintBack ?? R.feintBack); g.ev.push({ k: 'feint', i, el: p.wind }); } moveTo(g, i, l, c.move); } }
    if (p.mv) { p.mv--; return; }
    if (p.quake) return;
    if (p.mix) { // bar full and calling the elements: open to a hit; moving away calls it off and keeps the bar
      const m = p.mix;
      if (m.b) { if (--m.t > 0) return;
        if (m.a === m.b) clanSuper(g, i); else { for (const el of [m.a, m.b]) shoot(p.lane, el, R.comboPow * (el === p.clan ? R.ownElement : 1), R.comboSpeed, 'combo');
        g.shots.slice(-2).forEach(s => { s.pair = g.id; }); } g.ev.push({ k: 'launch', i, key: comboKey(m.a, m.b) }); p.mix = null; p.ult = 0; p.rec = p.quake ? 0 : 26; return; }
      if (p.want && (p.want !== m.a || p.want === p.clan)) { // only your own element works twice
        if (!m.a) { m.a = p.want; g.ev.push({ k: 'pick', i, el: m.a }); } else { m.b = p.want; m.t = m.a === m.b && CLAN_SUPERS[m.a].quake ? 1 : R.comboFuse; g.ev.push({ k: 'ult', i, el: p.clan, key: comboKey(m.a, m.b), a: m.a, b: m.b }); } }
      p.want = null; p.wantT = 0; return;
    }
    if (k.ult && p.ult >= 100) { if (p.wind) gainEnergy(g, i, R.feintBack); p.mix = { a: null, b: null, t: 0 }; p.wind = null; p.charge = 0; p.want = null; p.wantT = 0; g.ev.push({ k: 'mix', i }); return; }
    if (p.wind) { // winding up; keep holding to charge, let go to throw, move to feint
      const T = THROW[p.wind];
      if (++p.wt < T.start) return;
      if (k.hold === p.wind && p.charge < R.chargeMax) { if (++p.charge === p.need) g.ev.push({ k: 'charged', i, el: p.wind, shrine: boosted(p) }); return; }
      const big = p.charge >= p.need, prime = primed(p);
      shoot(p.lane, p.wind, throwPow(p.clan, p.wind) * chargePower(p), T.speed * (big ? R.chargeSpeed : 1), big ? 'charged' : 'shot'); if (prime) g.shots.at(-1).prime = 1;
      p.rec = Math.round(T.rec * c.rec); g.ev.push({ k: 'throw', i, el: p.wind, big, prime, rec: p.rec }); p.wind = null; p.charge = 0;
    } else if (p.want) {
      if (p.energy >= 1) { p.energy--; p.wind = p.want; p.wt = 0; p.charge = 0; p.need = chargeNeed(g, i, p.wind); g.ev.push({ k: 'wind', i, el: p.wind }); } else g.ev.push({ k: 'empty', i });
      p.want = null; p.wantT = 0;
    }
  });

  for (const s of g.shots) { s.x += s.v; if (s.clan) chase(g, s); }
  comboClash(g);
  for (const a of g.shots) if (!a.o) for (const b of g.shots) {
    if (!b.o || a.pow <= 0 || b.pow <= 0 || a.lane !== b.lane || a.x < b.x - 26 || a.hit || b.hit || a.kind === 'combo' && b.kind === 'combo') continue;
    if (a.kind === 'combo' || b.kind === 'combo') { // a throw meets a combination: the right element destroys its half, anything else is swallowed
      const u = a.kind === 'combo' ? a : b, s = u === a ? b : a, mate = mateOf(g, u); if (!beats(s.el, u.el) && mate && beats(s.el, mate.el)) continue; // it belongs to the other half
      const won = beats(s.el, u.el); s.pow = 0; g.ev.push({ k: won ? 'half' : 'clash', i: s.o, x: (a.x + b.x) / 2, lane: a.lane, el: s.el, lost: u.el, left: won && mate ? mate.el : null, win: won ? undefined : 'combo' });
      if (won) { u.pow = 0; gainUlt(g, s.o, R.ultCounter); if (!mate) gainEnergy(g, s.o, R.counterEnergy); }
      continue; }
    if (a.el === b.el) { // same element: ultimate > charged > normal, and equals cancel out
      const d = rank(a) - rank(b), keep = Math.abs(d) > 1 ? 1 : RULES.priorityKeep; g.ev.push({ k: 'clash', x: (a.x + b.x) / 2, lane: a.lane, el: a.el, win: d ? (d > 0 ? a : b).kind : null });
      a.pow *= d > 0 ? keep : 0; b.pow *= d < 0 ? keep : 0; continue; }
    if (beats(a.el, b.el)) { counterWon(g, a, b); b.pow = 0; } else if (beats(b.el, a.el)) { counterWon(g, b, a); a.pow = 0; }
    else { // no counter either way: both vanish, unless only one of them was charged
      const d = (a.kind === 'shot' ? 0 : 1) - (b.kind === 'shot' ? 0 : 1); g.ev.push({ k: 'clash', x: (a.x + b.x) / 2, lane: a.lane, el: a.el, el2: b.el });
      a.pow *= d > 0 ? RULES.priorityKeep : 0; b.pow *= d < 0 ? RULES.priorityKeep : 0; }
  }
  for (const s of g.shots) {
    if (s.pow <= 0 || g.dead[s.lane]) continue;
    const i = s.o ? 0 : 1, q = g.p[i], past = x => i ? s.x >= x : s.x <= x;
    if (!s.hit && past(R.playerX[i] + (i ? -30 : 30))) {
      s.hit = 1;
      if (q.lane === s.lane && !q.mv) {
        const first = s.kind === 'combo' && g.shots.find(t => t.pair === s.pair && t.id < s.id && t.full);
        if (first) { s.pow *= first.pow / first.full; continue; } // both halves land together and count as one hit
        const full = s.pow; if (s.kind === 'combo') s.full = full;
        const cost = R.blockCost * CLANS[q.clan].block, heavy = s.kind !== 'shot';
        if (q.safe > 0 && !q.stun || !heavy && !open(q) && q.energy >= cost) { // guarded: the shot stops here
          if (!q.safe) { q.energy -= cost; q.rec = R.blockStun; } g.ev.push({ k: 'block', i, lane: s.lane, el: s.el, was: s.was }); s.pow = s.kind === 'combo' ? s.pow / 2 : 0; if (s.pow <= 0) continue;
        } else if (open(q)) { // caught: long stun, and the shot goes on to the shrine
          q.combo++; if (q.combo > 1) s.pow *= R.comboScale; else stagger(q, s.clan && CLAN_SUPERS[s.clan].stun || R.stun);
          gainEnergy(g, s.o, R.punishEnergy); gainUlt(g, s.o, R.ultPunish); g.ev.push({ k: 'hit', i, lane: s.lane, el: s.el, heavy: true, why: 'punish', combo: q.combo });
        } else { // charged shots and empty energy break a guard
          q.combo = 1; stagger(q, s.clan && CLAN_SUPERS[s.clan].stun || R.crushStun); s.pow *= 0.7; g.ev.push({ k: 'hit', i, lane: s.lane, el: s.el, heavy, why: 'crush', combo: 1 });
        }
      }
    }
    if (past(R.shrineX[i])) {
      const sh = g.s[i][s.lane], rate = versus(s.el, sh.el), dmg = (s.kind === 'combo' ? s.pow * rate : Math.min(R.throwCap, s.pow * rate)) * sudden(g), burn = CLANS[g.p[s.o].clan].burn;
      { const m = s.kind === 'combo' && mateOf(g, s); hurtShrine(g, i, s.lane, dmg, s.el, rate, s.kind !== 'combo' ? undefined : s.clan ? comboKey(s.el, s.el) : m ? comboKey(s.el, m.el) : s.el, s.was); } if (burn && sh.hp > 0) sh.burn = Math.min(20, sh.burn + dmg * burn); s.pow = 0;
    }
  }
  g.shots = g.shots.filter(s => s.pow > 0 && !g.dead[s.lane]);
  g.s.forEach((row, i) => row.forEach((s, l) => { if (s.burn > 0 && s.hp > 0) { const d = Math.min(s.burn, 0.04); s.burn -= d; hurtShrine(g, i, l, d); } }));
  g.t--;
  const a = lost(g, 0) >= R.shrinesToWin, b = lost(g, 1) >= R.shrinesToWin;
  if (a || b) g.over = a && b ? 2 : a ? 1 : 0;
  else if (g.t <= 0) { const d = Math.round(hpSum(g, 0) - hpSum(g, 1)); g.over = d ? (d > 0 ? 0 : 1) : 2; }
}

/* Training together in a room: two people, and nobody can win or lose. Nothing breaks (g.train), the clock and the shrine
   elements stand still, energy is endless and the ultimate bar fills by itself. Both devices and those who watch run this,
   so it obeys the same laws as step(). After changing it, raise ROOM_VERSION in room-hub.js. */
const PRACTICE = { ultTime: 240, mendAfter: 100 };
const startPractice = g => Object.assign(g, { practice: true, train: true, mend: 0 });
function practiceStep(g, inp) {
  g.t = RULES.roundTime; g.shift = RULES.shiftEvery;
  for (const p of g.p) { p.energy = RULES.energy; if (!p.mix) p.ult = Math.min(100, p.ult + 100 / PRACTICE.ultTime); }
  step(g, inp);
  if (g.ev.some(e => e.k === 'shrine')) g.mend = PRACTICE.mendAfter;
  else if (g.mend > 0 && --g.mend === 0) g.s.flat().forEach(s => { s.hp = s.max; s.burn = 0; });
}
/* one frame of a fight between two people, whichever kind it is */
const stepFight = (g, inp) => g.practice ? practiceStep(g, inp) : step(g, inp);

/* Computer player. It presses the same buttons a person has, and only sees a wind-up after a reaction delay. level 0 (gentle) to 3 (fierce). */
const newBrain = level => ({ level, wait: 20, hold: 0, bait: 0, saw: 0, sw: 0, swAt: -1 });
function think(b, g, i, rnd = Math.random) {
  const p = g.p[i], q = g.p[1 - i], L = b.level, C = CLANS[p.clan], skill = [0.08, 0.25, 0.4, 0.95][L], delay = [34, 30, 25, 12][L];
  const pick = a => a[Math.floor(rnd() * a.length)], go = l => l < p.lane ? { up: 1 } : { down: 1 };
  b.saw = q.wind ? b.saw + 1 : 0;
  if (p.swT > 0) { // a perfect counter: decide once whether to switch, and a moment later do it
    if (b.sw !== p.swId) { b.sw = p.swId; const s = g.shots.find(s => s.id === p.swId), el = g.s[1 - i][p.lane].el, worth = s && (RULES.switchPow * versus(p.clan, el) > s.pow * versus(s.el, el) || q.lane === s.lane);
      b.swAt = worth && rnd() < [0.15, 0.3, 0.45, 0.85][L] ? RULES.switchTime - Math.round([19, 15, 11, 8][L] + rnd() * 4) : -1; }
    if (p.swT <= b.swAt) { b.swAt = -1; return { throw: p.clan }; } }
  const incoming = g.shots.filter(s => s.o !== i && !s.hit).map(s => ({ s, t: (RULES.playerX[i] - s.x) / s.v, age: Math.abs(s.x - (s.sw ?? RULES.playerX[1 - i])) / Math.abs(s.v) }))
    .filter(x => x.t > 0 && x.age > delay * 0.7 && !g.shots.some(m => m.o === i && m.lane === x.s.lane && beats(m.el, x.s.el) && (m.x - x.s.x) * x.s.v > 0)).sort((x, y) => x.t - y.t);
  const here = incoming.find(x => x.s.lane === p.lane);
  if (p.mix) { if (p.mix.b || b.wait-- > 0) return {}; b.wait = [16, 11, 8, 6][L]; // choose the pair that hurts this shrine most, or surprise
    const e2 = ELEMENTS.filter(e => e !== p.mix.a || e === p.clan), hurt = e => throwPow(p.clan, e) / THROW[e].pow * versus(e, g.s[1 - i][p.lane].el);
    if (p.mix.a === p.clan ? rnd() < 0.45 : !p.mix.a && rnd() < 0.4) return { throw: p.clan }; // go for the clan's own attack
    return { throw: rnd() < skill * 0.6 ? e2.sort((x, y) => hurt(y) - hurt(x))[0] : pick(e2) }; }
  if (p.wind) {
    if (b.bait && p.wt > 7) { b.bait = 0; const l = liveLanes(g).filter(x => Math.abs(x - p.lane) === 1)[0]; if (l !== undefined) return go(l); }
    if (b.hold > 0) { if (here && here.t < 34 && rnd() < skill) { b.hold = 0; return {}; } b.hold--; return { hold: p.wind }; }
    return {};
  }
  if (p.stun || p.rec || p.mv || b.wait-- > 0) return {};
  b.wait = Math.round([16, 10, 6, 3][L] * (0.6 + rnd() * 0.8));
  const start = (el, hold = 0, bait = 0) => { b.hold = hold ? THROW[el].start + hold : 0; b.bait = bait; b.wait += [170, 140, 105, 4][L]; return { throw: el, hold: hold ? el : null }; };
  if (p.ult >= 100 && !here && (q.stun || q.rec || q.energy < 2 && rnd() < skill || rnd() < 0.1 * skill)) return { ult: 1 };
  if (here) { // counter it, step aside from a charged one, or stand and block
    const may = q.swT > 0 && q.swId === here.s.id && rnd() < skill * 0.5 ? q.clan : here.s.el; // it may still switch: sometimes answer that instead
    const ok = ELEMENTS.filter(e => beats(e, may) && THROW[e].start + 4 < here.t);
    if (p.energy >= 1 && ok.length && rnd() < 0.25 + skill * 0.6) return start(rnd() < skill ? pick(ok) : pick(ELEMENTS));
    if (here.s.kind !== 'shot' || p.energy < 0.6) { const l = liveLanes(g).filter(x => x !== p.lane)[0]; if (l !== undefined && here.t > 6 && here.t < 30 && rnd() < skill) return go(l); }
    if (rnd() < skill) return {};
  }
  const far = incoming.find(x => x.s.lane !== p.lane && x.t > C.move + 2 && x.t < 70);
  if (far && !here && rnd() < 0.2 + skill * 0.6) return go(far.s.lane);
  const value = (l, e) => throwPow(p.clan, e) * versus(e, g.s[1 - i][l].el), best = l => ELEMENTS.slice().sort((x, y) => value(l, y) - value(l, x))[0];
  if (p.energy < 1) return {};
  if (boosted(q) && b.saw > delay && q.charge > 0 && rnd() < skill * 0.5) { // their shrine helps them charge: get into that lane, or have the answer on its way
    if (q.lane !== p.lane) return go(q.lane); return start(answerTo(q.wind)); }
  const caught = q.stun > 20 || (q.wind && b.saw > delay && q.charge > 0);
  if (caught && rnd() < skill) return start(q.stun ? best(p.lane) : 'air');
  if (q.wind && b.saw > delay && q.lane === p.lane && rnd() < skill) return {}; // wait and see what it is
  if (rnd() > [0.3, 0.32, 0.3, 0.3][L] * (p.energy / RULES.energy) ** 1.5) { // stay patient, look for a better lane
    const score = l => value(l, best(l)) * 0.06 + (g.s[i][l].el === best(l) ? skill * 0.4 : 0) + (l === q.lane ? -0.5 : 0.3) + (1 - g.s[1 - i][l].hp / g.s[1 - i][l].max) * 1.2 + rnd() * 1.6;
    const l = liveLanes(g).sort((x, y) => score(y) - score(x))[0]; return l !== undefined && l !== p.lane && rnd() < 0.12 ? go(l) : {}; }
  if (rnd() < skill * 0.18) return start(pick(ELEMENTS), 0, 1);
  const el = rnd() < [0.05, 0.15, 0.3, 0.58][L] ? best(p.lane) : pick(ELEMENTS), need = chargeNeed(g, i, el), charge = (q.lane === p.lane && !q.wind ? 0.12 + skill * 0.25 : 0.06) + (need < RULES.chargeTime ? skill * 0.2 : 0);
  const late = rnd() < 0.2 + skill * 0.7 ? rnd() * 5 : rnd() * 45; // good ones let go in the perfect moment, others hold too long
  return start(el, rnd() < charge ? need + 2 + Math.floor(late) : 0);
}
if (typeof module !== 'undefined') module.exports = { startPractice, practiceStep, stepFight, chargeNeed, boosted, goldTime, primed, chargePower, clanSuper, mateOf, layout, newRound, step, newBrain, think, lost, hpSum, liveLanes, sudden };
