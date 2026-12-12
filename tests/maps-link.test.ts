import { describe, expect, it } from 'vitest';
import { isShortMapsLink, parseMapsLink, parseMapsPlaceName } from '@/utils/mapsLink';

describe('parseMapsLink', () => {
  it('prefers the place pin over the map center', () => {
    const u = 'https://www.google.com/maps/place/%D9%85%D8%AE%D8%A8%D8%B1/@35.9300,36.6300,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d35.931234!4d36.634567!16s';
    expect(parseMapsLink(u)).toEqual({ lat: 35.931234, lng: 36.634567 });
    expect(parseMapsPlaceName(u)).toBe('مخبر');
  });
  it('reads @center, ?q=, ?query= and plain pairs', () => {
    expect(parseMapsLink('https://www.google.com/maps/@35.93,36.63,15z')).toEqual({ lat: 35.93, lng: 36.63 });
    expect(parseMapsLink('https://maps.google.com/?q=35.9301,36.6302')).toEqual({ lat: 35.9301, lng: 36.6302 });
    expect(parseMapsLink('https://www.google.com/maps/search/?api=1&query=35.93%2C36.63')).toEqual({ lat: 35.93, lng: 36.63 });
    expect(parseMapsLink('https://www.google.com/maps/search/35.93,+36.63?entry=tts')).toEqual({ lat: 35.93, lng: 36.63 });
    expect(parseMapsLink(' 35.93, 36.63 ')).toEqual({ lat: 35.93, lng: 36.63 });
  });
  it('rejects junk and flags short links', () => {
    expect(parseMapsLink('hello')).toBeNull();
    expect(parseMapsLink('https://maps.app.goo.gl/AbCdEf')).toBeNull();
    expect(isShortMapsLink('https://maps.app.goo.gl/AbCdEf')).toBe(true);
    expect(isShortMapsLink('https://www.google.com/maps/@1,2,3z')).toBe(false);
  });
});
