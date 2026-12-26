# AstroGuesser API Worker

Cloudflare Worker backend for the Daily Challenge leaderboard and live multiplayer rooms.

The Vite frontend stays on Cloudflare Pages (`npm run build` → `dist`). This Worker serves `/api/*`.

## Bindings

| Binding | Type | Purpose |
| --- | --- | --- |
| `DB` | D1 | Daily scores keyed by UTC date |
| `MULTIPLAYER_ROOM` | Durable Object (`new_sqlite_classes`) | One room per join code, WebSocket sync |

## First-time deploy

From the repository root:

```bash
cd worker
npx wrangler d1 create astroguesser
```

Copy the returned `database_id` into `worker/wrangler.jsonc` (replace the placeholder `00000000-0000-0000-0000-000000000001`).

Apply the schema:

```bash
npx wrangler d1 migrations apply astroguesser --remote
```

Deploy the Worker:

```bash
npx wrangler deploy
```

Then add a route so the Pages site can call the API on the same origin:

- Zone: `lukedw09.com`
- Route: `astroguesser.lukedw09.com/api/*`
- Worker: `astroguesser-api`

Pages continues to serve the static game. The Worker only handles `/api/*`.

## Local development

```bash
# terminal 1 — API, D1, Durable Objects
cd worker
npx wrangler d1 migrations apply astroguesser --local
npx wrangler dev --port 8787

# terminal 2 — Vite, proxies /api to the Worker
npm run dev
```

Optional: set `VITE_API_BASE=http://127.0.0.1:8787` if you are not using the Vite proxy.

## API

- `GET /api/health`
- `GET /api/daily/leaderboard?date=YYYY-MM-DD&body=moon|mars` — `body` defaults to `moon` so existing clients keep the original board.
- `POST /api/daily/submit` — body includes `displayName`, `clientToken`, `dateStamp`, optional `bodyId` (`moon` or `mars`), and five round `guesses`. The Worker recomputes the score from the shared daily seed.
- `POST /api/rooms` — create a room; optional `bodyId` selects Moon or Mars.

Apply `worker/migrations/0002_daily_body.sql` before deploying a Worker that serves Mars dailies. Existing Moon rows are copied with `body_id = 'moon'`.
- `GET /api/rooms/:code` — room metadata
- `GET /api/rooms/:code/ws` — WebSocket sync
