import type { GeoPoint } from '@/types/domain';

const valid = (lat: number, lng: number) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
const pt = (a: string, b: string): GeoPoint | null => {
  const lat = parseFloat(a),
    lng = parseFloat(b);
  return valid(lat, lng) ? { lat: +lat.toFixed(6), lng: +lng.toFixed(6) } : null;
};

const NUM = '(-?\\d{1,3}(?:\\.\\d+)?)';

/**
 * Pull coordinates out of anything an admin might paste: a full Google Maps
 * URL (place pin, @center, ?q=, ?ll=, /dir/), a "lat, lng" pair, or a
 * geo: URI. Short links (maps.app.goo.gl) have no coordinates in them and
 * must be resolved first – see isShortMapsLink.
 */
export function parseMapsLink(input: string): GeoPoint | null {
  if (!input) return null;
  let s = input.trim();
  try {
    s = decodeURIComponent(s);
  } catch {
    /* keep raw */
  }
  s = s.replace(/\+/g, ' ');
  // The actual place pin is the most precise: ...!3d36.12!4d36.63
  const pin = [...s.matchAll(new RegExp(`!3d${NUM}!4d${NUM}`, 'g'))].at(-1);
  if (pin) return pt(pin[1], pin[2]);
  const patterns = [
    new RegExp(`[?&](?:q|query|ll|sll|center|destination|daddr)=(?:loc:)?\\s*${NUM}\\s*,\\s*${NUM}`),
    new RegExp(`/(?:place|search|dir)/(?:[^/@]*/)*?\\s*${NUM}\\s*,\\s*${NUM}`),
    new RegExp(`@${NUM},${NUM}`),
    new RegExp(`^geo:${NUM},${NUM}`),
    new RegExp(`^\\s*${NUM}\\s*[,،\\s]\\s*${NUM}\\s*$`),
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (m) {
      const p = pt(m[1], m[2]);
      if (p) return p;
    }
  }
  return null;
}

/** Place name embedded in a /maps/place/<name>/ URL, if any. */
export function parseMapsPlaceName(input: string): string {
  try {
    const m = decodeURIComponent(input).match(/\/maps\/place\/([^/@?]+)/);
    if (!m) return '';
    const name = m[1].replace(/\+/g, ' ').trim();
    return /^-?\d/.test(name) ? '' : name;
  } catch {
    return '';
  }
}

export function isShortMapsLink(input: string): boolean {
  return /^(https?:\/\/)?(maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs|maps\.google\.[a-z.]+\/\?cid=)/i.test(input.trim());
}

export const googleMapsUrl = (p: GeoPoint) => `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;
