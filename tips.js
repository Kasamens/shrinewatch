/* One tip after a lost match, about what cost the most in it. Everything it needs is counted here, on this device only:
   it has nothing to do with the match stats (stats.js), so it also works when those are switched off, and offline.
   tipStart: a new match. tipStep: one certain step of the fight. tipFor: the words for the result screen. */
const TIP_WORTH = { guard: 9, caught: 9, tired: 8, empty: 2.5, resisted: 3, saved: 14, late: 12 }; // what one time counts, in shrine damage, so that the causes can be compared
let fought = null, lastTip = ''; // what happened in this match, and what the last tip was about, so that two losses in a row teach two things
let advice = ''; // what the result screen shows now, see show() in screen.js

function tipStart() {
  advice = '';
  fought = {
    mine: null, foe: null, // the clans
    damage: { fire: 0, water: 0, air: 0, earth: 0 }, // to my shrines, by the element of the rival's throws
    broken: { fire: 0, water: 0, air: 0, earth: 0 }, // my shrines those throws broke
    ultimates: {},                                   // the rival's, by name key ('fire+earth'): { damage, broken }
    ultimate: '',                                    // the last one the rival launched
    guard: 0, tired: 0, caught: 0,                   // guard broken by a charge, no energy left to block, hit in the middle of my own throw
    empty: 0, resisted: 0, hits: 0,                  // my throws without energy, my hits on a shrine of the same element, all my hits
    late: 0,                                         // rounds lost because time ran out
    launched: 0, full: 0,                            // my ultimates, and how many frames the bar was full
    busy: false,                                     // was I winding up or recovering a frame ago?
  };
}

/* G: the fight, me: my side in it (online the host is always on the left, see rollback.js) */
function tipStep(G, me = 0) {
  if (!fought || G.train) return; // the lessons before the real part of the first fight don't count
  const foe = 1 - me, my = G.p[me], m = fought;
  m.mine = my.clan; m.foe = G.p[foe].clan;
  const quaked = new Set(); // lanes in which the earthquake of this step still has to land
  const cause = {};         // per lane, what hit my shrine in this step, in case it breaks

  for (const e of G.ev) {
    if (e.k === 'launch') { if (e.i === foe) m.ultimate = e.key; else m.launched++; }
    if (e.k === 'quake' && e.i === foe) [0, 1, 2].forEach(lane => quaked.add(lane));
    if (e.k === 'empty' && e.i === me) m.empty++;

    if (e.k === 'hit' && e.i === me) {
      const byUltimate = G.shots.some(s => s.o === foe && s.kind === 'combo' && s.hit && s.lane === e.lane);
      if (e.why === 'punish') { if (m.busy && e.combo === 1) m.caught++; }
      else if (!e.heavy) m.tired++;
      else if (!byUltimate) m.guard++;
    }

    if (e.k === 'shrine' && e.i === foe) { m.hits++; if (e.rate < 1 && !e.combo) m.resisted++; }
    if (e.k === 'shrine' && e.i === me) {
      const quake = e.el === 'earth' && !e.combo && quaked.delete(e.lane);
      if (quake || e.combo) (cause[e.lane] = m.ultimates[quake ? 'earth+earth' : m.ultimate] ||= { damage: 0, broken: 0 }).damage += e.dmg;
      else { cause[e.lane] = e.el; m.damage[e.el] += e.dmg; }
    }
    if (e.k === 'fall' && e.i === me) {
      const by = cause[e.lane]; // nothing when the shrine burned down
      if (by?.damage) by.broken++; else if (by) m.broken[by]++;
    }
  }
  m.busy = !my.stun && (!!my.wind || my.rec > 0);
  if (my.ult >= 100) m.full++;
  if (G.over === foe && G.t <= 0) m.late++;
}

const times = n => n === 2 ? 'twice' : n > 20 ? 'again and again' : `${n} times`;
const shrines = n => n === 1 ? 'one of your shrines' : `${['', '', 'two', 'three', 'four', 'five'][n] || n} of your shrines`;
const best = (all, worth) => Object.keys(all).sort((a, b) => worth(all[b]) - worth(all[a]))[0];

/* Every cause that has something to say, with how much it cost. The words only claim what was counted. */
function tipCauses(m) {
  const rival = m.foe === m.mine ? 'Your rival' : CLANS[m.foe].hero, el = e => `${pic(e)}<b>${NAME(e)}</b>`, causes = [];
  const add = (about, cost, happened, todo) => { if (cost > 0) causes.push({ about, cost, text: `${happened} ${todo}` }); };

  const worst = best(m.damage, n => n), broke = m.broken[worst];
  add(worst, m.damage[worst], broke ? `${rival}'s ${NAME(worst)} throws broke ${shrines(broke)}.` : `${rival}'s ${NAME(worst)} throws did the most damage.`,
    `${el(answerTo(worst))} beats ${el(worst)}.`);

  const key = best(m.ultimates, u => u.damage);
  if (key) {
    const u = m.ultimates[key], [a, b] = key.split('+');
    add('ultimate', u.damage, `${rival}'s ${superName(key)} ${u.broken ? `broke ${shrines(u.broken)}` : 'hit your shrines hard'}.`,
      key === 'earth+earth' ? 'No throw stops it, but hop as it lands to keep your feet.' : a === b ? `${el(answerTo(a))} stops it.` : `Throw ${el(answerTo(a))} and ${el(answerTo(b))} to stop both halves.`);
  }

  if (m.guard > 1) add('guard', m.guard * TIP_WORTH.guard, `Charged throws broke your guard ${times(m.guard)}.`, `Don't block those: counter them, or hit first with a quick throw.`);
  if (m.tired > 1) add('tired', m.tired * TIP_WORTH.tired, `You had no energy left to block ${times(m.tired)}.`, 'Keep one pip back.');
  if (m.caught > 2) add('caught', m.caught * TIP_WORTH.caught, `You were hit ${times(m.caught)} in the middle of your own throw.`, 'Throw when nothing is flying at you.');
  if (m.empty > 4) add('empty', m.empty * TIP_WORTH.empty, `You ran out of energy and tried to throw ${times(m.empty)}.`, 'Wait for it to refill, or win some back with a counter.');
  if (m.resisted > 3 && m.resisted > m.hits / 3) add('resisted', m.resisted * TIP_WORTH.resisted, `${m.resisted} of your ${m.hits} hits did only half damage.`, 'A shrine resists its own element. Throw the one that beats it.');
  if (m.late) add('late', m.late * TIP_WORTH.late, `Time ran out, and ${m.foe === m.mine ? 'your rival' : rival} had more shrine health left.`, 'Look for a lane they are not guarding and throw more often.');
  if (m.full > 600 && !m.launched) add('saved', TIP_WORTH.saved, 'Your ultimate was ready, but you never used it.', touch ? 'Draw a circle, then throw two elements.' : 'Press Space, then throw two elements.');
  return causes.sort((a, b) => b.cost - a.cost);
}

/* The costliest cause. When the last loss was already about that, the next one, unless it hardly mattered. Empty if there is nothing true to say. */
function tipFor() {
  if (!fought?.foe) return '';
  const causes = tipCauses(fought), tip = causes.find(c => c.about !== lastTip && c.cost > causes[0].cost / 3) || causes[0];
  lastTip = tip?.about || '';
  return tip?.text || '';
}
