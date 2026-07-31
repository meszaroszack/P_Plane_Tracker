import type { FlightsResponse } from '../types';

interface Props {
  data: FlightsResponse | null;
  loading: boolean;
  onEditLocation: () => void;
  onQuickRadius?: (miles: number) => void;
  currentRadius?: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  voiceEnabled: boolean;
  onToggleVoice: () => void;
  voiceSupported: boolean;
  onOpenLogbook: () => void;
  onOpenSkyCompass: () => void;
}

const QUICK_RADII = [2, 5, 10, 25, 50];

const iconButtonBase: React.CSSProperties = {
  border: '1px solid var(--border)',
  padding: '4px 10px',
  borderRadius: 6,
  cursor: 'pointer',
  fontSize: 13,
};

export default function StatusBar({
  data,
  loading,
  onEditLocation,
  onQuickRadius,
  currentRadius,
  soundEnabled,
  onToggleSound,
  voiceEnabled,
  onToggleVoice,
  voiceSupported,
  onOpenLogbook,
  onOpenSkyCompass,
}: Props) {
  let badgeClass = 'badge stable';
  let badgeText = 'STABLE';
  if (data?.error && (!data.flights || data.flights.length === 0)) {
    badgeClass = 'badge error';
    badgeText = 'ERROR';
  } else if (data?.stale) {
    badgeClass = 'badge stale';
    badgeText = 'STALE';
  }

  const updated = data?.updatedAt ? new Date(data.updatedAt).toLocaleTimeString() : '—';
  const provider = data?.provider ?? '—';
  const home = data?.home;

  return (
    <div className="top-bar">
      <div className="brand">
        <span className="dot" />
        Plane Tracker
        <span style={{ color: 'var(--text-dim)', fontSize: 14, fontWeight: 400, marginLeft: 8 }}>
          {home ? `${home.latitude.toFixed(3)}, ${home.longitude.toFixed(3)} · ${home.radiusMiles} mi` : ''}
        </span>
      </div>
      <div className="status">
        <span>
          Updated <b style={{ color: 'var(--text)' }}>{updated}</b>
        </span>
        <span>
          Source <b style={{ color: 'var(--text)' }}>{provider}</b>
        </span>
        {loading && <span style={{ color: 'var(--accent-2)' }}>updating…</span>}
        {onQuickRadius && (
          <span style={{ display: 'inline-flex', gap: 4 }}>
            {QUICK_RADII.map((r) => (
              <button
                key={r}
                onClick={() => onQuickRadius(r)}
                style={{
                  background: currentRadius === r ? 'var(--accent)' : 'transparent',
                  color: currentRadius === r ? 'white' : 'var(--text-dim)',
                  border: '1px solid var(--border)',
                  padding: '3px 8px',
                  borderRadius: 5,
                  cursor: 'pointer',
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                {r}mi
              </button>
            ))}
          </span>
        )}
        <span className={badgeClass}>{badgeText}</span>
        <button
          onClick={onToggleSound}
          title={soundEnabled ? 'Chirp on new arrivals: on' : 'Chirp on new arrivals: muted'}
          style={{
            ...iconButtonBase,
            background: soundEnabled ? 'rgba(78,161,255,0.15)' : 'transparent',
            color: soundEnabled ? 'var(--accent-2)' : 'var(--text-dim)',
          }}
        >
          {soundEnabled ? '🔔 Chirp' : '🔕 Chirp'}
        </button>
        {voiceSupported && (
          <button
            onClick={onToggleVoice}
            title={voiceEnabled ? 'ATC-style voice callouts: on' : 'ATC-style voice callouts: off'}
            style={{
              ...iconButtonBase,
              background: voiceEnabled ? 'rgba(61,220,132,0.15)' : 'transparent',
              color: voiceEnabled ? 'var(--good)' : 'var(--text-dim)',
            }}
          >
            {voiceEnabled ? '🎙️ Voice' : '🎙️ Voice'}
          </button>
        )}
        <button
          onClick={onOpenSkyCompass}
          title="Sky Compass: find planes in the sky from your fixed location"
          style={{
            ...iconButtonBase,
            background: 'rgba(61, 220, 132, 0.12)',
            color: 'var(--good)',
            fontWeight: 700,
          }}
        >
          🧭 Sky Compass
        </button>
        <button
          onClick={onOpenLogbook}
          title="Aircraft logbook: every unique tail that's flown over your house"
          style={{
            ...iconButtonBase,
            background: 'transparent',
            color: 'var(--text-dim)',
          }}
        >
          📒 Logbook
        </button>
        <button
          onClick={onEditLocation}
          style={{
            ...iconButtonBase,
            background: 'transparent',
            color: 'var(--text-dim)',
          }}
        >
          Location
        </button>
      </div>
    </div>
  );
}
