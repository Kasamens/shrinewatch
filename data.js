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
  fire: { hero: 'Kajin', name: 'Fire clan', perk: 'Burn', text: 'Every shrine you hit keeps burning, whatever you threw.', ult: 'Meteor',
    hp: 1, move: 18, rec: 1, block: 1, burn: 0.18 },
  water: { hero: 'Volta', name: 'Water clan', perk: 'Mend', text: 'Each counter you win repairs your weakest shrine.', ult: 'Tidal wave',
    hp: 1, move: 18, rec: 1, block: 1, mend: 2.2 },
  air: { hero: 'Wirbel', name: 'Air clan', perk: 'Quick step', text: 'Hop twice as fast, change lanes in mid-air and recover sooner after a throw.', ult: 'Tempest',
    hp: 1, move: 9, rec: 0.7, block: 1, airHop: true },
  earth: { hero: 'Asase', name: 'Earth clan', perk: 'Bedrock', text: 'Tougher shrines, and blocking costs you half as much energy.', ult: 'Earthquake',
    hp: 1.18, move: 18, rec: 1, block: 0.5 },
};

const RULES = {
  shrineHp: 42, roundTime: 90 * 60, suddenDeath: 30 * 60, suddenMax: 1.5, shrinesToWin: 2, roundsToWin: 2,
  shiftEvery: 25 * 60, shiftWarn: 3 * 60,
  ownElement: 1.2,                      // your clan's own element is stronger in your hands
  weakShrine: 1.5, sameShrine: 0.5,     // shot against the shrine's element
  priorityKeep: 0.7,                    // power left after beating the same element one step weaker
  counterKeep: 0.85,                    // power left after countering a shot
  perfectRange: 150, perfectPow: 1.35, perfectSpeed: 1.25, maxSpeed: 20, // counter a shot right in front of you
  energy: 3, energyTime: 125,           // a throw costs 1; one comes back in this many frames, but not while you are throwing
  blockCost: 0.5, feintBack: 0.5,       // blocking costs energy; a feint gives half the throw's cost back
  counterEnergy: 1, perfectEnergy: 1.5, punishEnergy: 1, // reading the rival pays energy back
  chargeTime: 26, chargeMax: 80, chargePow: 1.7, chargeSpeed: 1.15,
  stun: 46, crushStun: 38, blockStun: 9, safe: 40, comboScale: 0.75,
  ultDeal: 0.5, ultTake: 0.5, ultCounter: 6, ultPerfect: 12, ultPunish: 6,
  playerX: [190, 810], shrineX: [70, 930],
};
if (typeof module !== 'undefined') module.exports = { ELEMENTS, COUNTERS, beats, THROW, CLANS, RULES };
