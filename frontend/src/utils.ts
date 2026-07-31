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
