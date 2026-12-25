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
- `screen.js`: fits the game to the screen and switches between screens; `menus.js`: the menus
- `online.js`: the connection to a friend; `rollback.js`: keeps the fight the same on both sides; `online-match.js`: codes, waiting, start and rematch
- `stats.js`: anonymous match summaries (moves, rounds, damage, ultimates, rematches, smoothness), website only, with an off switch on the title screen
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
Three control schemes (`pick.pads`): joystick + swipe, joystick + tap, one-handed swipes. Chosen on the fighter screen or the pause screen.

## Online play

`online.js`, only on the website. One player gets a six digit code and a link (`?play=123456`), the other opens it. PeerJS (MIT, bundled as `peerjs.min.js`) introduces the two browsers through its free public server, then they talk directly. When their networks do not allow that, our own Cloudflare relay (`relay/`, address in `OWN_RELAY`) passes the messages on, and if that does not answer, a public MQTT relay (`RELAY`), which is slower and comes without guarantees. Only button presses are sent. Both run `sim.js` on the same inputs. `rollback.js` shows my own moves after two frames, guesses that the friend does nothing new, and replays the last few frames when a real press says otherwise. Sounds and effects that depend on the friend wait until they are certain. Every two seconds the confirmed games compare fingerprints. So `sim.js` must stay free of randomness and of anything that differs between browsers. Both players need the same version of the game.
