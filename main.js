/* Starts the game and keeps it running. Loaded last. */
let last = 0, acc = 0, drawn = 0;
const advance = t => { acc += Math.max(0, Math.min(100, t - last)); last = t; while (acc >= 1000 / 60) { update(); acc -= 1000 / 60; } };
/* an online match goes on when the browser stops drawing a covered page; a page that knows it is hidden tells the friend and waits */
const keepGoing = () => { const t = performance.now(); if (net?.on && !document.hidden && t - drawn > 60) advance(t); };
function loop(t) { drawn = performance.now(); advance(t); render(); statsDrawn(t); if ((state === 'select' || state === 'hero' || state === 'room') && tick % 3 === 0) drawCards(); requestAnimationFrame(loop); }
const boot = d => { if (d?.pick) { Object.assign(pick, d.pick); unshelve(); } if (d?.ladder !== undefined) { ladder = d.ladder; T = pick.mode === 'train' ? newTraining(GUIDE[pick.guide]) : null; startMatch(); wins = d.wins; round = d.round; startRound(); togglePause(); } else { startRound(); if (joinCode && online) { pick.mode = 'online'; show('online'); netShow('join', 'One moment...'); const join = () => { if (state === 'online' && !net && !room) netLobby(); }; if (imagesLeft) onArt.push(join); else join(); } else show('title'); for (let i = 0; i < 260; i++) step(g, [think(brains[0], g, 0), think(brains[1], g, 1)]); if (g.over !== null) startRound(); }
  const ready = () => { fillHow(); menuRows(); paintArena(); render(); }; if (imagesLeft) onArt.push(ready); else ready();
  new ResizeObserver(size).observe($('stage')); requestAnimationFrame(t => { last = t; loop(t); }); };
const hot = window.claude?.hot; hot?.snapshot?.(() => state === 'fight' || state === 'pause' ? { pick, ladder, wins, round } : { pick }); hot?.ready ? hot.ready(boot) : boot(hot?.data);
/* small hook for automated play tests */
window.__es = { get net() { return net; }, get g() { return g; }, get state() { return state; }, get phase() { return phase; }, get pick() { return pick; }, get wins() { return wins; }, get ladder() { return ladder; }, get T() { return T; }, tick(n, quiet) { for (let i = 0; i < n; i++) update(); if (!quiet) render(); }, press, release };
