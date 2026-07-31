import { Router, Request, Response } from 'express';
import { waterfallProvider } from '../apiClient';
import { config } from '../utils/config';
import { enrichRoutes } from '../utils/routeLookup';
import { Flight, FlightsResponse, HomeLocation } from '../types';

/**
 * Simple in-memory cache keyed by "lat,lng,radius,provider" so that
 * multiple TVs pointed at slightly different views all share throttling.
 */
interface CacheEntry {
  fetchedAt: number;
  flights: Flight[];
  provider: string;
}
const cache = new Map<string, CacheEntry>();
let lastSuccess: { at: number; provider: string } | null = null;

function cacheKey(home: HomeLocation, provider: string) {
  return `${home.latitude.toFixed(4)},${home.longitude.toFixed(4)},${home.radiusMiles},${provider}`;
}

function parseHome(req: Request): HomeLocation {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  const radius = Number(req.query.radius);
  const home: HomeLocation = {
    latitude: Number.isFinite(lat) ? lat : config.home.latitude,
    longitude: Number.isFinite(lng) ? lng : config.home.longitude,
    radiusMiles: Number.isFinite(radius) && radius > 0 ? radius : config.home.radiusMiles,
  };
  // Clamp radius to something reasonable (0.5 – 250 miles).
  home.radiusMiles = Math.min(Math.max(home.radiusMiles, 0.5), 250);
  return home;
}

const router = Router();

router.get('/', async (req: Request, res: Response) => {
  const home = parseHome(req);
  const provider = waterfallProvider;
  const key = cacheKey(home, provider.name);
  const now = Date.now();

  const cached = cache.get(key);
  if (cached && now - cached.fetchedAt < config.cacheTtlSeconds * 1000) {
    const body: FlightsResponse = {
      flights: cached.flights,
      updatedAt: new Date(cached.fetchedAt).toISOString(),
      stale: false,
      provider: cached.provider,
      home,
    };
    res.json(body);
    return;
  }

  try {
    const flights = await provider.fetchFlightsNear(home);
    const actualProvider =
      (provider as any).lastProvider || provider.name;
    // Enrich with origin/destination when the ADS-B feed didn't provide it.
    // Only look up flights inside the radius to keep the lookup batch small.
    const missingRoute = flights.filter(
      (f) => f.withinRadius && (!f.origin || !f.destination) && f.callsign,
    );
    if (missingRoute.length > 0) {
      try {
        // Bounded to 3 s total so a slow route service can never delay the
        // main response — flights will still render, just without origin/dest.
        await Promise.race([
          enrichRoutes(missingRoute),
          new Promise<void>((r) => setTimeout(r, 3000)),
        ]);
      } catch {
        // Fail-open: origin/destination just stay null.
      }
    }
    cache.set(key, { fetchedAt: now, flights, provider: actualProvider });
    lastSuccess = { at: now, provider: actualProvider };
    const body: FlightsResponse = {
      flights,
      updatedAt: new Date(now).toISOString(),
      stale: false,
      provider: actualProvider,
      home,
    };
    res.json(body);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Upstream error';
    console.warn('[flights] provider error:', message);
    if (cached) {
      const body: FlightsResponse = {
        flights: cached.flights,
        updatedAt: new Date(cached.fetchedAt).toISOString(),
        stale: true,
        error: message,
        provider: cached.provider,
        home,
      };
      res.json(body);
      return;
    }
    const body: FlightsResponse = {
      flights: [],
      updatedAt: new Date(now).toISOString(),
      error: message,
      provider: provider.name,
      home,
    };
    res.status(503).json(body);
  }
});

export function getLastSuccess() {
  return lastSuccess;
}

export default router;
