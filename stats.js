/* Anonymous match summaries, only on the website: what was played, how it ended, what each side did and what came of it.
   Nothing about the player: no name, no code, no address. privacy() in the menus explains it and has the off switch.
   The other end is relay/src/stats.js; COUNTED and MORE must be in the same order there. */
const COUNTED = ['fire', 'water', 'air', 'earth', 'charged', 'counter', 'perfect', 'block', 'hit', 'crush', 'feint', 'ult', 'empty', 'hop'];
/* per element, ans: I countered it, blk: I blocked it, hit, dmg, brk: my throws that reached a shrine, their damage, the shrines they broke. Then the burn, and my ultimates: when, and what came of them. Last, perfect counters whose shot I switched */
const MORE = [...['ans', 'blk', 'hit', 'dmg', 'brk'].flatMap(k => ELEMENTS.map(e => k + '_' + e)), 'dmg_burn', 'brk_burn', 'brk_ult', 'u_behind', 'u_even', 'u_ahead', 'u_secs', 'u_land', 'u_count', 'u_dmg', 'switched'];
const statsURL = window.SHRINEWATCH_STATS ?? (location.hostname === 'kasamens.github.io' && !navigator.webdriver ? OWN_RELAY.url.replace('wss:', 'https:') + '/stats/match' : '');
const statsOn = () => { if (!statsURL) return false; let own = null; try { own = localStorage.shrineStats; } catch { return false; } return own ? own === 'on' : !navigator.globalPrivacyControl; };
const setStats = on => { try { localStorage.shrineStats = on ? 'on' : 'off'; } catch { } if (!on) tally = null; };
const statsId = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => (b % 36).toString(36)).join(''); // one per match, never used again
let tally = null, inRow = 0; // the running match (online: with the host first, as in rollback.js), and how many were played before it without going back to the menu
const newTallyRound = () => ({ frames: 0, first: null, lost: [0, 0], ults: [] });
function statsStart() { const on = net?.on, zero = keys => Object.fromEntries(keys.map(k => [k, 0])); tally = null; if (!statsOn() || on && !net.statsId ) return;
  tally = { id: on ? net.statsId : statsId(), mode: on ? 'online' : T?.first ? 'first' : pick.mode, run: on ? net.match - 1 : inRow, clans: on ? [...net.els] : g.p.map(p => p.clan), me: on ? net.side : 0, frames: 0, waits: 0, skipped: 0, n: [0, 1].map(() => zero(COUNTED)), x: [0, 1].map(() => zero(MORE)), rounds: [], now: newTallyRound(), draw: { last: 0, time: 0, n: 0, secTime: 0, secN: 0, secs: 0, slow: 0 } }; }
/* a shot that switched its element after a perfect counter still counts as the throw it began as (was), so hits never outnumber throws */
const thrownAs = (e, now = e.el) => e.was || now;
/* one step of the fight that is certain, so online never one that rollback may still correct */
function statsStep(G) { if (!tally) return; const t = tally, r = t.now, ev = G.ev, x = t.x; t.frames++; r.frames++;
  const byUlt = statsUlts(G, r);
  for (const e of ev) { if (e.i === undefined) continue; const me = t.n[e.i], other = t.n[1 - e.i];
    if (e.k === 'throw') { me[e.el]++; if (e.big) me.charged++; } else if (e.k === 'hit') other[e.why === 'crush' ? 'crush' : 'hit']++; else if (e.k === 'counter') { me.counter++; if (e.perfect) me.perfect++; x[e.i]['ans_' + thrownAs(e, e.lost)]++; } else if (e.k === 'half') me.counter++; else if (e.k in me && e.k !== 'ult') me[e.k]++; // an ultimate counts when it is launched, in statsUlts
    if (e.k === 'switch') x[e.i].switched++;
    if (e.k === 'block') x[e.i]['blk_' + thrownAs(e)]++;
    if (e.k === 'shrine' && !byUlt.has(e)) { const a = x[1 - e.i]; a['hit_' + thrownAs(e)]++; a['dmg_' + thrownAs(e)] += e.dmg; }
    if (e.k === 'fall') { const last = ev.find(q => q.k === 'shrine' && q.i === e.i && q.lane === e.lane); x[1 - e.i]['brk_' + (!last ? 'burn' : byUlt.has(last) ? 'ult' : thrownAs(last))]++; } }
  G.s.forEach((row, i) => row.forEach(s => { if (s.burn > 0 && s.hp > 0) x[1 - i].dmg_burn += .04; })); // as in step()
  r.lost = [lost(G, 0), lost(G, 1)]; if (r.first === null && r.lost[0] + r.lost[1]) r.first = r.lost[0] && r.lost[1] ? 2 : r.lost[0] ? 0 : 1;
  if (G.over !== null) { t.rounds.push([G.over, Math.min(200, Math.round(r.frames / 60)), G.t < RULES.suddenDeath ? 1 : 0, r.first]); t.now = newTallyRound(); } }
/* follows each ultimate from its launch to its end; returns the shrine hits that came from one. Two joined elements are one ultimate with two shots: it lands when either reaches a shrine, and is weakened when either is stopped on the way */
function statsUlts(G, r) { const ev = G.ev, x = tally.x, mine = new Set(), take = (u, lane, el) => { const e = ev.find(e => e.k === 'shrine' && e.i === 1 - u.i && e.lane === lane && e.el === el && !!e.combo === !u.quake && !mine.has(e)); if (!e) return; mine.add(e); x[u.i].u_dmg += e.dmg; if (!u.land) { u.land = true; x[u.i].u_land++; } };
  const weak = u => { if (!u.count) { u.count = true; x[u.i].u_count++; } };
  for (const e of ev) if (e.k === 'launch') { const d = lost(G, e.i) - lost(G, 1 - e.i), [a, b] = e.key.split('+'), quake = a === b && !!CLAN_SUPERS[a].quake; tally.n[e.i].ult++; x[e.i][d > 0 ? 'u_behind' : d < 0 ? 'u_ahead' : 'u_even']++; x[e.i].u_secs += r.frames / 60;
    const u = { i: e.i, quake, shots: quake ? [] : G.shots.filter(s => s.o === e.i && s.kind === 'combo' && !r.ults.some(u => u.shots.includes(s))) }; r.ults.push(u); if (!quake && u.shots.length < (a === b ? 1 : 2)) weak(u); }
  for (const u of r.ults) { if (u.quake && ev.some(e => e.k === 'quake' && e.i === u.i)) { u.quakes = true; for (const l of [0, 1, 2]) take(u, l, 'earth'); }
    for (const s of u.shots) if (!G.shots.includes(s)) { if (u.i ? s.x <= RULES.shrineX[0] : s.x >= RULES.shrineX[1]) take(u, s.lane, s.el); else if (!G.dead[s.lane]) weak(u); }
    u.shots = u.shots.filter(s => G.shots.includes(s)); }
  r.ults = r.ults.filter(u => u.shots.length || u.quake && !u.quakes);
  return mine; }
/* how smoothly the fight is drawn: pictures per second, and seconds with fewer than 50. Gaps of a second and more are a covered or closed page */
function statsDrawn(at) { const d = tally?.draw; if (!d) return; const gap = at - d.last; d.last = at; if (state !== 'fight' || gap <= 0 || gap >= 1000) return;
  d.time += gap; d.n++; d.secTime += gap; d.secN++; if (d.secTime >= 1000) { d.secs++; if (d.secN * 1000 / d.secTime < 50) d.slow++; d.secTime = d.secN = 0; } }
/* lesson: in the first fight its step, 0 to 3. In training 9 means all lessons done, as it did when there were nine; the tenth lesson is sent as 10.
   end: finished, quit (main menu), left (page closed or hidden; may still be finished later), lost (connection) */
function statsEnd(end, win = null) { const t = tally; if (!t) return; if (end !== 'left') tally = null; const secs = Math.min(3600, Math.round(t.frames / 60)); if (secs < 3) return;
  const on = t.mode === 'online', two = t.mode === 'two', trips = on ? [...(net?.link.rtt || [])].sort((a, b) => a - b) : [], own = touch ? two ? 2 : pick.pads : 3, d = t.draw, seen = d.secs >= 3;
  const sides = [0, 1].map(i => ({ clan: t.clans[i], human: i === t.me || on || two ? 1 : 0, pads: i === t.me || two ? own : null, fps: i === t.me && seen ? Math.min(250, Math.round(d.n * 1000 / d.time)) : null, slow: i === t.me && seen ? Math.round(1000 * d.slow / d.secs) : null, n: COUNTED.map(k => t.n[i][k]), x: MORE.map(k => Math.round(t.x[i][k])) }));
  if (t.me && (win === 0 || win === 1)) win = 1 - win; // both players report an online match the same way round
  const won = i => t.rounds.filter(r => r[0] === i || r[0] === 2).length;
  const m = { id: t.id, ver: gameVersion().toString(36), mode: t.mode, end, secs, rounds: Math.min(9, round), win, level: t.mode === 'cpu' ? pick.level : null, step: t.mode === 'arcade' && ladder ? Math.max(0, ladder.at) : null, lesson: t.mode === 'train' && T ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 9][T.step] : t.mode === 'first' && T ? T.step : null, skipped: t.mode === 'train' ? Math.min(200, t.skipped) : null,
    via: on ? t.via || 'direct' : null, trip: trips.length ? Math.min(5000, Math.round(trips[trips.length >> 1])) : null, wait: on ? Math.round(1000 * t.waits / (t.frames + t.waits)) : null, run: Math.min(99, t.run), r: t.rounds, at: [won(0), won(1), ...t.now.lost], sides };
  try { navigator.sendBeacon(statsURL, JSON.stringify(m)); } catch { } }
addEventListener('pagehide', () => statsEnd('left')); document.addEventListener('visibilitychange', () => { if (document.hidden) statsEnd('left'); });
