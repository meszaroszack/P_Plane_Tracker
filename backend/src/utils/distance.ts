import { HomeLocation } from '../types';

const EARTH_RADIUS_MILES = 3958.7613;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Great-circle distance in miles between two lat/lng points using the
 * Haversine formula.
 */
export function computeDistanceMiles(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_MILES * c;
}

export function distanceFromHome(
  home: HomeLocation,
  lat: number,
  lng: number,
): number {
  return computeDistanceMiles(home.latitude, home.longitude, lat, lng);
}

export function isWithinRadius(
  home: HomeLocation,
  lat: number,
  lng: number,
): boolean {
  return distanceFromHome(home, lat, lng) <= home.radiusMiles;
}

/**
 * Approximate bbox that fully contains a circle of `radiusMiles` around
 * (lat, lng). Longitude degrees shrink toward the poles, hence the cosine.
 * Extra 5% padding covers curvature at the corners.
 */
export function bboxAroundPoint(
  lat: number,
  lng: number,
  radiusMiles: number,
): { lamin: number; lomin: number; lamax: number; lomax: number } {
  const latDegPerMile = 1 / 69.0;
  const lngDegPerMile = 1 / (69.0 * Math.max(Math.cos(toRad(lat)), 0.01));
  const dLat = radiusMiles * latDegPerMile * 1.05;
  const dLng = radiusMiles * lngDegPerMile * 1.05;
  return {
    lamin: lat - dLat,
    lamax: lat + dLat,
    lomin: lng - dLng,
    lomax: lng + dLng,
  };
}
