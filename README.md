# Plane Tracker TV Dashboard

Live full-screen dashboard of aircraft currently within a radius of your home.
Built for a TV (Chromecast / Fire TV / any HDMI browser) with a dark theme, a
map, and a nearest-first flight list. Backend is Node + Express + TypeScript,
frontend is React + Vite + Leaflet, deploys as a single Railway service.

![architecture](https://img.shields.io/badge/stack-Express%20%2B%20React%20%2B%20Leaflet-4ea1ff)

## Features

- Live map centered on your home with a radius circle and rotating plane icons.
- Nearest-first flight list with callsign, route (when available), altitude
  band color-coding, speed, heading, and distance.
- Configurable polling (default 15 s) with in-memory cache and stale-fallback.
- Pluggable data providers — OpenSky Network by default, aviationstack as
  backup — swap via `FLIGHT_API_PROVIDER`.
- OAuth2 client-credentials support for OpenSky accounts created after
  March 2025 (legacy basic auth still supported).
- `LocationSetup` modal lets you override lat/lng/radius from the browser and
  persists to `localStorage`.

## Project layout

```
plane-tracker/
  backend/          Express + TS server, API clients, /api/flights, /api/health
  frontend/         Vite + React + TS TV dashboard (Leaflet map + flight list)
  shared/           Reference copy of the shared TypeScript types
  nixpacks.toml     Railway build recipe
  railway.json      Railway service config
  package.json      Root scripts (install:all, build, start, dev:*)
```

## Data providers

The backend uses a **waterfall**: it tries providers in order and returns the
first one that succeeds. The default order is
**adsb.lol → adsb.fi → OpenSky → aviationstack** (aviationstack is only in the
list when `AVIATIONSTACK_API_KEY` is set). Set `FLIGHT_API_PROVIDER` to pin a
specific primary; the others are still used as automatic fallbacks.

### adsb.lol (default)

- Endpoint: `GET https://api.adsb.lol/v2/lat/{lat}/lon/{lon}/dist/{nm}`
- No auth. Currently unlimited rate. Community ADS-B aggregator, compatible
  with the ADSBExchange v2 response format.
- Native "planes near a point" query — no bbox math, no cosine corrections.
- Reliable from Railway/datacenter IPs (OpenSky's anonymous tier often is not).
- Origin / destination not provided (same limitation as OpenSky).

### adsb.fi (backup)

- Endpoint: `GET https://opendata.adsb.fi/api/v2/lat/{lat}/lon/{lon}/dist/{nm}`
- Same response schema. Rate-limited to 1 request per second (still fine at
  the default 12 s cache TTL).

### OpenSky Network

- Endpoint: `GET /states/all?lamin=…&lomin=…&lamax=…&lomax=…`
- Auth:
  - **OAuth2 client credentials** (recommended, required for new accounts):
    - Get `client_id` / `client_secret` from https://opensky-network.org →
      Account page.
    - Set `OPEN_SKY_CLIENT_ID` + `OPEN_SKY_CLIENT_SECRET`.
    - The backend caches the token and refreshes automatically (tokens live 30
      minutes).
  - **Legacy basic auth** (older accounts): set `OPEN_SKY_USERNAME` +
    `OPEN_SKY_PASSWORD`.
  - Anonymous: no keys needed, but limited to ~400 credits/day and 10 s
    resolution — fine for a personal TV dashboard with a small radius.
- Free-tier caveats: 4000 credits/day authenticated, 400 anonymous. A
  50-mile bbox is ~2 sq°, so it costs 1 credit per call. At `CACHE_TTL_SECONDS=12`
  that's ~7200 calls/day — bump the TTL up if you go anonymous.
- Origin / destination are **not** provided by `/states/all`; the UI shows `—`
  for those. Aircraft category and origin airport require a separate
  `/tracks` or `/flights` call, which the backend does not make in v1.

### aviationstack (backup)

- Endpoint: `GET http://api.aviationstack.com/v1/flights?access_key=…`
- Set `AVIATIONSTACK_API_KEY` and `FLIGHT_API_PROVIDER=aviationstack`.
- Free tier is **HTTP only**; the backend defaults to `http://`. Set
  `AVIATIONSTACK_USE_HTTPS=1` on a paid plan.
- No bbox parameter — the backend fetches up to 100 active flights and
  filters client-side. This burns quota fast; keep it as a fallback only.
- Provides origin/destination and airline names, which OpenSky doesn't.

### Adding a new provider

Implement the `FlightDataProvider` interface (`shared/types.ts`) and register
it in `backend/src/apiClient/index.ts`. Good candidates for v2: AirLabs
(has bbox + origin/destination on free tier) and a local ADS-B / dump1090
receiver.

## Environment variables

See `.env.example`. Nothing is required to boot — the app will start with the
Atlanta default coordinates and anonymous OpenSky access.

| Var | Default | What it does |
|---|---|---|
| `PORT` | `3000` | HTTP port. Railway sets this automatically. |
| `HOME_LAT` | `33.749` | Home latitude. |
| `HOME_LNG` | `-84.388` | Home longitude. |
| `HOME_RADIUS_MILES` | `50` | Radius filter. |
| `FLIGHT_API_PROVIDER` | `opensky` | `opensky` or `aviationstack`. |
| `OPEN_SKY_CLIENT_ID` | — | OpenSky OAuth2 client id. |
| `OPEN_SKY_CLIENT_SECRET` | — | OpenSky OAuth2 client secret. |
| `OPEN_SKY_USERNAME` | — | Legacy basic auth user. |
| `OPEN_SKY_PASSWORD` | — | Legacy basic auth password. |
| `AVIATIONSTACK_API_KEY` | — | Backup provider key. |
| `AVIATIONSTACK_USE_HTTPS` | `0` | Set to `1` on paid plans. |
| `CACHE_TTL_SECONDS` | `12` | Backend cache TTL. |
| `EXTERNAL_TIMEOUT_MS` | `5000` | Timeout for outbound API calls. |

The frontend also reads a home override from `localStorage`
(`plane-tracker.home`) — use the "Location" button in the top-right to change
it on the fly without redeploying.

## Local development

```bash
# from repo root
npm run install:all

# terminal 1
npm run dev:backend       # http://localhost:3000

# terminal 2
npm run dev:frontend      # http://localhost:5173  (proxies /api → :3000)
```

Or build once and let backend serve the SPA:

```bash
npm run build
npm start                 # http://localhost:3000
```

## API

### `GET /api/flights?lat=…&lng=…&radius=…`
Query params are optional; env defaults are used if omitted.

```jsonc
{
  "flights": [
    {
      "id": "opensky:a1b2c3",
      "callsign": "DAL1234",
      "airline": "DAL",
      "flightNumber": "1234",
      "origin": null,
      "destination": null,
      "latitude": 33.9,
      "longitude": -84.4,
      "altitudeFeet": 34000,
      "speedKnots": 445,
      "headingDegrees": 87,
      "timestamp": "2026-07-30T02:00:00.000Z",
      "distanceFromHomeMiles": 12.4,
      "withinRadius": true
    }
  ],
  "updatedAt": "2026-07-30T02:00:00.000Z",
  "stale": false,
  "provider": "OpenSky",
  "home": { "latitude": 33.749, "longitude": -84.388, "radiusMiles": 50 }
}
```

- On upstream failure, if a cached response exists it is returned with
  `"stale": true` and an `"error"` field.
- On upstream failure with no cache, responds `503` with an empty `flights`
  array and an `"error"` field.

### `GET /api/health`
Returns `{ status: "ok", provider, home, lastSuccessAt, now }`.

## Railway deployment

1. **Push to GitHub** (this repo is already at
   [meszaroszack/P_Plane_Tracker](https://github.com/meszaroszack/P_Plane_Tracker)).
2. In Railway → **New Project → Deploy from GitHub** → pick the repo.
3. Railway auto-detects Node via `nixpacks.toml`. Build command:
   `npm install --prefix backend && npm install --prefix frontend && npm run build --prefix frontend && npm run build:backend --prefix backend`.
   Start command: `npm start --prefix backend`.
4. **Set env vars** in the service **Variables** tab. At minimum, set
   `HOME_LAT`, `HOME_LNG`, and (optionally) OpenSky OAuth2 credentials.
5. Click **Generate Domain** in the service → **Settings → Networking**.
6. Open the domain on your TV browser. Recommended: set the TV to full-screen
   / kiosk mode.

## TV setup tips

- Chromecast: use the Chrome "Cast tab" feature and force full-screen.
- Fire TV / Google TV: use the Silk browser or install Fully Kiosk Browser.
- Pi + big TV: Chromium in kiosk mode
  (`chromium --kiosk --noerrdialogs --disable-infobars https://…`).

## Roadmap hooks (already stubbed)

- `FlightDataProvider` interface for adding AirLabs / local dump1090.
- Filters (airline, altitude band, ATL arrivals/departures) — add on top of
  the sorted `flights` array in `App.tsx`.
- Radar view — swap `MapView` for a polar plot using `distanceFromHomeMiles`
  and `headingDegrees`.
- `/api/flights/history` — persist rolling 24 h aggregates.

## Gotchas

- **Rate limits**: OpenSky anonymous = 400 credits/day. Auth = 4000. Adjust
  `CACHE_TTL_SECONDS` up if you hit limits.
- **Timeouts**: outbound API calls time out at 5 s; UI keeps last data.
- **Timezones**: the frontend uses the browser's local timezone for
  `Last updated`.
- **Missing data**: origin/destination/airline may be `null` — UI shows `—`.
- **Precision**: distances shown to 1 decimal mile; altitude rounded to 100 ft.
