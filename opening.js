/* The opening of a new player's first fight: the goal, shown instead of explained. The arena goes dark, first the rival's three shrines light up, then the player's.
   It plays once, before the first lesson, not again after a lost try and in no other mode. Pictures only: nothing here changes the rules. */
const OPENING = { theirs: 100, end: 165 }; // ticks, 60 a second: until when the rival's shrines are lit, and when the fight begins
const opens = () => !!T?.first && inRow === 0 && !demo();
const opening = () => phase === 'intro' && opens();
const litSide = () => phaseT < OPENING.theirs ? 1 : 0;
const openingWords = () => litSide() ? [`Break ${RULES.shrinesToWin} of their 3 shrines`, `${CLANS[g.p[0].clan].hero} v ${CLANS[g.p[1].clan].hero}`] : ['Protect yours', 'Throw to break, counter or block to protect'];

/* Over the arena, under the names. */
function openingDark() {
  if (!opening()) return;
  c.fillStyle = INK;
  c.globalAlpha = Math.max(0, Math.min(.66, phaseT / 14, (OPENING.end - phaseT) / 14));
  c.fillRect(0, 0, W, H);
  c.globalAlpha = 1;
}

/* The three shrines that matter now, over the banner. */
function openingShrines() {
  const i = litSide(), beat = calm ? .5 : .5 + .5 * Math.sin(phaseT / 7);
  for (const lane of [0, 1, 2]) {
    const el = g.s[i][lane].el, x = X(RULES.shrineX[i]), y = LY[lane] - 84, turn = tick / 7 + lane * 7;
    crystal(c, el, x, y, turn, 96 * (1.15 + .1 * beat));
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = .35 + .25 * beat;
    crystal(c, el, x, y, turn, 96 * (1.5 + .2 * beat));
    c.restore();
  }
}
