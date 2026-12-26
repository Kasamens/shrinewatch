/* How to play. Every tab but Controls shows one thing per page: a short scene, one line that follows it, and a few words beside it.
   The scenes are not films. They are the real game: sim.js runs the presses written down in `press`, and draw.js draws them on the hidden canvas, which is copied into the page. So a scene always follows the rules and numbers in data.js.
   you, rival: the fighters, Kajin and Volta unless named. facts: rows with elements beside the picture. table: the page is the table of all ultimates.
   lanes: how much of the arena is in the picture (one lane, the upper two, or all). set: the round before it starts. press: [frame, fighter, what, frames held], fighter 0 is you. at: things that happen by themselves.
   weak, damage: show the "weak to" signs and the damage, where they are the point. bar: whose ultimate bar to show. free: energy never runs out. breaks: shrines can fall.
   say: [frame, line under the picture]. end: when it starts again. keys: [keyboard, joystick, one-handed]. */
const GUIDE_PAGES = (() => {
  const R = RULES, more = n => Math.round(Math.abs(n - 1) * 100) + '%', secs = n => (n / 60).toFixed(1).replace('.0', '') + ' seconds';
  const away = g => { g.p[1].lane = g.p[1].from = 0; }, mine = (g, el) => { g.s[0][1].el = el; }, theirs = (g, el) => { g.s[1][1].el = el; };
  const full = (g, i) => { g.p[i].ult = 100; };
  const basics = [
    { name: 'Goal', text: `Break ${R.shrinesToWin} of your rival's 3 shrines to win the round. The fighters have no health: it is all about the shrines.`, lanes: 3,
      set: g => { g.p[0].lane = g.p[0].from = 0; g.p[1].lane = g.p[1].from = 2; g.s[1][0].el = g.s[1][1].el = 'air'; g.s[1][0].hp = 14; g.s[1][1].hp = 14; g.s[1][2].hp = 30; }, breaks: true,
      press: [[45, 0, 'fire'], [215, 0, 'fire']], say: [[0, 'Throw at a shrine nobody guards'], [150, 'One down, and its lane is gone'], [315, 'Two down: you win the round']], end: 430 },
    { name: 'Move', text: 'Change lanes to reach another shrine, to guard your own, or to get out of the way.', keys: ['W and S', 'Joystick up and down', 'Swipe up and down'], lanes: 3,
      set: g => { g.s[1][2].el = 'air'; }, press: [[40, 0, 'up'], [80, 0, 'down'], [120, 0, 'down'], [165, 0, 'fire']], say: [[0, 'Up'], [80, 'Down'], [120, 'Down again, away from the rival'], [165, 'And the way to the shrine is free']], end: 330 },
    { name: 'Throw', damage: true, text: 'Every fighter can throw all four elements. A throw winds up first and shows what it will be, so watch your rival.', keys: ['Arrow keys', 'Swipe or tap on the right', 'Swipe along a diagonal'], lanes: 1, free: true,
      set: g => { away(g); theirs(g, 'fire'); }, press: [[30, 0, 'air'], [150, 0, 'fire'], [285, 0, 'water'], [430, 0, 'earth']], say: [[0, 'Air: quick, but weak'], [150, 'Fire: a bit of both'], [285, 'Water: slower and stronger'], [430, 'Earth: slow and heavy']], end: 610 },
    { name: 'Energy', text: `A throw costs one of the three bars over your head. One refills in about ${Math.round(R.energyTime / 60)} seconds, but not while you throw. Leave one for defence.`, lanes: 1,
      set: away, press: [[30, 0, 'fire'], [85, 0, 'fire'], [140, 0, 'fire'], [195, 0, 'fire'], [225, 0, 'fire']], say: [[0, 'Three bars, three throws'], [190, 'Empty: nothing to throw or block with'], [255, 'Wait, and they refill']], end: 410 },
    { name: 'Weak spots', weak: true, damage: true, text: `The element that beats a shrine does ${more(R.weakShrine)} more damage. The shrine's own element does half. All shrines change every ${R.shiftEvery / 60} seconds.`, lanes: 1, free: true,
      set: g => { away(g); theirs(g, 'air'); g.k = 1; }, press: [[35, 0, 'fire'], [185, 0, 'air']], at: [[300, g => { g.shift = 75; }]], say: [[0, 'An Air shrine is weak to Fire'], [185, 'Its own element does little'], [300, 'The shrines blink, then change']], end: 470 },
    { name: 'Block', text: `Stand still in the lane and you block a normal throw by yourself. It costs half a bar, and does not work while you throw.`, keys: ['Press nothing', 'Do nothing', 'Do nothing'], lanes: 1,
      press: [[30, 1, 'fire'], [190, 1, 'water']], say: [[0, 'Here comes a throw. Stand still'], [115, 'Blocked, for half a bar'], [190, 'And again'], [300, 'The shrine is safe']], end: 370 },
    { name: 'Counter', text: 'Each element beats one other. Your throw wins, flies on, and gives you energy back.', ring: true, lanes: 1, free: true,
      set: g => theirs(g, 'fire'), press: ['fire', 'air', 'earth', 'water'].flatMap((el, n) => [[25 + n * 185, 1, el], [25 + [20, 16, 35, 25][n] + n * 185, 0, answerTo(el)], [95 + n * 185, 1, 'up'], [180 + n * 185, 1, 'down']]).slice(0, -1),
      say: ['fire', 'air', 'earth', 'water'].map((el, n) => [n * 185 + (n ? 10 : 0), `They throw ${THROW[el].name}, you answer with ${THROW[answerTo(el)].name}`]), end: 800 },
    { name: 'Ultimate', text: 'The ultimate bar under your name fills as you fight. When it is full, call your ultimate and pick two elements. Each pair makes its own attack.', keys: ['Space, then two arrow keys', 'Draw a circle or double tap on the right, then two elements', 'Draw a circle or double tap, then two elements'], lanes: 1, bar: 0,
      set: g => { away(g); full(g, 0); theirs(g, 'water'); }, press: [[40, 0, 'ult'], [85, 0, 'fire'], [125, 0, 'earth'], [370, 0, 'ult'], [405, 0, 'air'], [440, 0, 'earth']], at: [[345, g => { full(g, 0); g.s[1][1].hp = g.s[1][1].max; }]],
      say: [[0, 'The bar is full: call it'], [60, 'Fire and Earth ...'], [128, '... make a Meteor'], [370, 'Air and Earth ...'], [443, '... make a Sandstorm']], end: 650 },
  ];
  const advanced = [
    { name: 'Clash', text: 'The same element cancels out. So do pairs where neither beats the other. But a charged throw goes through a normal one.', lanes: 1, free: true,
      press: [[30, 0, 'fire'], [30, 1, 'fire'], [170, 0, 'fire', 48], [200, 1, 'fire']], say: [[0, 'Fire meets Fire: both are gone'], [170, 'A charged one breaks through']], end: 350 },
    { name: 'Punish', text: 'Hit someone who is winding up or has just thrown, and they are stunned. The shot also goes on to the shrine behind them.', lanes: 1, free: true,
      set: g => theirs(g, 'earth'), press: [[30, 1, 'earth', 120], [65, 0, 'air']], say: [[0, 'Your rival charges a big throw'], [65, 'A quick Air throw gets there first'], [135, 'Stunned, and the shrine is hit too']], end: 260 },
    { name: 'Charge', text: 'Hold a throw to charge it. A full charge breaks a guard and stuns.', keys: ['Hold an arrow key', 'Keep your finger down', 'Keep your finger down'], lanes: 1, free: true,
      set: g => theirs(g, 'air'), press: [[30, 0, 'fire'], [170, 0, 'fire', 50]], say: [[0, 'A normal throw is blocked'], [160, 'Hold it until it is full ...'], [225, '... and it breaks the guard']], end: 370 },
    { name: 'Perfect charge', damage: true, text: `A frame closes in on the icon. Let go the moment it turns gold for ${more(R.chargePow)} more damage. Hold on too long and that sinks to ${more(R.chargeLow)}.`, lanes: 1, free: true,
      set: g => { away(g); mine(g, 'water'); theirs(g, 'air'); }, press: [[30, 0, 'fire', 48], [230, 0, 'fire', 105]], at: [[66, () => { slow = 60; }]], say: [[0, 'Watch the frame around the icon'], [74, 'Gold: let go now'], [225, 'Holding too long ...'], [315, '... the gold is gone, and so is the glow']], end: 460 },
    { name: 'Shrine charge', text: `Charge the element of the shrine behind you and it is full ${more(R.shrineCharge)} sooner. So let go sooner too. If it is also your clan's element, the gold moment lasts ${more(R.homeCharge / R.perfectCharge)} longer.`, lanes: 1, free: true,
      set: g => { away(g); mine(g, 'fire'); theirs(g, 'air'); }, press: [[30, 0, 'water', 53], [220, 0, 'fire', 43]], at: [[250, () => { slow = 45; }]], say: [[0, 'Water at a Fire shrine: no help'], [215, 'Fire at a Fire shrine: it feeds the charge'], [265, 'Gold comes sooner']], end: 390 },
    { name: 'Feint', text: 'Move while you wind up and the throw is called off. You get half the energy back, and your rival may have wasted an answer.', keys: ['An arrow key, then W or S', 'Throw, then push the joystick', 'Throw, then swipe up or down'], lanes: 2,
      set: g => { g.s[1][0].el = 'air'; g.s[0][1].el = 'air'; }, press: [[35, 0, 'earth'], [55, 1, 'air'], [60, 0, 'up'], [90, 0, 'fire']], say: [[0, 'Start a slow Earth throw'], [54, 'They answer it. You are gone'], [90, 'And the other shrine stands open']], end: 260 },
    { name: 'Perfect counter', text: `Counter a throw right in front of you. Your shot gets ${more(R.perfectSpeed)} faster and ${more(R.counterKeep * R.perfectPow)} stronger. After any other counter it is ${more(R.counterKeep)} weaker.`, lanes: 1,
      set: g => { theirs(g, 'earth'); g.p[0].energy = 1.5; }, press: [[20, 1, 'earth'], [90, 1, 'up'], [96, 0, 'air']], at: [[104, () => { slow = 50; }]], say: [[0, 'Let it come close ...'], [94, '... and answer at the last moment'], [118, 'Faster and stronger']], end: 250 },
    { name: 'Switch', text: `After a perfect counter you have ${secs(R.switchTime)} to throw your own clan's element. Your shot turns into a charged one, for free. A rival's shot with blinking corners may do the same.`, lanes: 1,
      set: g => theirs(g, 'air'), press: [[20, 1, 'earth'], [96, 0, 'air'], [128, 0, 'fire']], at: [[104, () => { slow = 100; }]], say: [[0, 'First a perfect counter with Air'], [114, 'The icon says: Fire, quickly'], [128, 'Now it is a charged Fire']], end: 260 },
    { name: 'Clan ultimate', text: "Throw your own element twice for your clan's ultimate. It is faster than a pair, but one counter stops it.", keys: ['Space, then your element twice', 'Circle or double tap, then your element twice', 'Circle or double tap, then your element twice'], lanes: 1, bar: 0,
      set: g => { away(g); full(g, 0); }, press: [[40, 0, 'ult'], [85, 0, 'fire'], [125, 0, 'fire']], say: [[0, 'Kajin is of the Fire clan'], [60, 'Fire and Fire again ...'], [128, '... make Lightning']], end: 270 },
    { name: 'Stop an ultimate', text: 'You cannot block an ultimate. It has two halves, and each only falls to the element that beats it. Throw both answers. Earthquake is the exception: nothing stops it.', lanes: 1, free: true, bar: 1,
      set: g => full(g, 1), press: [[25, 1, 'ult'], [60, 1, 'fire'], [95, 1, 'earth'], [135, 0, 'water'], [190, 0, 'air']], say: [[0, 'They call Fire and Earth'], [128, 'Water stops the Fire half'], [190, 'Air stops the Earth half'], [262, 'Nothing is left of it']], end: 370 },
  ];
  /* one page per ultimate: what it is made of, what stops it and which shrines it hurts most all come from data.js */
  const shrinesFor = els => { const sum = el => els.reduce((a, e) => a + versus(e, el), 0), best = Math.max(...ELEMENTS.map(sum)); return ELEMENTS.filter(el => sum(el) === best); };
  const pairs = Object.keys(COMBOS).map(key => { const [a, b] = key.split('+'), best = shrinesFor([a, b]);
    return { name: COMBOS[key], text: 'Throw the two elements in any order. A counter stops only its own half, so your rival needs both.', facts: [['Made of', [a, b]], ['Stopped by', [answerTo(a), answerTo(b)]], ['Best against', best]], lanes: 1, bar: 0,
      set: g => { away(g); full(g, 0); theirs(g, best[0]); }, press: [[30, 0, 'ult'], [70, 0, a], [110, 0, b]], say: [[0, 'Call your ultimate'], [48, `${THROW[a].name} and ${THROW[b].name} ...`], [112, `... make a ${COMBOS[key]}`]], end: 330 }; });
  const own = (clan, more) => { const U = CLAN_SUPERS[clan], best = shrinesFor([clan]); return { name: U.name, you: clan, rival: clan === 'fire' ? 'water' : 'fire', bar: 0, lanes: 1,
    facts: [['Only for', CLANS[clan].hero], ['Made of', [clan, clan]], ['Stopped by', U.quake ? 'Nothing' : [answerTo(clan)]], ['Best against', U.quake ? 'All shrines alike' : best]], ...more }; };
  const ultimates = [...pairs,
    own('fire', { text: `${CLAN_SUPERS.fire.text} It leaves the least time to answer.`, set: g => { away(g); full(g, 0); theirs(g, 'air'); }, press: [[30, 0, 'ult'], [70, 0, 'fire'], [110, 0, 'fire']], say: [[0, 'Call your ultimate'], [48, 'Fire, and Fire again ...'], [112, '... make Lightning']], end: 260 }),
    own('water', { text: CLAN_SUPERS.water.text, set: g => { full(g, 0); theirs(g, 'fire'); }, press: [[30, 0, 'ult'], [70, 0, 'water'], [110, 0, 'water']], say: [[0, 'Call your ultimate'], [48, 'Water, and Water again ...'], [112, '... make Ice'], [196, 'The rival is frozen for a long moment']], end: 340 }),
    own('air', { text: CLAN_SUPERS.air.text, lanes: 2, set: g => { away(g); full(g, 0); g.s[1][0].el = 'earth'; }, press: [[30, 0, 'ult'], [70, 0, 'air'], [110, 0, 'air']], say: [[0, 'Your rival is in another lane'], [48, 'Air, and Air again ...'], [112, '... make a Tornado'], [164, 'It goes after them']], end: 300 }),
    own('earth', { text: CLAN_SUPERS.earth.text, lanes: 3, set: g => full(g, 0), press: [[30, 0, 'ult'], [70, 0, 'earth'], [110, 0, 'earth'], [270, 0, 'ult'], [300, 0, 'earth'], [330, 0, 'earth'], [362, 1, 'up']], at: [[250, g => full(g, 0)]], say: [[0, 'Call your ultimate'], [48, 'Earth, and Earth again ...'], [112, '... make an Earthquake'], [153, 'Every lane is hit, and the rival falls'], [262, 'Once more'], [345, 'A hop at the right moment keeps them on their feet']], end: 470 }),
    { name: 'All ultimates', table: true },
  ];
  const pips = n => n === .25 ? 'a quarter bar' : n === .5 ? 'half a bar' : n === .75 ? 'three quarters of a bar' : n + ' bars', C = CLANS, clan = e => ({ name: `${C[e].hero}: ${C[e].perk}`, you: e });
  const perks = [
    { ...clan('fire'), text: `Every shrine you hit keeps burning, for another ${more(1 + C.fire.burn)} of the damage. It works with all four elements.`, damage: true, lanes: 1, free: true,
      set: g => { away(g); theirs(g, 'air'); }, press: [[30, 0, 'fire'], [215, 0, 'water']], say: [[0, 'Hit a shrine ...'], [112, '... and it burns on by itself'], [215, 'Water makes it burn too']], end: 420 },
    { ...clan('water'), text: `Every counter you win repairs your weakest shrine by ${more(1 + C.water.mend / R.shrineHp)}.`, rival: 'fire', lanes: 1, free: true,
      set: g => { g.s[0][1].hp = 16; theirs(g, 'air'); }, press: [[30, 1, 'fire'], [50, 0, 'water'], [100, 1, 'up'], [185, 1, 'down'], [225, 1, 'water'], [252, 0, 'earth'], [290, 1, 'up']], say: [[0, 'Your shrine is badly hurt'], [84, 'A counter repairs it'], [225, 'And the next one again']], end: 390 },
    { ...clan('air'), text: `Hops take half the time and can turn around in mid-air. You recover ${more(C.air.rec)} sooner after a throw, and a feint costs ${pips(1 - C.air.feintBack)} instead of ${pips(1 - R.feintBack)}.`, rival: 'fire', lanes: 3, free: true,
      press: [[40, 0, 'up'], [40, 1, 'up'], [90, 0, 'down'], [90, 1, 'down'], [101, 0, 'down'], [150, 0, 'up'], [155, 0, 'down'], [220, 0, 'air'], [220, 1, 'air']], say: [[0, 'Both hop at the same time'], [90, 'Wirbel is already on the next lane'], [145, 'Turning around in mid-air'], [212, 'Same throw, but Wirbel is ready sooner']], end: 330 },
    { ...clan('earth'), text: `Your shrines have ${more(C.earth.hp)} more health, and a block costs ${pips(R.blockCost * C.earth.block)} instead of ${pips(R.blockCost)}.`, rival: 'fire', lanes: 1,
      press: [[20, 1, 'fire'], [90, 1, 'fire'], [160, 1, 'fire']], say: [[0, 'Your rival throws and throws'], [104, 'Each block costs you very little'], [250, 'You still have energy, they do not']], end: 340 },
    { name: 'Your own element', text: `Your clan's element does ${more(R.ownElement)} more damage when you throw it.`, damage: true, lanes: 2,
      set: g => { away(g); g.s[0][0].el = g.s[1][1].el = 'fire'; g.s[0][0].el = 'earth'; g.s[1][1].el = 'earth'; }, press: [[40, 0, 'fire'], [40, 1, 'fire']], say: [[0, 'Both throw Fire'], [142, 'Kajin is of the Fire clan and hits harder']], end: 260 },
    { name: 'Empty guard', text: `A block costs ${pips(R.blockCost)}. With less than that you cannot block, and even a normal throw breaks through.`, lanes: 2,
      set: g => { g.p[0].lane = g.p[0].from = 0; }, press: [[44, 0, 'air'], [76, 0, 'air'], [108, 0, 'air'], [142, 0, 'down'], [96, 1, 'water']], say: [[0, 'Spend all your energy ...'], [138, '... and you stand there with nothing'], [190, 'No energy, no guard']], end: 310 },
    { name: 'Hopping', text: 'Nothing can hit you in mid-hop. But the shot flies on to your shrine.', lanes: 2, damage: true,
      press: [[30, 1, 'fire'], [106, 0, 'up']], say: [[0, 'A throw is coming'], [102, 'Hop, and it misses you'], [124, 'Your shrine takes it instead']], end: 240 },
    { name: 'After a stun', text: `Once you can move again you block everything for free for ${secs(R.safe)}, even charged throws. Each further hit during a stun does ${more(R.comboScale)} less.`, lanes: 1,
      set: g => { g.p[0].energy = 2; }, press: [[20, 1, 'fire', 48], [116, 1, 'air']], say: [[0, 'A charged throw breaks your guard'], [150, 'Back on your feet: a safe moment'], [185, 'Blocked for free']], end: 270 },
    { name: 'Ultimate bar', text: 'It fills when you deal or take shrine damage, counter or punish. A perfect counter gives double. What is left goes with you into the next round. But get hit after calling both elements and you lose half of it.', lanes: 1, bar: 0, free: true,
      set: g => full(g, 0), press: [[30, 0, 'ult'], [60, 0, 'fire'], [86, 1, 'air'], [130, 0, 'earth']], say: [[0, 'You call your ultimate'], [86, 'Your rival is quicker'], [152, 'Half the bar is gone']], end: 270 },
    { name: `Last ${R.suddenDeath / 60} seconds`, text: `Damage climbs, up to ${1 + R.suddenMax} times. Only now can one throw break a full shrine. When time runs out, the most shrine health wins.`, damage: true, lanes: 1, free: true,
      set: g => { away(g); theirs(g, 'earth'); }, press: [[30, 0, 'fire'], [190, 0, 'fire']], at: [[160, g => { g.s[1][1].hp = g.s[1][1].max; g.s[1][1].burn = 0; }], [185, g => { g.t = 120; }]], say: [[0, 'Early in the round'], [160, 'The same throw at the very end']], end: 360 },
  ];
  return [basics, advanced, ultimates, perks];
})();

let guide = { tab: 0, at: 0, t: 0, said: '' };
const guidePage = () => GUIDE_PAGES[guide.tab]?.[guide.at];
/* true while a scene is running: only on the open page, and not on its tables */
const guideOn = () => state === 'how' && !!guidePage()?.press;

/* ---------- the scene ---------- */
function guideStart() {
  const S = guidePage();
  startRound();
  g = newRound(S.you || 'fire', S.rival || 'water', 0);
  g.train = !S.breaks; // nothing breaks, except where that is the point
  S.set?.(g);
  guide.t = 0;
  guideSay();
}
/* what both fighters press in this step; called by update() in match.js */
function guideInputs() {
  const S = guidePage(), t = guide.t++;
  if (S.free) g.p.forEach(p => { p.energy = RULES.energy; });
  for (const [when, what] of S.at || []) if (when === t) what(g);
  guideSay();
  return [0, 1].map(who => {
    const now = {};
    for (const [when, i, what, hold = 0] of S.press) {
      if (i !== who) continue;
      if (THROW[what] && t > when && t <= when + hold) now.hold = what;
      if (t !== when) continue;
      if (THROW[what]) now.throw = what; else now[what] = 1;
    }
    return now;
  });
}
/* after every tick: start again at the end. When a round is won the rules stand still, so the clock goes on by itself */
function guideTick() {
  const S = guidePage();
  if (phase === 'done') { guide.t++; guideSay(); }
  if (guide.t >= S.end) guideStart();
}
function guideSay() {
  const line = guidePage().say.filter(([when]) => when <= guide.t).at(-1)[1];
  if (line !== guide.said) $('guideSay').textContent = guide.said = line;
}

/* ---------- its picture ---------- */
/* the arena in the shape of the picture, with only the lanes that matter */
function guideSize() {
  const box = $('guideCv'), w = box.clientWidth, h = box.clientHeight;
  if (!w || !h) return;
  const { lanes } = guidePage(), tall = [0, 350, 500, 640][lanes], z = Math.max(780 / w, tall / h); // 780: both ledges need that much
  W = Math.round(w * z); H = Math.round(h * z); edge = 26;
  const low = H - 56 - (H - tall) * .4;
  LY = lanes === 1 ? [low - 900, low, low + 900] : lanes === 2 ? [low - 190, low, low + 900] : [low - 360, low - 180, low];
  const px = Math.round(w * Math.min(2.5, devicePixelRatio || 1)), py = Math.round(px * H / W);
  for (const q of [cv, box]) if (q.width !== px || q.height !== py) { q.width = px; q.height = py; }
  paintArena(); render();
}
/* called at the end of render(): who is who, the ultimate bar where it matters, a short fade between two runs, then the copy */
function guidePicture() {
  const S = guidePage();
  g.p.forEach((p, i) => { if (!g.dead[p.lane] && !p.mv) label(c, i ? 'Rival' : 'You', X(RULES.playerX[i]), LY[p.lane] + 28, 24, i ? '#fff3d0' : '#ffd25a', 'center'); });
  if (S.bar !== undefined) {
    const p = g.p[S.bar], E = EC[p.clan], ready = p.ult >= 100, x = S.bar ? W - 244 : 24;
    bar(x, 22, 220, 14, p.ult / 100, ready && tick % 16 < 8 ? '#fff' : E[0], E[2], S.bar);
    label(c, 'Ultimate', S.bar ? W - 24 : 24, 64, 24, ready ? '#ffd25a' : '#d8d2e2', S.bar ? 'right' : 'left');
  }
  const dark = Math.max(0, 1 - guide.t / 12, 1 - (S.end - guide.t) / 12);
  if (dark > 0) { c.fillStyle = INK; c.globalAlpha = dark; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
  const box = $('guideCv'); box.getContext('2d').drawImage(cv, 0, 0, box.width, box.height);
}
/* show() calls this for every page: a scene starts when its page opens, and the arena gets its own size back when it closes */
function guideShown(before) {
  if (state === 'how') return guideOpen(0);
  if (before !== 'how') return;
  W = 1280; H = 720; edge = 0; LY = [286, 460, 634];
  if (demo()) { wins = [0, 0]; startRound(); }
  size();
}

/* ---------- the page around it ---------- */
const guideKeys = keys => keys[touch ? pick.pads === 2 ? 2 : 1 : 0];
function guideOpen(tab, at = 0) {
  Object.assign(guide, { tab, at });
  const S = guidePage(), last = S && at === GUIDE_PAGES[tab].length - 1;
  document.querySelectorAll('#tabs button').forEach((b, i) => b.setAttribute('aria-pressed', i === tab));
  document.querySelectorAll('#how .tab').forEach((t, i) => t.hidden = i !== (S ? S.table ? 1 : 0 : 2)); // the scene, the table of ultimates, the controls
  document.querySelector('#how .body').scrollTop = 0;
  for (const id of ['guidePrev', 'guideAt', 'guideNext']) $(id).hidden = !S;
  $('howBack').classList.toggle('hot', !S);
  if (!S) return;
  if (!S.table) {
    $('guideName').textContent = S.name;
    $('guideText').textContent = S.text;
    const el = e => `${pic(e)}${NAME(e)}`, one = S.ring ? ['water', 'fire', 'air', 'earth'].map(e => `${el(e)} <i>beats</i> ${el(COUNTERS[e])}`) : (S.facts || []).map(([what, is]) => `<i>${what}</i> ${Array.isArray(is) ? is.map(el).join(' ') + (what === 'Best against' ? is.length > 1 ? ' shrines' : ' shrine' : '') : is}`);
    $('ring').innerHTML = one.map(x => `<li>${x}</li>`).join('');
    $('ring').className = S.facts ? 'facts' : '';
  }
  $('guideKeys').textContent = S.keys ? guideKeys(S.keys) : '';
  $('guideAt').textContent = `${at + 1} of ${GUIDE_PAGES[tab].length}`;
  $('guidePrev').disabled = !at;
  $('guideNext').textContent = last ? ['Advanced', 'Try them', 'Perks', 'Controls'][tab] : 'Next';
  $('guideNext').hidden = !!(last && tab === 1 && room); // no training from inside a room
  if (!S.table) { guideStart(); size(); }
}
$('tabs').onclick = e => { const n = e.target.dataset.tab; if (n) { play('ui'); guideOpen(+n); } };
$('guidePrev').onclick = () => { play('ui'); guideOpen(guide.tab, guide.at - 1); if (!guide.at) $('guideNext').focus({ preventScroll: true }); };
$('guideNext').onclick = () => {
  play('ui');
  if (guide.at < GUIDE_PAGES[guide.tab].length - 1) guideOpen(guide.tab, guide.at + 1);
  else if (guide.tab !== 1) guideOpen(guide.tab + 1);
  else { pick.mode = 'train'; pick.guide = 2; save(); show('select'); }
};

/* ---------- the tables ---------- */
const row = (r, h) => `<tr>${r.map(x => `<${h || 'td'}>${x}</${h || 'td'}>`).join('')}</tr>`;
function fillHow() { const pic = Object.fromEntries(ELEMENTS.map(e => [e, `<img src="${iconURL(e)}" alt="">${NAME(e)}`]));
  $('combos').innerHTML = row(['Attack', 'Made of', 'Stopped by'], 'th') + Object.keys(COMBOS).map(k => { const E = k.split('+'); return row([COMBOS[k], E.map(e => pic[e]).join(' '), E.map(e => pic[answerTo(e)]).join(' ')]); }).join('');
  $('clanSupers').innerHTML = row(['Clan ultimate', 'Made of', 'Stopped by'], 'th') + ELEMENTS.map(e => row([`${CLANS[e].hero}: ${CLAN_SUPERS[e].name}`, `${pic[e]} twice`, CLAN_SUPERS[e].quake ? 'Nothing' : pic[answerTo(e)]])).join('');
  $('keys').innerHTML = touch ? row(['', 'Joystick', 'One-handed'], 'th') + [['Move', 'Left thumb up or down', 'Swipe up or down'], [pic.air, 'Swipe or tap up', 'Swipe up and left'], [pic.fire, 'Swipe or tap right', 'Swipe up and right'], [pic.earth, 'Swipe or tap down', 'Swipe down and right'], [pic.water, 'Swipe or tap left', 'Swipe down and left']].map(r => row(r)).join('')
      + `<tr><td colspan="3"><b>Charge:</b> keep your finger down, then let go. <b>Feint:</b> move during your wind-up. <b>Ultimate:</b> when the bar is full, draw a full circle or double tap, then two elements.${TWO_PLAYERS ? ' Two players on one phone use one-handed swipes, each on one half.' : ''} Change your controls in the settings or on the pause screen.</td></tr>`
    : row(TWO_PLAYERS ? ['Action', 'One player', 'Two: player 1', 'Two: player 2'] : ['Action', 'Key'], 'th') + [['Move', 'W, S', 'W, S', 'I, K'], [pic.air, 'Up arrow', 'T', 'Up arrow'], [pic.fire, 'Right arrow', 'H', 'Right arrow'], [pic.earth, 'Down arrow', 'G', 'Down arrow'], [pic.water, 'Left arrow', 'F', 'Left arrow'], ['Ultimate, then two elements', 'Space', 'Q', 'Enter'], ['Pause', 'P', 'P', 'P']].map(r => row(TWO_PLAYERS ? r : r.slice(0, 2))).join('') + '<tr><td colspan="4">Hold a throw key to charge it. Press W or S during your wind-up to feint.</td></tr>';
}
