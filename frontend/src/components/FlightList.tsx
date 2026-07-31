import type { Flight } from '../types';
import { altitudeBand, cardinal, displayId, formatDist, roundAlt } from '../utils';

interface Props {
  flights: Flight[];
  onSelect?: (f: Flight) => void;
}

export default function FlightList({ flights, onSelect }: Props) {
  return (
    <aside className="flight-list">
      <header>
        <span>Nearby flights</span>
        <span className="count">{flights.length}</span>
      </header>
      <div className="flight-scroll">
        {flights.length === 0 && (
          <div className="empty">
            No aircraft in radius right now.
            <br />
            <span style={{ fontSize: 13 }}>
              (Waiting for next update — OpenSky refreshes every ~10 seconds.)
            </span>
          </div>
        )}
        {flights.map((f) => {
          const band = altitudeBand(f.altitudeFeet);
          const hasRoute = f.origin || f.destination;
          const airlineLine =
            f.operator ||
            (f.airline && f.flightNumber
              ? `${f.airline} · ${f.flightNumber}`
              : f.airline || '');
          const modelLine = f.aircraftDesc || f.aircraftType;
          const vr = f.verticalRateFpm;
          const trend =
            vr == null || Math.abs(vr) < 100
              ? ''
              : vr > 0
                ? ` ↑${Math.abs(Math.round(vr / 100)) * 100}fpm`
                : ` ↓${Math.abs(Math.round(vr / 100)) * 100}fpm`;
          return (
            <div
              key={f.id}
              className={`flight-row alt-${band}`}
              onClick={() => onSelect?.(f)}
              style={{ cursor: onSelect ? 'pointer' : 'default' }}
            >
              <div>
                <div className="id">
                  <span className="band" />
                  {displayId(f)}
                  {f.isMilitary && (
                    <span style={{ marginLeft: 6, padding: '1px 5px', background: 'rgba(255,184,77,0.2)', color: 'var(--warn)', borderRadius: 3, fontSize: 10, fontWeight: 700, verticalAlign: 'middle' }}>MIL</span>
                  )}
                </div>
                {airlineLine && <div className="airline">{airlineLine}</div>}
                {f.registration && (
                  <div className="airline" style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 11 }}>{f.registration}</div>
                )}
              </div>
              <div>
                {hasRoute ? (
                  <div className="route">
                    <span>{f.origin || '—'}</span>
                    <span className="arrow">→</span>
                    <span>{f.destination || '—'}</span>
                  </div>
                ) : modelLine ? (
                  <div className="route" style={{ fontSize: 14, color: 'var(--text-dim)' }}>route —</div>
                ) : (
                  <div className="route" style={{ color: 'var(--text-dim)' }}>route —</div>
                )}
                <div className="meta">
                  {modelLine && <span style={{ color: 'var(--text)' }}>{modelLine} · </span>}
                  {cardinal(f.headingDegrees)}
                  {f.headingDegrees != null && ` · ${Math.round(f.headingDegrees)}°`}
                  {trend}
                </div>
              </div>
              <div className="stats">
                <div className="dist">{formatDist(f.distanceFromHomeMiles)}</div>
                <div className="alt">{roundAlt(f.altitudeFeet)}</div>
                <div className="spd">
                  {f.speedKnots != null ? `${f.speedKnots} kt` : '—'}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
