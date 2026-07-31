import { useEffect, useMemo, useRef, useState } from 'react';
import type { Flight, HomeLocation } from '../types';
import {
  computeApproach,
  computeSkyPosition,
  formatDist,
  formatEta,
} from '../utils';
import PlanePhoto from './PlanePhoto';

/**
 * Sky Compass — full-screen "where to look" finder.
 *
 * From your fixed home location we know:
 *   - bearing to the plane   (which way to face)
 *   - elevation above horizon (how much to tilt head up)
 *   - slant range            (line-of-sight distance)
 *   - closest-approach ETA   (when it will be dead overhead-ish)
 *
 * Layout (portrait-friendly, works on phone or TV):
 *   +------------------------------------------------+
 *   |                    N                           |
 *   |         (compass ring w/ arrow to plane)       |
 *   |   W                                     E      |
 *   |                                                |
 *   |         (side-view sky dome, horizon to        |
 *   |          zenith, plane plotted at elevation)   |
 *   |                    S                           |
 *   +------------------------------------------------+
 *   |     Look ENE · 62° up · 3.2 mi · 8,400 ft     |
 *   |     Delta 2445 · Boeing 737-900                |
 *   |     ATL → JFK · closing in 47s                 |
 *   +------------------------------------------------+
 *
 * Live smoothing: the closest-approach ETA counter ticks down every second
 * even between the 15 s server polls, so it feels like a proper finder.
 */

interface Props {
  flights: Flight[];
  home: HomeLocation;
  pinnedFlightId: string | null;
  onClose: () => void;
  onUnpin: () => void;
}

const COMPASS_R = 140;   // radius of compass ring, px
const SKY_R = 160;       // radius of sky dome, px

export default function SkyCompass({ flights, home, pinnedFlightId, onClose, onUnpin }: Props) {
  // Auto-pick the closest in-radius plane if nothing is pinned.
  const target: Flight | undefined = useMemo(() => {
    if (pinnedFlightId) {
      const pinned = flights.find((f) => f.id === pinnedFlightId);
      if (pinned) return pinned;
    }
    return flights.find((f) => f.withinRadius);
  }, [flights, pinnedFlightId]);

  // Ticker — forces re-render every second so the ETA countdown updates
  // smoothly between the 15 s API polls. Positions still snap at each poll
  // (dead-reckoning between polls would be a nice future refinement).
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const sky = target
    ? computeSkyPosition(target.latitude, target.longitude, target.altitudeFeet, home.latitude, home.longitude)
    : null;
  const approach = target
    ? computeApproach(target.latitude, target.longitude, target.headingDegrees, target.speedKnots, home.latitude, home.longitude)
    : null;

  // Small dots for every OTHER in-radius plane, so the user sees the full sky at a glance.
  const otherPositions = useMemo(() => {
    return flights
      .filter((f) => f.withinRadius && f.id !== target?.id)
      .map((f) => {
        const p = computeSkyPosition(f.latitude, f.longitude, f.altitudeFeet, home.latitude, home.longitude);
        return p ? { f, p } : null;
      })
      .filter((x): x is { f: Flight; p: NonNullable<ReturnType<typeof computeSkyPosition>> } => !!x);
  }, [flights, target?.id, home.latitude, home.longitude]);

  return (
    <div className="sky-compass" onClick={onClose}>
      <div className="sky-compass-card" onClick={(e) => e.stopPropagation()}>
        <div className="sky-compass-header">
          <div>
            <div className="sky-title">Sky Compass</div>
            <div className="sky-sub">
              {target ? (pinnedFlightId ? 'Pinned target' : 'Tracking nearest plane') : 'No aircraft in radius'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {pinnedFlightId && (
              <button className="secondary sky-btn" onClick={onUnpin}>Auto-pick nearest</button>
            )}
            <button className="secondary sky-btn" onClick={onClose}>Close</button>
          </div>
        </div>

        {target && sky ? (
          <>
            <div className="sky-viz">
              <CompassRing bearing={sky.bearingDeg} others={otherPositions} />
              <ElevationDome elevation={sky.elevationDeg} />
            </div>

            <div className="sky-readout">
              <div className="sky-look">
                Look <b>{sky.cardinal}</b>
                <span className="sky-look-sep">·</span>
                <b>{Math.round(sky.elevationDeg)}°</b> up
              </div>
              <div className="sky-numbers">
                <span><b>{formatDist(sky.slantDistanceMiles)}</b> line of sight</span>
                <span><b>{target.altitudeFeet?.toLocaleString() ?? '—'} ft</b></span>
                {approach && !approach.hasPassed && approach.etaSeconds < 15 * 60 && (
                  <span className="closing">closing in <b>{formatEta(approach.etaSeconds)}</b></span>
                )}
                {approach && approach.hasPassed && Math.abs(approach.etaSeconds) < 5 * 60 && (
                  <span className="passed">passed <b>{formatEta(Math.abs(approach.etaSeconds))}</b> ago</span>
                )}
              </div>
            </div>

            <div className="sky-plane">
              <div className="sky-plane-photo">
                <PlanePhoto flight={target} size="small" />
              </div>
              <div>
                <div className="sky-plane-id">
                  {target.callsign || target.registration || target.icao24 || '—'}
                </div>
                <div className="sky-plane-model">
                  {target.aircraftDesc || target.aircraftType || 'Aircraft'}
                  {target.operator && ` · ${target.operator}`}
                </div>
                {(target.origin || target.destination) && (
                  <div className="sky-plane-route">
                    {target.origin || '—'} <span className="arrow">→</span> {target.destination || '—'}
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="sky-empty">
            <div style={{ fontSize: 60, opacity: 0.4 }}>✈</div>
            <div>Waiting for aircraft to enter radius…</div>
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// Top-down compass ring.
// ------------------------------------------------------------
function CompassRing({
  bearing,
  others,
}: {
  bearing: number;
  others: { f: Flight; p: NonNullable<ReturnType<typeof computeSkyPosition>> }[];
}) {
  const size = COMPASS_R * 2 + 40;
  const cx = size / 2;
  const cy = size / 2;

  // Convert bearing (0=N, 90=E) into SVG coords where 0° North = up.
  const rad = (bearing * Math.PI) / 180;
  const ax = cx + Math.sin(rad) * COMPASS_R;
  const ay = cy - Math.cos(rad) * COMPASS_R;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="compass-ring">
      {/* outer ring */}
      <circle cx={cx} cy={cy} r={COMPASS_R} fill="none" stroke="rgba(150,161,196,0.25)" strokeWidth={2} />
      <circle cx={cx} cy={cy} r={COMPASS_R * 0.66} fill="none" stroke="rgba(150,161,196,0.12)" strokeWidth={1} strokeDasharray="4 6" />
      <circle cx={cx} cy={cy} r={COMPASS_R * 0.33} fill="none" stroke="rgba(150,161,196,0.12)" strokeWidth={1} strokeDasharray="4 6" />

      {/* Cardinal labels */}
      {(['N', 'E', 'S', 'W'] as const).map((label, i) => {
        const a = (i * 90 * Math.PI) / 180;
        const lx = cx + Math.sin(a) * (COMPASS_R + 16);
        const ly = cy - Math.cos(a) * (COMPASS_R + 16);
        return (
          <text
            key={label}
            x={lx}
            y={ly}
            textAnchor="middle"
            dominantBaseline="middle"
            fill={label === 'N' ? '#ff9d54' : 'rgba(255,255,255,0.55)'}
            fontSize={label === 'N' ? 18 : 15}
            fontWeight={700}
            fontFamily="ui-monospace, Menlo, monospace"
          >
            {label}
          </text>
        );
      })}

      {/* Intermediate tick marks every 30° */}
      {Array.from({ length: 12 }).map((_, i) => {
        const a = (i * 30 * Math.PI) / 180;
        const r1 = COMPASS_R - 6;
        const r2 = COMPASS_R;
        return (
          <line
            key={i}
            x1={cx + Math.sin(a) * r1}
            y1={cy - Math.cos(a) * r1}
            x2={cx + Math.sin(a) * r2}
            y2={cy - Math.cos(a) * r2}
            stroke="rgba(255,255,255,0.25)"
            strokeWidth={1}
          />
        );
      })}

      {/* Other planes as small dots at their bearing, radial distance scaled to fit */}
      {others.map(({ f, p }) => {
        const otherRad = (p.bearingDeg * Math.PI) / 180;
        // Scale distance to fit inside the ring; use log scale so far-away planes still show.
        const t = Math.min(1, Math.log1p(p.groundDistanceMiles) / Math.log1p(50));
        const r = COMPASS_R * (0.15 + t * 0.85);
        const x = cx + Math.sin(otherRad) * r;
        const y = cy - Math.cos(otherRad) * r;
        return (
          <circle
            key={f.id}
            cx={x}
            cy={y}
            r={3}
            fill="rgba(124, 211, 255, 0.55)"
            stroke="rgba(11,16,32,0.9)"
            strokeWidth={1}
          />
        );
      })}

      {/* Target plane: big arrow from center pointing at its bearing */}
      <line x1={cx} y1={cy} x2={ax} y2={ay} stroke="#3ddc84" strokeWidth={4} strokeLinecap="round" />
      <circle cx={ax} cy={ay} r={10} fill="#3ddc84" stroke="rgba(11,16,32,0.9)" strokeWidth={2} />
      {/* Small "you are here" dot in center */}
      <circle cx={cx} cy={cy} r={5} fill="#ff9d54" />
      <text x={cx} y={cy + 22} textAnchor="middle" fill="rgba(255,255,255,0.5)" fontSize={10}>you</text>
    </svg>
  );
}

// ------------------------------------------------------------
// Side-view sky dome. Half-circle from horizon (left/right) to zenith (top).
// Plane plotted at its elevation angle.
// ------------------------------------------------------------
function ElevationDome({ elevation }: { elevation: number }) {
  const w = SKY_R * 2 + 40;
  const h = SKY_R + 40;
  const cx = w / 2;
  const cy = h - 20;

  // Clamp elevation to [0, 90]. Below-horizon planes clip to horizon
  // (shouldn't happen in practice but shielded anyway).
  const el = Math.max(0, Math.min(90, elevation));
  const rad = (el * Math.PI) / 180;
  // Plot the plane on the dome. Because the SkyCompass shows a top-down
  // compass elsewhere for direction, this side view is purely an elevation
  // gauge: the plane rises from the horizon (right side, elevation 0) toward
  // the zenith (top, elevation 90) as it climbs overhead.
  const px = cx + Math.cos(rad) * SKY_R;
  const py = cy - Math.sin(rad) * SKY_R;

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="elevation-dome">
      {/* horizon line */}
      <line x1={20} y1={cy} x2={w - 20} y2={cy} stroke="rgba(150,161,196,0.35)" strokeWidth={2} />
      {/* dome outline */}
      <path
        d={`M ${cx - SKY_R} ${cy} A ${SKY_R} ${SKY_R} 0 0 1 ${cx + SKY_R} ${cy}`}
        fill="rgba(78, 161, 255, 0.06)"
        stroke="rgba(150,161,196,0.25)"
        strokeWidth={1.5}
      />
      {/* elevation guide arcs at 30° and 60° */}
      {[30, 60].map((angle) => (
        <path
          key={angle}
          d={`M ${cx - SKY_R * Math.cos((angle * Math.PI) / 180)} ${cy - SKY_R * Math.sin((angle * Math.PI) / 180)} A ${SKY_R} ${SKY_R} 0 0 1 ${cx + SKY_R * Math.cos((angle * Math.PI) / 180)} ${cy - SKY_R * Math.sin((angle * Math.PI) / 180)}`}
          fill="none"
          stroke="rgba(150,161,196,0.15)"
          strokeWidth={1}
          strokeDasharray="3 5"
        />
      ))}
      {/* Angle labels */}
      {[0, 30, 60, 90].map((angle) => (
        <text
          key={angle}
          x={cx + SKY_R + 6}
          y={cy - SKY_R * Math.sin((angle * Math.PI) / 180)}
          fill="rgba(255,255,255,0.4)"
          fontSize={10}
          dominantBaseline="middle"
          fontFamily="ui-monospace, Menlo, monospace"
        >
          {angle}°
        </text>
      ))}
      {/* Ray from observer to plane */}
      <line x1={cx} y1={cy} x2={px} y2={py} stroke="#3ddc84" strokeWidth={2} strokeDasharray="2 4" />
      {/* Plane marker */}
      <circle cx={px} cy={py} r={9} fill="#3ddc84" stroke="rgba(11,16,32,0.9)" strokeWidth={2} />
      {/* Observer */}
      <circle cx={cx} cy={cy} r={5} fill="#ff9d54" />
      <text x={cx} y={cy + 16} textAnchor="middle" fill="rgba(255,255,255,0.5)" fontSize={10}>horizon</text>
    </svg>
  );
}
