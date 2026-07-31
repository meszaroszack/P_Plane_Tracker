import { useCallback, useEffect, useRef, useState } from 'react';
import MapView from './components/MapView';
import FlightList from './components/FlightList';
import StatusBar from './components/StatusBar';
import LocationSetup from './components/LocationSetup';
import FlightDetails from './components/FlightDetails';
import type { Flight, FlightsResponse, HomeLocation } from './types';
import { installAudioUnlockOnce, playPing, unlockAudio } from './audio';

const POLL_INTERVAL_MS = 15_000;
const STORAGE_KEY = 'plane-tracker.home';
const SOUND_KEY = 'plane-tracker.sound';

function loadStoredHome(): HomeLocation | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      typeof parsed?.latitude === 'number' &&
      typeof parsed?.longitude === 'number' &&
      typeof parsed?.radiusMiles === 'number'
    ) {
      return parsed;
    }
  } catch {}
  return null;
}

function loadStoredSound(): boolean {
  try {
    const raw = localStorage.getItem(SOUND_KEY);
    // Default: on.
    return raw == null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export default function App() {
  const [home, setHome] = useState<HomeLocation | null>(loadStoredHome);
  const [data, setData] = useState<FlightsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [showLocation, setShowLocation] = useState(false);
  const [selected, setSelected] = useState<Flight | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(loadStoredSound);
  const abortRef = useRef<AbortController | null>(null);

  // Track which flights we've already seen inside the radius so we only ping
  // once per plane, not on every 15 s poll.
  const seenIdsRef = useRef<Set<string>>(new Set());
  const firstFetchRef = useRef(true);

  // Set up the browser gesture-unlock for the AudioContext.
  useEffect(() => {
    installAudioUnlockOnce();
  }, []);

  const fetchFlights = useCallback(
    async (h: HomeLocation | null) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setLoading(true);
      try {
        const qs = h
          ? `?lat=${h.latitude}&lng=${h.longitude}&radius=${h.radiusMiles}`
          : '';
        const res = await fetch(`/api/flights${qs}`, { signal: ctrl.signal });
        const body = (await res.json()) as FlightsResponse;
        setData(body);
        if (!h && body.home) {
          setHome(body.home);
        }

        // New-plane detection. We only ping for flights actually inside the
        // radius, and we skip the very first fetch (so we don't blast a
        // sound for every plane already visible when the dashboard loads).
        const withinIds = new Set(
          (body.flights || []).filter((f) => f.withinRadius).map((f) => f.id),
        );
        if (!firstFetchRef.current) {
          const newlyEntered: Flight[] = (body.flights || []).filter(
            (f) => f.withinRadius && !seenIdsRef.current.has(f.id),
          );
          if (newlyEntered.length > 0 && soundEnabled) {
            playPing();
          }
        }
        seenIdsRef.current = withinIds;
        firstFetchRef.current = false;
      } catch (err) {
        if ((err as any)?.name !== 'AbortError') {
          console.warn('fetch failed:', err);
        }
      } finally {
        setLoading(false);
      }
    },
    [soundEnabled],
  );

  // Initial + polling
  useEffect(() => {
    fetchFlights(home);
    const id = setInterval(() => fetchFlights(home), POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [home, fetchFlights]);

  const saveHome = (h: HomeLocation) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(h));
    setHome(h);
    setShowLocation(false);
    // Radius or location changed — forget "seen" set so we don't ping planes
    // that were already visible under the old settings.
    seenIdsRef.current = new Set();
    firstFetchRef.current = true;
  };

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SOUND_KEY, String(next));
      } catch {}
      if (next) {
        // First user click also unlocks audio + plays a preview.
        unlockAudio();
        playPing();
      }
      return next;
    });
  };

  return (
    <div className="app">
      <StatusBar
        data={data}
        loading={loading}
        onEditLocation={() => setShowLocation(true)}
        currentRadius={home?.radiusMiles}
        onQuickRadius={(miles) => {
          if (!home) return;
          saveHome({ ...home, radiusMiles: miles });
        }}
        soundEnabled={soundEnabled}
        onToggleSound={toggleSound}
      />
      <div className="body">
        {home ? (
          <MapView home={home} flights={data?.flights ?? []} onSelect={setSelected} />
        ) : (
          <div className="map-wrap" />
        )}
        <FlightList flights={data?.flights ?? []} onSelect={setSelected} />
      </div>
      {showLocation && home && (
        <LocationSetup
          initial={home}
          canCancel
          onCancel={() => setShowLocation(false)}
          onSave={saveHome}
        />
      )}
      <FlightDetails flight={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
