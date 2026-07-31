import type { Flight, HomeLocation } from '../types';
import { altitudeBand, cardinal, computeApproach, displayId, formatDist, formatEta, roundAlt } from '../utils';
import PlanePhoto from './PlanePhoto';

interface Props {
  flights: Flight[];
  home?: HomeLocation | null;
  onSelect?: (f: Flight) => void;
}

/**
 * Redesigned so photos are the hero. Two-part layout:
 *   - "Nearest right now" featured card: large photo + full details.
 *   - Scrollable list: each row has a photo thumbnail on the left,
 *     details on the right, altitude/distance/speed stack on the far right.
 *
 * PlanePhoto is lazy-loaded via IntersectionObserver, so scrolling 70+
 * aircraft stays fast.
 */
export default function FlightList({ flights, home, onSelect }: Props) {
  const featured = flights[0];
  const rest = flights.slice(1);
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
              (Waiting for next update — refreshes every ~10 seconds.)
            </span>
          </div>
        )}

        {featured && (
          <div
            className={`flight-featured alt-${altitudeBand(featured.altitudeFeet)}`}
            onClick={() => onSelect?.(featured)}
            style={{ cursor: onSelect ? 'pointer' : 'default' }}
          >
            <div className="featured-photo">
              <PlanePhoto flight={featured} size="large" showCredit />
            </div>
            <FeaturedDetails f={featured} home={home} />
          </div>
        )}

        {rest.map((f) => (
          <FlightRow key={f.id} f={f} home={home} onSelect={onSelect} />
        ))}
      </div>
    </aside>
  );
}

function FeaturedDetails({ f, home }: { f: Flight; home?: HomeLocation | null }) {
  const modelLine = f.aircraftDesc || f.aircraftType;
  const airlineLine =
    f.operator ||
    (f.airline && f.flightNumber
      ? `${f.airline} · ${f.flightNumber}`
      : f.airline || '');
  const hasRoute = f.origin || f.destination;
  const vr = f.verticalRateFpm;
  const trend =
    vr == null || Math.abs(vr) < 100
      ? ''
      : vr > 0
        ? ` ↑${Math.abs(Math.round(vr / 100)) * 100}fpm`
        : ` ↓${Math.abs(Math.round(vr / 100)) * 100}fpm`;
  const approach = home
    ? computeApproach(f.latitude, f.longitude, f.headingDegrees, f.speedKnots, home.latitude, home.longitude)
    : null;
  return (
    <div className="featured-body">
      <div className="featured-badge">Nearest right now · {formatDist(f.distanceFromHomeMiles)}</div>
      {approach && !approach.hasPassed && approach.etaSeconds < 15 * 60 && (
        <div className="featured-approach">
          <span className="approach-icon">→</span>
          <span>Look <b>{approach.cardinal}</b> in <b>{formatEta(approach.etaSeconds)}</b></span>
          <span className="approach-dist">closest pass {approach.distanceMiles.toFixed(1)} mi</span>
        </div>
      )}
      {approach && approach.hasPassed && Math.abs(approach.etaSeconds) < 5 * 60 && (
        <div className="featured-approach passed">
          <span className="approach-icon">←</span>
          <span>Passed {approach.cardinal} · {formatEta(Math.abs(approach.etaSeconds))} ago</span>
        </div>
      )}
      <div className="featured-id">
        {displayId(f)}
        {f.isMilitary && <span className="mil-badge">MIL</span>}
      </div>
      {hasRoute && (
        <div className="featured-route">
          <span>{f.origin || '—'}</span>
          <span className="arrow">→</span>
          <span>{f.destination || '—'}</span>
        </div>
      )}
      {modelLine && <div className="featured-model">{modelLine}</div>}
      <div className="featured-meta">
        {airlineLine && <span>{airlineLine}</span>}
        {f.registration && (
          <span style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
            {f.registration}
          </span>
        )}
      </div>
      <div className="featured-stats">
        <div>
          <span className="stat-label">ALT</span>
          <span className="stat-value">{roundAlt(f.altitudeFeet)}</span>
        </div>
        <div>
          <span className="stat-label">SPD</span>
          <span className="stat-value">{f.speedKnots != null ? `${f.speedKnots} kt` : '—'}</span>
        </div>
        <div>
          <span className="stat-label">HDG</span>
          <span className="stat-value">
            {cardinal(f.headingDegrees)}
            {f.headingDegrees != null && ` ${Math.round(f.headingDegrees)}°`}
          </span>
        </div>
        {trend && (
          <div>
            <span className="stat-label">V/S</span>
            <span className="stat-value">{trend.trim()}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function FlightRow({ f, home, onSelect }: { f: Flight; home?: HomeLocation | null; onSelect?: (f: Flight) => void }) {
  const band = altitudeBand(f.altitudeFeet);
  const hasRoute = f.origin || f.destination;
  const approach = home
    ? computeApproach(f.latitude, f.longitude, f.headingDegrees, f.speedKnots, home.latitude, home.longitude)
    : null;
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
      className={`flight-row alt-${band}`}
      onClick={() => onSelect?.(f)}
      style={{ cursor: onSelect ? 'pointer' : 'default' }}
    >
      <div className="row-photo">
        <PlanePhoto flight={f} size="small" />
      </div>
      <div className="row-body">
        <div className="id">
          <span className="band" />
          {displayId(f)}
          {f.isMilitary && <span className="mil-badge">MIL</span>}
        </div>
        {hasRoute ? (
          <div className="route">
            <span>{f.origin || '—'}</span>
            <span className="arrow">→</span>
            <span>{f.destination || '—'}</span>
          </div>
        ) : (
          <div className="route dim">route —</div>
        )}
        {modelLine && <div className="row-model">{modelLine}</div>}
        <div className="meta">
          {airlineLine && <span>{airlineLine} · </span>}
          {f.registration && <span style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>{f.registration} · </span>}
          {cardinal(f.headingDegrees)}
          {f.headingDegrees != null && ` · ${Math.round(f.headingDegrees)}°`}
          {trend}
        </div>
        {approach && !approach.hasPassed && approach.etaSeconds < 10 * 60 && (
          <div className="row-approach">
            look <b>{approach.cardinal}</b> in <b>{formatEta(approach.etaSeconds)}</b> · {approach.distanceMiles.toFixed(1)} mi off
          </div>
        )}
      </div>
      <div className="stats">
        <div className="dist">{formatDist(f.distanceFromHomeMiles)}</div>
        <div className="alt">{roundAlt(f.altitudeFeet)}</div>
        <div className="spd">{f.speedKnots != null ? `${f.speedKnots} kt` : '—'}</div>
      </div>
    </div>
  );
}
