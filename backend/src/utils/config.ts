/**
 * Central configuration read from environment variables.
 *
 * All values have sensible defaults so the app runs locally without any
 * configuration (using anonymous OpenSky access). For Railway, set these in
 * the service dashboard.
 */

function num(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function str(name: string, fallback: string): string {
  const raw = process.env[name];
  return raw === undefined || raw === '' ? fallback : raw;
}

// Default: rough center of the Atlanta metro. Override with HOME_LAT/HOME_LNG.
const DEFAULT_LAT = 33.749;
const DEFAULT_LNG = -84.388;

export const config = {
  port: num('PORT', 3000),
  home: {
    latitude: num('HOME_LAT', DEFAULT_LAT),
    longitude: num('HOME_LNG', DEFAULT_LNG),
    radiusMiles: num('HOME_RADIUS_MILES', 50),
  },
  // Provider switch. The route always uses a waterfall (adsb.lol -> adsb.fi
  // -> opensky -> aviationstack), but setting this pins the primary source.
  // Options: "adsb.lol" (default), "adsb.fi", "opensky", "aviationstack".
  provider: str('FLIGHT_API_PROVIDER', 'adsb.lol').toLowerCase(),

  // OpenSky OAuth2 client credentials (preferred for accounts created after
  // March 2025). Basic auth is still supported for legacy accounts.
  openSky: {
    clientId: process.env.OPEN_SKY_CLIENT_ID || '',
    clientSecret: process.env.OPEN_SKY_CLIENT_SECRET || '',
    username: process.env.OPEN_SKY_USERNAME || '',
    password: process.env.OPEN_SKY_PASSWORD || '',
  },

  aviationstack: {
    apiKey: process.env.AVIATIONSTACK_API_KEY || '',
  },

  // Cache TTL for the /api/flights response. OpenSky anonymous access is
  // rate-limited to ~1 call / 10 seconds, so 12s is a safe default.
  cacheTtlSeconds: num('CACHE_TTL_SECONDS', 12),

  // Timeout for outbound API calls.
  externalTimeoutMs: num('EXTERNAL_TIMEOUT_MS', 15000),
};

export type AppConfig = typeof config;
