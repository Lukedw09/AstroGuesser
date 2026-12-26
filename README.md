# AstroGuesser

A GeoGuessr-style game for learning the lunar surface from real NASA Moon Trek orbital imagery. v1 is Moon-only; body config, tile layers, and the landmark catalog are structured so Mars can be added later without rewriting the engine.

The production frontend is a static `dist/` folder on Cloudflare Pages. Daily leaderboards and live rooms use a Cloudflare Worker in `worker/`.

Intended host: [astroguesser.lukedw09.com](https://astroguesser.lukedw09.com).

## Play

- **Classic** — 5 rounds on Easy (famous landmarks), Medium (near side), or Hard (whole Moon).
- **Daily Challenge** — the same five UTC-seeded rounds for every player that day. After the first official finish, the score is verified by the Worker and posted to that UTC day's leaderboard.
- **Live rooms** — create or join a 4–6 character room. Shared crop, shared timer, color-coded pins on the reveal map.
- Display names are 2–20 characters, stored on the device. No email or login.
- Distances are lunar great-circle kilometres using mean radius **1,737.4 km**. Each round scores 0–5,000 points (25,000 max). Guesses within 25 km score full marks.

If `/api` is unreachable, Classic and Daily still play locally. Leaderboard and multiplayer show a clear offline message.

Imagery: NASA Solar System Treks LRO LROC WAC Global Mosaic (`LRO_WAC_Mosaic_Global_303ppd_v02`), equirectangular WMTS, selenographic longitude −180…180 and latitude −90…90.

## Scripts

```bash
npm install
npm test
npm run dev
npm run build
```

`npm run build` writes `dist/`.

Local API + frontend:

```bash
# terminal 1
cd worker
npx wrangler d1 migrations apply astroguesser --local
npx wrangler dev --port 8787

# terminal 2
npm run dev
```

Vite proxies `/api` to `http://127.0.0.1:8787`. Set `VITE_API_BASE` if the API lives on another origin.

Worker checks:

```bash
npx tsc --noEmit -p worker/tsconfig.json
cd worker && npx wrangler deploy --dry-run
```

## Cloudflare Pages

| Setting | Value |
| --- | --- |
| Framework preset | None / Vite |
| Build command | `npm run build` |
| Output directory | `dist` |
| Custom domain | `astroguesser.lukedw09.com` |

## Cloudflare Worker, D1, and rooms

See [worker/README.md](worker/README.md).

1. `cd worker && npx wrangler d1 create astroguesser`
2. Put the returned `database_id` in `worker/wrangler.jsonc`
3. `npx wrangler d1 migrations apply astroguesser --remote`
4. `npx wrangler deploy`
5. Add route `astroguesser.lukedw09.com/api/*` to worker `astroguesser-api`

Shared daily seed, landmark catalog, Haversine distance, and scoring live in `shared/` so the Worker recomputes Daily scores from submitted pins instead of trusting a client total.
