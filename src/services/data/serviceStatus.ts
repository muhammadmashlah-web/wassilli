import type { BusinessSettings, Driver, ServiceStatus } from '@/types/domain';
import { minutesOf, zonedParts } from '@/utils/time';

export function isWithinHours(s: BusinessSettings, now = new Date()): boolean {
  const z = zonedParts(now);
  const h = s.hours[z.weekday];
  if (!h) return false;
  const m = z.hour * 60 + z.minute;
  const open = minutesOf(h.open);
  const close = minutesOf(h.close);
  return close > open ? m >= open && m < close : m >= open || m < close; // supports past-midnight
}

/** Real availability = operating hours AND the courier's own status. Never faked. */
export function computeServiceStatus(s: BusinessSettings, drivers: Driver[], now = new Date()): ServiceStatus {
  const open = isWithinHours(s, now);
  const active = drivers.filter((d) => d.active);
  let availability: ServiceStatus['availability'] = 'unknown';
  if (!open) availability = 'closed';
  else if (active.some((d) => d.availability === 'available')) availability = 'available';
  else if (active.some((d) => d.availability === 'busy')) availability = 'busy';
  else if (active.length) availability = 'offline';
  const acceptsScheduled = s.allowScheduledWhileBusy || availability === 'available';
  return { open, availability, acceptsScheduled };
}
