/* Anonymous match summaries, only on the website: what was played, how it ended, how often each move was used.
   Nothing about the player: no name, no code, no address. privacy() in the menus explains it and has the off switch.
   The other end is relay/src/stats.js; COUNTED must be in the same order there. */
const COUNTED = ['fire', 'water', 'air', 'earth', 'charged', 'counter', 'perfect', 'block', 'hit', 'crush', 'feint', 'ult', 'empty', 'hop'];
const statsURL = window.SHRINEWATCH_STATS ?? (location.hostname === 'kasamens.github.io' && !navigator.webdriver ? OWN_RELAY.url.replace('wss:', 'https:') + '/stats/match' : '');
const statsOn = () => { if (!statsURL) return false; let own = null; try { own = localStorage.shrineStats; } catch { return false; } return own ? own === 'on' : !navigator.globalPrivacyControl; };
const setStats = on => { try { localStorage.shrineStats = on ? 'on' : 'off'; } catch { } if (!on) tally = null; };
const statsId = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => (b % 36).toString(36)).join(''); // one per match, never used again
let tally = null; // the running match, seen from this side
function statsStart() { const on = net?.on; tally = null; if (!statsOn() || on && !net.statsId) return;
  tally = { id: on ? net.statsId : statsId(), mode: on ? 'online' : pick.mode, frames: 0, waits: 0, skipped: 0, n: [0, 1].map(() => Object.fromEntries(COUNTED.map(k => [k, 0]))) }; }
function statsFrame(ev) { if (!tally) return; tally.frames++;
  for (const e of ev) { if (e.i === undefined) continue; const me = tally.n[e.i], other = tally.n[1 - e.i];
    if (e.k === 'throw') { me[e.el]++; if (e.big) me.charged++; } else if (e.k === 'hit') other[e.why === 'crush' ? 'crush' : 'hit']++; else if (e.k === 'counter') { me.counter++; if (e.perfect) me.perfect++; } else if (e.k in me) me[e.k]++; } }
/* end: finished, quit (main menu), left (page closed or hidden; may still be finished later), lost (connection) */
function statsEnd(end, win = null) { const t = tally; if (!t) return; if (end !== 'left') tally = null; const secs = Math.min(3600, Math.round(t.frames / 60)); if (secs < 3) return;
  const on = t.mode === 'online', trips = on ? [...(net?.link.rtt || [])].sort((a, b) => a - b) : [], own = touch ? t.mode === 'two' ? 2 : pick.pads : 3;
  const sides = [0, 1].map(i => ({ clan: g.p[i].clan, human: i === 0 || on || t.mode === 'two' ? 1 : 0, pads: i === 0 || t.mode === 'two' ? own : null, n: COUNTED.map(k => t.n[i][k]) }));
  if (on && net?.side) { sides.reverse(); if (win === 0 || win === 1) win = 1 - win; } // both players report the match the same way round: the host first
  const m = { id: t.id, ver: gameVersion().toString(36), mode: t.mode, end, secs, rounds: Math.min(9, round), win, level: t.mode === 'cpu' ? pick.level : null, step: t.mode === 'arcade' && ladder ? Math.max(0, ladder.at) : null, lesson: t.mode === 'train' && T ? Math.min(9, T.step) : null, skipped: t.mode === 'train' ? Math.min(200, t.skipped) : null,
    via: on ? t.via || 'direct' : null, trip: trips.length ? Math.min(5000, Math.round(trips[trips.length >> 1])) : null, wait: on ? Math.round(1000 * t.waits / (t.frames + t.waits)) : null, sides };
  try { navigator.sendBeacon(statsURL, JSON.stringify(m)); } catch { } }
addEventListener('pagehide', () => statsEnd('left')); document.addEventListener('visibilitychange', () => { if (document.hidden) statsEnd('left'); });
