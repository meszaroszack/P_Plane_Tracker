import type { Flight } from '../types';
import { cardinal, displayId, formatDist, roundAlt } from '../utils';
import PlanePhoto from './PlanePhoto';

interface Props {
  flight: Flight | null;
  onClose: () => void;
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  if (value == null || value === '') return null;
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '6px 0' }}>
      <span style={{ color: 'var(--text-dim)', fontSize: 13 }}>{label}</span>
      <span style={{ color: 'var(--text)', fontWeight: 500, textAlign: 'right' }}>{value}</span>
    </div>
  );
}

export default function FlightDetails({ flight, onClose }: Props) {
  if (!flight) return null;
  const f = flight;
  const vr = f.verticalRateFpm;
  const trend =
    vr == null ? null : vr > 100 ? `↑ climbing ${Math.round(vr)} fpm` : vr < -100 ? `↓ descending ${Math.round(Math.abs(vr))} fpm` : 'level';
  return (
    <div className="location-modal" onClick={onClose}>
      <div className="card" onClick={(e) => e.stopPropagation()} style={{ minWidth: 420, maxWidth: 520 }}>
        <div style={{ marginBottom: 14, marginLeft: -32, marginRight: -32, marginTop: -28 }}>
          <div style={{ position: 'relative' }}>
            <PlanePhoto flight={f} size="large" showCredit />
            <button
              className="secondary"
              onClick={onClose}
              style={{ position: 'absolute', top: 8, right: 8, padding: '4px 10px', fontSize: 13, background: 'rgba(11,16,32,0.75)' }}
            >
              Close
            </button>
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h2 style={{ marginBottom: 2 }}>{displayId(f)}</h2>
            <p style={{ margin: 0 }}>
              {f.operator || 'Unknown operator'}
              {f.isMilitary && (
                <span style={{ marginLeft: 8, padding: '2px 6px', background: 'rgba(255,184,77,0.2)', color: 'var(--warn)', borderRadius: 4, fontSize: 11, fontWeight: 700 }}>MIL</span>
              )}
            </p>
          </div>
        </div>
        <div style={{ marginTop: 14, borderTop: '1px solid var(--border)', paddingTop: 8 }}>
          <Row label="Aircraft" value={f.aircraftDesc || f.aircraftType} />
          <Row label="Type code" value={f.aircraftType && f.aircraftDesc ? f.aircraftType : null} />
          <Row label="Registration" value={f.registration} />
          <Row label="ICAO24 hex" value={f.icao24} />
          <Row label="Category" value={f.category} />
          <Row label="Origin → Dest" value={(f.origin || f.destination) ? `${f.origin ?? '—'} → ${f.destination ?? '—'}` : null} />
          <Row label="Distance" value={formatDist(f.distanceFromHomeMiles)} />
          <Row label="Altitude" value={roundAlt(f.altitudeFeet)} />
          <Row label="Speed" value={f.speedKnots != null ? `${f.speedKnots} kt` : null} />
          <Row label="Heading" value={f.headingDegrees != null ? `${cardinal(f.headingDegrees)} (${Math.round(f.headingDegrees)}°)` : null} />
          <Row label="Vertical" value={trend} />
          <Row label="Squawk" value={f.squawk} />
          <Row label="On ground" value={f.onGround ? 'Yes' : null} />
        </div>
        <div style={{ marginTop: 14, display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          {f.icao24 && (
            <a
              href={`https://globe.adsbexchange.com/?icao=${f.icao24}`}
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--accent-2)', fontSize: 13, alignSelf: 'center' }}
            >
              Open on ADSBExchange ↗
            </a>
          )}
          {f.callsign && (
            <a
              href={`https://www.flightaware.com/live/flight/${encodeURIComponent(f.callsign)}`}
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--accent-2)', fontSize: 13, alignSelf: 'center' }}
            >
              FlightAware ↗
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
