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
- `screen.js`: fits the game to the screen and switches between screens; `menus.js`: the menus (every page: title on top, choices as labelled rows, Back bottom left, forward bottom right)
- `online.js`: the connection to a friend; `rollback.js`: keeps the fight the same on both sides; `online-match.js`: codes, waiting, start and rematch
- `stats.js`: anonymous match summaries (moves, rounds, damage, ultimates, rematches, smoothness), website only, with an off switch on the title screen
- `supers.js`: how the six combination ultimates look; `clan-supers.js`: the four clan-only ones
- `pack-super.py`, `pack-own.py`, `pack-meteor.py`: cut and recolour `assets/super.png`, `own.png` and `meteor.png` from the packs below (`python3 pack-meteor.py <game folder> <output folder>`)
- `main.js`: starts the game and keeps it running
- `training.js`: the lessons and the training rival
- `art.js`, `fx.js`, `sprites.js`: cut and place the sprite packs, effects, sound
- `website.sh`: builds the public website version (own fonts, icon, home-screen mode)
- `balance.js`: `node balance.js` plays the clans against each other

## How the duel works
A throw costs one of three energy pips, winds up in view, then leaves the thrower open while recovering. Standing still blocks.
Normal throw < block < charged throw < quick throw into the charge. Moving during a wind-up is a feint. Countering or punishing pays energy back.

## Who made the art and sound
- Fighters: "Elementals" (Fire Knight, Water Priestess, Wind Hashashin, Ground Monk), free versions, by chierit, https://chierit.itch.io/ , CC BY 4.0. Frames cut and repacked.
- Shrines: "Free Dark Crystal Shrine" by Frakassets, CC BY 4.0. Recoloured into four elements.
- Arena, ledges, plinths: "Background Ruined Temple" by Szadi Art, https://szadiart.itch.io/ , free for commercial use, do not resell. Cut up and tinted.
- Magic and element icons: "Pixel Magic Effects" by Foozle, https://foozlecc.itch.io/ , CC0.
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
