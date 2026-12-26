/* Training mode: two courses of lessons that watch for the right move, then free practice. The rival only presses normal buttons.
   id: the lesson's number in the match stats, which never changes (LESSON in relay/src/dashboard.js); 9 meant "all ten done" in older versions.
   lit: the elements to light up, instead of the counter to the next shot. miss: what to call out beside the fighter when a try was off (match.js shows T.cue). tip: a longer word, shown on the card. */
const COURSES = { basic: [
  { id: 0, name: 'Move', need: 3, rival: 'stay', on: e => e.k === 'hop' && e.i === 0, key: 'Press W and S to change lanes.', swipe: 'Swipe up or down to change lanes.', tap: 'Push the joystick up or down to change lanes.', slide: 'Push the joystick up or down to change lanes.' },
  { id: 1, name: 'Throw', need: 4, rival: 'stay', on: (e, T) => e.k === 'throw' && e.i === 0 && !T.seen.has(e.el) && T.seen.add(e.el), key: 'Throw all four elements with the arrow keys.', swipe: 'Swipe along each diagonal to throw all four elements, or tap them at the bottom.', tap: 'Tap the four buttons on the right to throw all four elements.', slide: 'On the right side, tap all four elements to throw them, or swipe up, down, left and right.' },
  { id: 2, name: 'Hit a weak spot', need: 2, rival: 'stay', on: e => e.k === 'shrine' && e.i === 1 && e.rate > 1, key: 'Move to a lane your rival is not guarding. Throw the element beside "weak to" at that shrine.' },
  { id: 3, name: 'Block', need: 2, rival: 'throws', on: e => e.k === 'block' && e.i === 0, key: 'Stand still in the lane and let the shot come. You guard on your own.' },
  { id: 4, name: 'Counter', need: 3, rival: 'throws', on: e => e.k === 'counter' && e.i === 0, key: 'Watch what your rival winds up, then throw the element that beats it. The right one lights up.' },
  { id: 8, name: 'Ultimate', need: 2, rival: 'stay', ult: true, on: e => e.k === 'launch' && e.i === 0, key: 'Your bar is full. Press Space, then two elements. Each pair makes its own attack, and your own element twice is your clan ultimate.', swipe: 'Your bar is full. Draw a full circle or double tap, then swipe or tap two elements.', tap: 'Your bar is full. Draw a full circle in the middle of the screen or double tap there, then tap two elements.', slide: 'Your bar is full. Draw a full circle on the right side or double tap there, then swipe or tap two elements.' },
], advanced: [
  { id: 6, name: 'Break a guard', need: 1, rival: 'blocks', on: e => e.k === 'hit' && e.i === 1 && e.why === 'crush', key: 'Your rival blocks everything. Hold a throw until it flashes, then let go.', swipe: 'Your rival blocks everything. Swipe, keep your finger down until it flashes, then let go.', tap: 'Your rival blocks everything. Hold a button until it flashes, then let go.' },
  { id: 5, name: 'Punish a charge', need: 2, rival: 'charges', on: e => e.k === 'hit' && e.i === 1 && e.why === 'punish', key: 'Your rival is slowly charging. Hit them with a quick Air throw before they let go.' },
  { id: 7, name: 'Feint', need: 2, rival: 'blocks', on: e => e.k === 'feint' && e.i === 0, key: 'Start a slow Earth throw, then press W or S before it flies.', swipe: 'Start a slow Earth throw, then swipe up or down before it flies.', tap: 'Tap Earth, then push the joystick before it flies.', slide: 'Swipe down for Earth, then push the joystick before it flies.' },
  { id: 11, name: 'Perfect charge', need: 3, rival: 'stay', on: (e, T) => mine(e, 'throw') && e.prime && !T.boost, miss: (e, T) => mine(e, 'throw') && !e.prime && !T.boost && offBy(T.held, T.gold),
    tip: (e, T, g) => mine(e, 'wind') && boosted(g.p[0]) && `Your shrine speeds up ${THROW[e.el].name} in this lane. Use another element for now.`,
    key: 'Hold a throw. A frame closes in on the icon: let go the moment it turns gold.', swipe: 'Swipe and keep your finger down. A frame closes in on the icon: let go the moment it turns gold.', tap: 'Hold a button. A frame closes in on the icon: let go the moment it turns gold.', slide: 'Swipe and keep your finger down. A frame closes in on the icon: let go the moment it turns gold.' },
  { id: 12, name: 'Matching shrine', need: 3, rival: 'stay', on: (e, T) => mine(e, 'throw') && e.prime && T.boost, miss: (e, T) => mine(e, 'throw') && !e.prime && T.boost && offBy(T.held, T.gold), lit: g => [g.s[0][g.p[0].lane].el],
    tip: (e, T, g) => mine(e, 'wind') && !boosted(g.p[0]) && `The shrine behind you is ${THROW[g.s[0][g.p[0].lane].el].name}. Charge that element here.`,
    key: 'Charge the element of the shrine behind you. It is full sooner, so let go sooner: again just as it turns gold.' },
  { id: 13, name: 'Perfect counter', need: 2, rival: 'heavy', on: e => mine(e, 'switch'), miss: (e, T) => mine(e, 'counter') && !e.perfect ? 'Too early: let it come closer' : mine(e, 'hit') && 'Too late',
    lit: g => { const p = g.p[0]; return p.swT > 0 ? [p.clan] : g.shots.some(s => s.o === 1 && !s.hit && s.lane === p.lane && s.x < 490 && s.x > 300) && [answerTo('earth')]; },
    key: clan => `Wait until Air lights up, then throw it. Right after it throw ${clan === 'air' ? 'Air again' : THROW[clan].name + ', your own element,'} to charge your shot.` },
  { id: 10, name: 'Stop an ultimate', need: 1, rival: 'ults', on: e => e.k === 'half' && e.i === 0 && !e.left, key: 'Your rival joins two elements. Stay in the lane and throw both counters, one after the other. They light up.' },
], free: [] };
const DONE = { basic: 14, advanced: 15, free: 16 }; // in the stats, for someone who is not in a lesson: the course they finished, or free practice from the start
const mine = (e, k) => e.k === k && e.i === 0;
/* how far a charge was off when it was let go; held: frames since it was full, gold: how long the perfect moment lasts */
const offBy = (held, gold) => { const late = held - gold + 1; return held < 0 ? held > -7 ? 'Just too early' : 'Too early' : late < 7 ? 'Just too late' : 'Too late'; };
/* The first fight, for new players: three moves to learn, then a real win against a gentle rival. Their shrines are weak and yours are strong, so that even random throwing wins almost 9 of 10. */
const FIRST = [
  { name: 'Throw', need: 2, rival: 'away', on: e => e.k === 'shrine' && e.i === 1, key: 'Press any arrow key to throw at the crystal shrine across from you.', swipe: 'Swipe along any diagonal, or tap an element, to throw at the crystal shrine across from you.', tap: 'Tap any of the four buttons on the right to throw at the crystal shrine across from you.', slide: 'Tap an element on the right, or swipe towards it, to throw at the crystal shrine across from you.' },
  { name: 'Block', need: 1, rival: 'slow', on: e => e.k === 'block' && e.i === 0, key: 'Your rival throws back. Stand still and do nothing: you block on your own.' },
  { name: 'Counter', need: 2, rival: 'slow', on: e => e.k === 'counter' && e.i === 0, key: 'Every element beats one other. When a throw comes, use the one that lights up.' },
  { name: 'Now win', need: 2, rival: 'fights', real: true, on: e => e.k === 'fall' && e.i === 1, key: 'Break two of their three shrines. W and S change lanes.', swipe: 'Break two of their three shrines. Swipe up or down to change lanes.', tap: 'Break two of their three shrines. The joystick changes lanes.', slide: 'Break two of their three shrines. The joystick changes lanes.' },
];
const RIVALS = { blocks: 'Blocks', throws: 'Throws', charges: 'Charges', ults: 'Ultimates', fights: 'Fights back' };
const newTraining = (course = 'basic') => ({ course, first: false, duo: false, threw: false, idle: 0, tip: 0, tipText: '', cue: '', held: 0, gold: 0, boost: false, open: false, step: 0, count: 0, done: 0, seen: new Set(), t: 0, turn: 0, hurt: 0, rival: 'blocks', energy: true, ult: false });
/* two people in a room: free practice without lessons or a card. The rules are practiceStep in sim.js, the same for both */
const trainTogether = () => Object.assign(newTraining('free'), { duo: true });
const lessons = T => T.first ? FIRST : COURSES[T.course], lesson = T => lessons(T)[T.step];

/* what the training rival presses this frame */
function trainRival(T, g, brain) {
  const L = lesson(T), mode = L ? L.rival : T.rival, p = g.p[1], me = g.p[0]; T.t++;
  if (mode === 'fights') return think(brain, g, 1);
  if (mode === 'stay') return p.lane === 1 || p.mv ? {} : p.lane < 1 ? { down: 1 } : { up: 1 };
  if (mode === 'away') return p.lane !== me.lane || p.mv || me.mv ? {} : g.dead[0] || p.lane > 0 ? { up: 1 } : { down: 1 }; // leaves the shrine open
  if (p.mix) return p.mix.b || T.t % 24 ? {} : { throw: p.mix.a === p.clan && !lesson(T) && T.turn & 4 ? p.clan : p.mix.a ? ELEMENTS[(ELEMENTS.indexOf(p.mix.a) + 1 + (T.turn >> 2) % 3) % 4] : ELEMENTS[T.turn++ % 4] };
  if (p.wind) return mode === 'charges' ? { hold: p.wind } : {};
  if (p.lane !== me.lane && !me.mv && !p.mv && T.t % 20 === 0) return me.lane < p.lane ? { up: 1 } : { down: 1 };
  if (p.lane !== me.lane || p.mv || p.stun || p.rec || mode === 'blocks' || T.t < 100) return {};
  T.t = 0; if (mode === 'ults') return g.shots.length ? {} : { ult: 1 };
  if (mode === 'charges') return { throw: 'earth', hold: 'earth' };
  return { throw: mode === 'heavy' ? 'earth' : mode === 'slow' ? ['earth', 'fire', 'water'][T.turn++ % 3] : ELEMENTS[T.turn++ % 4] };
}
/* before a step: no clock, no shifting, and energy that suits the lesson */
function trainBefore(T, g) { const L = lesson(T); g.t = RULES.roundTime; g.shift = RULES.shiftEvery; if (T.tip > 0) T.tip--;
  { const p = g.p[0]; T.held = p.charge - p.need; T.gold = goldTime(p); T.boost = boosted(p); T.open = p.swT > 0; } // as they are when a throw is let go in this step
  if (T.first) g.p.forEach(p => { p.ult = Math.min(p.ult, 90); p.swT = 0; }); // ultimates and the perfect counter switch come later
  if (L?.real) { if (g.train !== false) { g.train = false; g.s.forEach((row, i) => row.forEach(s => { s.max = RULES.shrineHp * (i ? .7 : 1.2); s.hp = s.max; s.burn = 0; })); g.shots = []; } return; }
  g.train = true; g.p[1].energy = RULES.energy; if ((L ? L.rival : T.rival) === 'ults') g.p[1].ult = 100; if (L || T.energy) g.p[0].energy = RULES.energy; if (L ? L.ult : T.ult) g.p[0].ult = 100; else if (L) g.p[0].ult = Math.min(g.p[0].ult, 90); }
function toStep(T, n) { T.step = n; T.count = T.done = T.t = T.tip = 0; T.seen.clear(); }
/* The finger that shows how to throw: which element it points at now, or null. It waits a moment in the lessons about throwing, and longer later in the first fight, for someone who has stopped throwing. */
const FINGER = { lap: 100, soon: 50, late: 300, known: 5 }, pointAt = (t, all) => t < 0 || !all.length ? null : { el: all[Math.floor(t / FINGER.lap) % all.length], t: t % FINGER.lap / FINGER.lap };
/* in Arcade: after the same five seconds, for someone who has hardly thrown on this device yet; quiet: ticks since their last throw */
const arcadeFinger = (quiet, lit) => tossed < FINGER.known ? pointAt(quiet - FINGER.late, lit || ['fire', 'air', 'water', 'earth']) : null;
function fingerAt(T, lit) { const L = lesson(T); if (!L || T.done) return null;
  const t = T.idle - (L.name === 'Throw' ? FINGER.soon : FINGER.late); if (t < 0 || !T.first && L.name !== 'Throw' || L.name === 'Block') return null;
  const all = L.name === 'Counter' ? lit || [] : ['fire', 'air', 'water', 'earth'].filter(e => !T.seen.has(e)); return pointAt(t, all); }
/* after a step: count progress; returns true when a lesson is finished */
function trainAfter(T, g) { if (T.first && g.ev.some(e => e.k === 'empty' && e.i === 0)) { T.tip = 200; T.tipText = 'Out of energy. Wait a moment: the bars over your head refill.'; }
  if (g.train && g.ev.some(e => e.k === 'shrine')) T.hurt = 100; else if (g.train && T.hurt > 0 && --T.hurt === 0) g.s.flat().forEach(s => { s.hp = s.max; s.burn = 0; });
  T.idle++; if (g.ev.some(e => mine(e, 'throw'))) { T.threw = true; T.idle = 0; }
  const L = lesson(T); if (!L) return false;
  if (T.done) { if (--T.done === 0 && !L.real) { toStep(T, T.step + 1); } return false; }
  for (const e of g.ev) { if (L.on(e, T)) { T.count++; T.tip = 0; } const miss = L.miss?.(e, T), tip = L.tip?.(e, T, g); if (miss) T.cue = miss; if (tip) { T.tip = 200; T.tipText = tip; } }
  if (L.id === 13 && T.open && !g.p[0].swT && !g.ev.some(e => mine(e, 'switch'))) T.cue = `Then throw ${THROW[g.p[0].clan].name} at once`;
  if (T.count < L.need) return false; T.count = L.need; T.done = 70; return true; }
