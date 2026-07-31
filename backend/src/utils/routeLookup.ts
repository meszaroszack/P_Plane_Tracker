/**
 * Route lookup: callsign -> { origin, destination } as IATA codes.
 *
 * Data source: hexdb.io's community route service, which mirrors public
 * schedule data. Endpoint:
 *   GET https://hexdb.io/api/v1/route/icao/<CALLSIGN>
 *   -> { "flight": "DAL2445", "route": "KATL-KJFK", "updatetime": "..." }
 *
 * We cache aggressively (12 h per callsign) because a given flight number's
 * route only changes when the airline republishes a schedule. Failures are
 * cached as `null` for 30 min so we don't hammer the endpoint chasing
 * non-scheduled traffic (business jets, GA, ferry flights).
 */

import * as https from 'https';

const httpsAgent = new https.Agent({ keepAlive: true, family: 4 });

const HIT_TTL_MS = 12 * 60 * 60 * 1000; // 12 h
const MISS_TTL_MS = 30 * 60 * 1000; // 30 min

interface RouteRecord {
  origin: string | null;
  destination: string | null;
  originName?: string | null;
  destinationName?: string | null;
}

interface CacheEntry {
  value: RouteRecord | null;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<RouteRecord | null>>();

// ICAO airport code (K + 3 letters for US, E/L/R + 3 for other regions) ->
// their IATA short form is just the last 3 letters for most airports. This
// isn't universally true but works for 99% of the flights we care about.
// The alternative (a full mapping table of ~10k airports) is too much for
// a live dashboard. Users can hover the details modal to see the raw ICAO.
function icaoToIata(icao: string): string {
  const s = icao.trim().toUpperCase();
  if (s.length === 4 && /^[KCU]/.test(s)) return s.slice(1); // K/C/U prefix -> drop it
  return s.length === 4 ? s.slice(1) : s;
}

function fetchHexdb(callsign: string): Promise<RouteRecord | null> {
  const url = `https://hexdb.io/api/v1/route/icao/${encodeURIComponent(callsign)}`;
  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      req.destroy();
      resolve(null);
    }, 4000);
    const req = https.get(url, { agent: httpsAgent }, (res) => {
      if (res.statusCode !== 200) {
        clearTimeout(timeout);
        res.resume();
        resolve(null);
        return;
      }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => (body += c));
      res.on('end', () => {
        clearTimeout(timeout);
        try {
          const parsed = JSON.parse(body);
          const route: string | undefined = parsed?.route;
          if (!route || typeof route !== 'string' || !route.includes('-')) {
            resolve(null);
            return;
          }
          const parts = route.split('-').map((s) => s.trim()).filter(Boolean);
          if (parts.length < 2) {
            resolve(null);
            return;
          }
          const originIcao = parts[0];
          const destIcao = parts[parts.length - 1];
          resolve({
            origin: icaoToIata(originIcao),
            destination: icaoToIata(destIcao),
            originName: originIcao,
            destinationName: destIcao,
          });
        } catch {
          resolve(null);
        }
      });
      res.on('error', () => {
        clearTimeout(timeout);
        resolve(null);
      });
    });
    req.on('error', () => {
      clearTimeout(timeout);
      resolve(null);
    });
  });
}

/** Look up origin/destination for a callsign. Returns null on any failure. */
export async function lookupRoute(callsign: string): Promise<RouteRecord | null> {
  const cs = callsign.trim().toUpperCase();
  if (!cs || cs.length < 4) return null;
  // Skip lookups for callsigns that aren't scheduled airlines (all-letter
  // registration-style callsigns like "N123AB" are private/GA and won't be
  // in the route DB).
  if (!/^[A-Z]{3}\d/.test(cs)) return null;

  const now = Date.now();
  const cached = cache.get(cs);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const existing = inflight.get(cs);
  if (existing) return existing;

  const p = fetchHexdb(cs).then((v) => {
    cache.set(cs, {
      value: v,
      expiresAt: now + (v ? HIT_TTL_MS : MISS_TTL_MS),
    });
    inflight.delete(cs);
    return v;
  });
  inflight.set(cs, p);
  return p;
}

/**
 * Enrich a batch of flights in parallel. Modifies each flight object in
 * place, setting `origin` and `destination` when a route is found.
 * Concurrency is bounded to avoid blowing out the connection pool.
 */
export async function enrichRoutes<T extends { callsign: string | null; origin: string | null; destination: string | null }>(
  flights: T[],
): Promise<void> {
  const CONCURRENCY = 8;
  const queue = flights.filter((f) => f.callsign);
  let i = 0;
  async function worker() {
    while (i < queue.length) {
      const idx = i++;
      const f = queue[idx];
      const route = await lookupRoute(f.callsign!);
      if (route) {
        f.origin = route.origin;
        f.destination = route.destination;
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, queue.length) }, () => worker()),
  );
}
