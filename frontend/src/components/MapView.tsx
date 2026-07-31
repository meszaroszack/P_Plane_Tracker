import { useEffect, useMemo, useRef } from 'react';
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import type { Flight, HomeLocation } from '../types';
import { altitudeBand, cardinal, displayId, formatDist, roundAlt } from '../utils';

// Miles → meters for the radius circle.
const MI_TO_M = 1609.344;

function makePlaneIcon(heading: number | null, band: 'low' | 'mid' | 'high') {
  const color =
    band === 'low' ? '#3ddc84' : band === 'mid' ? '#ffe066' : '#7cd3ff';
  const rotation = heading ?? 0;
  const svg = `
    <svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' width='32' height='32'
         style='transform: rotate(${rotation}deg); transform-origin: 50% 50%;
                filter: drop-shadow(0 0 4px ${color}90);'>
      <path fill='${color}' stroke='#0b1020' stroke-width='0.8'
        d='M12 2 L14 10 L22 12 L22 14 L14 14 L13 22 L11 22 L10 14 L2 14 L2 12 L10 10 Z' />
    </svg>`;
  return L.divIcon({
    html: svg,
    className: 'plane-marker',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

const homeIcon = L.divIcon({
  html: `<div style="width:14px;height:14px;border-radius:50%;background:#4ea1ff;
    box-shadow:0 0 0 4px rgba(78,161,255,0.25),0 0 12px #4ea1ff;"></div>`,
  className: 'home-marker',
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

function Recenter({ home }: { home: HomeLocation }) {
  const map = useMap();
  const first = useRef(true);
  useEffect(() => {
    // On mount, fit bounds to the home radius. On subsequent home changes we
    // gently recenter without changing zoom.
    const center = L.latLng(home.latitude, home.longitude);
    if (first.current) {
      const radiusM = home.radiusMiles * MI_TO_M;
      const bounds = center.toBounds(radiusM * 2);
      map.fitBounds(bounds, { padding: [24, 24] });
      first.current = false;
    } else {
      map.panTo(center, { animate: true });
    }
  }, [home.latitude, home.longitude, home.radiusMiles, map]);
  return null;
}

interface Props {
  home: HomeLocation;
  flights: Flight[];
  onSelect?: (f: Flight) => void;
}

export default function MapView({ home, flights, onSelect }: Props) {
  const center = useMemo<[number, number]>(
    () => [home.latitude, home.longitude],
    [home.latitude, home.longitude],
  );

  return (
    <div className="map-wrap">
      <MapContainer center={center} zoom={9} scrollWheelZoom>
        <TileLayer
          attribution='&copy; OpenStreetMap contributors &copy; CARTO'
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        />
        <Recenter home={home} />
        <Circle
          center={center}
          radius={home.radiusMiles * MI_TO_M}
          pathOptions={{
            color: '#4ea1ff',
            weight: 1.5,
            opacity: 0.7,
            fillColor: '#4ea1ff',
            fillOpacity: 0.05,
          }}
        />
        <Marker position={center} icon={homeIcon}>
          <Popup>Home</Popup>
        </Marker>
        {flights.map((f) => {
          const band = altitudeBand(f.altitudeFeet);
          const icon = makePlaneIcon(f.headingDegrees, band);
          const model = f.aircraftDesc || f.aircraftType;
          const operator = f.operator || f.airline;
          return (
            <Marker
              key={f.id}
              position={[f.latitude, f.longitude]}
              icon={icon}
              eventHandlers={onSelect ? { click: () => onSelect(f) } : undefined}
            >
              <Popup>
                <div style={{ minWidth: 200 }}>
                  <div style={{ fontWeight: 700, fontSize: 16 }}>
                    {displayId(f)}
                    {f.isMilitary && (
                      <span style={{ marginLeft: 6, padding: '1px 5px', background: 'rgba(255,184,77,0.2)', color: 'var(--warn)', borderRadius: 3, fontSize: 10, fontWeight: 700 }}>MIL</span>
                    )}
                  </div>
                  {operator && (
                    <div style={{ color: 'var(--text-dim)', fontSize: 12 }}>
                      {operator}
                      {f.flightNumber ? ` · ${f.flightNumber}` : ''}
                    </div>
                  )}
                  {model && (
                    <div style={{ color: 'var(--text)', fontSize: 12, marginTop: 2 }}>
                      {model}{f.registration ? ` · ${f.registration}` : ''}
                    </div>
                  )}
                  <div style={{ marginTop: 8, fontSize: 13 }}>
                    <div>Altitude: {roundAlt(f.altitudeFeet)}</div>
                    <div>Speed: {f.speedKnots != null ? `${f.speedKnots} kt` : '—'}</div>
                    <div>
                      Heading: {cardinal(f.headingDegrees)}{' '}
                      {f.headingDegrees != null && `(${Math.round(f.headingDegrees)}°)`}
                    </div>
                    <div>Distance: {formatDist(f.distanceFromHomeMiles)}</div>
                  </div>
                  {onSelect && (
                    <div style={{ marginTop: 8, fontSize: 11, color: 'var(--accent-2)' }}>
                      Click marker for full details
                    </div>
                  )}
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}
