/* All tuning numbers live here. Times are in frames (60 = 1 second). */
const ELEMENTS = ['fire', 'water', 'air', 'earth'];
/* One circle: each element beats the next and loses to the one before. The other two just clash. */
const COUNTERS = { water: 'fire', fire: 'air', air: 'earth', earth: 'water' };
const beats = (a, b) => COUNTERS[a] === b;

/* Frame data. start: wind-up the rival can read, rec: recovery when you are open, pow: shrine damage, speed: distance per frame. */
const THROW = {
  air: { name: 'Air', kind: 'Quick jab', pow: 6, speed: 10.4, start: 12, rec: 18 },
  fire: { name: 'Fire', kind: 'All-rounder', pow: 8, speed: 8.4, start: 18, rec: 24 },
  water: { name: 'Water', kind: 'Steady hitter', pow: 11, speed: 7.2, start: 22, rec: 26 },
  earth: { name: 'Earth', kind: 'Heavy blow', pow: 14, speed: 6.4, start: 30, rec: 34 },
};

const CLANS = {
  fire: { hero: 'Kajin', name: 'Fire clan', perk: 'Burn', text: 'Every shrine you hit keeps burning, whatever you threw.',
    hp: 1, move: 18, rec: 1, block: 1, burn: 0.18 },
  water: { hero: 'Volta', name: 'Water clan', perk: 'Mend', text: 'Each counter you win repairs your weakest shrine.',
    hp: 1, move: 18, rec: 1, block: 1, mend: 6 },
  air: { hero: 'Wirbel', name: 'Air clan', perk: 'Quick step', text: 'Hop twice as fast, change lanes in mid-air, recover sooner after a throw and feint at half the cost.',
    hp: 1, move: 9, rec: 0.7, block: 1, airHop: true, feintBack: 0.75 },
  earth: { hero: 'Asase', name: 'Earth clan', perk: 'Bedrock', text: 'Tougher shrines, and blocking costs you half as much energy.',
    hp: 1.18, move: 18, rec: 1, block: 0.5 },
};

/* Combination ultimates: two different elements thrown as one attack. Each half only falls to the element that counters it. */
const COMBOS = { 'fire+water': 'Steam burst', 'fire+air': 'Firestorm', 'fire+earth': 'Meteor', 'water+air': 'Typhoon', 'water+earth': 'Mudslide', 'air+earth': 'Sandstorm' };
/* Clan-only ultimates: your own element twice. One attack with one answer, but faster than a pair. No other clan can throw it.
   pow: shrine damage, speed: distance per frame, quake: frames until the ground breaks under every lane of the rival; nothing flies, so nothing counters it, stun: longer stun when it catches the rival, chase: at this share of the way it slides one lane towards the rival. */
const CLAN_SUPERS = {
  fire: { name: 'Lightning', text: 'The fastest ultimate of all.', pow: 25, speed: 13 },
  water: { name: 'Ice', text: 'Freezes a rival it catches for twice as long.', pow: 32, speed: 9.5, stun: 90 },
  air: { name: 'Tornado', text: 'Slides one lane towards the rival on its way.', pow: 32, speed: 11, chase: 0.35 },
  earth: { name: 'Earthquake', text: 'Shakes every lane at once. No throw stops it, but hop as it lands to keep your feet.', pow: 11, quake: 42 },
};
const superName = key => { const [a, b] = key.split('+'); return a === b ? CLAN_SUPERS[a].name : COMBOS[key]; };
const comboKey = (a, b) => ELEMENTS.indexOf(a) < ELEMENTS.indexOf(b) ? a + '+' + b : b + '+' + a;
const answerTo = el => ELEMENTS.find(e => beats(e, el));

const RULES = {
  ultCarry: 1, // how much of the ultimate bar goes on to the next round of a match: 1 all, .5 half, 0 none
  comboPow: 17, comboSpeed: 5, comboFuse: 30, slideTime: 14, // power of each half, distance per frame, frames between the second element and the launch
  shrineHp: 42, roundTime: 90 * 60, suddenDeath: 30 * 60, suddenMax: 1.5, shrinesToWin: 2, roundsToWin: 2,
  shiftEvery: 25 * 60, shiftWarn: 3 * 60,
  ownElement: 1.2,                      // your clan's own element is stronger in your hands
  weakShrine: 1.5, sameShrine: 0.5,     // shot against the shrine's element
  priorityKeep: 0.7,                    // power left after beating the same element one step weaker
  counterKeep: 0.85,                    // power left after countering a shot
  perfectRange: 150, perfectPow: 1.35, perfectSpeed: 1.25, maxSpeed: 20, // counter a shot right in front of you
  switchTime: 24, switchPow: 16, switchSpeed: 8.5, // after a perfect counter: frames in which pressing your clan's element turns the shot into a free charged one, and its power and speed, the same for every clan
  energy: 3, energyTime: 125,           // a throw costs 1; one comes back in this many frames, but not while you are throwing
  blockCost: 0.5, feintBack: 0.5,       // blocking costs energy; a feint gives half the throw's cost back, a clan with its own feintBack gets that instead
  counterEnergy: 1, perfectEnergy: 1.5, punishEnergy: 1, // reading the rival pays energy back
  chargeTime: 26, chargeMax: 80, chargePow: 1.7, chargeSpeed: 1.15,
  perfectCharge: 8, chargeLow: 1.25, // short on purpose: a shrine's help moves the full charge by 6 frames, so each lane needs its own timing. Let go within this many frames of a full charge and it hits with all of chargePow, and glows; after that the power sinks to chargeLow at chargeMax
  homeCharge: 10, // the same moment when clan, element and shrine all match: longer, but no sooner and no stronger
  shrineCharge: 0.75, // charging the element of your own shrine in the lane you stand in takes this share of chargeTime
  throwCap: 35, // the most one throw does to a shrine before sudden death, so that none breaks a full one (42) alone, burn included; ultimates are not capped
  stun: 46, crushStun: 38, blockStun: 9, safe: 40, comboScale: 0.75,
  ultDeal: 0.5, ultTake: 0.5, ultCounter: 6, ultPerfect: 12, ultPunish: 6,
  playerX: [190, 810], shrineX: [70, 930],
};
if (typeof module !== 'undefined') module.exports = { CLAN_SUPERS, superName, COMBOS, comboKey, answerTo, ELEMENTS, COUNTERS, beats, THROW, CLANS, RULES };
