# AstroGuesser

A standalone GeoGuessr-style game for learning the lunar surface from real NASA Moon Trek orbital imagery. v1 is Moon-only; body config, tile layers, and the landmark catalog are structured so Mars can be added later without rewriting the engine.

The production build is a static `dist/` folder. No backend is required.

Intended host: [astroguesser.lukedw09.com](https://astroguesser.lukedw09.com) on Cloudflare Pages.

## Play

- **Classic** — 5 rounds on Easy (famous landmarks), Medium (near side), or Hard (whole Moon).
- **Daily Challenge** — the same five UTC-seeded rounds for every player that day, with a copyable emoji/score summary.
- Optional round timer: Off / 30s / 60s / 120s.
- Distances are lunar great-circle kilometres using mean radius **1,737.4 km**. Each round scores 0–5,000 points (25,000 max). Guesses within 25 km score full marks.

During a round the main view is a bounded orbital crop. Pan and zoom stay inside that window. The corner map is unlabeled until you submit.

Imagery: NASA Solar System Treks LRO LROC WAC Global Mosaic (`LRO_WAC_Mosaic_Global_303ppd_v02`), equirectangular WMTS, selenographic longitude −180…180 and latitude −90…90.

## Scripts

```bash
npm install
npm test
npm run dev
npm run build
```

`npm run build` writes `dist/`.

## Cloudflare Pages

| Setting | Value |
| --- | --- |
| Framework preset | None / Vite |
| Build command | `npm run build` |
| Output directory | `dist` |
| Custom domain | `astroguesser.lukedw09.com` |

`wrangler.jsonc` points at the same `dist/` assets if you deploy with Wrangler.
