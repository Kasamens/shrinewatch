/* Finger strokes. Up or down = move, the four diagonals = the four elements, a full circle (or a double tap, in input.js) = ultimate.
   A stroke is read as soon as it is clear, so throws stay quick. With a full bar it waits until it can tell a circle from a swipe. */
const STROKE = { min: 26, sure: 50, straight: 110, rest: 90, circle: 300, circleLength: 110 };
/* A short swipe counts at once when its direction is clear. Near the line between two directions, or when it is
   almost flat, it waits for a few more pixels, because a thumb rarely starts out straight. */
function strokeDir(dx, dy, end, four) { const a = Math.atan2(Math.abs(dy), Math.abs(dx)) * 57.3, d = Math.hypot(dx, dy);
  if (four) return d < STROKE.min || !end && d < STROKE.sure && Math.abs(a - 45) < 15 ? null : a < 45 ? dx > 0 ? 'fire' : 'water' : dy < 0 ? 'air' : 'earth'; // beside the joystick: straight swipes, same directions as the arrow keys
  if (d < STROKE.min || a < 5 || !end && d < STROKE.sure && (a < 22 || a > 56 && a < 81)) return null;
  if (a > 68) return dy < 0 ? 'up' : 'down'; return dy < 0 ? (dx > 0 ? 'fire' : 'air') : dx > 0 ? 'earth' : 'water'; }
const newStroke = (x, y, t) => ({ x, y, t0: t, px: x, py: y, cx: x, cy: y, len: 0, turn: 0, head: null, k: null, last: t });
/* add a finger position; returns the move it completes, or null */
function strokeMove(s, x, y, t, ready) {
  s.cx = x; s.cy = y; if (s.k) return null;
  const dx = x - s.px, dy = y - s.py, d = Math.hypot(dx, dy);
  if (d >= 7) { const h = Math.atan2(dy, dx); if (s.head !== null) { let a = h - s.head; a = Math.atan2(Math.sin(a), Math.cos(a)); s.turn += a * 57.3; } s.head = h; s.len += d; s.px = x; s.py = y; s.last = t; }
  if (ready && Math.abs(s.turn) >= STROKE.circle && s.len >= STROKE.circleLength) return s.k = 'ult';
  return strokeRead(s, t, ready); }
/* is it clearly a swipe by now? also asked every frame, for a finger that swipes and then holds still to charge */
function strokeRead(s, t, ready) { if (s.k) return null; const k = strokeDir(s.cx - s.x, s.cy - s.y, false, s.four); if (!k) return null;
  if (ready && !(Math.abs(s.turn) < 20 && s.len >= STROKE.straight) && !(Math.abs(s.turn) < 200 && t - s.last > STROKE.rest)) return null; // long and straight, or come to rest
  return s.k = k; }
/* finger lifted: a curved stroke that never became a circle still counts as a swipe */
const strokeEnd = s => s.k ? null : Math.abs(s.turn) > 200 ? null : strokeDir(s.cx - s.x, s.cy - s.y, true, s.four);

/* Joystick: it always stays in the same place (stickSpot in hud.js); the knob follows the thumb up and down only. Above its middle is up, below is down, wherever the left thumb lands. On the right the elements lie like the arrow keys, to swipe or to tap.
   Distances for the stick are in screen pixels. */
const STICK = { push: 20, back: 10, reach: 44, again: 420 };
const newStick = (home, x, y) => ({ y: home, cx: x, cy: y, dir: null, at: 0 }); // home: the height of its middle. Set at = Infinity to stop the repeat, so that a throw is not cut short by a second hop
/* returns 'up' or 'down' when the thumb pushes that way, and again while it stays pushed */
function stickMove(s, x, y, t) { s.cx = x; s.cy = y; const d = y - s.y;
  const k = d < -STICK.push ? 'up' : d > STICK.push ? 'down' : null;
  if (!k) { if (Math.abs(d) < STICK.back) s.dir = null; return null; }
  if (s.dir === k && t - s.at < STICK.again) return null; s.dir = k; s.at = t; return k; }
/* which button is at (dx, dy) from the middle of the four? r is the distance from the middle to a button */
function padAt(dx, dy, r) { const d = Math.hypot(dx, dy); if (d < r * .3 || d > r * 1.75) return null; return Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 'fire' : 'water' : dy < 0 ? 'air' : 'earth'; }
if (typeof module !== 'undefined') module.exports = { STROKE, newStroke, strokeMove, strokeRead, strokeEnd, STICK, newStick, stickMove, padAt };
