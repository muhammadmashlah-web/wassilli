import { env } from '@/config/env';
import type { GeoPoint } from '@/types/domain';

export interface GeoResult {
  label: string;
  lat: number;
  lng: number;
  neighborhood?: string;
  street?: string;
}

/**
 * Replaceable geocoding provider.
 * Public Nominatim usage policy (https://operations.osmfoundation.org/policies/nominatim/):
 *  - max 1 request/second, no bulk geocoding, no client-side autocomplete
 *    => we only query when the user presses the search button, results
 *       are cached, and requests are serialised with a 1.1 s gap.
 *  - attribution is shown with every result list.
 * For production volume run your own Nominatim/Photon or use a paid provider.
 */
export interface Geocoder {
  name: string;
  attribution: string;
  search(q: string, near: GeoPoint, radiusKm: number): Promise<GeoResult[]>;
  reverse(p: GeoPoint): Promise<GeoResult | null>;
}

let last = 0;
const cache = new Map<string, unknown>();
async function throttled<T>(key: string, fn: () => Promise<T>): Promise<T> {
  if (cache.has(key)) return cache.get(key) as T;
  const wait = Math.max(0, last + 1100 - Date.now());
  last = Date.now() + wait;
  if (wait) await new Promise((r) => setTimeout(r, wait));
  const v = await fn();
  cache.set(key, v);
  return v;
}

function viewbox(c: GeoPoint, km: number) {
  const dLat = km / 111;
  const dLng = km / (111 * Math.cos((c.lat * Math.PI) / 180));
  return `${c.lng - dLng},${c.lat + dLat},${c.lng + dLng},${c.lat - dLat}`;
}

const nominatim: Geocoder = {
  name: 'nominatim',
  attribution: 'نتائج البحث من OpenStreetMap Nominatim',
  async search(q, near, radiusKm) {
    const query = q.trim();
    if (query.length < 2) return [];
    return throttled(`s:${query}`, async () => {
      const url = `${env.nominatimUrl}/search?format=jsonv2&addressdetails=1&limit=6&accept-language=ar&bounded=1&viewbox=${viewbox(near, radiusKm + 3)}&q=${encodeURIComponent(query)}`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error('geocoder ' + res.status);
      const data = (await res.json()) as any[];
      return data.map((d) => ({
        label: d.display_name as string,
        lat: +d.lat,
        lng: +d.lon,
        neighborhood: d.address?.neighbourhood || d.address?.suburb || d.address?.quarter,
        street: d.address?.road,
      }));
    });
  },
  async reverse(p) {
    return throttled(`r:${p.lat.toFixed(4)},${p.lng.toFixed(4)}`, async () => {
      const url = `${env.nominatimUrl}/reverse?format=jsonv2&addressdetails=1&zoom=17&accept-language=ar&lat=${p.lat}&lon=${p.lng}`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) return null;
      const d = (await res.json()) as any;
      if (!d || d.error) return null;
      return {
        label: d.display_name,
        lat: +d.lat,
        lng: +d.lon,
        neighborhood: d.address?.neighbourhood || d.address?.suburb || d.address?.quarter || '',
        street: d.address?.road || '',
      };
    });
  },
};

const none: Geocoder = {
  name: 'none',
  attribution: '',
  search: async () => [],
  reverse: async () => null,
};

export const geocoder: Geocoder = env.geocoder === 'none' ? none : nominatim;
