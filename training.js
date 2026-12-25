/* Training mode: lessons that watch for the right move, then free practice. The rival only presses normal buttons. */
const LESSONS = [
  { name: 'Move', need: 3, rival: 'stay', on: e => e.k === 'hop' && e.i === 0, key: 'Press W and S to change lanes.', swipe: 'Swipe up or down to change lanes.', tap: 'Push the joystick up or down to change lanes.', slide: 'Push the joystick up or down to change lanes.' },
  { name: 'Throw', need: 4, rival: 'stay', on: (e, T) => e.k === 'throw' && e.i === 0 && !T.seen.has(e.el) && T.seen.add(e.el), key: 'Throw all four elements with the arrow keys.', swipe: 'Swipe along each diagonal to throw all four elements.', tap: 'Tap the four buttons on the right to throw all four elements.', slide: 'On the right side, swipe up, down, left and right to throw all four elements.' },
  { name: 'Hit a weak spot', need: 2, rival: 'stay', on: e => e.k === 'shrine' && e.i === 1 && e.rate > 1, key: 'Move to a lane your rival is not guarding. Throw the element beside "weak to" at that shrine.' },
  { name: 'Block', need: 2, rival: 'throws', on: e => e.k === 'block' && e.i === 0, key: 'Stand still in the lane and let the shot come. You guard on your own.' },
  { name: 'Counter', need: 3, rival: 'throws', on: e => e.k === 'counter' && e.i === 0, key: 'Watch what your rival winds up, then throw the element that beats it. The right one lights up.' },
  { name: 'Punish', need: 2, rival: 'charges', on: e => e.k === 'hit' && e.i === 1 && e.why === 'punish', key: 'Your rival is slowly charging. Hit them with a quick Air throw before they let go.' },
  { name: 'Break a guard', need: 1, rival: 'blocks', on: e => e.k === 'hit' && e.i === 1 && e.why === 'crush', key: 'Your rival blocks everything. Hold a throw until it flashes, then let go.', swipe: 'Your rival blocks everything. Swipe, keep your finger down until it flashes, then let go.', tap: 'Your rival blocks everything. Hold a button until it flashes, then let go.' },
  { name: 'Feint', need: 2, rival: 'blocks', on: e => e.k === 'feint' && e.i === 0, key: 'Start a slow Earth throw, then press W or S before it flies.', swipe: 'Start a slow Earth throw, then swipe up or down before it flies.', tap: 'Tap Earth, then push the joystick before it flies.', slide: 'Swipe down for Earth, then push the joystick before it flies.' },
  { name: 'Ultimate', need: 2, rival: 'stay', ult: true, on: e => e.k === 'launch' && e.i === 0, key: 'Your bar is full. Press Space, then two elements. Each pair makes its own attack, and your own element twice is your clan ultimate.', swipe: 'Your bar is full. Draw a full circle or double tap, then swipe two elements.', tap: 'Your bar is full. Draw a full circle in the middle of the screen or double tap there, then tap two elements.', slide: 'Your bar is full. Draw a full circle on the right side or double tap there, then swipe two elements.' },
  { name: 'Stop an ultimate', need: 1, rival: 'ults', on: e => e.k === 'half' && e.i === 0 && !e.left, key: 'Your rival joins two elements. Stay in the lane and throw both counters, one after the other. They light up.' },
];
const RIVALS = { blocks: 'Blocks', throws: 'Throws', charges: 'Charges', ults: 'Ultimates', fights: 'Fights back' };
const newTraining = () => ({ step: 0, count: 0, done: 0, seen: new Set(), t: 0, turn: 0, hurt: 0, rival: 'blocks', energy: true, ult: false });
const lesson = T => LESSONS[T.step];

/* what the training rival presses this frame */
function trainRival(T, g, brain) {
  const L = lesson(T), mode = L ? L.rival : T.rival, p = g.p[1], me = g.p[0]; T.t++;
  if (mode === 'fights') return think(brain, g, 1);
  if (mode === 'stay') return p.lane === 1 || p.mv ? {} : p.lane < 1 ? { down: 1 } : { up: 1 };
  if (p.mix) return p.mix.b || T.t % 24 ? {} : { throw: p.mix.a === p.clan && !lesson(T) && T.turn & 4 ? p.clan : p.mix.a ? ELEMENTS[(ELEMENTS.indexOf(p.mix.a) + 1 + (T.turn >> 2) % 3) % 4] : ELEMENTS[T.turn++ % 4] };
  if (p.wind) return mode === 'charges' ? { hold: p.wind } : {};
  if (p.lane !== me.lane && !me.mv && !p.mv && T.t % 20 === 0) return me.lane < p.lane ? { up: 1 } : { down: 1 };
  if (p.lane !== me.lane || p.mv || p.stun || p.rec || mode === 'blocks' || T.t < 100) return {};
  T.t = 0; if (mode === 'ults') return g.shots.length ? {} : { ult: 1 };
  if (mode === 'charges') return { throw: 'earth', hold: 'earth' };
  return { throw: ELEMENTS[T.turn++ % 4] };
}
/* before a step: no clock, no shifting, and energy that suits the lesson */
function trainBefore(T, g) { const L = lesson(T); g.train = true; g.t = RULES.roundTime; g.shift = RULES.shiftEvery; g.p[1].energy = RULES.energy; if ((L ? L.rival : T.rival) === 'ults') g.p[1].ult = 100; if (L || T.energy) g.p[0].energy = RULES.energy; if (L ? L.ult : T.ult) g.p[0].ult = 100; else if (L) g.p[0].ult = Math.min(g.p[0].ult, 90); }
/* after a step: count progress; returns true when a lesson is finished */
function trainAfter(T, g) {
  if (g.ev.some(e => e.k === 'shrine')) T.hurt = 100; else if (T.hurt > 0 && --T.hurt === 0) g.s.flat().forEach(s => { s.hp = s.max; s.burn = 0; });
  const L = lesson(T); if (!L) return false;
  if (T.done) { if (--T.done === 0) { T.step++; T.count = 0; T.seen.clear(); T.t = 0; } return false; }
  for (const e of g.ev) if (L.on(e, T)) T.count++;
  if (T.count < L.need) return false; T.count = L.need; T.done = 70; return true; }
