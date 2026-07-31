import { useEffect, useState } from 'react';
import { clearSightings, loadSightings, topByCount, totalEntries, type SightingEntry } from '../sightings';

interface Props {
  onClose: () => void;
  onCleared?: () => void;
  /** Passing a version number lets the parent force a re-read of localStorage
   *  after a new sighting is recorded. */
  version: number;
}

function relTime(ms: number): string {
  const diff = Date.now() - ms;
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const d = Math.floor(hr / 24);
  return `${d}d ago`;
}

function absTime(ms: number): string {
  const d = new Date(ms);
  return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

export default function HallOfFame({ onClose, onCleared, version }: Props) {
  const [sightings, setSightings] = useState(() => loadSightings());
  const [tab, setTab] = useState<'frequent' | 'recent' | 'first'>('frequent');

  useEffect(() => {
    setSightings(loadSightings());
  }, [version]);

  const total = totalEntries(sightings);
  const values = Object.values(sightings);
  let list: SightingEntry[] = [];
  if (tab === 'frequent') list = topByCount(sightings, 50);
  else if (tab === 'recent') list = [...values].sort((a, b) => b.lastSeen - a.lastSeen).slice(0, 50);
  else list = [...values].sort((a, b) => b.firstSeen - a.firstSeen).slice(0, 50);

  const handleClear = () => {
    if (!confirm('Clear the entire logbook? This cannot be undone.')) return;
    clearSightings();
    setSightings({});
    onCleared?.();
  };

  return (
    <div className="location-modal" onClick={onClose}>
      <div
        className="card"
        onClick={(e) => e.stopPropagation()}
        style={{ minWidth: 520, maxWidth: 640, maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h2 style={{ marginBottom: 4 }}>Logbook</h2>
            <p style={{ margin: 0 }}>
              {total.toLocaleString()} unique aircraft spotted over your house.
            </p>
          </div>
          <button className="secondary" onClick={onClose} style={{ padding: '4px 10px', fontSize: 13 }}>
            Close
          </button>
        </div>

        <div style={{ display: 'flex', gap: 6, marginTop: 14, borderBottom: '1px solid var(--border)' }}>
          {(['frequent', 'recent', 'first'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              style={{
                background: tab === t ? 'rgba(78,161,255,0.15)' : 'transparent',
                border: 'none',
                borderBottom: tab === t ? '2px solid var(--accent-2)' : '2px solid transparent',
                color: tab === t ? 'var(--accent-2)' : 'var(--text-dim)',
                padding: '8px 14px',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
                letterSpacing: 0.3,
                textTransform: 'uppercase',
              }}
            >
              {t === 'frequent' ? 'Most Frequent' : t === 'recent' ? 'Most Recent' : 'First-Ever'}
            </button>
          ))}
        </div>

        <div style={{ overflowY: 'auto', flex: 1, marginTop: 10 }}>
          {list.length === 0 && (
            <div className="empty" style={{ padding: 40 }}>
              No sightings yet. Aircraft entering your radius will be logged automatically.
            </div>
          )}
          {list.map((entry, i) => (
            <div
              key={entry.key}
              style={{
                display: 'grid',
                gridTemplateColumns: '30px 1fr auto',
                gap: 12,
                padding: '10px 6px',
                borderBottom: '1px solid var(--border)',
                alignItems: 'center',
              }}
            >
              <div style={{ color: 'var(--text-dim)', fontSize: 13, fontFamily: 'ui-monospace, Menlo, monospace' }}>
                #{i + 1}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>
                  {entry.callsign || entry.registration || entry.icao24 || '—'}
                  {entry.isMilitary && (
                    <span className="mil-badge" style={{ marginLeft: 6 }}>MIL</span>
                  )}
                </div>
                <div style={{ color: 'var(--text-dim)', fontSize: 12, marginTop: 2 }}>
                  {[entry.aircraftDesc || entry.aircraftType, entry.operator, entry.registration]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
                <div style={{ color: 'var(--text-dim)', fontSize: 11, marginTop: 2, fontFamily: 'ui-monospace, Menlo, monospace' }}>
                  first {absTime(entry.firstSeen)} · last {relTime(entry.lastSeen)}
                </div>
              </div>
              <div style={{ textAlign: 'right', color: 'var(--accent-2)', fontWeight: 700, fontSize: 18 }}>
                {entry.count}
                <div style={{ color: 'var(--text-dim)', fontSize: 10, fontWeight: 500, letterSpacing: 0.4 }}>
                  {entry.count === 1 ? 'VISIT' : 'VISITS'}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: 'var(--text-dim)', fontSize: 12 }}>
            Stored locally in your browser · nothing is sent anywhere
          </span>
          <button
            onClick={handleClear}
            className="secondary"
            style={{ padding: '4px 10px', fontSize: 12, color: 'var(--err)' }}
          >
            Clear logbook
          </button>
        </div>
      </div>
    </div>
  );
}
