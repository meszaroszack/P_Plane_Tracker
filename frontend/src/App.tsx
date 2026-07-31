import { useCallback, useEffect, useRef, useState } from 'react';
import MapView from './components/MapView';
import FlightList from './components/FlightList';
import StatusBar from './components/StatusBar';
import LocationSetup from './components/LocationSetup';
import type { FlightsResponse, HomeLocation } from './types';

const POLL_INTERVAL_MS = 15_000;
const STORAGE_KEY = 'plane-tracker.home';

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

export default function App() {
  const [home, setHome] = useState<HomeLocation | null>(loadStoredHome);
  const [data, setData] = useState<FlightsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [showLocation, setShowLocation] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // First fetch discovers the backend's default home if none stored locally.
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
      } catch (err) {
        if ((err as any)?.name !== 'AbortError') {
          console.warn('fetch failed:', err);
        }
      } finally {
        setLoading(false);
      }
    },
    [],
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
      />
      <div className="body">
        {home ? (
          <MapView home={home} flights={data?.flights ?? []} />
        ) : (
          <div className="map-wrap" />
        )}
        <FlightList flights={data?.flights ?? []} />
      </div>
      {showLocation && home && (
        <LocationSetup
          initial={home}
          canCancel
          onCancel={() => setShowLocation(false)}
          onSave={saveHome}
        />
      )}
    </div>
  );
}
