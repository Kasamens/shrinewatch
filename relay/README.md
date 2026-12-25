# Schreinwacht relay

A small Cloudflare Worker for online matches of [Schreinwacht](https://kasamens.github.io/schreinwacht/). When two devices cannot connect directly, it passes their messages on. It stores and logs nothing, and only the game's own page may use it. It fits Cloudflare's free plan.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Kasamens/schreinwacht/tree/main/relay)
