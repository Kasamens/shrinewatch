/* The game as an app: the Install button with its steps, the copy for playing offline (offline.js) and a fresh start after an update. Website only. */
const asApp = navigator.standalone === true || matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches;
const DEVICES = [
  ['iPhone, iPad', ['In Safari, tap <b>Share</b>, the square with an arrow. If you can\'t see it, tap the <b>three dots</b> first.', 'Scroll down and tap <b>Add to Home Screen</b>.', 'Leave <b>Open as Web App</b> on if you see it, and tap <b>Add</b>.']],
  ['Android', ['In Chrome, tap the <b>three dots</b> at the top right.', 'Tap <b>Install app</b> or <b>Add to Home screen</b>.', 'Tap <b>Install</b> to confirm.']],
  ['Computer', ['<b>Chrome or Edge:</b> click the <b>install icon</b> at the right end of the address bar.', '<b>Safari on a Mac:</b> open the <b>File</b> menu and choose <b>Add to Dock</b>.', '<b>Another browser:</b> open this page in one of these.']]];
const myDevice = /iPhone|iPad|iPod/.test(navigator.userAgent) || /Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 ? 0 : /Android/.test(navigator.userAgent) ? 1 : 2; // an iPad calls itself a Mac
function installSteps(n) { $('devices').innerHTML = DEVICES.map(([name], i) => `<button data-device="${i}" aria-pressed="${i === n}">${name}</button>`).join(''); const tag = n === 2 ? 'ul' : 'ol'; $('steps').innerHTML = `<${tag}>${DEVICES[n][1].map(s => `<li><span>${s}</span></li>`).join('')}</${tag}>`; }
$('devices').onclick = e => { const n = e.target.dataset.device; if (n) { play('ui'); installSteps(+n); document.querySelector(`[data-device="${n}"]`).focus({ preventScroll: true }); } };
/* Chrome and Edge can ask by themselves, once per offer. Everywhere else, and after a no, the button opens the steps */
let offer = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; });
addEventListener('appinstalled', () => { offer = null; $('appBtn').hidden = true; if (state === 'install') show('title'); });
$('appBtn').hidden = !online || asApp;
$('appBtn').onclick = () => { if (offer) { const o = offer; offer = null; return o.prompt(); } installSteps(myDevice); show('install'); };
$('appBack').onclick = () => show('title');

/* An app that was only put aside keeps running for days, and has no reload button. When it comes back it looks for a new release, and starts it from the title screen */
const buildOf = html => (html.match(/\?v=\w{8}/g) || []).join(), myBuild = buildOf([...document.querySelectorAll('script[src],link[href]')].map(x => x.getAttribute('src') || x.getAttribute('href')).join(' '));
let hiddenAt = 0, newer = '';
async function lookForUpdate() { try { const r = await fetch('./', { cache: 'no-cache' }), found = r.ok ? buildOf(await r.text()) : ''; if (found && found !== myBuild) { newer = found; freshStart(); } } catch { } }
function freshStart() { if (!newer || state !== 'title' || !$('feedback').hidden || net) return; try { if (sessionStorage.esFresh === newer) return; sessionStorage.esFresh = newer; } catch { return; } location.reload(); } // once per release, so it can never go round in circles
if (online && myBuild) document.addEventListener('visibilitychange', () => { if (document.hidden) hiddenAt = Date.now(); else if (Date.now() - hiddenAt > 60000) lookForUpdate(); });
if (online && myBuild) addEventListener('load', () => navigator.serviceWorker?.register('sw.js', { updateViaCache: 'none' }).catch(() => { }));
