import { describe, expect, it } from 'vitest';
import { normalizePhone, isValidPhone, formatPhone } from '@/utils/phone';
import { zonedToUtc, businessToday, startOfBusinessWeek, formatClock } from '@/utils/time';
import { canTransition, TRANSITIONS } from '@/features/orders/status';
import { straightLineKm, mapLink } from '@/integrations/geo';
import { estimatePrice } from '@/features/pricing/estimate';
import { DEFAULT_SETTINGS, IDLIB_CENTER } from '@/config/defaults';

describe('phone normalisation (Syria 963)', () => {
  it.each([
    ['0933123456', '963933123456'],
    ['+963 933 123 456', '963933123456'],
    ['00963933123456', '963933123456'],
    ['933123456', '963933123456'],
    ['٠٩٣٣١٢٣٤٥٦', '963933123456'],
    ['+90 555 123 4567', '905551234567'],
  ])('%s -> %s', (input, out) => expect(normalizePhone(input)).toBe(out));
  it('rejects junk', () => {
    expect(isValidPhone('123')).toBe(false);
    expect(isValidPhone('')).toBe(false);
    expect(isValidPhone('abc')).toBe(false);
  });
  it('formats for display', () => expect(formatPhone('0933123456')).toBe('+963 933 123 456'));
});

describe('Asia/Damascus business time', () => {
  it('converts wall clock to UTC (Syria is UTC+3)', () => {
    expect(zonedToUtc('2026-12-12', '10:00').toISOString()).toBe('2026-12-12T07:00:00.000Z');
    expect(zonedToUtc('2026-07-01', '00:30').toISOString()).toBe('2026-06-30T21:30:00.000Z');
  });
  it('computes business "today" independent of device timezone', () => {
    // 22:30 UTC on Dec 12 is already Dec 13 in Damascus
    expect(businessToday(new Date('2026-12-12T22:30:00Z'))).toBe('2026-12-13');
  });
  it('weeks start on Saturday', () => {
    expect(startOfBusinessWeek('2026-12-16')).toBe('2026-12-12'); // Wed -> Sat
    expect(startOfBusinessWeek('2026-12-12')).toBe('2026-12-12');
  });
  it('formats 12h Arabic clock', () => expect(formatClock('14:05')).toBe('2:05 م'));
});

describe('order status workflow', () => {
  it('allows the forward path', () => {
    const path = ['pending', 'confirmed', 'picking_up', 'picked_up', 'in_transit', 'delivered'] as const;
    for (let i = 0; i < path.length - 1; i++) expect(canTransition(path[i], path[i + 1])).toBe(true);
  });
  it('blocks skipping steps and reopening final states', () => {
    expect(canTransition('pending', 'delivered')).toBe(false);
    expect(canTransition('confirmed', 'in_transit')).toBe(false);
    expect(canTransition('delivered', 'cancelled')).toBe(false);
    expect(TRANSITIONS.cancelled).toHaveLength(0);
    expect(canTransition('in_transit', 'rejected')).toBe(false);
  });
});

describe('geo & pricing', () => {
  it('straight-line distance is sane', () => {
    const km = straightLineKm(IDLIB_CENTER, { lat: IDLIB_CENTER.lat + 0.01, lng: IDLIB_CENTER.lng });
    expect(km).toBeGreaterThan(1.0);
    expect(km).toBeLessThan(1.2);
  });
  it('map links carry coordinates', () => expect(mapLink(35.93062, 36.63393)).toContain('35.930620,36.633930'));
  it('never estimates a price unless the owner configured one', () => {
    const b = { lat: IDLIB_CENTER.lat + 0.02, lng: IDLIB_CENTER.lng };
    expect(estimatePrice(DEFAULT_SETTINGS.pricing, IDLIB_CENTER, b)).toBeNull();
    const est = estimatePrice({ ...DEFAULT_SETTINGS.pricing, enabled: true, baseFee: 10000, perKm: 2000, includedKm: 1 }, IDLIB_CENTER, b);
    expect(est?.amount).toBeGreaterThan(10000);
    expect(est?.basis).toContain('خط مستقيم');
  });
});
