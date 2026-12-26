/* The online match as the player meets it: codes, waiting, start, rematch, lost friend. The connection is in online.js, keeping both games the same is in rollback.js. */
let joinCode = (location.search.match(/[?&](?:play|room)=(\d{6})\b/) || [])[1] || '', typed = '';
const online = !!document.querySelector('meta[name=online]'), okEl = e => ELEMENTS.includes(e);
/* net: link, host, side (0 host, 1 guest), on (a match runs), lock (the Rollback of rollback.js), els, arena */
function netRound() { net.lock.begin(newRound(net.els[0], net.els[1], (round * 3 + net.match) % 8, round > 1 ? net.lock.safe.g : null)); net.sums = {}; net.wait = 0; netView(); }
/* the game as I see it. A round is only over when that is certain */
function netView() { const L = net.lock; g = seenFrom({ ...L.now.g, ev: L.ev, over: L.over ? L.now.g.over : null }, net.side); }
const netInput = () => { const r = { throw: thrown[0], hold: held[0], up: buf[0].up > 0, down: buf[0].down > 0, ult: buf[0].ult > 0 }; thrown[0] = null; buf[0] = {}; return packInput(r); };
function netStep() { const L = net.lock, r = L.frame(netInput); for (const [f, h] of L.sums.splice(0)) { const k = L.part + ':' + f; net.link.send({ t: 'sum', n: net.match, k, h }); netSum(k, h); if (!net?.on) return false; }
  if (r === 'wait') { if (tally) tally.waits++; if (++net.wait % 6 === 0) L.flush(); } else net.wait = 0;
  netView(); return r === 'run' || r === 'over' || L.ev.length > 0; }
function netSum(k, h) { if (net.sums[k] === undefined) net.sums[k] = h; else if (net.sums[k] !== h) netEnd('Out of step', 'The two games no longer matched, so the fight was stopped.'); }
/* Play online opens at once, with the fighter played last. Somebody who has never played gets any of the four */
function netLobby() { if (newcomer && !pick.known) { pick.a = ELEMENTS[Math.floor(Math.random() * 4)]; pick.known = true; save(); } ladder = T = null; typed = ''; nextCode = newCode(); sendRows(nextCode); show('online'); if (joinCode) openCode(joinCode); else netShow('choose'); }
function netRows() { $('onHero').innerHTML = `${pic(pick.a)}${CLANS[pick.a].hero}<i>Change fighter</i>`; $('onRows').innerHTML = rows([ROW.arena()]); }
/* back from choosing another fighter. If the friend came in the meantime, the fight starts now */
function netHeroDone() { show('online'); if (net?.link.conn?.open) netHello(true); }
const openCode = code => isRoomCode(code) ? roomOpen(code, false) : netOpen(code, false); // a match or a room, whichever the code belongs to
function netShow(k, note) { $('onChoose').hidden = k !== 'choose'; $('onCode').hidden = k !== 'invite'; $('onNote').textContent = note || ''; $('typed').textContent = (typed + '______').slice(0, 6).split('').join(' '); $('join').disabled = typed.length < 6; }
function netOpen(code, host) { netLeave(); const link = new Link(code, host, (k, d) => { if (net?.link === link) netHear(k, d); }); net = { room: room?.code, early: [], link, host, side: host ? 0 : 1, on: false, match: 0, theirs: null, meReady: false, sums: {}, wait: 0, friendPaused: false, halt: every(() => keepGoing(), 16) };
  if (host) { sendRows(code); $('code').textContent = code.slice(0, 3) + ' ' + code.slice(3); netShow('invite', 'Getting your code ready...'); } else netShow('join', 'Looking for your friend...'); }
function netHear(k, d) {
  if (k === 'waiting') netShow('invite', 'Waiting for your friend. Come back here after sending the link and keep this page open.');
  if (k === 'trouble' && state === 'online') { if (d === 'browser-incompatible') return netShow(net.host ? 'invite' : 'join', 'This browser cannot connect to another player. Try a current Safari, Chrome, Edge or Firefox.');
    netShow(net.host ? 'invite' : 'join', d === 'peer-unavailable' ? 'Your friend is not there yet. Ask them to keep the game open. Still trying...' : d === 'unavailable-id' ? 'Reopening your code...' : d === 'slow' ? 'Found your friend, but the connection is slow to open. Still trying...' : 'No connection yet. Still trying...'); }
  if (k === 'open') { net.theirs = null; netShow(net.host ? 'invite' : 'join', 'Friend found. Starting...'); netHello(state === 'online' || !!room); }
  if (k === 'lost' && (net.on || state === 'over')) netEnd('Connection lost', 'Your friend is no longer connected.'); else if (k === 'lost') { netShow(net.host ? 'invite' : 'join', 'Connection lost. Still trying...'); if (!net.host) net.link.again(); }
  if (k !== 'message') return;
  if (d.t === 'hi' && okEl(d.el)) { if (d.v !== gameVersion()) return netEnd('Different versions', 'One of you has an older version of the game. Both close it, open it again, then try once more.'); net.theirs = { el: d.el, ready: !!d.ready, stats: d.stats === true }; if (state === 'over' && net.theirs.ready && !net.meReady) $('mp').textContent = 'Your friend wants a rematch.'; netTry(); }
  if (d.t === 'start' && !net.host && okEl(d.a) && okEl(d.b) && d.arena >= 0 && d.arena < 3 && d.arena % 1 === 0 && d.delay >= 2 && d.delay <= 20 && d.delay % 1 === 0 && d.match === net.match + 1) netStart(d);
  if (d.t === 'in' && net.lock && d.n === net.match) net.lock.get(d); else if (d.t === 'in' && d.n === net.match + 1) net.early.push(d);
  if (d.t === 'sum' && net.on && d.n === net.match) netSum(String(d.k), d.h);
  if (d.t === 'pause' || d.t === 'away') net.friendPaused = !!d.on;
  if (d.t === 'full' && !room) { netLeave(); show('online'); netShow('choose', 'Someone else is already playing with this code.'); joinCode = ''; }
  if (d.t === 'bye') netEnd('Your friend left', 'The match is over.'); }
function netHello(ready) { net.meReady = ready; net.link.send({ t: 'hi', v: gameVersion(), el: pick.a, ready, stats: statsOn() }); netTry(); }
/* the host starts once both are ready and the trip time has been measured */
function netTry() { if (!net.host || net.on || !net.meReady || !net.theirs?.ready || net.soon) return; const n = net; n.soon = setTimeout(() => { n.soon = 0; if (net !== n || !n.link.conn?.open || !n.meReady || !n.theirs?.ready) return;
  const d = { t: 'start', a: pick.a, b: n.theirs.el, arena: room?.state ? room.state.arena : pick.arena, delay: n.link.delay(), match: n.match + 1, ...(statsOn() && n.theirs.stats && { id: statsId() }) }; // counted only if both players have match stats on
  n.link.send(d); netStart(d); }, 900); }
function netStart(d) { met(); net.match = d.match; net.els = [d.a, d.b]; net.arena = d.arena; net.on = true; net.statsId = statsOn() && /^[0-9a-z]{16}$/.test(d.id) ? d.id : null; net.meReady = false; net.theirs = null; net.friendPaused = false; const n = net, m = d.match;
  net.lock = new Rollback(d.delay, net.side, x => n.link.send({ ...x, n: m })); net.lock.sure = G => { statsStep(G); roomCertainFrame(net.lock, G); }; if (room) roomFightStarts(d); startMatch(); if (tally) tally.via = net.link.conn?.relay; for (const x of net.early || []) if (x.n === m) net.lock.get(x); net.early = []; }
function netOver() { net.on = false; $('mp').textContent += net.theirs?.ready ? ' Your friend wants a rematch.' : ''; $('again').textContent = 'Rematch'; menuRows(); }
function netAgain() { if (net.room) return roomReturn(); if (!net.link.conn?.open) { const { code, host } = net.link; show('online'); return netOpen(code, host); } $('mp').textContent = 'Waiting for your friend...'; netHello(true); }
function netEnd(t, p) { if (!net) return; if (room) return roomFightBroke(t); const n = net; if (state === 'online' || state === 'hero') { netLeave(); sendRows(nextCode = newCode()); netShow('choose', t + '. ' + p); return; } statsEnd(t === 'Your friend left' ? 'left' : 'lost'); n.on = false; n.link.end(); n.link.conn = null; cut = null; if (state === 'over') $('mp').textContent = p; else { $('mt').textContent = t; $('mp').textContent = p; } $('again').textContent = n.room ? 'Back to the room' : n.host ? 'Invite again' : 'Join again'; show('over'); }
function netLeave() { if (!net) return; const n = net; net = null; n.halt(); clearTimeout(n.soon); n.link.end(); }
function netNote() { const away = net.friendPaused && net.on, s = away ? 'Your friend paused the game' : net.wait > 40 ? 'Waiting for your friend...' : ''; if (!s || state !== 'fight') return; c.fillStyle = '#17141fd0'; c.fillRect(0, H / 2 - 44, W, 80); label(c, s, W / 2, H / 2 + 8, fit(s, 40), '#fff3d0', 'center'); }
document.addEventListener('visibilitychange', () => net?.link.send({ t: 'away', on: document.hidden ? 1 : 0 }));
addEventListener('pagehide', () => net?.link.send({ t: 'bye' })); // closed the page: tell the friend at once
$('keypad').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(n => `<button data-n="${n}">${n}</button>`).join('') + '<button data-n="x" aria-label="Delete last digit">Del</button>';
const digit = n => { typed = n === 'x' ? typed.slice(0, -1) : (typed + n).slice(0, 6); netShow('choose'); };
$('keypad').onclick = e => { const n = e.target.dataset.n; if (n) digit(n); };
addEventListener('keydown', e => { if (state !== 'online' || $('onChoose').hidden || e.ctrlKey || e.metaKey) return; if (/^\d$/.test(e.key)) digit(e.key); else if (e.key === 'Backspace') digit('x'); });
addEventListener('paste', e => { if (state !== 'online' || $('onChoose').hidden) return; const m = (e.clipboardData?.getData('text') || '').replace(/\s/g, '').match(/\d{6}/); if (m) { typed = m[0]; netShow('choose'); } });
$('join').onclick = () => { if (typed.length === 6) openCode(typed); };
$('onBack').onclick = () => { netLeave(); joinCode = ''; show('title'); };
$('onHero').onclick = () => { play('ui'); openHero(ELEMENTS); };
/* ways to send the match link. The first press also opens the match, so the friend can join as soon as they tap it */
const linkFor = code => location.href.split(/[?#]/)[0] + (isRoomCode(code) ? '?room=' : '?play=') + code, inviteWords = code => isRoomCode(code) ? 'Join my Shrinewatch room! Fight, or watch the others.' : 'Fight me in Shrinewatch!';
let nextCode = newCode();
const sendButtons = code => `<button data-send data-code="${code}">Share link</button>`;
function sendRows(code) { document.querySelectorAll('.send').forEach(q => { q.innerHTML = sendButtons(code); }); }
sendRows(nextCode);
/* opens the device's own choice of apps; a browser without one copies the link */
async function sendLink(b) { const { code } = b.dataset, url = linkFor(code), forRoom = isRoomCode(code);
  const copy = async () => { try { await navigator.clipboard.writeText(url); const now = forRoom ? b : document.querySelector('#onCode [data-send]'); now.textContent = 'Link copied'; setTimeout(() => { now.textContent = 'Share link'; }, 2500); } catch { $(forRoom ? 'roomNews' : 'onNote').textContent = url; } };
  const done = navigator.share ? navigator.share({ title: 'Shrinewatch', text: inviteWords(code), url }).catch(e => e.name === 'AbortError' ? null : copy()) : copy(); // before anything else, because browsers only allow it right after the tap
  if (!forRoom && net?.link.code !== code) netOpen(code, true);
  await done; }
$('online').addEventListener('click', e => { const b = e.target.closest('[data-send]'); if (b) sendLink(b); });
if (online) document.querySelector('[data-mode=online]').hidden = false;
