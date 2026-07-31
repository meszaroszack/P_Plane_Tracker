import { FlightDataProvider } from '../types';
import { config } from '../utils/config';
import { openskyProvider } from './openskyClient';
import { aviationstackProvider } from './aviationstackClient';

/**
 * Registry of providers. To add a new source (e.g. local dump1090 receiver),
 * implement FlightDataProvider and add it here.
 */
const PROVIDERS: Record<string, FlightDataProvider> = {
  opensky: openskyProvider,
  aviationstack: aviationstackProvider,
};

export function getProvider(name = config.provider): FlightDataProvider {
  const p = PROVIDERS[name];
  if (!p) {
    console.warn(
      `[providers] Unknown FLIGHT_API_PROVIDER="${name}", falling back to opensky`,
    );
    return openskyProvider;
  }
  return p;
}

export { openskyProvider, aviationstackProvider };
