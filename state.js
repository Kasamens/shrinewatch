/* What every other file shares: the canvas and its size, the player's choices, and the state of the running match.
   Anything that two or more files read or change during a match belongs here. */
const $ = i => document.getElementById(i), cv = $('cv'), c = cv.getContext('2d');
let W = 1280, H = 720, LY = [286, 460, 634], turned = false; // the view: 16:9 on a computer, the shape of the screen on a phone
let edge = 0; // room kept free at both sides for the joystick and the buttons
const X = x => edge + x * (W - 2 * edge) / 1000;
const lerp = (a, b, k) => a + (b - a) * k;
const AK = Object.keys(ARENAS), LEVELS = ['Gentle', 'Steady', 'Sharp', 'Fierce'], NAME = e => THROW[e].name;
/* two players on one device: shelved on 26 Dec 2026. true brings the button, the controls table and the saved choice back */
const TWO_PLAYERS = false;
let pick = { mode: 'arcade', a: 'fire', b: 'water', level: 0, arena: 0, pads: 0, guide: 0, buzz: 1 };
try { Object.assign(pick, JSON.parse(localStorage.esPick2 || '{}')); } catch { }
const unshelve = () => { if (pick.mode === 'two' && !TWO_PLAYERS) pick.mode = 'cpu'; }; // a saved choice of a shelved mode becomes the duel
unshelve();
/* someone who has never played on this device; gets the first fight on the title screen */
let newcomer = true; try { newcomer = (localStorage.esMet ||= localStorage.esPick2 ? '1' : '0') === '0'; } catch { }
const met = () => { newcomer = false; try { localStorage.esMet = '1'; } catch { } };
/* how many ultimates this player has launched on this device; after two the hint for it stays away (see hint in hud.js) */
let ulted = 0; try { ulted = +localStorage.esUlts || 0; } catch { }
const launched = () => { ulted++; try { localStorage.esUlts = ulted; } catch { } };
/* how many throws this player has made on this device, up to FINGER.known; then the pointing finger stays away in Arcade (see training.js) */
let tossed = 0; try { tossed = +localStorage.esThrows || 0; } catch { }
const threwOne = () => { if (tossed >= FINGER.known) return; tossed++; try { localStorage.esThrows = tossed; } catch { } };
const save = () => { try { localStorage.esPick2 = JSON.stringify(pick); } catch { } };

let net = null; // the online match, when there is one (see online-match.js)
let room = null, watching = null; // the room I am in, and the fight I watch there (see room.js)
let state = 'title', arena = 'dusk', ladder = null, T = null; // T: training, when it is on
let g, brains, wins = [0, 0], round = 1, phase = 'intro', phaseT = 0, view, tick = 0, freeze = 0, shake = 0, cut = null, drop = [0, 0, 0], shiftFlash = 0;
let slow = 0, late = 0; // slow motion: screen frames left at a third of the speed, and how far we are between two steps of the rules
const touch = matchMedia('(pointer:coarse)').matches || /[?&]touch/.test(location.search);
const padsOn = () => touch && pick.pads !== 2 && pick.mode !== 'two' && !watching && !demo(); // on phones, pads: 0 joystick + swipe, 1 joystick + tap, 2 one-handed swipes
const demo = () => state === 'title' || state === 'select' || state === 'hero' || state === 'how' || state === 'settings' || state === 'online' || state === 'room' || state === 'roomSet' || state === 'privacy' || state === 'install';
const isHuman = i => !demo() && !watching && (i === 0 || pick.mode === 'two');
