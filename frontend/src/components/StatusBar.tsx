import type { FlightsResponse } from '../types';

interface Props {
  data: FlightsResponse | null;
  loading: boolean;
  onEditLocation: () => void;
  onQuickRadius?: (miles: number) => void;
  currentRadius?: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
}

const QUICK_RADII = [2, 5, 10, 25, 50];

export default function StatusBar({ data, loading, onEditLocation, onQuickRadius, currentRadius, soundEnabled, onToggleSound }: Props) {
  let badgeClass = 'badge stable';
  let badgeText = 'STABLE';
  if (data?.error && (!data.flights || data.flights.length === 0)) {
    badgeClass = 'badge error';
    badgeText = 'ERROR';
  } else if (data?.stale) {
    badgeClass = 'badge stale';
    badgeText = 'STALE';
  }

  const updated = data?.updatedAt
    ? new Date(data.updatedAt).toLocaleTimeString()
    : '—';
  const provider = data?.provider ?? '—';
  const home = data?.home;

  return (
    <div className="top-bar">
      <div className="brand">
        <span className="dot" />
        Plane Tracker
        <span
          style={{ color: 'var(--text-dim)', fontSize: 14, fontWeight: 400, marginLeft: 8 }}
        >
          {home
            ? `${home.latitude.toFixed(3)}, ${home.longitude.toFixed(3)} · ${home.radiusMiles} mi`
            : ''}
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
          title={soundEnabled ? 'Notification sound on' : 'Notification sound muted'}
          style={{
            background: soundEnabled ? 'rgba(78,161,255,0.15)' : 'transparent',
            border: '1px solid var(--border)',
            color: soundEnabled ? 'var(--accent-2)' : 'var(--text-dim)',
            padding: '4px 10px',
            borderRadius: 6,
            cursor: 'pointer',
            fontSize: 13,
          }}
        >
          {soundEnabled ? '🔔 Sound' : '🔕 Muted'}
        </button>
        <button
          onClick={onEditLocation}
          style={{
            background: 'transparent',
            border: '1px solid var(--border)',
            color: 'var(--text-dim)',
            padding: '4px 10px',
            borderRadius: 6,
            cursor: 'pointer',
            fontSize: 13,
          }}
        >
          Location
        </button>
      </div>
    </div>
  );
}
