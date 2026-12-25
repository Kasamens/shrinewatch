/* Impacts, debris, floating words, and sound. */
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
let fx = [];
const rand = (a, b) => a + Math.random() * (b - a), poly = p => { const q = new Path2D(); for (let i = 0; i < p.length; i += 2) q.lineTo(p[i], p[i + 1]); q.closePath(); return q; };
const add = o => { if (fx.length < 260) { o.m = o.l; fx.push(o); } };
/* one-shot animation from the magic sheet, frames a to b */
const anim = (name, x, y, scale = 2.5, a = 0, b = SPR.magic[name].length - 1, rate = 3, flip = false) => add({ t: 'a', name, x, y, scale, a, rate, flip, l: (b - a + 1) * rate });
const impact = (el, x, y, scale, flip) => anim(BOLT[el], x, y, scale, 5, 9, 3, flip);
const spark = (x, y, col, n = 6, v = 6) => { for (let i = 0; i < n; i++) { const a = rand(0, 6.3); add({ t: 'd', x, y, vx: Math.cos(a) * rand(1, v), vy: Math.sin(a) * rand(1, v), g: .15, s: rand(1, 2.9) * 3 | 0, col, l: rand(12, 26) | 0 }); } };
const chunk = (x, y, el, v = 8) => add({ t: 's', x, y, el, vx: rand(-v, v), vy: rand(-v, 0) - 2, g: .45, r: rand(0, 6), vr: rand(-.2, .2), q: rand(0, 8) | 0, s: rand(14, 30), l: 44 });
const floatText = (x, y, text, col, size = 26) => add({ t: 't', x, y, text, col, size, vy: -1, l: 46 });
function stepFx() { for (const p of fx) { p.x += p.vx || 0; p.vy = (p.vy || 0) + (p.g || 0); p.y += p.vy; p.r += p.vr || 0; p.l--; } fx = fx.filter(p => p.l > 0); }
function drawFx(c) { for (const p of fx) { const k = p.l / p.m; c.globalAlpha = Math.min(1, k * 3);
  if (p.t === 'a') { c.globalAlpha = 1; frame(c, p.sheet || 'magic', p.name, p.a + (p.m - p.l) / p.rate, p.x, p.y, p.scale, p.flip); }
  if (p.t === 'd') { c.fillStyle = p.col; c.fillRect(p.x - p.s / 2 | 0, p.y - p.s / 2 | 0, p.s, p.s); }
  if (p.t === 's') { c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.imageSmoothingEnabled = false; // broken pieces are cut from the crystal or stone picture
    if (p.el) c.drawImage(IMG.crystals, 24 + p.q % 2 * 8, ELEMENTS.indexOf(p.el) * 64 + 16 + p.q * 3, 10, 10, -p.s / 2, -p.s / 2, p.s, p.s); else c.drawImage(IMG.stone, 30 + p.q * 26, 8, 14, 12, -p.s / 2, -p.s / 2, p.s, p.s); c.restore(); }
  if (p.t === 't') { c.globalAlpha = Math.min(1, k * 2.5); label(c, p.text, p.x, p.y, p.size, p.col, 'center'); }
  c.globalAlpha = 1; } }
function label(c, s, x, y, size, col, align = 'left') { s = String(s).replace(/f(?=[fijl])/g, 'f\u200c'); /* this font's joined fi looks like an A */ c.font = `600 ${size}px "Pixelify Sans",monospace`; c.textAlign = align; c.textBaseline = 'alphabetic'; c.lineJoin = 'miter'; c.miterLimit = 2; c.strokeStyle = INK; c.lineWidth = Math.max(5, size * .2); c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y); }

const SND = 'hop shoot_fire shoot_water shoot_air shoot_earth clash hit shrine reflect charged heal fall quake ult shift ui win music'.split(' ');
const audio = { ctx: null, buf: {}, muted: false, music: null, last: {} };
try { audio.muted = localStorage.esMute === '1'; } catch { }
function wakeAudio() { if (audio.ctx) { if (audio.ctx.state === 'suspended') audio.ctx.resume(); return; }
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
  audio.ctx = new A(); audio.out = audio.ctx.createGain(); audio.out.gain.value = audio.muted ? 0 : 1; audio.out.connect(audio.ctx.destination);
  for (const n of SND) fetch('assets/' + n + '.mp3').then(r => r.arrayBuffer()).then(b => audio.ctx.decodeAudioData(b)).then(b => { audio.buf[n] = b; if (n === 'music') { const s = audio.ctx.createBufferSource(), v = audio.ctx.createGain(); s.buffer = b; s.loop = true; v.gain.value = .11; s.connect(v).connect(audio.out); s.start(); } }).catch(() => { }); }
function play(n, vol = .6, rate = 1) { const b = audio.buf[n]; if (!b || audio.muted) return; const now = audio.ctx.currentTime; if (now - (audio.last[n] || 0) < .04) return; audio.last[n] = now; const s = audio.ctx.createBufferSource(), v = audio.ctx.createGain(); s.buffer = b; s.playbackRate.value = rate * rand(.95, 1.05); v.gain.value = vol; s.connect(v).connect(audio.out); s.start(); }
function setMute(m) { audio.muted = m; if (audio.out) audio.out.gain.value = m ? 0 : 1; try { localStorage.esMute = m ? '1' : '0'; } catch { } }
