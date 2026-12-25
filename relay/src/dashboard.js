/* The private page with the numbers. The password is the secret DASH_PASSWORD, set in Cloudflare and never written down here. */
const DAYS = [[7, '7 days'], [30, '30 days'], [90, '90 days'], [0, 'All']], MODE = { arcade: 'Arcade', cpu: 'Duel the computer', two: 'Two players, one screen', online: 'Online', train: 'Training' };
const HERO = { fire: 'Kajin (Fire)', water: 'Volta (Water)', air: 'Wirbel (Air)', earth: 'Asase (Earth)' }, PADS = ['Joystick + swipe', 'Joystick + tap', 'One-handed swipes', 'Keyboard'], LEVEL = ['Gentle', 'Steady', 'Sharp', 'Fierce'];
const VIA = { direct: 'Direct', own: 'Your relay', public: 'Public relay' }, LESSON = ['Move', 'Throw', 'Hit a weak spot', 'Block', 'Counter', 'Punish', 'Break a guard', 'Feint', 'Ultimate', 'Finished all lessons'];
const enc = new TextEncoder(), hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sign = async (key, text) => hex(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(text)));
const same = async (a, b) => { const k = crypto.randomUUID(), [x, y] = await Promise.all([sign(k, a), sign(k, b)]); let d = 0; for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i); return d === 0; }; // takes equally long for every wrong password
const HEAD = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' };
const page = (body, status = 200, more = {}) => { const nonce = crypto.randomUUID(); return new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Shrinewatch stats</title><style nonce="${nonce}">${CSS}</style></head><body><main>${body}</main><script nonce="${nonce}">${JS}</script></body></html>`,
  { status, headers: { ...HEAD, 'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`, ...more } }); };
const cookie = (v, age) => `__Host-stats=${v}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;

export async function dashboard(request, env, url, store) {
  const key = env.DASH_PASSWORD || '';
  if (key.length < 12) return page('<h1>Shrinewatch stats</h1><p>This page is locked until a password is set. In Cloudflare, add a secret named <b>DASH_PASSWORD</b> with at least 12 characters to this Worker.</p>', 503);
  if (url.pathname === '/stats/login' && request.method === 'POST') {
    if (request.headers.get('Origin') !== url.origin) return page(login('Please try again.'), 403);
    if (!await store.mayTry()) return page(login('Too many wrong passwords. Try again in ten minutes.'), 429);
    let p = ''; try { p = String((await request.formData()).get('password') || '').slice(0, 200); } catch { }
    if (!await same(p, key)) { await store.missed(); return page(login('That password is not right.'), 401); }
    const until = Date.now() + 30 * 864e5; return new Response(null, { status: 303, headers: { Location: '/stats', 'Set-Cookie': cookie(until + '.' + await sign(key, 'stats ' + until), 30 * 86400) } });
  }
  const [until, mark] = (request.headers.get('Cookie')?.match(/(?:^|; )__Host-stats=([0-9.a-f]+)/)?.[1] || '').split('.');
  if (!(+until > Date.now()) || !mark || !await same(mark, await sign(key, 'stats ' + until))) return page(login(''), url.pathname === '/stats' ? 200 : 401);
  if (url.pathname === '/stats/logout' && request.method === 'POST') return new Response(null, { status: 303, headers: { Location: '/stats', 'Set-Cookie': cookie('', 0) } });
  if (url.pathname === '/stats/matches.csv') return new Response(await store.csv() ?? 'daily reading limit reached, try again tomorrow\n', { headers: { ...HEAD, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="shrinewatch-matches.csv"' } });
  if (url.pathname !== '/stats') return page('<h1>Not found</h1><p><a href="/stats">Back to the stats</a></p>', 404);
  const days = [7, 30, 90, 0].find(d => String(d) === url.searchParams.get('days')) ?? 30, mode = MODE[url.searchParams.get('mode')] ? url.searchParams.get('mode') : '';
  const r = await store.report(days, mode); return page(r ? show(r, days, mode) : top(days, mode) + '<p>The daily reading limit is reached. It resets at midnight UTC.</p>');
}

const login = note => `<h1>Shrinewatch stats</h1><form method="post" action="/stats/login" class="login"><label for="p">Password</label><input id="p" name="password" type="password" autocomplete="current-password" required autofocus><button>Open</button></form>${note ? `<p role="alert">${note}</p>` : ''}`;
const num = n => Math.round(n).toLocaleString('en-GB'), pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '–', time = s => s === null ? '–' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const link = (d, m) => `/stats?days=${d}${m ? '&amp;mode=' + m : ''}`;
const top = (days, mode) => `<header><h1>Shrinewatch stats</h1><form method="post" action="/stats/logout"><a href="/stats/matches.csv">Download all as a table</a> <button>Log out</button></form></header>
  <nav><div role="group" aria-label="Time">${DAYS.map(([d, n]) => `<a href="${link(d, mode)}"${d === days ? ' aria-current="true"' : ''}>${n}</a>`).join('')}</div><div role="group" aria-label="Mode"><a href="${link(days, '')}"${mode ? '' : ' aria-current="true"'}>All modes</a>${Object.keys(MODE).map(m => `<a href="${link(days, m)}"${m === mode ? ' aria-current="true"' : ''}>${MODE[m]}</a>`).join('')}</div></nav>`;
const tile = (name, value, note = '') => `<div class="tile"><span>${name}</span><b>${value}</b><small>${note}</small></div>`;
const card = (title, note, body, wide) => `<section${wide ? ' class="wide"' : ''}><h2>${title}</h2>${note ? `<p>${note}</p>` : ''}${body}</section>`;
const none = '<p class="none">Nothing yet.</p>';
/* named rows with a bar and the figure beside it; k: length of the bar, 0 to 1 */
const bars = rows => rows.length ? `<dl class="bars">${rows.map(([n, k, t]) => `<div><dt>${n}</dt><dd><svg width="100%" height="12" aria-hidden="true"><rect class="track" width="100%" height="12" rx="4"/><rect class="mark" width="${(100 * Math.min(1, k || 0)).toFixed(1)}%" height="12" rx="4"/></svg><span>${t}</span></dd></div>`).join('')}</dl>` : none;
const share = (rows, name, total = rows.reduce((a, r) => a + r.n, 0)) => bars(rows.map(r => [name(r.k), r.n / total, `${pct(r.n, total)} <i>${num(r.n)}</i>`]));
const table = (head, rows) => rows.length ? `<div class="scroll"><table><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((x, i) => i ? `<td>${x}</td>` : `<th scope="row">${x}</th>`).join('')}</tr>`).join('')}</tbody></table></div>` : none;

/* matches over time: a column per day, or per week when there are many */
function overTime(list, days) {
  if (!list.length) return none; const now = Math.floor(Date.now() / 864e5), start = days ? now - days + 1 : Math.min(now - 6, list[0].d), week = now - start > 100, step = week ? 7 : 1, count = Math.ceil((now - start + 1) / step), v = Array(count).fill(0);
  for (const r of list) v[Math.max(0, Math.min(count - 1, Math.floor((r.d - start) / step)))] += r.n;
  const max = Math.max(...v), nice = [1, 2, 4, 5, 10, 20, 40, 50].map(x => x * 10 ** Math.max(0, Math.floor(Math.log10(max)) - 1)).find(x => x >= max) || max, W = 720, H = 170, L = 40, w = (W - L) / count, bw = Math.min(24, Math.max(2, w - 2)), y = n => H - n / nice * (H - 14);
  const day = i => new Date((start + i * step) * 864e5).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }), name = i => (week ? 'Week from ' : '') + day(i), ticks = [...new Set([0, Math.floor((count - 1) / 2), count - 1])];
  return `<svg viewBox="0 0 ${W} ${H + 24}" class="time" role="img" aria-label="Matches per ${week ? 'week' : 'day'}">${[...new Set([0, nice / 2, nice])].filter(Number.isInteger).map(n => `<line x1="${L}" x2="${W}" y1="${y(n)}" y2="${y(n)}"/><text x="${L - 8}" y="${y(n) + 4}" text-anchor="end">${num(n)}</text>`).join('')}
    ${v.map((n, i) => { const x = L + i * w + (w - bw) / 2, t = y(n), c = Math.min(4, bw / 2, H - t); return `${n ? `<path class="mark" d="M${x} ${H}V${t + c}q0 ${-c} ${c} ${-c}h${bw - 2 * c}q${c} 0 ${c} ${c}V${H}z"/>` : ''}<rect class="hit" x="${L + i * w}" y="0" width="${w}" height="${H}" tabindex="0" data-tip="${name(i)}: ${num(n)} ${n === 1 ? 'match' : 'matches'}"/>`; }).join('')}
    ${ticks.map(i => `<text x="${L + (i + .5) * w}" y="${H + 18}" text-anchor="${i === 0 ? 'start' : i === count - 1 ? 'end' : 'middle'}">${day(i)}</text>`).join('')}</svg><details><summary>Show as a table</summary>${table([week ? 'Week from' : 'Day (UTC)', 'Matches'], v.map((n, i) => [day(i), num(n)]).filter(r => r[1] !== '0'))}</details>`;
}

function show(r, days, mode) {
  if (!r.total) return top(days, mode) + '<p class="none">No matches in this selection yet. They appear here within ten minutes of being played.</p>';
  const by = (list, k) => list.find(x => x.k === k), sum = (list, f) => list.reduce((a, x) => a + (x[f] || 0), 0), fights = sum(r.ends, 'n'), done = sum(r.ends, 'finished'), online = by(r.modes, 'online')?.n || 0, throws = m => m.fire + m.water + m.air + m.earth;
  const won = by(r.moves, 'won'), lost = by(r.moves, 'lost'), every = r.moves.length ? Object.fromEntries(Object.keys(r.moves[0]).filter(k => k !== 'k').map(k => [k, sum(r.moves, k)])) : null, rate = (m, f) => m && m.secs ? (60 * f(m) / m.secs).toFixed(1) : '–', line = (n, f) => [n, rate(every, f), rate(won, f), rate(lost, f)];
  const share3 = f => [every, won, lost].map(m => m ? pct(f(m), throws(m)) : '–'), train = r.training, trained = sum(train, 'n');
  return top(days, mode) + (r.total < 50 ? `<p class="few">Only ${num(r.total)} ${r.total === 1 ? 'match' : 'matches'} so far. Percentages can still swing a lot.</p>` : '') +
    `<div class="tiles">${tile('Matches', num(r.total), trained ? `${num(trained)} of them training` : '')}${tile('Played to the end', pct(done, fights), 'without training')}${tile('Typical length', time(r.length), 'finished matches, min:sec')}${tile('Online', pct(online, r.total), `${num(online)} ${online === 1 ? 'match' : 'matches'}`)}</div><div class="grid">` +
    card(`Matches over time`, '', overTime(r.days, days), true) +
    card('What people play', '', share(r.modes, k => MODE[k])) + card('How people control it', 'Every player counts once per match.', share(r.pads, k => PADS[k])) +
    card('Fighters', 'A fair fighter wins about half of the matches against people. Matches between two of the same fighter are left out.', table(['Fighter', 'Chosen', 'Wins v computer', 'Wins v people'], ['fire', 'water', 'air', 'earth'].map(k => { const c = by(r.clans, k) || {}; return [HERO[k], `${pct(c.picked, sum(r.clans, 'picked'))} <i>${num(c.picked || 0)}</i>`, `${pct(c.cpuWon, c.cpuN)} <i>of ${num(c.cpuN || 0)}</i>`, `${pct(c.won, c.n)} <i>of ${num(c.n || 0)}</i>`]; })), true) +
    card('How people fight', 'Per minute of play, in finished matches. If winners counter and feint more than losers, skill pays off. If they only throw more, spamming does.', every ? table(['Per minute', 'All', 'Winners', 'Losers'], [line('Throws', throws), ['Charged throws', ...share3(m => m.charged).map(x => x + ' <i>of throws</i>')], line('Counters', m => m.counter), line('Perfect counters', m => m.perfect), line('Blocks', m => m.block), line('Punishes landed', m => m.hit), line('Guards broken', m => m.crush), line('Feints', m => m.feint), line('Ultimates', m => m.ult), line('Throws without energy', m => m.empty), line('Lane changes', m => m.hop)]) : none, true) +
    card('Elements thrown', '', every ? bars(['fire', 'water', 'air', 'earth'].map(k => [k[0].toUpperCase() + k.slice(1), every[k] / throws(every), pct(every[k], throws(every))])) : none) +
    card('How matches end', 'Left: closed the page or switched away and did not finish. Lost: the online connection broke.', table(['Mode', 'Finished', 'Quit', 'Left', 'Lost'], r.ends.map(e => [MODE[e.k], pct(e.finished, e.n), pct(e.quit, e.n), pct(e.left, e.n), pct(e.lost, e.n)]))) +
    card('Computer levels', 'Player wins in finished duels.', table(['Level', 'Played', 'Player wins'], r.levels.map(l => [LEVEL[l.k], num(l.n), `${pct(l.won, l.done)} <i>of ${num(l.done)}</i>`]))) +
    card('Arcade ladder', 'Player wins at each of the four fights.', table(['Fight', 'Played', 'Player wins'], r.arcade.map(l => [l.k + 1, num(l.n), `${pct(l.won, l.done)} <i>of ${num(l.done)}</i>`]))) +
    card('Where training stops', `The lesson people were on when they left.${trained ? ` Lessons skipped: ${num(sum(train, 'skipped'))}.` : ''}`, share(train, k => LESSON[k])) +
    card('Online connection', 'Trip: to the friend and back. Waiting: share of the fight spent waiting for the friend.', table(['Route', 'Matches', 'Trip', 'Waiting', 'Broke off'], r.online.map(o => [VIA[o.k], num(o.n), o.trip === null ? '–' : num(o.trip) + ' ms', o.wait === null ? '–' : (o.wait / 10).toFixed(1) + '%', pct(o.lost, o.n)]))) + '</div>';
}

const CSS = `:root{color-scheme:light;--page:#f6f6f6;--card:#fff;--text:#191919;--soft:#666;--line:#e4e4e4;--mark:#257de0;--track:#efefef}
@media(prefers-color-scheme:dark){:root{color-scheme:dark;--page:#101010;--card:#191919;--text:#efefef;--soft:#9c9c9c;--line:#333;--mark:#338ced;--track:#2b2b2b}}
*{box-sizing:border-box;min-width:0}body{margin:0;background:var(--page);color:var(--text);font:16px/1.45 system-ui,sans-serif}main{max-width:1040px;margin:0 auto;padding:24px 16px 48px}
h1{font-size:26px;margin:0}h2{font-size:17px;margin:0 0 4px}p{margin:0 0 12px;color:var(--soft)}a{color:var(--mark)}i{font-style:normal;color:var(--soft);font-size:14px}
header,header form{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between}button,input{font:inherit;color:inherit;background:var(--card);border:1px solid var(--line);border-radius:6px;padding:8px 14px;min-height:44px}button{cursor:pointer}
.login{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:20px 0}
nav{display:flex;flex-wrap:wrap;gap:10px 24px;margin:18px 0}nav div{display:flex;flex-wrap:wrap;gap:4px}nav a{color:var(--text);text-decoration:none;padding:9px 12px;border-radius:6px}nav a[aria-current]{background:var(--text);color:var(--page)}
:focus-visible{outline:2px solid var(--mark);outline-offset:2px}
.tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:12px}.tile,section{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:16px}.tile span,.tile small{display:block;color:var(--soft);font-size:14px}.tile b{font-size:32px;line-height:1.2;font-weight:600}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.wide{grid-column:1/-1}
.bars{margin:0;display:grid;gap:10px}.bars>div{display:grid;grid-template-columns:minmax(90px,40%) 1fr;gap:12px;align-items:center}dd{margin:0;display:grid;grid-template-columns:1fr 92px;gap:10px;align-items:center;font-variant-numeric:tabular-nums}svg{display:block}.track{fill:var(--track)}.mark{fill:var(--mark)}
.time{width:100%;height:auto;overflow:visible}.time line{stroke:var(--line)}.time text{fill:var(--soft);font-size:13px}.hit{fill:transparent}.hit:hover,.hit:focus{fill:var(--text);fill-opacity:.06;outline:none}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th,td{text-align:right;padding:7px 0 7px 14px;border-bottom:1px solid var(--line);white-space:nowrap}th:first-child{text-align:left;padding-left:0;font-weight:500}thead th{color:var(--soft);font-weight:500;font-size:14px}tbody tr:last-child>*{border-bottom:0}
details{margin-top:10px}summary{cursor:pointer;color:var(--soft)}#tip{position:fixed;pointer-events:none;background:var(--text);color:var(--page);padding:5px 10px;border-radius:6px;font-size:14px;transform:translate(-50%,-130%);white-space:nowrap}
@media(max-width:720px){.tiles{grid-template-columns:1fr 1fr}.grid{grid-template-columns:1fr}.time text{font-size:22px}th,td{padding-left:8px;font-size:13px}td i{display:block;font-size:11px}thead th{white-space:normal;vertical-align:bottom}th[scope=row]{white-space:normal}}`;
const JS = `const t=document.createElement('div');t.id='tip';t.hidden=true;document.body.append(t);const put=(e,x,y)=>{t.textContent=e.dataset.tip;t.hidden=false;const w=t.offsetWidth/2+8;t.style.left=Math.max(w,Math.min(innerWidth-w,x))+'px';t.style.top=Math.max(48,y)+'px'};
for(const e of document.querySelectorAll('[data-tip]')){e.addEventListener('pointermove',v=>put(e,v.clientX,v.clientY));e.addEventListener('pointerleave',()=>t.hidden=true);e.addEventListener('focus',()=>{const r=e.getBoundingClientRect();put(e,r.x+r.width/2,r.y+30)});e.addEventListener('blur',()=>t.hidden=true)}`;
