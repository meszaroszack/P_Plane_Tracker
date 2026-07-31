// Shared types used by both backend and frontend.
// Keep this file dependency-free so it can be copied/imported into either project.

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
  timestamp: string; // ISO string
  distanceFromHomeMiles: number | null;
  withinRadius: boolean;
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

/**
 * Provider abstraction. Any future data source (aviationstack, AirLabs,
 * local ADS-B / dump1090, etc.) can implement this interface.
 */
export interface FlightDataProvider {
  name: string;
  fetchFlightsNear(home: HomeLocation): Promise<Flight[]>;
}
