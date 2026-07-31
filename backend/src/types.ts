// Types shared with the frontend. Keep in sync with shared/types.ts and
// frontend/src/types.ts (they are intentional copies to keep tsconfig simple).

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
  // Enrichment fields (all optional, may be null when unknown).
  icao24?: string | null;         // 6-char Mode-S hex
  registration?: string | null;   // tail number, e.g. N12345
  aircraftType?: string | null;   // ICAO type code, e.g. B738
  aircraftDesc?: string | null;   // human-readable model, e.g. "Boeing 737-800"
  operator?: string | null;       // airline/operator name if known
  category?: string | null;       // ADS-B emitter category (A1..A7, B1..B7)
  isMilitary?: boolean;           // heuristic based on hex/callsign
  onGround?: boolean;
  verticalRateFpm?: number | null; // climb (+) / descent (-) in ft/min
  squawk?: string | null;
}

export interface FlightsResponse {
  flights: Flight[];
  updatedAt: string;
  stale?: boolean;
  error?: string;
  provider?: string;
  home?: HomeLocation;
}

export interface HomeLocation {
  latitude: number;
  longitude: number;
  radiusMiles: number;
}

export interface FlightDataProvider {
  name: string;
  fetchFlightsNear(home: HomeLocation): Promise<Flight[]>;
}
