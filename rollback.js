/* Rollback: keeps an online fight the same on both devices, without waiting for every press of the friend.

   Each device plays the whole fight itself. Only button presses travel between them. Two copies of the fight run here:

     safe  has only used presses that both players know. It is always right, but a little behind.
     now   is what the player sees. It runs ahead of safe and guesses what the friend is doing.

   When a real press turns out different from the guess, `now` starts again from `safe` and catches up before the
   next picture is drawn. That is the rollback.

   To read this file, start with playFrame() and catchUpWithFriend(). They are the heart of it. */

const MAX_GUESSED_FRAMES = 20;   // a third of a second. After that the game waits for the friend
const FINGERPRINT_EVERY = 120;   // frames between two checks that both games are still the same
const MAX_INPUTS_PER_MESSAGE = 240;
const SAME_EVENT_WITHIN = 12;    // a replay may move an effect by this many frames, and it still counts as the same one
const PRESS_LASTS = 9;           // frames a short press of up, down or ultimate stays active


/* ---------- one frame of input as one number ----------
   thrown element (0 to 4) + 5 x held element (0 to 4) + 25 for up + 50 for down + 100 for the ultimate.
   For elements 0 means none, 1 the first of ELEMENTS, and so on. */

function packInput(input) {
  return (ELEMENTS.indexOf(input.throw) + 1)
    + 5 * (ELEMENTS.indexOf(input.hold) + 1)
    + (input.up ? 25 : 0)
    + (input.down ? 50 : 0)
    + (input.ult ? 100 : 0);
}

const heldPart = number => Math.floor(number / 5) % 5;

function readInput(number) {
  const valid = Number.isInteger(number) && number > 0 && number < 200;
  if (!valid) number = 0;
  const up = Math.floor(number / 25) % 2;
  const down = Math.floor(number / 50) % 2;
  return {
    throw: ELEMENTS[number % 5 - 1] || null,
    hold: ELEMENTS[heldPart(number) - 1] || null,
    up,
    down: down && !up ? 1 : 0,
    ult: number >= 100 ? 1 : 0,
  };
}

/* The guess: the friend keeps holding what they hold and presses nothing new. */
const guessNext = lastInput => 5 * heldPart(lastInput);


/* ---------- short presses ----------
   A short press counts for a few frames, exactly as when playing alone, but worked out the same way on both devices. */

const newPress = () => ({ up: 0, down: 0, ult: 0 }); // frames each press still lasts

function lastPress(framesLeft, input) {
  if (input.up) { framesLeft.up = PRESS_LASTS; framesLeft.down = 0; }
  if (input.down) { framesLeft.down = PRESS_LASTS; framesLeft.up = 0; }
  if (input.ult) framesLeft.ult = PRESS_LASTS;

  const active = { throw: input.throw, hold: input.hold };
  for (const key of ['up', 'down', 'ult']) {
    active[key] = framesLeft[key] > 0;
    if (framesLeft[key] > 0) framesLeft[key]--;
  }
  return active;
}

/* A press that has done its job must not do it a second time. */
function usedPress(presses, events) {
  for (const event of events) {
    if (event.k === 'hop') presses[event.i].up = presses[event.i].down = 0;
    if (event.k === 'mix') presses[event.i].ult = 0;
  }
}


/* ---------- copies of the fight ----------
   A copy must share nothing with the original. A new list or object inside the fight needs a line here. */

const copyGame = game => ({
  ...game,
  dead: [...game.dead],
  ev: [],
  shots: game.shots.map(shot => ({ ...shot })),
  p: game.p.map(player => ({ ...player, mix: player.mix && { ...player.mix } })),
  s: game.s.map(row => row.map(shrine => ({ ...shrine }))),
});

/* `safe` and `now` each hold a fight (g) and the short presses still active in it (press). */
const copyFight = fight => ({
  g: copyGame(fight.g),
  press: fight.press.map(framesLeft => ({ ...framesLeft })),
});


/* ---------- effects: sounds, sparks, animations ---------- */

/* May an event be shown while it still rests on a guess? What I do, and what reaches me, can be shown at once.
   What becomes of my shots on the friend's side waits until it is certain. So does the fall of a shrine. */
function showNow(event, me) {
  if (event.k === 'fall') return false;
  return event.i === undefined || event.i === me || event.k === 'counter';
}

/* Two events with the same key, a few frames apart, are the same event seen again after a rollback. */
const evKey = event => [event.k, event.i, event.lane, event.el, event.lost, event.combo].join();


/* ---------- the rollback itself ---------- */

class Rollback {
  /* inputDelay: frames my own presses wait, the same on both devices.  me: 0 the host, 1 the guest.
     send: passes a message to the friend. */
  constructor(inputDelay, me, send) {
    this.inputDelay = inputDelay;
    this.me = me;
    this.send = send;
    this.onCertainFrame = null;  // called with the fight after every frame that can no longer change

    this.roundIndex = 0;
    this.lastRound = null;       // my presses of the round before, in case the friend still needs its end
    this.earlyMessages = {};     // messages for rounds I have not started yet, by round

    this.rollbacks = 0;          // for tests: how often a guess was wrong,
    this.deepestRollback = 0;    // and the most frames played again
  }

  /* A round starts. */
  begin(game) {
    if (this.now) {
      this.lastRound = { index: this.roundIndex, myInputs: this.myInputs };
      this.roundIndex++;
    }

    this.safe = { g: copyGame(game), press: [newPress(), newPress()] };
    this.now = copyFight(this.safe);
    this.safeFrame = 0;          // the next frame each copy will play
    this.nowFrame = 0;

    // One number per frame. Both lists begin with a few empty frames: that is the whole input delay.
    // A press added now lands that many frames ahead, which gives it a head start on its way to the friend.
    this.myInputs = Array(this.inputDelay).fill(0);
    this.friendInputs = Array(this.inputDelay).fill(0);
    this.friendInputsUsed = [];  // what `now` was played with: the real press or a guess
    this.confirmed = 0;          // how many of my presses the friend has

    this.events = [];            // what to show for this frame
    this.shownEarly = [];        // events already shown on a guess: { key, frame, awaitingReplay }
    this.fingerprints = [];      // [frame, fingerprint] pairs, for the other side to compare
    this.over = false;

    this.framesAhead = 0;        // my own estimate of how far I run ahead of the friend, smoothed
    this.gap = 0;                // my frame minus the newest frame I heard of from the friend
    this.framesUntilNextRest = 0;

    const early = this.earlyMessages[this.roundIndex] || [];
    for (const index in this.earlyMessages) if (index <= this.roundIndex) delete this.earlyMessages[index];
    for (const message of early) this.takeInputs(message);
  }

  /* Plays one frame of the rules on one of the two copies. The rules always have the host first. */
  advance(fight, myInput, friendInput) {
    const hostFirst = this.me ? [friendInput, myInput] : [myInput, friendInput];
    const inputs = hostFirst.map((number, i) => lastPress(fight.press[i], readInput(number)));
    stepFight(fight.g, inputs);
    usedPress(fight.press, fight.g.ev);
    return fight.g.ev;
  }

  /* One frame of the game. readControls returns my input as a number. What to show is in now.g and events afterwards.
     Returns 'run'   a frame was played
             'wait'  too far ahead of the friend, nothing was played
             'rest'  one frame left out, so that the friend can catch up
             'over'  the round is certainly over */
  playFrame(readControls) {
    this.events = [];
    this.catchUpWithFriend();
    if (this.over) return 'over';

    const guessedFrames = this.nowFrame - this.friendInputs.length;
    if (guessedFrames >= MAX_GUESSED_FRAMES) return 'wait';
    if (this.shouldRest()) return 'rest';

    this.myInputs.push(readControls());
    const frame = this.nowFrame;
    const friendInput = this.friendInputs[frame] ?? guessNext(this.friendInputs.at(-1));
    this.friendInputsUsed[frame] = friendInput;

    const events = this.advance(this.now, this.myInputs[frame], friendInput);
    for (const event of events) if (showNow(event, this.me)) this.showEarly(event);

    this.nowFrame++;
    this.sendInputs();
    return 'run';
  }

  /* Both devices should be at about the same frame. The one ahead leaves out a single frame now and then. */
  shouldRest() {
    if (this.framesUntilNextRest > 0) {
      this.framesUntilNextRest--;
      return false;
    }
    if (this.framesAhead <= 2) return false;
    this.framesUntilNextRest = 10;
    this.framesAhead -= 1;
    return true;
  }

  /* Brings `safe` up to date with the friend's real presses, and corrects `now` if a guess was wrong. */
  catchUpWithFriend() {
    const knownFrames = Math.min(this.nowFrame, this.friendInputs.length);
    const firstFrame = this.safeFrame;
    let guessedWrong = false;

    while (this.safeFrame < knownFrames && !this.over) {
      const frame = this.safeFrame;
      const realInput = this.friendInputs[frame];
      if (realInput !== this.friendInputsUsed[frame]) guessedWrong = true;

      const events = this.advance(this.safe, this.myInputs[frame], realInput);
      for (const event of events) this.showCertain(event, frame);
      this.onCertainFrame?.(this.safe.g);

      this.safeFrame++;
      if (this.safeFrame % FINGERPRINT_EVERY === 0) this.fingerprints.push([this.safeFrame, fingerprint(this.safe.g)]);
      if (this.safe.g.over !== null) this.over = true;
    }

    if (this.over) {
      this.now = copyFight(this.safe);
      this.sendInputs();
      return;
    }

    // Shown on a guess, but it never really happened: forget it
    if (this.safeFrame !== firstFrame) {
      this.shownEarly = this.shownEarly.filter(shown => shown.frame > this.safeFrame - SAME_EVENT_WITHIN);
    }

    if (guessedWrong) this.rollBack(firstFrame);
  }

  /* Go back to `safe`, then play every frame up to the present again. */
  rollBack(firstFrame) {
    this.rollbacks++;
    this.deepestRollback = Math.max(this.deepestRollback, this.nowFrame - firstFrame);

    this.now = copyFight(this.safe);
    for (const shown of this.shownEarly) if (shown.frame >= this.safeFrame) shown.awaitingReplay = true;

    for (let frame = this.safeFrame; frame < this.nowFrame; frame++) {
      const guess = guessNext(this.friendInputs.at(-1));
      this.friendInputsUsed[frame] = guess;
      this.advance(this.now, this.myInputs[frame], guess);
    }
  }

  /* Show an event that still rests on a guess, unless it was already shown before a rollback. */
  showEarly(event) {
    const key = evKey(event), frame = this.nowFrame;
    const before = this.shownEarly.find(shown => shown.awaitingReplay && shown.key === key && Math.abs(shown.frame - frame) < SAME_EVENT_WITHIN);
    if (before) {
      before.frame = frame;
      before.awaitingReplay = false;
    } else {
      this.shownEarly.push({ key, frame, awaitingReplay: false });
      this.events.push(event);
    }
  }

  /* Show an event that is certain, unless it was already shown on a guess. */
  showCertain(event, frame) {
    const key = evKey(event);
    const already = showNow(event, this.me)
      ? this.shownEarly.findIndex(shown => shown.key === key && Math.abs(shown.frame - frame) < SAME_EVENT_WITHIN)
      : -1;
    if (already >= 0) this.shownEarly.splice(already, 1);
    else this.events.push(event);
  }

  /* ----- messages. The short names are what both devices expect, so changing one breaks play with older versions:
       t  'in', the kind of message         p  round
       b  frame of the first press in i     i  the presses
       k  how many of your presses I have   f  my frame
       a  my gap to you                     e  1 if the round is over for me ----- */

  /* Sends every press the friend has not confirmed yet. A lost message does no harm: the next one repeats it. */
  sendInputs() {
    const message = {
      t: 'in',
      p: this.roundIndex,
      b: this.confirmed,
      i: this.myInputs.slice(this.confirmed, this.confirmed + MAX_INPUTS_PER_MESSAGE),
      k: this.friendInputs.length,
      f: this.nowFrame,
      a: this.gap,
    };
    if (this.over) message.e = 1;
    this.send(message);
  }

  /* A message arrived. */
  receive(message) {
    const valid = Number.isInteger(message.p) && Number.isInteger(message.b)
      && Array.isArray(message.i) && message.i.length <= MAX_INPUTS_PER_MESSAGE;
    if (!valid) return;

    if (message.p === this.roundIndex) {
      this.takeInputs(message);
      if (this.over && !message.e) this.sendInputs(); // I am done, the friend is not: they may miss my last presses
    } else if (message.p > this.roundIndex && message.p < this.roundIndex + 3) {
      const early = this.earlyMessages[message.p] ||= [];
      if (early.length < 400) early.push(message);
    } else if (message.p === this.lastRound?.index && !message.e && message.k < this.lastRound.myInputs.length) {
      this.sendEndOfLastRound(message);
    }
  }

  takeInputs(message) {
    // Only what comes next is added. Presses I already have are skipped
    message.i.forEach((input, j) => {
      if (message.b + j === this.friendInputs.length) this.friendInputs.push(input);
    });
    if (message.k > this.confirmed && message.k <= this.myInputs.length) this.confirmed = message.k;

    // Both gaps contain the same travel time, so half their difference is how far I am really ahead
    if (Number.isInteger(message.f) && Number.isFinite(message.a)) {
      this.gap = this.nowFrame - message.f;
      const aheadNow = (this.gap - message.a) / 2;
      this.framesAhead += (aheadNow - this.framesAhead) * .1;
    }
  }

  /* The friend is still in the round before and needs my last presses to finish it. */
  sendEndOfLastRound(message) {
    const { index, myInputs } = this.lastRound;
    this.send({ t: 'in', p: index, b: message.k, i: myInputs.slice(message.k, message.k + MAX_INPUTS_PER_MESSAGE), k: 0, e: 1 });
  }
}


/* ---------- are both games the same? ---------- */

/* Any text or object as one number, to notice at once if the two games ever differ. */
function fingerprint(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = (hash * 33 ^ text.charCodeAt(i)) >>> 0;
  return hash;
}

/* Changes by itself with the rules and the numbers in data.js. Raise 'net 3' when the messages between the players change. */
function gameVersion() {
  const rules = [step, newRound, counterWon, hurtShrine].join();
  return fingerprint(['net 3', rules].join() + JSON.stringify([RULES, THROW, CLANS, COUNTERS]));
}


/* ---------- the view of the guest ----------
   The rules have the host on the left. The guest gets everything mirrored, so each player sees themselves on the left. */

function seenFrom(game, side) {
  if (side === 0) return game;
  const nobodyWon = game.over === null || game.over === 2; // still running, or a draw
  return {
    ...game,
    p: [game.p[1], game.p[0]],
    s: [game.s[1], game.s[0]],
    over: nobodyWon ? game.over : 1 - game.over,
    shots: game.shots.map(shot => ({ ...shot, o: 1 - shot.o, x: 1000 - shot.x, v: -shot.v })),
    ev: game.ev.map(mirrorEvent),
  };
}

function mirrorEvent(event) {
  const mirrored = { ...event };
  if ('i' in event) mirrored.i = 1 - event.i;
  if ('x' in event) mirrored.x = 1000 - event.x;
  return mirrored;
}

if (typeof module !== 'undefined') module.exports = { packInput, readInput, Rollback, fingerprint, seenFrom, newPress, lastPress, usedPress, evKey, showNow };
