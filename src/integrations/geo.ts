import type { GeoPoint } from '@/types/domain';

/** Great-circle ("straight line") distance in km. NOT road distance. */
export function straightLineKm(a: GeoPoint, b: GeoPoint): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function isInsideServiceArea(p: GeoPoint, center: GeoPoint, radiusKm: number): boolean {
  return straightLineKm(p, center) <= radiusKm;
}

/** Shareable link that opens in Google Maps app / browser on any phone. */
export function mapLink(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

/** OpenStreetMap link (no Google dependency). */
export function osmLink(lat: number, lng: number): string {
  return `https://www.openstreetmap.org/?mlat=${lat.toFixed(6)}&mlon=${lng.toFixed(6)}#map=18/${lat.toFixed(6)}/${lng.toFixed(6)}`;
}

/** Navigation link for the courier (opens turn-by-turn in Google Maps if installed). */
export function navigationLink(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}&travelmode=two-wheeler`;
}

/**
 * Routing provider interface – prepared for Phase 4 (motorcycle routing,
 * real road distance, multi-stop optimisation). Phase 1 only offers the
 * straight-line estimate and always labels it as such.
 */
export interface RoutingProvider {
  name: string;
  roadDistanceKm(points: GeoPoint[]): Promise<{ km: number; minutes: number } | null>;
}

export const noRouting: RoutingProvider = {
  name: 'none',
  async roadDistanceKm() {
    return null;
  },
};
