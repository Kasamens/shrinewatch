/* What every other file shares: the canvas and its size, the player's choices, and the state of the running match.
   Anything that two or more files read or change during a match belongs here. */
const $ = i => document.getElementById(i), cv = $('cv'), c = cv.getContext('2d');
let W = 1280, H = 720, LY = [286, 460, 634], turned = false; // the view: 16:9 on a computer, the shape of the screen on a phone
let edge = 0; // room kept free at both sides for the joystick and the buttons
const X = x => edge + x * (W - 2 * edge) / 1000;
const lerp = (a, b, k) => a + (b - a) * k;
const AK = Object.keys(ARENAS), LEVELS = ['Gentle', 'Steady', 'Sharp', 'Fierce'], NAME = e => THROW[e].name;
let pick = { mode: 'arcade', a: 'fire', b: 'water', level: 0, arena: 0, pads: 0 };
try { Object.assign(pick, JSON.parse(localStorage.esPick2 || '{}')); } catch { }
const save = () => { try { localStorage.esPick2 = JSON.stringify(pick); } catch { } };

let net = null; // the online match, when there is one (see online-match.js)
let state = 'title', arena = 'dusk', ladder = null, T = null; // T: training, when it is on
let g, brains, wins = [0, 0], round = 1, phase = 'intro', phaseT = 0, view, tick = 0, freeze = 0, shake = 0, cut = null, drop = [0, 0, 0], shiftFlash = 0;
const touch = matchMedia('(pointer:coarse)').matches || /[?&]touch/.test(location.search);
const padsOn = () => touch && pick.pads !== 2 && pick.mode !== 'two' && !demo(); // on phones, pads: 0 joystick + swipe, 1 joystick + tap, 2 one-handed swipes
const demo = () => state === 'title' || state === 'select' || state === 'how' || state === 'settings' || state === 'online' || state === 'privacy';
const isHuman = i => !demo() && (i === 0 || pick.mode === 'two');
