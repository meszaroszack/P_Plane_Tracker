/**
 * ADS-B community mirror clients (adsb.lol / adsb.fi).
 *
 * Docs:
 *   - https://api.adsb.lol/docs
 *   - https://github.com/adsbfi/opendata
 *
 * These are free, no-auth, community ADS-B aggregators that all speak the
 * ADSBExchange v2 API. Endpoint:
 *
 *   GET https://api.adsb.lol/v2/lat/{lat}/lon/{lon}/dist/{nm}
 *
 * `dist` is in nautical miles, max 250. Response shape:
 *   { ac: [ { hex, flight, r, t, lat, lon, alt_baro, gs, track, ... } ], now, total, ... }
 *
 * Rate limit: adsb.lol is currently unlimited; adsb.fi is 1 req/sec.
 * A 12s cache TTL keeps us far under either.
 *
 * Why we default to this over OpenSky:
 *   - No auth (works out of the box on Railway).
 *   - Native "lat/lon/dist" endpoint (no bbox math).
 *   - Reliable from datacenter IPs (unlike OpenSky's anonymous tier which
 *     often stalls or refuses connections from Railway egress).
 */

import * as https from 'https';
import { Flight, FlightDataProvider, HomeLocation } from '../types';
import { config } from '../utils/config';
import { distanceFromHome } from '../utils/distance';

// Prefer IPv4. Node undici on some Railway regions negotiates IPv6 first and
// then hangs; forcing IPv4 makes everything reliable.
const httpsAgent = new https.Agent({ keepAlive: true, family: 4 });

const MI_TO_NM = 0.868976;

interface AdsbAircraft {
  hex?: string;
  flight?: string; // callsign, space-padded
  r?: string; // registration
  t?: string; // ICAO type code
  desc?: string;
  lat?: number;
  lon?: number;
  alt_baro?: number | 'ground';
  alt_geom?: number;
  gs?: number; // ground speed, knots
  track?: number; // true track, degrees
  nav_heading?: number;
  seen?: number; // seconds since last message
  category?: string;
}

interface AdsbResponse {
  ac?: AdsbAircraft[];
  now?: number;
  total?: number;
}

function get(url: string, timeoutMs: number): Promise<AdsbResponse> {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        agent: httpsAgent,
        headers: {
          'User-Agent': 'PlaneTrackerDashboard/1.0 (+github.com/meszaroszack/P_Plane_Tracker)',
          Accept: 'application/json',
        },
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const body = Buffer.concat(chunks).toString('utf8');
          if (res.statusCode && res.statusCode >= 400) {
            reject(new Error(`${res.statusCode}: ${body.slice(0, 200)}`));
            return;
          }
          try {
            resolve(JSON.parse(body));
          } catch (e) {
            reject(new Error(`Bad JSON: ${(e as Error).message}`));
          }
        });
      },
    );
    req.on('timeout', () => {
      req.destroy(new Error(`timeout after ${timeoutMs}ms`));
    });
    req.on('error', reject);
  });
}

function normalize(a: AdsbAircraft, home: HomeLocation, providerName: string): Flight | null {
  if (a.lat == null || a.lon == null) return null;

  const callsign = a.flight ? a.flight.trim() || null : null;
  let airline: string | null = null;
  let flightNumber: string | null = null;
  if (callsign && /^[A-Z]{3}\d/.test(callsign)) {
    airline = callsign.slice(0, 3);
    flightNumber = callsign.slice(3);
  }

  const altFt =
    a.alt_baro === 'ground'
      ? 0
      : typeof a.alt_baro === 'number'
        ? a.alt_baro
        : typeof a.alt_geom === 'number'
          ? a.alt_geom
          : null;

  const distance = distanceFromHome(home, a.lat, a.lon);

  return {
    id: `${providerName.toLowerCase()}:${a.hex ?? `${a.lat},${a.lon}`}`,
    callsign,
    airline,
    flightNumber,
    origin: null,
    destination: null,
    latitude: a.lat,
    longitude: a.lon,
    altitudeFeet: altFt,
    speedKnots: a.gs != null ? Math.round(a.gs) : null,
    headingDegrees: a.track ?? a.nav_heading ?? null,
    timestamp: new Date().toISOString(),
    distanceFromHomeMiles: Math.round(distance * 10) / 10,
    withinRadius: distance <= home.radiusMiles,
  };
}

function makeProvider(name: string, base: string): FlightDataProvider {
  return {
    name,
    async fetchFlightsNear(home: HomeLocation): Promise<Flight[]> {
      const distNm = Math.min(250, Math.max(1, Math.ceil(home.radiusMiles * MI_TO_NM)));
      const url = `${base}/v2/lat/${home.latitude}/lon/${home.longitude}/dist/${distNm}`;
      const started = Date.now();
      try {
        const json = await get(url, config.externalTimeoutMs);
        const elapsed = Date.now() - started;
        const ac = Array.isArray(json.ac) ? json.ac : [];
        console.log(
          `[${name.toLowerCase()}] GET ${url} -> 200 in ${elapsed}ms (${ac.length} aircraft)`,
        );
        const flights: Flight[] = [];
        for (const a of ac) {
          const f = normalize(a, home, name);
          if (f && f.withinRadius) flights.push(f);
        }
        flights.sort(
          (a, b) =>
            (a.distanceFromHomeMiles ?? 1e9) - (b.distanceFromHomeMiles ?? 1e9),
        );
        return flights;
      } catch (err) {
        const elapsed = Date.now() - started;
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(`[${name.toLowerCase()}] fetch failed after ${elapsed}ms: ${msg}`);
        throw err;
      }
    },
  };
}

export const adsbLolProvider = makeProvider('adsb.lol', 'https://api.adsb.lol');
export const adsbFiProvider = makeProvider('adsb.fi', 'https://opendata.adsb.fi/api');
