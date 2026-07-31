/**
 * aviationstack client (backup provider).
 *
 * Docs: https://aviationstack.com/documentation
 *
 * Endpoint: GET https://api.aviationstack.com/v1/flights?access_key=...
 *
 * Notes / gotchas:
 *  - The free tier does NOT support HTTPS (paid plans do). We use HTTP to keep
 *    the free tier working; upgrade to HTTPS by setting AVIATIONSTACK_USE_HTTPS=1.
 *  - There is no bbox parameter; we fetch a page of active flights and filter
 *    client-side. This is coarse and burns quota fast — use as a fallback only.
 *  - `live` is null for many records; we skip anything without live lat/lng.
 *  - Field docs:
 *      flight.iata / flight.icao / flight.number
 *      airline.name
 *      departure.airport / arrival.airport
 *      live.latitude / live.longitude / live.altitude (meters)
 *      live.speed_horizontal (km/h) / live.direction (deg)
 *      live.updated (ISO 8601)
 */

import { Flight, FlightDataProvider, HomeLocation } from '../types';
import { config } from '../utils/config';
import { distanceFromHome } from '../utils/distance';
import { fetchWithTimeout } from '../utils/http';

const METERS_TO_FEET = 3.28084;
const KMH_TO_KNOTS = 0.539957;

interface AviationstackFlight {
  flight_date?: string;
  flight_status?: string;
  departure?: { airport?: string | null; iata?: string | null };
  arrival?: { airport?: string | null; iata?: string | null };
  airline?: { name?: string | null; iata?: string | null };
  flight?: { number?: string | null; iata?: string | null; icao?: string | null };
  aircraft?: { registration?: string | null; icao24?: string | null };
  live?: {
    updated?: string;
    latitude?: number;
    longitude?: number;
    altitude?: number;
    direction?: number;
    speed_horizontal?: number;
    is_ground?: boolean;
  } | null;
}

export const aviationstackProvider: FlightDataProvider = {
  name: 'aviationstack',
  async fetchFlightsNear(home: HomeLocation): Promise<Flight[]> {
    const key = config.aviationstack.apiKey;
    if (!key) throw new Error('AVIATIONSTACK_API_KEY is not set');

    const scheme = process.env.AVIATIONSTACK_USE_HTTPS === '1' ? 'https' : 'http';
    const url =
      `${scheme}://api.aviationstack.com/v1/flights` +
      `?access_key=${encodeURIComponent(key)}` +
      `&flight_status=active&limit=100`;

    const res = await fetchWithTimeout(
      url,
      { headers: { Accept: 'application/json' } },
      config.externalTimeoutMs,
    );
    if (!res.ok) {
      throw new Error(`aviationstack ${res.status}`);
    }
    const json = (await res.json()) as { data?: AviationstackFlight[] };
    const rows = Array.isArray(json.data) ? json.data : [];

    const flights: Flight[] = [];
    for (const r of rows) {
      const live = r.live;
      if (!live || live.latitude == null || live.longitude == null) continue;
      const distance = distanceFromHome(home, live.latitude, live.longitude);
      if (distance > home.radiusMiles) continue;

      flights.push({
        id: `avs:${r.flight?.icao || r.flight?.iata || r.aircraft?.icao24 || `${live.latitude},${live.longitude}`}`,
        callsign: r.flight?.icao || r.flight?.iata || null,
        airline: r.airline?.name || r.airline?.iata || null,
        flightNumber: r.flight?.number || null,
        origin: r.departure?.iata || r.departure?.airport || null,
        destination: r.arrival?.iata || r.arrival?.airport || null,
        latitude: live.latitude,
        longitude: live.longitude,
        altitudeFeet:
          live.altitude != null ? Math.round(live.altitude * METERS_TO_FEET) : null,
        speedKnots:
          live.speed_horizontal != null
            ? Math.round(live.speed_horizontal * KMH_TO_KNOTS)
            : null,
        headingDegrees: live.direction ?? null,
        timestamp: live.updated || new Date().toISOString(),
        distanceFromHomeMiles: Math.round(distance * 10) / 10,
        withinRadius: true,
      });
    }
    flights.sort(
      (a, b) => (a.distanceFromHomeMiles ?? 1e9) - (b.distanceFromHomeMiles ?? 1e9),
    );
    return flights;
  },
};
