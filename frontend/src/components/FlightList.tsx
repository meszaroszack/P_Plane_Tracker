import type { Flight } from '../types';
import { altitudeBand, cardinal, displayId, formatDist, roundAlt } from '../utils';

interface Props {
  flights: Flight[];
}

export default function FlightList({ flights }: Props) {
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
          const origin = f.origin || '—';
          const dest = f.destination || '—';
          const airline =
            f.airline && f.flightNumber
              ? `${f.airline} · ${f.flightNumber}`
              : f.airline || '';
          return (
            <div key={f.id} className={`flight-row alt-${band}`}>
              <div>
                <div className="id">
                  <span className="band" />
                  {displayId(f)}
                </div>
                {airline && <div className="airline">{airline}</div>}
              </div>
              <div>
                <div className="route">
                  <span>{origin}</span>
                  <span className="arrow">→</span>
                  <span>{dest}</span>
                </div>
                <div className="meta">
                  Heading {cardinal(f.headingDegrees)}
                  {f.headingDegrees != null && ` (${Math.round(f.headingDegrees)}°)`}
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
