/* How the clan-only ultimates look: ice, earthquake, tornado and lightning. As in supers.js, every piece comes from the free packs (sheet "own" is cut by pack-own.py); this file only stacks and moves them.
   x: middle, y: ground, t: time, d: direction of flight, k: size, s: the shot itself (missing in the cut-in) */
SPR.own = {"icespike":[[0,0,52,22,-26,-22],[53,0,55,28,-27,-28],[109,0,58,33,-29,-33],[168,0,59,33,-29,-33],[228,0,58,31,-29,-31],[287,0,59,24,-29,-24],[347,0,28,12,-14,-12]],"icefield":[[376,0,86,14,-43,-14],[463,0,86,14,-43,-14],[550,0,86,14,-43,-14],[637,0,86,14,-43,-14],[724,0,86,21,-43,-21],[811,0,86,21,-43,-21],[898,0,87,21,-43,-21]],"icecrest":[[0,34,84,37,-42,-37]],"shards":[[85,34,88,45,-44,-22]],"rockspike":[[174,34,52,22,-26,-22],[227,34,55,28,-27,-28],[283,34,58,33,-29,-33],[342,34,59,33,-29,-33],[402,34,58,31,-29,-31],[461,34,59,24,-29,-24],[521,34,28,12,-14,-12]],"pillar":[[550,34,51,22,-25,-22],[602,34,51,36,-25,-36],[654,34,51,49,-25,-49],[706,34,51,57,-25,-57],[758,34,51,54,-25,-54],[810,34,51,53,-25,-53],[862,34,51,51,-25,-51],[914,34,51,51,-25,-51],[966,34,51,50,-25,-50],[0,92,51,53,-25,-53]],"whirl":[[52,92,43,55,-21,-55],[96,92,41,54,-20,-54],[138,92,41,50,-20,-50],[180,92,35,50,-17,-50],[216,92,21,51,-10,-51]],"rings":[[238,92,25,40,-12,-40],[264,92,28,40,-14,-40]],"wisp":[[293,92,44,43,-22,-43],[338,92,47,43,-23,-43]],"gust":[[386,92,41,35,-20,-17],[428,92,63,30,-31,-15],[492,92,61,32,-30,-16],[554,92,58,34,-29,-17]],"beam":[[613,92,68,26,-34,-14],[682,92,68,26,-34,-15],[751,92,68,26,-34,-13],[820,92,68,29,-34,-16],[889,92,68,26,-34,-12],[0,148,68,26,-34,-15],[69,148,68,26,-34,-13],[138,148,68,29,-34,-16],[207,148,68,26,-34,-13],[276,148,68,29,-34,-16],[345,148,68,26,-34,-14],[414,148,68,26,-34,-13]],"strike":[[483,148,17,74,-11,-74],[501,148,18,74,-11,-74],[520,148,19,73,-12,-73],[540,148,19,73,-12,-73]],"star":[[560,148,64,64,-32,-32],[625,148,64,64,-32,-32],[690,148,64,64,-32,-32],[755,148,64,64,-32,-32],[820,148,64,64,-32,-32]],"bolt":[[885,148,18,18,-9,-9],[904,148,15,15,-7,-7],[920,148,18,14,-9,-7],[939,148,16,14,-8,-7],[956,148,16,14,-8,-7]],"crackle":[[973,148,24,7,-13,-2],[0,223,32,15,-19,-3],[33,223,36,22,-19,-3],[70,223,41,23,-18,-3],[112,223,39,26,-16,-3],[152,223,27,11,-5,10]]};
const O2 = (c, name, n, x, y, z, flip) => frame(c, 'own', name, (n | 0) % SPR.own[name].length, x, y, z, flip);
/* spikes that rise at the front and sink behind: each one stands still while the attack runs past it */
function spikeTrail(c, name, x, y, d, k, step, count, z) { const at = Math.floor(x * d / step); for (let i = count; i >= 0; i--) { const px = (at - i) * step * d, age = (x - px) * d / step / count; if (age > 1) continue; O2(c, name, age < .12 ? 0 : age < .25 ? 1 : 2 + (age - .25) * 6.6, px, y + 4, z * k * (i % 2 ? .8 : 1), i % 2 > 0); } }

Object.assign(LOOK, {
  'water+water'(c, x, y, t, d, k) { // Ice: the ground freezes over and a crest of spikes breaks out of it
    O2(c, 'icefield', 0, x - d * 170 * k, y + 5, 1.9 * k, d < 0); O2(c, 'icefield', 2, x - d * 30 * k, y + 5, 2.4 * k, d < 0);
    spikeTrail(c, 'icespike', x - d * 6 * k, y, d, k, 46, 5, 2.5);
    O2(c, 'icecrest', 0, x - d * 4 * k, y + 5, (2.1 + Math.sin(t / 4) * .1) * k, d < 0); O2(c, 'icespike', 2 + t / 5 % 2, x + d * 14 * k, y + 5, 3.3 * k, d < 0);
    for (let i = 0; i < 3; i++) { const q = fall(t + i * 9, 27); c.globalAlpha = 1 - q * .7; O2(c, 'shards', 0, x + (i - 1) * 62 * k - d * q * 50 * k, y - (150 - 90 * q) * k, 1.7 * k, i % 2 > 0); } c.globalAlpha = 1; },
  'earth+earth'(c, x, y, t, d, k) { // Earthquake: only for the cut-in. In the fight nothing flies, the spikes break out under the rival's shrines (event 'quake')
    for (const o of [-110, 0, 110]) M2(c, 'earth_spike', 3 + (t / 5 + o / 110 | 0) % 3, x + o * k, y + 4 - BASE.earth_spike * (o ? 2.4 : 3.4) * k, (o ? 2.4 : 3.4) * k, o > 0); },
  'air+air'(c, x, y, t, d, k) { // Tornado: a green whirlwind inside its own spinning rings
    const sway = Math.sin(t / 7) * 8 * k; for (let i = 0; i < 3; i++) { const q = fall(t + i * 10, 30); c.globalAlpha = 1 - q; O2(c, 'gust', t / 6 + i, x - d * (40 + 110 * q) * k, y - (30 + i * 48) * k, 1.7 * k, d < 0); } c.globalAlpha = 1;
    O2(c, 'wisp', t / 6, x, y - 6 * k, 4.6 * k, t / 12 % 2 > 1); O2(c, 'whirl', t / 4 % 3, x + sway, y + 4, 3.8 * k, t / 12 % 2 > 1);
    O2(c, 'rings', t / 5, x + sway, y - 10 * k, 3.9 * k, t / 10 % 2 > 1); O2(c, 'wisp', t / 6 + 1, x - sway, y - 34 * k, 4 * k, t / 14 % 2 > 1); },
  'fire+fire'(c, x, y, t, d, k, s) { // Lightning: one long bolt from the caster's hands, with strikes from above at its head
    const m = y - 66 * k, from = s ? X(RULES.playerX[s.o]) + d * 50 : x - d * 330, len = 68 * 2.1, back = Math.min((x - from) * d, 520); c.save(); c.beginPath(); c.rect(Math.min(x, x - d * back), y - 400, back, 500); c.clip();
    for (let n = 0; n * len < back; n++) { c.globalAlpha = Math.max(.25, 1 - n * .2); O2(c, 'beam', (t / 3 | 0) + n * 5, x - d * (n + .5) * len, m, 2.1, (t / 3 + n) % 2 > 1); } c.restore(); c.globalAlpha = 1;
    O2(c, 'strike', t / 3, x, y + 4, 2.7 * k, t / 9 % 2 > 1); if (t % 12 < 8) O2(c, 'strike', t / 3 + 2, x - d * 74 * k, y + 4, 2.2 * k, t / 15 % 2 > 1);
    M2(c, 'fire_ball', t / 4 % 5, x - d * 18 * k, m, 3 * k, d < 0); O2(c, 'star', t / 4 % 2, x + d * 4 * k, m, (1.7 + (t / 3 % 2 | 0) * .4) * k, d < 0);
    for (let i = 0; i < 3; i++) O2(c, 'bolt', t / 3 + i, x + Math.cos(t / 5 + i * 2.1) * 70 * k, m + Math.sin(t / 5 + i * 2.1) * 52 * k, 1.8 * k, i % 2 > 0); } });

/* where it lands */
const boom = (name, x, y, scale, rate, a = 0, n = SPR.own[name].length - a, flip = false) => add({ t: 'a', sheet: 'own', name, x, y, scale, a, rate, flip, l: n * rate });
const CLAN_BURST = {
  'water+water'(x, y, d) { boom('icespike', x, y + 6, 4.2, 6); boom('icespike', x - d * 70, y + 6, 2.8, 7); boom('icefield', x - d * 30, y + 6, 2.4, 6); for (const n of [-1, 1]) boom('shards', x + n * 40, y - 90, 2.2, 18); },
  'air+air'(x, y, d) { boom('whirl', x, y + 6, 3.8, 6); for (const n of [0, 1]) boom('wisp', x, y - n * 40, 4.4 + n, 9, 0, 2, !!n); },
  'fire+fire'(x, y, d) { boom('strike', x, y + 6, 3.4, 4); boom('strike', x - d * 50, y + 6, 2.6, 6, 0, 4, true); boom('star', x, y - 80, 3.4, 5); boom('crackle', x, y - 20, 3, 5); } };
