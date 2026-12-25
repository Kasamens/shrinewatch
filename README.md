# Schreinwacht

("Shrine guard". Earlier versions were called Elemental Shrines.)

A browser game: open `index.html` through any web server. Plain JavaScript on a canvas, no build step.

- `data.js`: every balance number (elements, counters, clans, rules)
- `sim.js`: the rules and the computer player, no drawing
- `main.js`: controls, match flow, drawing, menus
- `online.js`: playing a friend on another device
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

Phones always play sideways. If the app keeps the page upright, `shape()` in `main.js` turns the whole page a quarter turn and `local()` turns finger positions to match. `touch.js` reads swipes, holds and circles.
Three control schemes (`pick.pads`): joystick + swipe, joystick + tap, one-handed swipes. Chosen on the fighter screen or the pause screen.

## Online play

`online.js`, only on the website. One player gets a six digit code and a link (`?play=123456`), the other opens it. PeerJS (MIT, bundled as `peerjs.min.js`) introduces the two browsers through its free public server, then they talk directly. When their networks do not allow that, a public MQTT relay (`RELAY` in `online.js`) passes the messages on after about six seconds, with a little more delay. It is a shared service without guarantees, so a relay of our own would be better if many people play. Only button presses are sent. Both run `sim.js` on the same inputs in lockstep, a few frames late to cover the trip, and compare fingerprints every two seconds. So `sim.js` must stay free of randomness and of anything that differs between browsers. Both players need the same version of the game.
