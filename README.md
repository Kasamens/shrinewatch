# Shrinewatch

(Earlier versions were called Schreinwacht and Elemental Shrines. The relay still uses the old name.)

A browser game: open `index.html` through any web server. Plain JavaScript on a canvas, no build step. The files share one scope and `index.html` loads them in order, so a new file needs a line there.

- `data.js`: every balance number (elements, counters, clans, rules)
- `sim.js`: the rules and the computer player, no drawing
- `state.js`: what the files below share: canvas, choices, state of the match
- `input.js`: keyboard and fingers (`touch.js` reads the strokes)
- `match.js`: rounds, results, pause, the 60 Hz tick
- `reactions.js`: turns what happened in the rules into sounds, sparks and fighter animation
- `draw.js`: the fight itself; `hud.js`: bars, clock, on-screen controls, banners
- `opening.js`: the goal, shown once at the start of a new player's first fight
- `screen.js`: fits the game to the screen and switches between screens; `menus.js`: the menus (every page: title on top, choices as labelled rows, Back bottom left, forward bottom right)
- `guide.js`: How to play. Basics, Advanced, Ultimates and Perks (`GUIDE_PAGES`) show one thing per page with a short scene. The scenes are the real rules playing back written presses, so they follow `data.js`; after a change of timing in `THROW` or `RULES`, look through them once, because the presses are timed by hand
- `room-hub.js`: the rules of a room (who is in it, whose turn, the record of the fight), runs on the relay; `room.js`: the room's page, fighting in turns, watching
- `online.js`: the connection to a friend; `rollback.js`: keeps the fight the same on both sides; `online-match.js`: codes, waiting, start and rematch. To understand online play, start with `playFrame` and `catchUpWithFriend` in `rollback.js`
- `stats.js`: anonymous match summaries (moves, rounds, damage, ultimates, rematches, smoothness), website only, with an off switch on the title screen
- `tips.js`: the tip on the result screen after a loss: counts what cost the most in the match, apart from the match stats, so it also works when those are off
- `feedback.js`: the feedback page and when the result screen asks for it, website only
- `supers.js`: how the six combination ultimates look; `clan-supers.js`: the four clan-only ones
- `pack-super.py`, `pack-own.py`, `pack-meteor.py`: cut and recolour `assets/super.png`, `own.png` and `meteor.png` from the packs below (`python3 pack-meteor.py <game folder> <output folder>`)
- `main.js`: starts the game and keeps it running
- `training.js`: the Basic and Advanced lessons (`COURSES`), the first fight and the training rival. Each lesson has a fixed `id` for the match stats; give a new one the next free number, in the relay first
- `art.js`, `fx.js`, `sprites.js`: cut and place the sprite packs, effects, sound
- `install.js`: the Install button and its steps, and the look for a new release when the game comes back; `offline.js`: the saved copy for playing offline (becomes `sw.js`). Both website only
- `website.sh`: builds the public website version (own fonts, icon, home-screen mode)
- `balance.js`: `node balance.js` plays the clans against each other

## How the duel works
A throw costs one of three energy pips, winds up in view, then leaves the thrower open while recovering. Standing still blocks.
Normal throw < block < charged throw < quick throw into the charge. Moving during a wind-up is a feint: it gives half the energy back (`feintBack` in RULES), and three quarters for Wirbel (`feintBack` in CLANS.air). Countering or punishing pays energy back.

## The perfect counter switch

After a perfect counter (`counterWon` in sim.js) the fighter has `switchTime` frames (`swT`, for shot `swId`) to press their clan's element. `step` then turns that shot into a free charged one of that element with `switchPow` and `switchSpeed`, instead of the perfect bonus, and the press starts no throw. If it was the clan's element already it only gets charged and never loses power. It closes on a stun, on calling an ultimate, or when the shot is gone. Volta's `mend` went from 2.2 to 4 with it, because rounds have fewer counters now, and to 6 on 26 Dec 2026 to reward good counters more.
The computer decides in `think` (`b.sw`, `b.swAt`) and sometimes answers the element a shot may turn into. `canSwitch` in draw.js shows the prompt. In the match stats a switched shot counts as the throw it began as (`was`).

## The shrine charge

Charging the element of your own shrine in the lane you stand in takes `shrineCharge` (3/4) of `chargeTime`: 20 frames instead of 26. `chargeNeed` in sim.js works it out once, when the wind-up starts (`p.need`), so a shrine shift in mid-charge changes nothing. `boosted(p)` says that a shrine is helping; `lending` in draw.js and `lend` in reactions.js show it, but only once the wind-up is over and the throw is really being charged, so a quick throw never glows. The computer charges more often there, likes such lanes, and answers or guards against a rival who does it (`think`).
`throwCap` is the most one throw does to a shrine before sudden death, so that none breaks a full one alone, not even with Kajin's burn. Ultimates are not capped.

## The perfect charge

For `perfectCharge` frames after a charge is full (`primed` in sim.js) letting go gives all of `chargePow`, and the shot is marked `prime` and glows (`shine` in art.js). After that `chargePower` sinks evenly to `chargeLow` at `chargeMax`, when the throw goes off by itself. A late charge still breaks a guard and still beats a normal throw. The window is 8 frames and a helping shrine moves it by 6, so aiming at the middle of one misses the other: the lane decides the timing. The frame that closes in on the icon (draw.js) shows it coming. The free charged shot of the perfect counter switch is not held, so it keeps its own power and never glows.

When clan, element and shrine all match, the gold moment lasts `homeCharge` frames (10 instead of 8, `goldTime` in sim.js). The charge is no faster and no stronger.

## Who made the art and sound
- Fighters: "Elementals" (Fire Knight, Water Priestess, Wind Hashashin, Ground Monk), free versions, by chierit, https://chierit.itch.io/ , CC BY 4.0. Frames cut and repacked.
- Shrines: "Free Dark Crystal Shrine" by Frakassets, CC BY 4.0. Recoloured into four elements.
- Arena, ledges, plinths: "Background Ruined Temple" by Szadi Art, https://szadiart.itch.io/ , free for commercial use, do not resell. Cut up and tinted.
- Magic and element icons: "Pixel Magic Effects" by Foozle, https://foozlecc.itch.io/ , CC0.
- Pointing finger: "pointer" from Pixelarticons by halfmage, MIT (`assets/finger-LICENSE.txt`). `pack-finger.py` fills it and gives it the game's colours.
- Music: "Battle Theme A" by cynicmusic, CC0. Sounds: Kenney and OpenGameArt/Freesound authors, CC0.
- Fonts: Pixelify Sans and Barlow Condensed, OFL, from Google Fonts.
CC BY 4.0: https://creativecommons.org/licenses/by/4.0/ . Keep these credits if you share the game.

## Phones

Phones always play sideways. If the app keeps the page upright, `shape()` in `screen.js` turns the whole page a quarter turn and `local()` turns finger positions to match. `touch.js` reads swipes, holds and circles, `input.js` acts on them.
Three control schemes (`pick.pads`): joystick + swipe, joystick + tap, one-handed swipes. Chosen in the settings or on the pause screen.

## Online play

`online.js`, only on the website. One player gets a six digit code and a link (`?play=123456`), the other opens it. PeerJS (MIT, bundled as `peerjs.min.js`) introduces the two browsers through its free public server, then they talk directly. When their networks do not allow that, our own Cloudflare relay (`relay/`, address in `OWN_RELAY`) passes the messages on, and if that does not answer, a public MQTT relay (`RELAY`), which is slower and comes without guarantees. Only button presses are sent. Both run `sim.js` on the same inputs. `rollback.js` shows my own moves after two frames, guesses that the friend does nothing new, and replays the last few frames when a real press says otherwise. Sounds and effects that depend on the friend wait until they are certain. Every two seconds the confirmed games compare fingerprints. So `sim.js` must stay free of randomness and of anything that differs between browsers. Both players need the same version of the game.

## Clan-only ultimates

A fighter's own element twice makes an attack no other clan has: Lightning (Kajin), Ice (Volta), Tornado (Wirbel), Earthquake (Asase). Numbers are in `CLAN_SUPERS` (data.js), the rules in `clanSuper` and `chase` (sim.js): each is a 'combo' shot with a `clan` field and no second half, so one right element stops it. Earthquake is the exception: Kojo wanted it as in the first versions, so nothing flies and nothing counters it. After `quake` frames every lane of the rival takes damage, and hopping as it lands avoids the stun. `clan-supers.js` draws them from `assets/own.png`, which `pack-own.py` cuts from chierit's fighters, the magic pack, and Foozle's "Pixel Trap Pack" and "Spire Tower Pack" (both CC0).

## Combination ultimates

With a full bar, the ultimate button opens a call (`mix` in sim.js) and two different elements make one attack (`COMBOS`, `combo*` in data.js). It is two 'combo' shots with the same `pair`, so each half needs its own counter (`comboClash` when two meet). `ultCarry` in data.js says how much of the bar goes on to the next round: 1 all, .5 half, 0 none.

## Two players on one device (shelved)

Hidden since 26 Dec 2026, not removed: Kojo expects it to get the least play. `TWO_PLAYERS` in `state.js` set to `true` brings back the button, its controls in How to play and the saved choice. While it is `false`, a saved choice of it becomes the Duel (`unshelve`). The descriptions in `index.html` (`claude:search`) and `website.sh` (`about`) no longer mention it. The match stats still know the mode, so old matches stay as they were.

## New players, slow motion, vibration, invitations

- Beginners: `Gentle` waits about three seconds between throws and rarely picks the best element (the first number of each list in `think`). `hint` in `hud.js` says what to do without energy or with a full ultimate bar, only against Gentle; the ultimate hint stops after two (`localStorage.esUlts`).
- `Steady` (second number of each list in `think`) is the step after Gentle: waits only a little less than Gentle between throws, but counters and dodges more, and more often picks the best element. Simulated beginners win about 9 of 10 matches on Gentle and 6 of 10 on Steady.
- `Sharp` (third number) is the step after Steady: it waits less than Steady, reacts sooner and picks the best element twice as often. Simulated beginners win about 1 match in 10, practised players about 2 in 3.
- `Fierce` (last number) is the final Arcade fight and meant to be a wall: it hardly waits between throws and reacts fastest. Even the best simulated players win only about 1 match in 100. An easier version was live for a few minutes on 26 Dec 2026; players liked the hard one, so it came back. The fight behind the title screen is played by two Fierce computers.
- Choosing before the first fight: `openHero` and `menuHero` in `menus.js` show all four fighters in a new order each time, and a tap starts the fight. The rival is one of the other three at random. Started from Training, the first fight uses the two fighters chosen there.
- First fight: `FIRST` in `training.js`, started by `startFirst` and ended by `firstOver` in `match.js`. The title screen leads with it until it is won or another mode is started (`newcomer` in `state.js`, `localStorage.esMet`). Also under Training, "Start with". The match stats count it as its own mode, `first`.
- Learning to throw: in the first fight Skip stays hidden until the player has thrown once (`T.threw`). On touch screens a finger shows how, in the lessons about throwing and later in the first fight after five seconds without a throw (`fingerAt` in `training.js`, `finger` in `hud.js`). In Arcade it also comes after five seconds without a throw, until the player has thrown five times on this device (`arcadeFinger`, `localStorage.esThrows`).
- Taps: a tap on any element on the screen throws it, in every control scheme (`elementAt` and `tap` in `input.js`). With a full bar it waits `TWICE` milliseconds, because a second tap there makes it the ultimate. Only a swipe or the four buttons can charge.
- Slow motion: `slow` and `late` in `state.js`. `update()` runs one step of the rules in three screen frames and drawing fills the gaps. Online only after the round is decided.
- Ultimate sounds: `LAUNCH`, `LAND` and `layer()` in `fx.js` stack the same free recordings through a compressor and duck the music.
- Vibration: `buzz()` in `fx.js`, only where the browser has it. No iPhone browser does, and Apple closed the known workaround in iOS 26.5.
- Joystick: `stick()` in `hud.js` draws it (a knob on an up and down rail), `STICK` in `touch.js` has the distances.
- How to play, Perks: `perks` in `guide.js`, every number read from `data.js`.
- Play online opens without the fighter page (`netLobby`): last fighter, or a random one for somebody who has never played. "Change fighter" there opens the four cards. An invitation link connects at once.
- Invitations: one Share link button, `sendLink` in `online-match.js`. It opens the device's own sharing, or copies the link where there is none. `preview.jpg` is a picture of the game that chat apps show under the link.

## Feedback

`feedback.js` sends a thumbs up or down and an optional comment to the relay (`/stats/feedback`, kept by `relay/src/feedback.js`, read and deleted on the private stats page). The page lies over the title screen or the result and leaves `state` alone. The result screen asks after `ASK` finished matches (`localStorage.esAsk` counts down). `window.SHRINEWATCH_FEEDBACK = 'test'` in a test copy's `index.html` shows the page without sending. Release the relay before the website.

## Installing and playing offline

- `Install` on the title screen (website only, hidden inside the installed app) opens the browser's own question where there is one (Chrome, Edge) and otherwise the steps per device, `DEVICES` in `install.js`.
- `website.sh` writes `sw.js` from `offline.js`, with a fingerprint of every file of the game. The browser then keeps the whole game. **The network always comes first**; the saved copy is only used when the network fails or takes over four seconds. An invitation link (`?play=` or `?room=`) never takes the saved copy because of a slow network.
- Release with `sh website.sh <clone of the website> <fonts folder>` and push everything, `sw.js` too. In a clone it keeps the website's own art, fonts and preview (`NEWART=1` takes new ones). Never change a file in the clone by hand afterwards: its fingerprint would be wrong and phones would keep the older offline copy (playing with internet still works).
- An app that was put aside for more than a minute looks for a new release when it comes back and starts it from the title screen, never during a match.
- Offline matches are not in the match stats, because they cannot be sent.
- Turning it off again: publish a `sw.js` that deletes all `caches` starting with `shrinewatch-` and calls `registration.unregister()`. Only deleting the file is not enough on every device.
- `offline.js` stays out of the Claude version; `install.js` is in it but does nothing there.

## Rooms

Website only. Up to eight people under one code, which starts with 0 (match codes never do), or a link (`?room=012345`). Two fights can run at the same time. The first two free people in line are a pair, the next two as well (`roomPairs` in `room-hub.js`); a pair starts when both are ready and may change until then. The winner goes to the front of the line, behind a winner who already waits there, and the loser to the end, so after two fights the winners meet. Everyone else can watch either fight, and somebody whose turn it is can say so over the fight they watch (`nextUp`). The AFK switch takes somebody out of the line; whoever keeps a ready opponent waiting while somebody else could play is set to AFK, after 5 seconds on the room's page (with a countdown; the owner can choose 5, 10, 20 or 30) or 30 seconds elsewhere. The room's Settings page (`roomSettings`) has the player's name, the wait time, the arena of every fight in the room and How to play; only the owner can change wait time and arena. The fighter is changed on the page for the first fight (`openHero`). The room runs on our own relay (`relay/src/hall.js`), so no member's device can hold it up. It uses `room-hub.js` too: **`relay/src/room-hub.js` is a copy, change both**. The relay tells members apart by a key that only their own device knows. The owner is whoever opened the room, and may change its settings, nothing else; when they leave on purpose the member who has been there longest is the owner, when their page is only put aside that takes five minutes. A room without people is kept for ten minutes. When making rooms bigger, change `ROOM_SIZE` and `MAX_CONNECTIONS` in `hall.js`.

The relay sleeps while nothing happens, and an update of the relay restarts it. Everyone's page connects again by itself; places, wins, settings and running fights are kept, because the relay writes them down with the random ids of the members (never with names) until the room is closed. **After changing the messages, raise `ROOM_VERSION` and release the relay first, then the website**; pages with the old version are asked to reload.

A fight in a room is a normal online match with a code of its own. Its first fighter also sends the certain presses of both to the relay, which passes them on, about five messages a second. Watchers replay them with `sim.js` about half a second behind, so a watcher sees exactly the same fight, and somebody who comes late gets the record from the beginning and skips ahead. A page that comes back after the phone put it aside, or is reloaded, returns to its room by itself (`esRoom` in the session storage), and the online page offers the way back to the last room. A member without a connection is taken off the list after a minute (two in a fight), and is back by itself when their device wakes.

### Training together

Beside everyone who is free in the room there is a **Train** button. It starts when two people have pressed it for each other (`startTraining` in `room-hub.js`), also for people who are AFK. A training is a match with `train` set: it takes no place away from the two fights, changes neither the line nor the wins, is not in the match stats, and nobody is taken to watch it without pressing Watch. It ends when one of them leaves it.

The rules are `practiceStep` in `sim.js`, on both devices and for watchers: nothing breaks, shrines heal, no clock, no shrine shift, endless energy, and the ultimate bar fills by itself. **After changing them raise `ROOM_VERSION`**, because the version of the game (`gameVersion`) leaves them out. It is free practice for both: no lessons, no card (Kojo's choice), only the right counter lights up and the damage is shown (`trainTogether` in `training.js`).

The relay understands the room versions in `ROOM_VERSIONS`, and a room speaks the one of whoever opened it. So the relay can be released first without closing rooms of the older website.

Names are typed by the players, sent only to the room, never stored on a server and never part of the match stats.
