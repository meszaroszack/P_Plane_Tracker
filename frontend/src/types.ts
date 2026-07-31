// Kept in sync with backend/src/types.ts and shared/types.ts.

export interface Flight {
  id: string;
  callsign: string | null;
  airline: string | null;
  flightNumber: string | null;
  origin: string | null;
  destination: string | null;
  latitude: number;
  longitude: number;
  altitudeFeet: number | null;
  speedKnots: number | null;
  headingDegrees: number | null;
  timestamp: string;
  distanceFromHomeMiles: number | null;
  withinRadius: boolean;
  icao24?: string | null;
  registration?: string | null;
  aircraftType?: string | null;
  aircraftDesc?: string | null;
  operator?: string | null;
  category?: string | null;
  isMilitary?: boolean;
  onGround?: boolean;
  verticalRateFpm?: number | null;
  squawk?: string | null;
}

export interface HomeLocation {
  latitude: number;
  longitude: number;
  radiusMiles: number;
}

export interface FlightsResponse {
  flights: Flight[];
  updatedAt: string;
  stale?: boolean;
  error?: string;
  provider?: string;
  home?: HomeLocation;
}
