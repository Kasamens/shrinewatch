# Shrinewatch relay

A small Cloudflare Worker for online matches of [Shrinewatch](https://kasamens.github.io/shrinewatch/). When two devices cannot connect directly, it passes their messages on. It stores and logs none of them, and only the game's own page may use it. It fits Cloudflare's free plan.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Kasamens/shrinewatch/tree/main/relay)

## Match stats

The game sends an anonymous summary of each match to `/stats/match` unless the player has switched that off. `src/stats.js` checks and stores them, `src/dashboard.js` shows them at `/stats`. That page stays locked until the Worker has a secret named `DASH_PASSWORD` with at least 12 characters (Cloudflare: Settings, Variables and Secrets, type Secret). Changing it logs everyone out. Never put the password in this repository.

## Feedback

Players can send a thumb and a comment of up to 500 characters to `/stats/feedback`. `src/feedback.js` checks and stores it, the stats page shows it as plain text and can delete it. Limits: 5 an hour per sender (counted in memory from a scrambled address that is never stored), 200 a day, 2,000 kept.
