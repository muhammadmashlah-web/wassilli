import { describe, expect, it } from 'vitest';
import { validateScheduleWindow, resolveSchedule, dropoffSchema, pickupSchema } from '@/features/booking/schema';
import { businessToday, addDays } from '@/utils/time';

const now = new Date('2026-12-12T08:00:00Z'); // 11:00 Damascus
const tomorrow = addDays(businessToday(now), 1);

describe('scheduling validation', () => {
  it('accepts a valid future window', () => {
    expect(validateScheduleWindow({ mode: 'scheduled', date: tomorrow, earliest: '10:00', latest: '11:00', deadline: '12:00' }, now)).toEqual([]);
  });
  it('rejects past dates', () => {
    const issues = validateScheduleWindow({ mode: 'scheduled', date: '2026-12-01', earliest: '10:00', latest: '11:00' }, now);
    expect(issues[0][0]).toBe('date');
  });
  it('rejects a pickup time earlier today', () => {
    const issues = validateScheduleWindow({ mode: 'scheduled', date: '2026-12-12', earliest: '09:00', latest: '12:00' }, now);
    expect(issues.map((i) => i[0])).toContain('earliest');
  });
  it('rejects latest before earliest', () => {
    const issues = validateScheduleWindow({ mode: 'scheduled', date: tomorrow, earliest: '12:00', latest: '11:00' }, now);
    expect(issues.map((i) => i[0])).toContain('latest');
  });
  it('rejects a deadline before the pickup window ends', () => {
    const issues = validateScheduleWindow({ mode: 'scheduled', date: tomorrow, earliest: '10:00', latest: '11:00', deadline: '10:30' }, now);
    expect(issues.map((i) => i[0])).toContain('deadline');
  });
  it('rejects bookings too far ahead', () => {
    const issues = validateScheduleWindow({ mode: 'scheduled', date: addDays(tomorrow, 60), earliest: '10:00', latest: '11:00' }, now);
    expect(issues.map((i) => i[0])).toContain('date');
  });
  it('requires fields', () => {
    expect(validateScheduleWindow({ mode: 'scheduled' }, now).length).toBe(3);
  });
  it('resolves UTC instants in Damascus time', () => {
    const r = resolveSchedule({ mode: 'scheduled', date: '2026-12-13', earliest: '10:00', latest: '11:00', deadline: '12:00' });
    expect(r.pickupStart).toBe('2026-12-13T07:00:00.000Z');
    expect(r.deadlineAt).toBe('2026-12-13T09:00:00.000Z');
  });
});

describe('address validation (GPS optional)', () => {
  const blank = { name: '', phone: '', neighborhood: '', street: '', details: '' };
  it('accepts manual address without coordinates', () => {
    expect(pickupSchema.safeParse({ ...blank, neighborhood: 'الحي الشمالي', street: 'جنب الجامع' }).success).toBe(true);
  });
  it('accepts a map pin without typed address', () => {
    expect(pickupSchema.safeParse({ ...blank, lat: 35.93, lng: 36.63 }).success).toBe(true);
  });
  it('rejects an empty location', () => {
    expect(pickupSchema.safeParse(blank).success).toBe(false);
  });
  it('destination needs recipient name and valid phone', () => {
    expect(dropoffSchema.safeParse({ ...blank, neighborhood: 'حي', details: 'بناية' }).success).toBe(false);
    expect(dropoffSchema.safeParse({ ...blank, neighborhood: 'حي', name: 'أحمد', phone: '0933123456' }).success).toBe(true);
    expect(dropoffSchema.safeParse({ ...blank, neighborhood: 'حي', name: 'أحمد', phone: '12' }).success).toBe(false);
  });
});
