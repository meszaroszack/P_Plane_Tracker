/**
 * Local lookup tables for enriching flight data.
 *
 * - Airline ICAO prefix (3 letters at the start of a callsign) -> operator name.
 * - ICAO aircraft type code -> human-readable model.
 *
 * These are intentionally small hand-curated tables covering the most common
 * traffic at ATL and around the Southeast. adsb.lol's `desc` field usually
 * already contains the model description; these tables are a fallback and
 * add operator names (which the ADS-B feed does not provide).
 */

// Airline ICAO 3-letter prefixes.
const AIRLINES: Record<string, string> = {
  AAL: 'American Airlines',
  ACA: 'Air Canada',
  AFR: 'Air France',
  AMX: 'Aeromexico',
  ANA: 'ANA All Nippon',
  ASA: 'Alaska Airlines',
  AWI: 'Air Wisconsin',
  BAW: 'British Airways',
  DAL: 'Delta Air Lines',
  DLH: 'Lufthansa',
  EDV: 'Endeavor Air (Delta Connection)',
  EJA: 'NetJets',
  ENY: 'Envoy Air (American Eagle)',
  FDX: 'FedEx',
  FFT: 'Frontier',
  GJS: 'GoJet Airlines',
  GTI: 'Atlas Air',
  JBU: 'JetBlue',
  JIA: 'PSA Airlines',
  KAP: 'Cape Air',
  KLM: 'KLM',
  LOF: 'Trans States',
  LXJ: 'Flexjet',
  NKS: 'Spirit Airlines',
  PDT: 'Piedmont',
  QXE: 'Horizon Air',
  RPA: 'Republic Airways',
  ROU: 'Air Canada Rouge',
  RYR: 'Ryanair',
  SKW: 'SkyWest',
  SWA: 'Southwest',
  TCF: 'Shuttle America',
  UAL: 'United Airlines',
  UPS: 'UPS',
  VIR: 'Virgin Atlantic',
  VXP: 'Avelo',
  WJA: 'WestJet',
  // Common general-aviation / cargo
  NGA: 'Endeavor',
  QTR: 'Qatar',
  UAE: 'Emirates',
  ETD: 'Etihad',
  SIA: 'Singapore',
  KAL: 'Korean Air',
  ANZ: 'Air New Zealand',
  QFA: 'Qantas',
  IBE: 'Iberia',
  AZA: 'ITA Airways',
  BEL: 'Brussels Airlines',
  SAS: 'SAS',
  FIN: 'Finnair',
  ICE: 'Icelandair',
  TAP: 'TAP Portugal',
  TVS: 'SmartWings',
};

// ICAO aircraft type codes (from ICAO Doc 8643).
const AIRCRAFT_TYPES: Record<string, string> = {
  A319: 'Airbus A319',
  A320: 'Airbus A320',
  A20N: 'Airbus A320neo',
  A321: 'Airbus A321',
  A21N: 'Airbus A321neo',
  A332: 'Airbus A330-200',
  A333: 'Airbus A330-300',
  A338: 'Airbus A330-800neo',
  A339: 'Airbus A330-900neo',
  A343: 'Airbus A340-300',
  A346: 'Airbus A340-600',
  A359: 'Airbus A350-900',
  A35K: 'Airbus A350-1000',
  A388: 'Airbus A380-800',
  B37M: 'Boeing 737 MAX 7',
  B38M: 'Boeing 737 MAX 8',
  B39M: 'Boeing 737 MAX 9',
  B3XM: 'Boeing 737 MAX 10',
  B712: 'Boeing 717-200',
  B721: 'Boeing 727-100',
  B722: 'Boeing 727-200',
  B732: 'Boeing 737-200',
  B733: 'Boeing 737-300',
  B734: 'Boeing 737-400',
  B735: 'Boeing 737-500',
  B736: 'Boeing 737-600',
  B737: 'Boeing 737-700',
  B738: 'Boeing 737-800',
  B739: 'Boeing 737-900',
  B741: 'Boeing 747-100',
  B742: 'Boeing 747-200',
  B744: 'Boeing 747-400',
  B748: 'Boeing 747-8',
  B752: 'Boeing 757-200',
  B753: 'Boeing 757-300',
  B762: 'Boeing 767-200',
  B763: 'Boeing 767-300',
  B764: 'Boeing 767-400',
  B772: 'Boeing 777-200',
  B77L: 'Boeing 777-200LR',
  B77W: 'Boeing 777-300ER',
  B778: 'Boeing 777-8',
  B779: 'Boeing 777-9',
  B788: 'Boeing 787-8 Dreamliner',
  B789: 'Boeing 787-9 Dreamliner',
  B78X: 'Boeing 787-10 Dreamliner',
  MD11: 'McDonnell Douglas MD-11',
  MD82: 'McDonnell Douglas MD-82',
  MD83: 'McDonnell Douglas MD-83',
  MD88: 'McDonnell Douglas MD-88',
  MD90: 'McDonnell Douglas MD-90',
  DC10: 'McDonnell Douglas DC-10',
  E135: 'Embraer ERJ-135',
  E145: 'Embraer ERJ-145',
  E170: 'Embraer 170',
  E75L: 'Embraer 175 (long-wing)',
  E75S: 'Embraer 175 (short-wing)',
  E190: 'Embraer 190',
  E195: 'Embraer 195',
  E290: 'Embraer E190-E2',
  E295: 'Embraer E195-E2',
  E545: 'Embraer Praetor 500',
  E550: 'Embraer Legacy 500',
  CRJ2: 'Bombardier CRJ-200',
  CRJ7: 'Bombardier CRJ-700',
  CRJ9: 'Bombardier CRJ-900',
  CRJX: 'Bombardier CRJ-1000',
  BCS1: 'Airbus A220-100',
  BCS3: 'Airbus A220-300',
  DH8A: 'De Havilland Dash 8-100',
  DH8B: 'De Havilland Dash 8-200',
  DH8C: 'De Havilland Dash 8-300',
  DH8D: 'De Havilland Dash 8-400',
  AT72: 'ATR 72',
  AT75: 'ATR 72-500',
  AT76: 'ATR 72-600',
  ATR: 'ATR',
  // Business jets and props
  C25A: 'Cessna Citation CJ2',
  C25B: 'Cessna Citation CJ3',
  C25C: 'Cessna Citation CJ4',
  C56X: 'Cessna Citation Excel',
  C550: 'Cessna Citation II',
  C560: 'Cessna Citation V',
  C68A: 'Cessna Citation Latitude',
  C700: 'Cessna Citation Longitude',
  C750: 'Cessna Citation X',
  GLF4: 'Gulfstream IV',
  GLF5: 'Gulfstream V',
  GLF6: 'Gulfstream G600',
  GLEX: 'Bombardier Global Express',
  CL30: 'Bombardier Challenger 300',
  CL35: 'Bombardier Challenger 350',
  CL60: 'Bombardier Challenger 600',
  H25B: 'Hawker 800',
  LJ35: 'Learjet 35',
  LJ45: 'Learjet 45',
  LJ60: 'Learjet 60',
  PC12: 'Pilatus PC-12',
  PC24: 'Pilatus PC-24',
  BE20: 'Beechcraft King Air 200',
  BE30: 'Beechcraft King Air 350',
  BE58: 'Beechcraft Baron 58',
  SR20: 'Cirrus SR20',
  SR22: 'Cirrus SR22',
  C172: 'Cessna 172',
  C182: 'Cessna 182',
  C208: 'Cessna Caravan',
  P28A: 'Piper PA-28',
  // Helicopters and misc
  R22: 'Robinson R22',
  R44: 'Robinson R44',
  R66: 'Robinson R66',
  EC30: 'Airbus H130',
  EC35: 'Airbus H135',
  EC45: 'Airbus H145',
  B06: 'Bell 206',
  B407: 'Bell 407',
  B429: 'Bell 429',
  UH60: 'Sikorsky UH-60 Black Hawk',
  C130: 'Lockheed C-130 Hercules',
  C17: 'Boeing C-17 Globemaster III',
  K35R: 'Boeing KC-135 Stratotanker',
  KC46: 'Boeing KC-46 Pegasus',
  F16: 'General Dynamics F-16',
  F18: 'McDonnell Douglas F/A-18',
};

// ADS-B emitter category codes.
const CATEGORIES: Record<string, string> = {
  A0: 'No category',
  A1: 'Light aircraft (<15,500 lb)',
  A2: 'Small aircraft (15,500–75,000 lb)',
  A3: 'Large aircraft (75,000–300,000 lb)',
  A4: 'High-vortex large aircraft',
  A5: 'Heavy aircraft (>300,000 lb)',
  A6: 'High-performance aircraft',
  A7: 'Rotorcraft',
  B1: 'Glider / sailplane',
  B2: 'Lighter-than-air',
  B3: 'Parachutist / skydiver',
  B4: 'Ultralight / hang-glider',
  B6: 'Unmanned aerial vehicle',
  B7: 'Spacecraft',
  C1: 'Emergency vehicle',
  C2: 'Service vehicle',
  C3: 'Fixed ground obstruction',
};

export function lookupAirline(callsign: string | null): {
  airline: string | null;
  flightNumber: string | null;
  operator: string | null;
} {
  if (!callsign) return { airline: null, flightNumber: null, operator: null };
  const cs = callsign.trim().toUpperCase();
  const m = cs.match(/^([A-Z]{3})(\d.*)$/);
  if (!m) return { airline: null, flightNumber: null, operator: null };
  const prefix = m[1];
  const num = m[2];
  return {
    airline: prefix,
    flightNumber: num,
    operator: AIRLINES[prefix] ?? null,
  };
}

export function lookupAircraftType(icaoType: string | null | undefined): string | null {
  if (!icaoType) return null;
  return AIRCRAFT_TYPES[icaoType.toUpperCase()] ?? null;
}

export function lookupCategory(cat: string | null | undefined): string | null {
  if (!cat) return null;
  return CATEGORIES[cat.toUpperCase()] ?? null;
}
