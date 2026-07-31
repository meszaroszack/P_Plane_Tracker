import { useState } from 'react';
import type { HomeLocation } from '../types';

interface Props {
  initial: HomeLocation;
  onSave: (home: HomeLocation) => void;
  onCancel?: () => void;
  canCancel: boolean;
}

export default function LocationSetup({ initial, onSave, onCancel, canCancel }: Props) {
  const [lat, setLat] = useState(String(initial.latitude));
  const [lng, setLng] = useState(String(initial.longitude));
  const [radius, setRadius] = useState(String(initial.radiusMiles));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const nLat = Number(lat);
    const nLng = Number(lng);
    const nRad = Number(radius);
    if (!Number.isFinite(nLat) || !Number.isFinite(nLng) || !Number.isFinite(nRad)) {
      return;
    }
    onSave({ latitude: nLat, longitude: nLng, radiusMiles: Math.max(0.5, nRad) });
  };

  return (
    <div className="location-modal">
      <form className="card" onSubmit={submit}>
        <h2>Home location</h2>
        <p>
          Enter your latitude/longitude (a future version will accept an address
          via geocoding). Defaults come from the backend env vars.
        </p>
        <div className="row">
          <div>
            <label>Latitude</label>
            <input
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              inputMode="decimal"
              placeholder="33.749"
            />
          </div>
          <div>
            <label>Longitude</label>
            <input
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              inputMode="decimal"
              placeholder="-84.388"
            />
          </div>
        </div>
        <label>Radius (miles)</label>
        <input
          value={radius}
          onChange={(e) => setRadius(e.target.value)}
          inputMode="decimal"
          placeholder="50"
        />
        <div className="actions">
          {canCancel && (
            <button type="button" className="secondary" onClick={onCancel}>
              Cancel
            </button>
          )}
          <button type="submit">Save</button>
        </div>
      </form>
    </div>
  );
}
