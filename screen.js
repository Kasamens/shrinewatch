/* Fits the game to the screen, and show(name) switches between the title, the menus and the fight. */
/* Phones always play sideways. If the app keeps the page upright, the page turns itself and the player turns the phone. */
const local = (x, y) => turned ? [y, innerWidth - x] : [x, y];
function shape() { const st = $('stage'); turned = touch && innerHeight > innerWidth; document.documentElement.classList.toggle('turned', turned);
  const w = st.clientWidth, h = st.clientHeight; if (!touch || !w || !h) return [w, h]; const a = w / h;
  const on = padsOn(); edge = on ? 250 : 0; W = Math.max(on ? 1500 : 1280, Math.round(720 * a)); H = Math.round(W / a); const gap = 174 + Math.min(60, (H - 720) * .2); LY = [0, 1, 2].map(l => Math.round(H - 86 - gap * (2 - l) - (H - 720) * .2)); return [w, h]; }
function size() { const [sw, sh] = shape(); if (!sw || !sh) return; if (guideOn()) return guideSize();
  const w = touch ? sw : demo() ? Math.max(sw, sh * W / H) : Math.max(200, Math.min(sw, sh * W / H));
  cv.style.width = w + 'px'; cv.style.height = w * H / W + 'px'; const px = Math.round(Math.min(1920, Math.max(640, w * Math.min(2.5, devicePixelRatio || 1)))), py = Math.round(px * H / W);
  if (cv.width !== px || cv.height !== py) { cv.width = px; cv.height = py; } if (bgFor !== W + 'x' + H || bg && bg.width !== Math.min(1800, px)) paintArena(); render(); }
addEventListener('resize', size);
function show(s) { const before = state; state = s; const f = s === 'fight' || s === 'pause' || s === 'over'; document.body.className = (f ? 'fight' : 'menu') + (touch ? ' touch' : '') + (T && !T.duo && f ? ' training' : '') + (T?.first && f ? ' first' : '');
  for (const k of ['title', 'select', 'hero', 'how', 'settings', 'online', 'room', 'roomSet', 'nick', 'privacy', 'install', 'feedback']) $(k).hidden = s !== k; $('msg').hidden = !(s === 'pause' || s === 'over'); $('tip').innerHTML = s === 'over' ? advice : ''; $('tools').hidden = s !== 'fight'; $('pause').textContent = watching ? 'Back' : 'Pause'; $('quit').textContent = T?.duo ? 'Leave training' : room ? 'Give up' : 'Main menu'; $('firstBtn').hidden = !newcomer; $('title').classList.toggle('new', newcomer); menuRows(); $('coach').hidden = !(T && !T.duo && s === 'fight');
  const b = { title: newcomer ? '#firstBtn' : '[data-mode]', select: '#go', how: '#guideNext', privacy: '#privacyBack', settings: '#setBack', install: '#appBack', online: '#onChoose .send button', room: '#roomMain', roomSet: '#roomSetBack', pause: '#again', over: '#again' }[s]; if (b) document.querySelector(b).focus({ preventScroll: true }); else document.activeElement?.blur(); requestAnimationFrame(size); guideShown(before); if (s === 'title') freshStart(); }
