/* The game without internet. website.sh writes this file as sw.js, with the fingerprint of every file in FILES; it is not part of the Claude version.
   The browser runs it next to the page. The rule is: the network first, the saved copy only when the network does not answer.
   So a new release reaches everyone the next time they open the game, and two friends online have the same version. */
const FILES = {"index.html": "2aa24b64", "manifest.webmanifest": "87b9e19d", "icon-192.png": "d58cfffd", "icon-512.png": "3768b63e", "fonts/fonts.css": "0b26fb7a", "style.css": "5f4f3f53", "data.js": "ea9aeefc", "sim.js": "39080386", "sprites.js": "75d88787", "art.js": "3e483a38", "fx.js": "1999df9d", "supers.js": "4b2963b5", "clan-supers.js": "280cde02", "touch.js": "5a054b8e", "training.js": "e75382d0", "rollback.js": "b13a51ae", "online.js": "86cdaf4a", "state.js": "dedc5482", "stats.js": "7a586a8f", "tips.js": "c642e70d", "input.js": "a199f494", "match.js": "44b7f248", "reactions.js": "cb2783f0", "draw.js": "56e698d5", "opening.js": "421f2ed2", "hud.js": "581c1fa7", "screen.js": "867fe388", "menus.js": "ab47d50e", "guide.js": "a126b926", "online-match.js": "1e62525e", "room-hub.js": "7cbf9e6a", "room.js": "cf0a5895", "feedback.js": "b418d59f", "install.js": "b008c249", "main.js": "acf02737", "assets/air.png": "6b3d6e27", "assets/charged.mp3": "1e5cef1f", "assets/clash.mp3": "20b37d30", "assets/crystals.png": "c1f94e97", "assets/earth.png": "4cb391ad", "assets/fall.mp3": "d0f23b29", "assets/finger.png": "f9e21d72", "assets/fire.png": "582591a3", "assets/heal.mp3": "3d50fd1f", "assets/hit.mp3": "1c964696", "assets/hop.mp3": "f6303e7f", "assets/magic.png": "d221e741", "assets/meteor.png": "5c339a5d", "assets/music.mp3": "e8760414", "assets/own.png": "a2f4c1aa", "assets/quake.mp3": "b658032a", "assets/reflect.mp3": "fd3405ca", "assets/shift.mp3": "81624d83", "assets/shoot_air.mp3": "e43cabed", "assets/shoot_earth.mp3": "bd4b0d78", "assets/shoot_fire.mp3": "2c31b91f", "assets/shoot_water.mp3": "965ee35f", "assets/shrine.mp3": "5a2552d5", "assets/stone.png": "50a69cf4", "assets/super.png": "20470952", "assets/temple1.png": "1b884bdf", "assets/temple2.png": "bf385ba9", "assets/temple3.png": "e51808e1", "assets/temple4.png": "ea73d86d", "assets/ui.mp3": "709ec34b", "assets/ult.mp3": "d91b82e4", "assets/water.png": "62c27183", "assets/win.mp3": "d9c49778", "fonts/barlow-600.woff2": "0a7db401", "fonts/barlow-700.woff2": "05ba48a1", "fonts/pixelify-500.woff2": "8573b131", "fonts/pixelify-600.woff2": "875a6b09", "fonts/pixelify-700.woff2": "34b68fb9"}, VERSION = '4ae640c8', NAME = 'shrinewatch-';
const PATIENCE = 4000; // milliseconds a slow network gets before the saved copy steps in
const home = new URL('./', self.location).href, key = path => home + path + '?v=' + FILES[path]; // saved under its fingerprint, so an old file is never taken for a new one
const saved = path => caches.open(NAME + VERSION).then(c => c.match(key(path)));

/* saves the whole game. A file that is not the one this release was made with (the website is just being updated) stops it, and the browser tries again on a later visit */
async function keep(cache, path) {
  const old = await caches.match(key(path)); if (old) return cache.put(key(path), old); // unchanged since the last release: no download
  const r = await fetch(home + path, { cache: 'no-cache' }); if (!r.ok) throw new Error(path);
  const sum = [...new Uint8Array(await crypto.subtle.digest('SHA-1', await r.clone().arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('');
  if (!sum.startsWith(FILES[path])) throw new Error('not this release: ' + path);
  await cache.put(key(path), r); }
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(NAME + VERSION).then(c => Promise.all(Object.keys(FILES).map(p => keep(c, p))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(all => Promise.all(all.filter(n => n.startsWith(NAME) && n !== NAME + VERSION).map(n => caches.delete(n)))).then(() => self.clients.claim())));

let gaveUp = 0; // when the page itself last came from the saved copy: its art and sounds then do too, without waiting again
async function networkFirst(ask, path, patience) {
  const page = path === 'index.html'; if (!page && Date.now() - gaveUp < 30000) { const r = await saved(path); if (r) return r; }
  const net = ask().then(r => { if (!r.ok) throw new Error(r.status); return r; });
  const slow = patience ? new Promise((_, no) => setTimeout(no, patience)) : new Promise(() => { });
  try { const r = await Promise.race([net, slow]); if (page) gaveUp = 0; return r; } catch { const r = await saved(path); if (page && r) gaveUp = Date.now(); return r || net.catch(ask); } }
self.addEventListener('fetch', e => { const url = new URL(e.request.url); if (e.request.method !== 'GET' || !url.href.startsWith(home)) return; // the connection to a friend, stats and feedback pass untouched
  const path = url.href.slice(home.length).split(/[?#]/)[0] || 'index.html', v = url.searchParams.get('v'); if (!Object.hasOwn(FILES, path)) return;
  if (path === 'index.html') return e.respondWith(networkFirst(() => fetch(url.href, { cache: 'no-cache' }), path, ['play', 'room'].some(k => url.searchParams.has(k)) ? 0 : PATIENCE)); // an invitation waits for the newest version
  if (v && v !== FILES[path]) return; // a page newer than this saved copy
  e.respondWith(v ? saved(path).then(r => r || fetch(e.request)) : networkFirst(() => fetch(e.request), path, PATIENCE)); });
