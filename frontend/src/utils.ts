import type { Flight } from './types';

export function altitudeBand(alt: number | null): 'low' | 'mid' | 'high' {
  if (alt == null) return 'mid';
  if (alt < 10_000) return 'low';
  if (alt < 20_000) return 'mid';
  return 'high';
}

export function cardinal(heading: number | null): string {
  if (heading == null) return '—';
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round(((heading % 360) / 45)) % 8;
  return dirs[idx];
}

export function displayId(f: Flight): string {
  if (f.callsign) return f.callsign;
  if (f.airline && f.flightNumber) return `${f.airline}${f.flightNumber}`;
  return f.id.split(':').pop() || 'Unknown';
}

export function roundAlt(alt: number | null): string {
  if (alt == null) return '—';
  return `${(Math.round(alt / 100) * 100).toLocaleString()} ft`;
}

export function formatDist(mi: number | null): string {
  if (mi == null) return '—';
  return `${mi.toFixed(1)} mi`;
}

// ---------------------------------------------------------------
// Closest-approach geometry.
//
// Given the plane's current lat/lng, ground-track heading (degrees
// true), and ground speed (knots), predict when and where it will
// make its closest pass to the observer at (homeLat, homeLng).
//
// This is the flat-earth (equirectangular) approximation, which is
// well under 1 % error inside a 50 mi radius — plenty for a spotter.
// ---------------------------------------------------------------

export interface Approach {
  etaSeconds: number;           // seconds until closest approach; negative = already passed
  distanceMiles: number;        // perpendicular distance at that closest point
  bearingFromHomeDeg: number;   // where in the sky (0=N, 90=E, …) it will be at closest
  cardinal: string;             // human-friendly bearing ("NE", "WSW", …)
  hasPassed: boolean;
}

const MI_PER_DEG_LAT = 69.0;                 // ~= 60 nm/deg
const KT_TO_MPH = 1.15078;

function cardinal16(bearing: number): string {
  const dirs = [
    'N', 'NNE', 'NE', 'ENE',
    'E', 'ESE', 'SE', 'SSE',
    'S', 'SSW', 'SW', 'WSW',
    'W', 'WNW', 'NW', 'NNW',
  ];
  const idx = Math.round((((bearing % 360) + 360) % 360) / 22.5) % 16;
  return dirs[idx];
}

export function computeApproach(
  planeLat: number,
  planeLng: number,
  headingDeg: number | null | undefined,
  speedKnots: number | null | undefined,
  homeLat: number,
  homeLng: number,
): Approach | null {
  if (
    headingDeg == null ||
    speedKnots == null ||
    speedKnots < 5 ||
    !isFinite(planeLat) ||
    !isFinite(planeLng)
  ) {
    return null;
  }

  // Project into a local X/Y plane centered on home, in miles.
  const miPerDegLng = MI_PER_DEG_LAT * Math.cos((homeLat * Math.PI) / 180);
  const px = (planeLng - homeLng) * miPerDegLng;   // east+
  const py = (planeLat - homeLat) * MI_PER_DEG_LAT; // north+

  // Velocity vector: heading 0 = north, 90 = east. Speed in mi/hr.
  const speedMph = speedKnots * KT_TO_MPH;
  const rad = (headingDeg * Math.PI) / 180;
  const vx = speedMph * Math.sin(rad);  // east+
  const vy = speedMph * Math.cos(rad);  // north+

  // Closest-approach time: minimize |p + v·t|^2 -> t = -(p·v) / (v·v).
  const vv = vx * vx + vy * vy;
  if (vv <= 1e-9) return null;
  const tHours = -(px * vx + py * vy) / vv;

  const cx = px + vx * tHours;
  const cy = py + vy * tHours;
  const distMiles = Math.sqrt(cx * cx + cy * cy);

  // Bearing from home to that closest point (0 = N, 90 = E).
  let bearing = (Math.atan2(cx, cy) * 180) / Math.PI;
  if (bearing < 0) bearing += 360;

  return {
    etaSeconds: tHours * 3600,
    distanceMiles: distMiles,
    bearingFromHomeDeg: bearing,
    cardinal: cardinal16(bearing),
    hasPassed: tHours < 0,
  };
}

export function formatEta(seconds: number): string {
  const s = Math.round(seconds);
  const abs = Math.abs(s);
  if (abs < 60) return `${abs}s`;
  const m = Math.floor(abs / 60);
  const rem = abs % 60;
  if (m < 10) return `${m}m ${rem}s`;
  return `${m}m`;
}

// ---------------------------------------------------------------
// Sky-position geometry — where to LOOK from a fixed observer.
//
// Given a plane's lat/lng/altitude and the observer's lat/lng,
// compute:
//   - bearing: compass direction to face (0=N, 90=E, ...)
//   - elevation: tilt angle above horizon (0=level, 90=straight up)
//   - groundDistanceMiles: horizontal ground-track distance
//   - slantDistanceMiles: line-of-sight distance (includes altitude)
//
// Uses the same flat-earth approximation as computeApproach() — well
// under 1 % error inside a 50 mi radius, which is our operating range.
// ---------------------------------------------------------------

export interface SkyPosition {
  bearingDeg: number;          // 0=N, 90=E, 180=S, 270=W
  cardinal: string;            // "NE", "WSW", ...
  elevationDeg: number;        // 0 = horizon, 90 = zenith
  groundDistanceMiles: number;
  slantDistanceMiles: number;
}

const FT_TO_MI = 1 / 5280;

function cardinal16Local(bearing: number): string {
  const dirs = [
    'N', 'NNE', 'NE', 'ENE',
    'E', 'ESE', 'SE', 'SSE',
    'S', 'SSW', 'SW', 'WSW',
    'W', 'WNW', 'NW', 'NNW',
  ];
  const idx = Math.round((((bearing % 360) + 360) % 360) / 22.5) % 16;
  return dirs[idx];
}

export function computeSkyPosition(
  planeLat: number,
  planeLng: number,
  planeAltFt: number | null | undefined,
  homeLat: number,
  homeLng: number,
): SkyPosition | null {
  if (!isFinite(planeLat) || !isFinite(planeLng)) return null;

  const MI_PER_DEG_LAT = 69.0;
  const miPerDegLng = MI_PER_DEG_LAT * Math.cos((homeLat * Math.PI) / 180);
  const dx = (planeLng - homeLng) * miPerDegLng; // east+
  const dy = (planeLat - homeLat) * MI_PER_DEG_LAT; // north+

  const groundDistanceMiles = Math.sqrt(dx * dx + dy * dy);
  // Bearing 0=N, 90=E — atan2(east, north).
  let bearingDeg = (Math.atan2(dx, dy) * 180) / Math.PI;
  if (bearingDeg < 0) bearingDeg += 360;

  const altMi = ((planeAltFt ?? 0) as number) * FT_TO_MI;
  const elevationRad = groundDistanceMiles > 1e-6
    ? Math.atan2(altMi, groundDistanceMiles)
    : Math.PI / 2;
  const elevationDeg = (elevationRad * 180) / Math.PI;
  const slantDistanceMiles = Math.sqrt(
    groundDistanceMiles * groundDistanceMiles + altMi * altMi,
  );

  return {
    bearingDeg,
    cardinal: cardinal16Local(bearingDeg),
    elevationDeg,
    groundDistanceMiles,
    slantDistanceMiles,
  };
}
