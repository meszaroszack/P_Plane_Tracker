/**
 * OpenSky Network client.
 *
 * Docs: https://openskynetwork.github.io/opensky-api/rest.html
 *
 * Endpoint used: GET /states/all?lamin=&lomin=&lamax=&lomax=
 *
 * Auth notes:
 *  - Anonymous access is allowed but heavily rate-limited (~10s between calls,
 *    400 credits/day). Good enough for a personal TV dashboard.
 *  - New accounts (post March 2025) must use OAuth2 client credentials:
 *    POST auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token
 *    with grant_type=client_credentials. Token TTL is 30 minutes.
 *  - Legacy accounts can still use HTTP Basic auth.
 *
 * The /states/all response `states` is an array of arrays. Index map:
 *   [0]  icao24         string
 *   [1]  callsign       string | null
 *   [2]  origin_country string
 *   [3]  time_position  int (unix)   | null
 *   [4]  last_contact   int (unix)
 *   [5]  longitude      float | null
 *   [6]  latitude       float | null
 *   [7]  baro_altitude  meters | null
 *   [8]  on_ground      bool
 *   [9]  velocity       m/s | null
 *   [10] true_track     degrees | null
 *   [11] vertical_rate  m/s | null
 *   [12] sensors        int[] | null
 *   [13] geo_altitude   meters | null
 *   [14] squawk         string | null
 *   [15] spi            bool
 *   [16] position_source int
 */

import { Flight, FlightDataProvider, HomeLocation } from '../types';
import { config } from '../utils/config';
import { bboxAroundPoint, distanceFromHome } from '../utils/distance';
import { fetchWithTimeout } from '../utils/http';

const OPENSKY_BASE = 'https://opensky-network.org/api';
const OPENSKY_TOKEN_URL =
  'https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token';

const METERS_TO_FEET = 3.28084;
const MPS_TO_KNOTS = 1.94384;

interface CachedToken {
  accessToken: string;
  expiresAt: number; // ms epoch
}

let cachedToken: CachedToken | null = null;

async function getOAuthToken(): Promise<string | null> {
  const { clientId, clientSecret } = config.openSky;
  if (!clientId || !clientSecret) return null;

  if (cachedToken && cachedToken.expiresAt - Date.now() > 30_000) {
    return cachedToken.accessToken;
  }

  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: clientId,
    client_secret: clientSecret,
  });

  const res = await fetchWithTimeout(
    OPENSKY_TOKEN_URL,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    },
    config.externalTimeoutMs,
  );

  if (!res.ok) {
    throw new Error(`OpenSky token request failed: ${res.status}`);
  }
  const json = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = {
    accessToken: json.access_token,
    expiresAt: Date.now() + json.expires_in * 1000,
  };
  return cachedToken.accessToken;
}

function buildAuthHeaders(token: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'User-Agent': 'PlaneTrackerDashboard/1.0',
    Accept: 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  } else if (config.openSky.username && config.openSky.password) {
    // Legacy basic auth.
    const b64 = Buffer.from(
      `${config.openSky.username}:${config.openSky.password}`,
    ).toString('base64');
    headers.Authorization = `Basic ${b64}`;
  }
  return headers;
}

function normalize(state: unknown[], home: HomeLocation): Flight | null {
  const icao24 = String(state[0] ?? '').trim();
  const callsignRaw = state[1] as string | null;
  const longitude = state[5] as number | null;
  const latitude = state[6] as number | null;
  const baroAltMeters = state[7] as number | null;
  const geoAltMeters = state[13] as number | null;
  const velocityMps = state[9] as number | null;
  const heading = state[10] as number | null;
  const lastContact = state[4] as number | null;
  const originCountry = (state[2] as string | null) ?? null;

  if (latitude === null || longitude === null) return null;

  const callsign = callsignRaw ? callsignRaw.trim() || null : null;
  const altMeters = baroAltMeters ?? geoAltMeters;
  const altitudeFeet =
    altMeters === null || altMeters === undefined
      ? null
      : Math.round(altMeters * METERS_TO_FEET);
  const speedKnots =
    velocityMps === null || velocityMps === undefined
      ? null
      : Math.round(velocityMps * MPS_TO_KNOTS);
  const timestamp = new Date(
    (lastContact ?? Math.floor(Date.now() / 1000)) * 1000,
  ).toISOString();

  const distance = distanceFromHome(home, latitude, longitude);

  // Very rough airline guess from callsign prefix (first 3 letters when
  // callsign looks like `AAL1234`). Origin/destination are not available from
  // /states/all; the frontend renders them as "—".
  let airline: string | null = null;
  let flightNumber: string | null = null;
  if (callsign && /^[A-Z]{3}\d/.test(callsign)) {
    airline = callsign.slice(0, 3);
    flightNumber = callsign.slice(3);
  }

  return {
    id: `opensky:${icao24}`,
    callsign,
    airline,
    flightNumber,
    origin: null,
    destination: null,
    latitude,
    longitude,
    altitudeFeet,
    speedKnots,
    headingDegrees: heading,
    timestamp,
    distanceFromHomeMiles: Math.round(distance * 10) / 10,
    withinRadius: distance <= home.radiusMiles,
    // Keep country available for UI fallback via a non-typed field.
    // (Not part of Flight interface but harmless — TypeScript will strip.)
    ...({ originCountry } as Record<string, unknown>),
  } as Flight;
}

async function callOpenSky(url: string, headers: Record<string, string>) {
  const started = Date.now();
  try {
    const res = await fetchWithTimeout(url, { headers }, config.externalTimeoutMs);
    const elapsed = Date.now() - started;
    console.log(`[opensky] GET ${url} -> ${res.status} in ${elapsed}ms`);
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`OpenSky ${res.status}: ${body.slice(0, 200)}`);
    }
    return (await res.json()) as { states: unknown[][] | null };
  } catch (err) {
    const elapsed = Date.now() - started;
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[opensky] fetch failed after ${elapsed}ms: ${msg}`);
    throw err;
  }
}

export const openskyProvider: FlightDataProvider = {
  name: 'OpenSky',
  async fetchFlightsNear(home: HomeLocation): Promise<Flight[]> {
    const bbox = bboxAroundPoint(home.latitude, home.longitude, home.radiusMiles);
    const bboxUrl =
      `${OPENSKY_BASE}/states/all` +
      `?lamin=${bbox.lamin}&lomin=${bbox.lomin}` +
      `&lamax=${bbox.lamax}&lomax=${bbox.lomax}`;

    const token = await getOAuthToken().catch((err) => {
      console.warn('[opensky] OAuth token fetch failed:', err.message);
      return null;
    });
    const headers = buildAuthHeaders(token);

    // Primary: bbox query (cheap and precise).
    // Fallback: global /states/all filtered client-side — some anonymous
    // clients see the bbox endpoint return slow / empty responses while the
    // global endpoint still works.
    let json: { states: unknown[][] | null };
    try {
      json = await callOpenSky(bboxUrl, headers);
    } catch (bboxErr) {
      console.warn('[opensky] bbox call failed, retrying global /states/all');
      json = await callOpenSky(`${OPENSKY_BASE}/states/all`, headers);
    }

    const states = Array.isArray(json.states) ? json.states : [];
    const flights: Flight[] = [];
    for (const s of states) {
      const f = normalize(s, home);
      if (f && f.withinRadius) flights.push(f);
    }
    flights.sort(
      (a, b) => (a.distanceFromHomeMiles ?? 1e9) - (b.distanceFromHomeMiles ?? 1e9),
    );
    return flights;
  },
};
