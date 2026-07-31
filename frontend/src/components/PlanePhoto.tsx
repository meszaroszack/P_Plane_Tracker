import { useEffect, useRef, useState } from 'react';
import type { Flight } from '../types';

/**
 * Lazy-loaded photo of one aircraft. Fetches from /api/photo?reg=… only
 * when the component scrolls into view (IntersectionObserver). Responses
 * are cached in sessionStorage so tab-switches don't retrigger fetches.
 *
 * Falls back to a generated SVG silhouette (color-coded by aircraft type
 * category) when the API has no photo. Never shows a broken image.
 */

interface PhotoResp {
  photoUrl: string | null;
  thumbnailUrl?: string | null;
  linkUrl?: string;
  photographer?: string | null;
  source?: string;
}

const memoryCache = new Map<string, PhotoResp>();
const inflight = new Map<string, Promise<PhotoResp>>();

function cacheKey(f: Flight): string | null {
  const r = (f.registration || '').trim().toUpperCase();
  const h = (f.icao24 || '').trim().toLowerCase();
  if (r) return `r:${r}`;
  if (h) return `h:${h}`;
  return null;
}

function readSession(key: string): PhotoResp | null {
  try {
    const raw = sessionStorage.getItem(`photo:${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && (parsed.photoUrl === null || typeof parsed.photoUrl === 'string')) {
      return parsed;
    }
  } catch {}
  return null;
}

function writeSession(key: string, value: PhotoResp) {
  try {
    sessionStorage.setItem(`photo:${key}`, JSON.stringify(value));
  } catch {}
}

async function fetchPhoto(f: Flight): Promise<PhotoResp> {
  const key = cacheKey(f)!;
  const cached = memoryCache.get(key);
  if (cached) return cached;
  const stored = readSession(key);
  if (stored) {
    memoryCache.set(key, stored);
    return stored;
  }
  const existing = inflight.get(key);
  if (existing) return existing;

  const p = (async () => {
    const params = new URLSearchParams();
    if (f.registration) params.set('reg', f.registration);
    if (f.icao24) params.set('hex', f.icao24);
    try {
      const res = await fetch(`/api/photo?${params.toString()}`);
      const body = (await res.json()) as PhotoResp;
      const normalized: PhotoResp = {
        photoUrl: body?.photoUrl ?? null,
        thumbnailUrl: body?.thumbnailUrl ?? body?.photoUrl ?? null,
        linkUrl: body?.linkUrl,
        photographer: body?.photographer ?? null,
        source: body?.source,
      };
      memoryCache.set(key, normalized);
      writeSession(key, normalized);
      inflight.delete(key);
      return normalized;
    } catch {
      const empty = { photoUrl: null } as PhotoResp;
      memoryCache.set(key, empty);
      inflight.delete(key);
      return empty;
    }
  })();
  inflight.set(key, p);
  return p;
}

/**
 * Silhouette placeholder when no real photo exists. Different shape based on
 * category so a helicopter doesn't look like an airliner.
 */
function Silhouette({ category, size }: { category?: string | null; size: 'small' | 'large' }) {
  const isHelo = /helicopter/i.test(category || '') || /rotorcraft/i.test(category || '');
  const isProp =
    /Light|Small aircraft/i.test(category || '') && !isHelo; // rough
  const color = isHelo ? '#ff9d54' : isProp ? '#89f97b' : '#7cd3ff';
  const bg = size === 'large' ? 240 : 90;
  return (
    <div
      style={{
        width: '100%',
        height: bg,
        background: 'linear-gradient(135deg, #14213d 0%, #0b1020 100%)',
        borderRadius: 6,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 100 60"
        width={size === 'large' ? 200 : 70}
        height={size === 'large' ? 120 : 45}
        style={{ opacity: 0.35, filter: `drop-shadow(0 0 6px ${color}66)` }}
      >
        {isHelo ? (
          <>
            <ellipse cx="50" cy="35" rx="18" ry="8" fill={color} />
            <rect x="48" y="15" width="4" height="20" fill={color} />
            <rect x="10" y="14" width="80" height="2" fill={color} opacity="0.5" />
            <rect x="82" y="30" width="12" height="4" fill={color} />
          </>
        ) : (
          <path
            fill={color}
            d="M50 8 L58 34 L92 40 L92 46 L58 46 L54 58 L46 58 L42 46 L8 46 L8 40 L42 34 Z"
          />
        )}
      </svg>
    </div>
  );
}

interface Props {
  flight: Flight;
  size?: 'small' | 'large';
  showCredit?: boolean;
}

export function PlanePhoto({ flight, size = 'small', showCredit = false }: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [photo, setPhoto] = useState<PhotoResp | null>(() => {
    const k = cacheKey(flight);
    if (!k) return null;
    return memoryCache.get(k) || readSession(k);
  });
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Reset when the flight changes.
    const k = cacheKey(flight);
    if (!k) {
      setPhoto(null);
      return;
    }
    setPhoto(memoryCache.get(k) || readSession(k) || null);
  }, [flight.id]);

  useEffect(() => {
    if (!ref.current || visible) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            io.disconnect();
            break;
          }
        }
      },
      { rootMargin: '200px' },
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible || photo) return;
    let mounted = true;
    fetchPhoto(flight).then((r) => {
      if (mounted) setPhoto(r);
    });
    return () => {
      mounted = false;
    };
  }, [visible, flight.id]);

  const showImg = photo?.photoUrl;
  const height = size === 'large' ? 240 : 90;

  return (
    <div ref={ref} style={{ position: 'relative', width: '100%' }}>
      {showImg ? (
        <img
          src={photo!.photoUrl!}
          alt={`${flight.aircraftDesc || flight.aircraftType || 'Aircraft'}${flight.registration ? ` (${flight.registration})` : ''}`}
          loading="lazy"
          style={{
            width: '100%',
            height,
            objectFit: 'cover',
            borderRadius: 6,
            display: 'block',
            background: '#0b1020',
          }}
          onError={() => {
            // Reset to placeholder if the CDN link ever breaks.
            const k = cacheKey(flight);
            if (k) {
              const empty = { photoUrl: null };
              memoryCache.set(k, empty);
              writeSession(k, empty);
            }
            setPhoto({ photoUrl: null });
          }}
        />
      ) : (
        <Silhouette category={flight.category} size={size} />
      )}
      {showCredit && photo?.photographer && (
        <a
          href={photo.linkUrl}
          target="_blank"
          rel="noreferrer"
          style={{
            position: 'absolute',
            bottom: 4,
            right: 6,
            fontSize: 10,
            color: 'rgba(255,255,255,0.7)',
            textShadow: '0 0 4px rgba(0,0,0,0.9)',
            textDecoration: 'none',
          }}
        >
          © {photo.photographer}
        </a>
      )}
    </div>
  );
}

export default PlanePhoto;
