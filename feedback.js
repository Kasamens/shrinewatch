/* What players tell us: a thumbs up or down and, if they like, a few words. Website only, and only when they press Send.
   The page lies over the title screen or the result, so `state` stays as it is and a waiting friend is not disturbed.
   The other end is relay/src/feedback.js. ASK says after how many finished matches the result screen asks: at first, after being ignored, after an answer. */
const ASK = { first: 3, ignored: 10, sent: 30 }, WORDS = 500;
/* 'test' shows everything but sends nothing (test versions, which cannot reach the relay) */
const feedbackURL = window.SHRINEWATCH_FEEDBACK ?? (location.hostname === 'kasamens.github.io' && !navigator.webdriver ? OWN_RELAY.url.replace('wss:', 'https:') + '/stats/feedback' : '');
let asking = false, thumb = null, noteId = '', lastPlayed = null; // lastPlayed: mode of the last finished match, and whether the player won it
const askIn = n => { try { localStorage.esAsk = n; } catch { } };
/* a match is over (not training): does this result screen ask? */
function askAfter(win) { lastPlayed = { mode: net ? 'online' : pick.mode, won: pick.mode === 'two' && !net || win === 2 ? null : win === 0 ? 1 : 0 }; asking = false; if (!feedbackURL) return;
  let left; try { left = +(localStorage.esAsk ?? ASK.first) - 1; } catch { return; } asking = left <= 0; askIn(asking ? ASK.ignored : left); }
const THUMBS = [[1, 'Good'], [0, 'Not so good']];
const thumbRow = (name, now) => `<div class="ask"><b>${name}</b><div role="group" aria-label="${name}">${THUMBS.map(([v, n]) => `<button data-thumb="${v}"${now === undefined ? '' : ` aria-pressed="${v === now}"`}>${n}</button>`).join('')}</div></div>`;
const askRow = () => asking && !T && matchOver() ? thumbRow('How is the game?') : '';
const fbOpen = () => !$('feedback').hidden;
function fbDraw(note = '') { $('fbThumbs').innerHTML = thumbRow('How is the game?', thumb); const n = $('fbText').value.length; $('fbLeft').textContent = n > WORDS - 100 ? `${WORDS - n} characters left` : ''; $('fbSend').disabled = thumb === null && !$('fbText').value.trim(); $('fbNote').textContent = note; }
function openFeedback(v = null) { if (v !== null) thumb = v; $('title').hidden = $('msg').hidden = true; $('feedback').hidden = false; $('fbForm').hidden = false; $('fbThanks').hidden = true; $('fbSend').hidden = false; $('fbBack').textContent = 'Back'; fbDraw(); $('fbBack').focus({ preventScroll: true }); }
const closeFeedback = () => show(state);
async function sendFeedback() { const text = $('fbText').value.trim(); $('fbSend').disabled = true; $('fbNote').textContent = 'Sending...'; noteId ||= statsId(); // the same id when trying again, so nothing arrives twice
  const m = { id: noteId, thumb, text, ver: gameVersion().toString(36), touch: touch ? 1 : 0, mode: lastPlayed?.mode ?? null, won: lastPlayed?.won ?? null }; let code = 0;
  if (feedbackURL === 'test') code = 204; else try { code = (await fetch(feedbackURL, { method: 'POST', body: JSON.stringify(m), signal: AbortSignal.timeout?.(10000) })).status; } catch { }
  if (code !== 204) return fbDraw(code === 429 ? 'Too much feedback is coming in right now. Please try again later.' : 'That did not get through. Check your connection and try again.');
  asking = false; askIn(ASK.sent); thumb = null; noteId = ''; $('fbText').value = ''; fbDraw(); $('fbForm').hidden = $('fbSend').hidden = true; $('fbThanks').hidden = false; $('fbTest').hidden = feedbackURL !== 'test'; $('fbBack').textContent = 'Done'; if (fbOpen()) $('fbBack').focus({ preventScroll: true }); }
$('stage').addEventListener('click', e => { const b = e.target.closest('[data-thumb]'); if (!b) return; play('ui'); const v = +b.dataset.thumb; if (!fbOpen()) return openFeedback(v); thumb = thumb === v ? null : v; fbDraw(); document.querySelector(`#feedback [data-thumb="${v}"]`).focus({ preventScroll: true }); });
$('fbBtn').hidden = !feedbackURL; $('fbBtn').onclick = () => openFeedback(); $('fbBack').onclick = closeFeedback; $('fbSend').onclick = sendFeedback; $('fbText').maxLength = WORDS; $('fbText').oninput = () => fbDraw();
addEventListener('keydown', e => { if (e.code === 'Escape' && fbOpen()) closeFeedback(); });
