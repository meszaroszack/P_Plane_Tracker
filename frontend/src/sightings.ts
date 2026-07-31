/**
 * Local sightings registry — the app's "logbook".
 *
 * Every unique aircraft (keyed by ICAO24 hex, falling back to registration
 * or callsign) is recorded with: first-seen timestamp, last-seen timestamp,
 * sighting count, and a snapshot of best-known identity fields (registration,
 * type, operator, callsign) so the hall-of-fame can display them without
 * needing the plane to be currently in radius.
 *
 * Persisted to localStorage. All data stays on the user's device.
 */

import type { Flight } from './types';

const STORAGE_KEY = 'plane-tracker.sightings.v1';
// Cap the registry so localStorage never blows up. We keep the N most-recently
// seen aircraft. 5000 tails is well over a year of ATL traffic for a home.
const MAX_ENTRIES = 5000;

export interface SightingEntry {
  key: string;                   // stable id
  icao24: string | null;
  registration: string | null;
  callsign: string | null;
  aircraftType: string | null;   // ICAO type code (B738, A320, …)
  aircraftDesc: string | null;   // human description
  operator: string | null;
  category: string | null;
  isMilitary: boolean;
  firstSeen: number;             // epoch ms
  lastSeen: number;              // epoch ms
  count: number;                 // number of times we've seen this tail cross radius
}

export type SightingsMap = Record<string, SightingEntry>;

export function sightingKey(f: Flight): string | null {
  const hex = (f.icao24 || '').trim().toLowerCase();
  if (hex) return `h:${hex}`;
  const reg = (f.registration || '').trim().toUpperCase();
  if (reg) return `r:${reg}`;
  const cs = (f.callsign || '').trim().toUpperCase();
  if (cs) return `c:${cs}`;
  return null;
}

export function loadSightings(): SightingsMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed as SightingsMap;
  } catch {}
  return {};
}

function persist(map: SightingsMap) {
  try {
    // Enforce cap: if oversized, keep the MAX_ENTRIES most-recently-seen.
    const keys = Object.keys(map);
    if (keys.length > MAX_ENTRIES) {
      const sorted = keys
        .map((k) => [k, map[k].lastSeen] as [string, number])
        .sort((a, b) => b[1] - a[1])
        .slice(0, MAX_ENTRIES);
      const trimmed: SightingsMap = {};
      for (const [k] of sorted) trimmed[k] = map[k];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
      return;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {}
}

/**
 * Update the registry with the current batch of in-radius flights.
 * Returns the list of flights that are brand-new (first sighting ever).
 */
export function recordSightings(
  flights: Flight[],
  map: SightingsMap,
): { updated: SightingsMap; brandNew: Flight[] } {
  const now = Date.now();
  const brandNew: Flight[] = [];
  const next: SightingsMap = { ...map };
  for (const f of flights) {
    if (!f.withinRadius) continue;
    const key = sightingKey(f);
    if (!key) continue;
    const existing = next[key];
    if (!existing) {
      brandNew.push(f);
      next[key] = {
        key,
        icao24: f.icao24 ?? null,
        registration: f.registration ?? null,
        callsign: f.callsign ?? null,
        aircraftType: f.aircraftType ?? null,
        aircraftDesc: f.aircraftDesc ?? null,
        operator: f.operator ?? null,
        category: f.category ?? null,
        isMilitary: !!f.isMilitary,
        firstSeen: now,
        lastSeen: now,
        count: 1,
      };
    } else {
      next[key] = {
        ...existing,
        // Fill in any fields we now know that we didn't before.
        registration: existing.registration || f.registration || null,
        callsign: existing.callsign || f.callsign || null,
        aircraftType: existing.aircraftType || f.aircraftType || null,
        aircraftDesc: existing.aircraftDesc || f.aircraftDesc || null,
        operator: existing.operator || f.operator || null,
        category: existing.category || f.category || null,
        isMilitary: existing.isMilitary || !!f.isMilitary,
        lastSeen: now,
        count: existing.count + 1,
      };
    }
  }
  persist(next);
  return { updated: next, brandNew };
}

/** Wipe the entire logbook. Used by the "Clear" button. */
export function clearSightings(): SightingsMap {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {}
  return {};
}

/** Rank the most-frequent tails. Returns top N by count, ties broken by recency. */
export function topByCount(map: SightingsMap, n: number): SightingEntry[] {
  return Object.values(map)
    .sort((a, b) => b.count - a.count || b.lastSeen - a.lastSeen)
    .slice(0, n);
}

export function totalEntries(map: SightingsMap): number {
  return Object.keys(map).length;
}
