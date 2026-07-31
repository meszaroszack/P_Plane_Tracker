import { FlightDataProvider, Flight, HomeLocation } from '../types';
import { config } from '../utils/config';
import { openskyProvider } from './openskyClient';
import { aviationstackProvider } from './aviationstackClient';
import { adsbLolProvider, adsbFiProvider } from './adsbLolClient';

/**
 * Registry of providers. To add a new source (e.g. local dump1090), implement
 * FlightDataProvider and add it here.
 */
const PROVIDERS: Record<string, FlightDataProvider> = {
  'adsb.lol': adsbLolProvider,
  adsblol: adsbLolProvider,
  'adsb.fi': adsbFiProvider,
  adsbfi: adsbFiProvider,
  opensky: openskyProvider,
  aviationstack: aviationstackProvider,
};

/**
 * Waterfall: try each provider in order until one succeeds. This is what the
 * flights route actually calls. The single-provider getProvider() below is
 * kept for callers that want a specific source.
 *
 * Default order: adsb.lol (no auth, fastest, most reliable) -> adsb.fi
 * (backup mirror) -> OpenSky (auth-friendly, richer for some users) ->
 * aviationstack (last resort, has origin/destination).
 *
 * FLIGHT_API_PROVIDER pins the primary provider to the head of the list.
 */
function buildWaterfall(): FlightDataProvider[] {
  const order: string[] = ['adsb.lol', 'adsb.fi', 'opensky'];
  const primary = config.provider;
  if (primary && PROVIDERS[primary] && !order.includes(primary)) {
    order.unshift(primary);
  } else if (primary && order.includes(primary)) {
    // Move it to the front.
    order.splice(order.indexOf(primary), 1);
    order.unshift(primary);
  }
  // Only include aviationstack if a key is set.
  if (config.aviationstack.apiKey) order.push('aviationstack');
  return order.map((k) => PROVIDERS[k]).filter(Boolean);
}

export const waterfallProvider: FlightDataProvider = {
  name: 'waterfall',
  async fetchFlightsNear(home: HomeLocation): Promise<Flight[]> {
    const providers = buildWaterfall();
    let lastErr: unknown;
    for (const p of providers) {
      try {
        const flights = await p.fetchFlightsNear(home);
        // Attach the provider that actually served the data.
        (waterfallProvider as any).lastProvider = p.name;
        return flights;
      } catch (err) {
        lastErr = err;
        continue;
      }
    }
    throw lastErr ?? new Error('All providers failed');
  },
};

export function getProvider(name = config.provider): FlightDataProvider {
  const p = PROVIDERS[name];
  if (!p) {
    console.warn(
      `[providers] Unknown FLIGHT_API_PROVIDER="${name}", using waterfall`,
    );
    return waterfallProvider;
  }
  return p;
}

export { openskyProvider, aviationstackProvider, adsbLolProvider, adsbFiProvider };
