/**
 * Aircraft photo lookup via Planespotters.net.
 *
 * https://www.planespotters.net/photo/api  (free, no auth, requires a
 * descriptive User-Agent header).
 *
 * Preferred endpoint: /pub/photos/reg/<REG>  (registration lookup, reliable).
 * Fallback:           /pub/photos/hex/<HEX>  (ICAO24 hex, spottier coverage).
 *
 * Photos are cached in-memory for 24 h; misses cached for 6 h. The URL
 * returned points directly to Planespotters' thumbnail_large CDN
 * (t.plnspttrs.net) so the browser renders it without proxying through us.
 */

import * as https from 'https';

const httpsAgent = new https.Agent({ keepAlive: true, family: 4 });

const HIT_TTL_MS = 24 * 60 * 60 * 1000;
const MISS_TTL_MS = 6 * 60 * 60 * 1000;

// Planespotters asks for a descriptive UA that identifies the app + contact.
const USER_AGENT =
  'P_Plane_Tracker/1.0 (+https://github.com/meszaroszack/P_Plane_Tracker)';

export interface PhotoRecord {
  thumbnailUrl: string;      // ~200x133
  photoUrl: string;          // ~420x280 (thumbnail_large)
  linkUrl: string;           // page on planespotters.net
  photographer: string | null;
  source: 'planespotters' | 'model_fallback';
}

interface CacheEntry {
  value: PhotoRecord | null;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<PhotoRecord | null>>();

function getJson(url: string, timeoutMs = 4000): Promise<any> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      req.destroy();
      resolve(null);
    }, timeoutMs);
    const req = https.get(
      url,
      {
        agent: httpsAgent,
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json',
        },
      },
      (res) => {
        if (res.statusCode !== 200) {
          clearTimeout(timer);
          res.resume();
          resolve(null);
          return;
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (c) => (body += c));
        res.on('end', () => {
          clearTimeout(timer);
          try {
            resolve(JSON.parse(body));
          } catch {
            resolve(null);
          }
        });
        res.on('error', () => {
          clearTimeout(timer);
          resolve(null);
        });
      },
    );
    req.on('error', () => {
      clearTimeout(timer);
      resolve(null);
    });
  });
}

function parsePlanespotters(data: any): PhotoRecord | null {
  const first = data?.photos?.[0];
  if (!first) return null;
  const photoUrl =
    first?.thumbnail_large?.src || first?.thumbnail?.src || null;
  const thumbnailUrl = first?.thumbnail?.src || photoUrl;
  if (!photoUrl) return null;
  return {
    thumbnailUrl,
    photoUrl,
    linkUrl: first?.link || 'https://www.planespotters.net/',
    photographer: first?.photographer || null,
    source: 'planespotters',
  };
}

/**
 * Look up a photo for one aircraft. Tries registration first (reliable), then
 * hex (spottier). Returns null when nothing is found; the frontend renders a
 * model-based silhouette in that case.
 */
export async function lookupPhoto(
  registration: string | null | undefined,
  icao24: string | null | undefined,
): Promise<PhotoRecord | null> {
  const reg = (registration || '').trim().toUpperCase();
  const hex = (icao24 || '').trim().toLowerCase();
  const key = reg ? `r:${reg}` : hex ? `h:${hex}` : '';
  if (!key) return null;

  const now = Date.now();
  const cached = cache.get(key);
  if (cached && cached.expiresAt > now) return cached.value;

  const existing = inflight.get(key);
  if (existing) return existing;

  const p = (async () => {
    let record: PhotoRecord | null = null;
    if (reg) {
      const data = await getJson(
        `https://api.planespotters.net/pub/photos/reg/${encodeURIComponent(reg)}`,
      );
      record = parsePlanespotters(data);
    }
    if (!record && hex) {
      const data = await getJson(
        `https://api.planespotters.net/pub/photos/hex/${encodeURIComponent(hex)}`,
      );
      record = parsePlanespotters(data);
    }
    cache.set(key, {
      value: record,
      expiresAt: now + (record ? HIT_TTL_MS : MISS_TTL_MS),
    });
    inflight.delete(key);
    return record;
  })();
  inflight.set(key, p);
  return p;
}
