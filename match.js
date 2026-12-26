/* The course of a match: rounds, results, pause, and the 60 Hz tick that runs the rules (sim.js). */
/* ---------- match flow ---------- */
function startRound() { if (round === 1) tipStart(); if (net?.on && !demo()) netRound(); else if (watching && !demo()) watchRound(); else g = newRound(pick.a, ladder && !demo() ? ladder.list[ladder.at] : pick.b, (round * 3 + (ladder ? ladder.at : 0)) % 8, round > 1 && !T && !demo() ? g : null);
  brains = [newBrain(3), newBrain(demo() ? 3 : T?.first ? 0 : ladder ? ladder.at : pick.level)];
  view = [0, 1].map(() => ({ an: 'idle', t: 0, act: null, block: 0, white: 0, quiet: 0, empty: 0, lack: 0, lackAt: 0 })); fx = []; drop = [0, 0, 0]; freeze = slow = late = 0; cut = null; if (T && !demo()) T = Object.assign(newTraining(T.course), { first: T.first, duo: T.duo, threw: T.threw, step: T.step, rival: T.rival, energy: T.energy, ult: T.ult }); phase = demo() || T && !opens() ? 'play' : 'intro'; phaseT = 0; shake = 0; clearInput(); }
function startMatch() { wins = [0, 0]; round = 1; arena = net?.on ? AK[net.arena] : watching ? AK[watching.arena] : ladder ? AK[ladder.at % 3] : AK[pick.arena]; paintArena(); show('fight'); startRound(); statsStart(); }
function endRound() { if (g.over < 2) wins[g.over]++; else { wins[0]++; wins[1]++; } phase = 'done'; phaseT = 0; if (!demo()) play('win', .5); }
const matchOver = () => Math.max(...wins) >= RULES.roundsToWin;
/* the end of a new player's first fight */
function firstOver() { const won = g.over === 0; if (won) met(); statsEnd('finished', g.over); T.won = won; if (!won) advice = tipFor(); $('mt').textContent = won ? 'You win' : 'So close';
  $('mp').textContent = won ? 'You can throw, block and counter now. The rest comes with playing.' : 'Try the fight again.' + (advice ? '' : ' Counter their throws, or stand still to block.'); $('again').textContent = won ? 'On to Arcade' : 'Try again'; show('over'); }
function startFirst() { pick.mode = 'train'; ladder = null; inRow = 0; T = Object.assign(newTraining(), { first: true }); startMatch(); }
function afterRound() { if (demo()) { wins = [0, 0]; startRound(); return; } if (T?.first) return firstOver();
  if (!matchOver()) { round++; startRound(); return; }
  if (watching) return watchEnd();
  const w = wins[0] === wins[1] ? 2 : wins[0] > wins[1] ? 0 : 1, foe = CLANS[g.p[1].clan].hero;
  let t, p, b = 'Rematch';
  if (w === 2) { t = 'Draw'; p = 'Both sides fell together.'; }
  else if (pick.mode === 'two') { t = `Player ${w + 1} wins`; p = `${CLANS[g.p[w].clan].hero} takes it ${wins[w]} to ${wins[1 - w]}.`; }
  else if (!w) { t = 'You win'; p = `${foe} is beaten, ${wins[0]} to ${wins[1]}.`; } else { t = 'You lose'; p = `${foe} takes it, ${wins[1]} to ${wins[0]}.`; }
  statsEnd('finished', w); if (room) return roomFightOver(w); askAfter(w);
  if (ladder) { if (!w) { if (ladder.at === 3) { t = 'Champion'; p = `${CLANS[pick.a].hero} has beaten all four fighters.`; b = 'Play again'; ladder.at = -1; } else { b = 'Next fight'; p += ` ${3 - ladder.at} to go.`; } } else b = 'Try again'; ladder.won = !w; }
  if (w === 1 && pick.mode !== 'two') advice = tipFor();
  $('mt').textContent = t; $('mp').textContent = p; $('again').textContent = b; show('over'); if (net) netOver(); }
const newLadder = () => ({ at: 0, list: [...ELEMENTS.filter(e => e !== pick.a), pick.a] });
function again() { if (state === 'pause') return togglePause(); if (T?.first) { if (!T.won) { wins = [0, 0]; show('fight'); inRow++; startRound(); return statsStart(); } pick.mode = 'arcade'; save(); return leave('select'); } if (net) return netAgain(); if (ladder) { if (ladder.won) ladder.at++; ladder.won = false; } inRow++; startMatch(); }
function togglePause() { if (watching) return watchEnd(true); if (net) net.link.send({ t: 'pause', on: state === 'fight' ? 1 : 0 }); if (state === 'fight') { $('mt').textContent = 'Paused'; $('mp').textContent = net ? T ? 'Free training. Nobody can win or lose. Your friend waits until you resume.' : 'Your friend waits until you resume.' : T ? '' : 'Break two of three shrines to win the round.'; $('again').textContent = 'Resume'; show('pause'); } else if (state === 'pause') { clearInput(); show('fight'); } }

/* ---------- one 60 Hz tick ---------- */
function update() {
  if (state === 'pause') return;
  tick++; shake = shake < .4 ? 0 : shake * .86;
  if (state === 'over') { stepFx(); pose(); return; }
  if (cut) { if (++cut.t > 48) cut = null; return; }
  if (freeze > 0) { freeze--; return; }
  /* slow motion only stretches time on this screen. Online it waits until the round is decided, so the friend's game never has to */
  if (slow > 0) { slow--; late = slow % 3 ? 1 - slow % 3 / 3 : 0; if (late) return; }
  phaseT++; stepFx(); shiftFlash = Math.max(0, shiftFlash - .03);
  g.dead.forEach((d, l) => { if (d) drop[l] = Math.min(1, drop[l] + .012); });
  if (phase === 'intro') { if (phaseT > (T ? OPENING.end : 105)) { phase = 'play'; phaseT = 0; clearInput(); } $('coach').hidden = !T || phase === 'intro'; }
  else if (phase === 'play') {
    settle(); const tr = T && !T.duo && !demo(); if (tr) trainBefore(T, g);
    if (net?.on && !demo()) { if (!netStep()) { phaseT--; return; } } else if (watching && !demo()) { if (!watchStep()) { phaseT--; return; } } else step(g, guideOn() ? guideInputs() : [0, 1].map(i => isHuman(i) ? human(i) : tr ? trainRival(T, g, brains[1]) : think(brains[i], g, i))); view[0].quiet++; g.ev.forEach(react); if (!net?.on && !watching) { statsStep(g); if (!demo()) tipStep(g); }
    if (tr) { if (trainAfter(T, g)) play('heal', .7); if (T.cue) { add({ t: 't', x: X(RULES.playerX[0]) + 40, y: LY[g.p[0].lane] + 66, text: T.cue, col: '#ff8a5a', size: 30, vy: -.3, l: 90 }); T.cue = ''; } coach(); }
    if (tick % 4 === 0) for (const s of g.shots) if (s.kind === 'combo') { for (let n = 0; n < (calm ? 1 : 3); n++) add({ t: 'd', x: X(s.x) - Math.sign(s.v) * rand(20, 110), y: LY[s.lane] - rand(0, 180), vx: -Math.sign(s.v) * rand(0, 2), vy: s.el === 'fire' ? -2 : s.el === 'air' ? -.6 : 1.4, s: rand(4, 11) | 0, col: (s.el === 'fire' || s.el === 'water') && ['fire', 'water'].includes(mateOf(g, s)?.el) ? ['#f29384', '#93c8f4', '#f4f9fd'][n] : EC[s.el][n], l: 26 }); } else add({ t: 'd', x: X(s.x) - Math.sign(s.v) * 24, y: LY[s.lane] - 60 + rand(-8, 8), vx: 0, vy: s.el === 'earth' ? 1 : -.4, s: s.prime ? 11 : s.kind === 'shot' ? 5 : 8, col: s.prime && tick % 8 ? '#fff3d0' : EC[s.el][tick % 8 ? 0 : 2], l: s.prime ? 24 : 14 });
    lend();
    if (tick % 10 === 0) for (const i of [0, 1]) g.s[i].forEach((s, l) => { if (s.burn > 0 && s.hp > 0) add({ t: 'd', x: X(RULES.shrineX[i]) + rand(-28, 28), y: LY[l] - rand(30, 90), vx: 0, vy: -1.6, s: 8, col: EC.fire[Math.random() < .5 ? 0 : 2], l: 24 }); });
    if (g.over !== null) endRound();
  } else if (!guideOn() && phaseT > (demo() ? 100 : 150)) afterRound();
  pose(); if (guideOn()) guideTick();
}
