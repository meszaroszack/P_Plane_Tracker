import { useCallback, useEffect, useRef, useState } from 'react';
import MapView from './components/MapView';
import FlightList from './components/FlightList';
import StatusBar from './components/StatusBar';
import LocationSetup from './components/LocationSetup';
import FlightDetails from './components/FlightDetails';
import HallOfFame from './components/HallOfFame';
import SkyCompass from './components/SkyCompass';
import type { Flight, FlightsResponse, HomeLocation } from './types';
import { installAudioUnlockOnce, playPing, unlockAudio } from './audio';
import { computeApproach } from './utils';
import { loadSightings, recordSightings } from './sightings';
import { announceFlight, initVoice, isVoiceSupported, setVoiceEnabled, speak } from './voice';

const POLL_INTERVAL_MS = 15_000;
const STORAGE_KEY = 'plane-tracker.home';
const SOUND_KEY = 'plane-tracker.sound';
const VOICE_KEY = 'plane-tracker.voice';
// How long to keep a "brand-new tail" banner on screen after it appears.
const NEW_TAIL_BANNER_MS = 20_000;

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

function loadStoredBool(key: string, def: boolean): boolean {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? def : raw === 'true';
  } catch {
    return def;
  }
}

export default function App() {
  const [home, setHome] = useState<HomeLocation | null>(loadStoredHome);
  const [data, setData] = useState<FlightsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [showLocation, setShowLocation] = useState(false);
  const [showLogbook, setShowLogbook] = useState(false);
  const [showSkyCompass, setShowSkyCompass] = useState(false);
  const [skyPinnedId, setSkyPinnedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Flight | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => loadStoredBool(SOUND_KEY, true));
  const [voiceEnabled, setVoiceEnabledState] = useState<boolean>(() => loadStoredBool(VOICE_KEY, false));
  const [brandNewFlight, setBrandNewFlight] = useState<Flight | null>(null);
  const [sightingsVersion, setSightingsVersion] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  // Track which flights we've already seen inside the radius so we only ping
  // once per plane, not on every 15 s poll.
  const seenIdsRef = useRef<Set<string>>(new Set());
  const firstFetchRef = useRef(true);
  const sightingsRef = useRef(loadSightings());
  const bannerTimerRef = useRef<number | null>(null);

  // Set up the browser gesture-unlock for the AudioContext + init voices list.
  useEffect(() => {
    installAudioUnlockOnce();
    initVoice();
  }, []);

  // Keep the voice module's local flag synced with React state.
  useEffect(() => {
    setVoiceEnabled(voiceEnabled);
  }, [voiceEnabled]);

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

        // Which effective home did we search around? (Prefer whatever the
        // server echoed back so client + server agree on math.)
        const effectiveHome: HomeLocation | null = h || body.home || null;

        // Sightings registry: log every in-radius tail, learn about brand-new ones.
        const { updated, brandNew } = recordSightings(body.flights || [], sightingsRef.current);
        sightingsRef.current = updated;
        if (brandNew.length > 0) setSightingsVersion((v) => v + 1);

        // New-plane detection (per-session, for the chirp).
        const withinIds = new Set(
          (body.flights || []).filter((f) => f.withinRadius).map((f) => f.id),
        );
        const newlyEntered: Flight[] = firstFetchRef.current
          ? []
          : (body.flights || []).filter(
              (f) => f.withinRadius && !seenIdsRef.current.has(f.id),
            );
        if (newlyEntered.length > 0 && soundEnabled) {
          playPing();
        }

        // Voice announcements: prioritize brand-new tails, then just-entered planes.
        if (voiceEnabled && !firstFetchRef.current) {
          const brandNewSet = new Set(brandNew.map((f) => f.id));
          const spoken = new Set<string>();

          for (const f of brandNew) {
            const approach = effectiveHome
              ? computeApproach(f.latitude, f.longitude, f.headingDegrees, f.speedKnots, effectiveHome.latitude, effectiveHome.longitude)
              : null;
            announceFlight(f, {
              note: 'New tail spotted',
              bearing: approach && !approach.hasPassed ? approach.cardinal : undefined,
              priority: true,
            });
            spoken.add(f.id);
          }
          // Then up to 2 other newly-entered planes to avoid a wall of speech.
          for (const f of newlyEntered) {
            if (spoken.size >= 3) break;
            if (spoken.has(f.id) || brandNewSet.has(f.id)) continue;
            const approach = effectiveHome
              ? computeApproach(f.latitude, f.longitude, f.headingDegrees, f.speedKnots, effectiveHome.latitude, effectiveHome.longitude)
              : null;
            announceFlight(f, {
              bearing: approach && !approach.hasPassed ? approach.cardinal : undefined,
            });
            spoken.add(f.id);
          }
        }

        // Brand-new tail banner (show the highest-count / rarest first).
        if (brandNew.length > 0 && !firstFetchRef.current) {
          setBrandNewFlight(brandNew[0]);
          if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
          bannerTimerRef.current = window.setTimeout(() => setBrandNewFlight(null), NEW_TAIL_BANNER_MS);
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
    [soundEnabled, voiceEnabled],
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

  const toggleVoice = () => {
    setVoiceEnabledState((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(VOICE_KEY, String(next));
      } catch {}
      // Immediate preview so the user can hear what it sounds like.
      if (next && isVoiceSupported()) {
        // Also unlock the audio context because voice + chirp share the gesture.
        unlockAudio();
        setVoiceEnabled(true);
        setTimeout(() => speak('Voice announcements enabled.', true), 50);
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
        voiceEnabled={voiceEnabled}
        onToggleVoice={toggleVoice}
        voiceSupported={isVoiceSupported()}
        onOpenLogbook={() => setShowLogbook(true)}
        onOpenSkyCompass={() => setShowSkyCompass(true)}
      />
      <div className="body">
        {home ? (
          <MapView home={home} flights={data?.flights ?? []} onSelect={setSelected} />
        ) : (
          <div className="map-wrap" />
        )}
        <FlightList
          flights={data?.flights ?? []}
          home={home}
          onSelect={(f) => {
            // If sky compass is open, tapping a plane pins it as the target
            // instead of opening the details modal.
            if (showSkyCompass) {
              setSkyPinnedId(f.id);
            } else {
              setSelected(f);
            }
          }}
        />
      </div>

      {brandNewFlight && (
        <div className="new-tail-banner" onClick={() => setSelected(brandNewFlight)}>
          <div className="new-tail-sparkle">✨</div>
          <div>
            <div className="new-tail-label">New tail spotted for the first time</div>
            <div className="new-tail-id">
              {brandNewFlight.callsign || brandNewFlight.registration || brandNewFlight.icao24}
              {brandNewFlight.aircraftDesc && (
                <span className="new-tail-type"> · {brandNewFlight.aircraftDesc}</span>
              )}
            </div>
          </div>
          <button
            className="new-tail-dismiss"
            onClick={(e) => {
              e.stopPropagation();
              setBrandNewFlight(null);
            }}
          >
            ×
          </button>
        </div>
      )}

      {showLocation && home && (
        <LocationSetup
          initial={home}
          canCancel
          onCancel={() => setShowLocation(false)}
          onSave={saveHome}
        />
      )}
      {showLogbook && (
        <HallOfFame version={sightingsVersion} onClose={() => setShowLogbook(false)} onCleared={() => setSightingsVersion((v) => v + 1)} />
      )}
      {showSkyCompass && home && (
        <SkyCompass
          flights={data?.flights ?? []}
          home={home}
          pinnedFlightId={skyPinnedId}
          onClose={() => { setShowSkyCompass(false); setSkyPinnedId(null); }}
          onUnpin={() => setSkyPinnedId(null)}
        />
      )}
      <FlightDetails flight={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
