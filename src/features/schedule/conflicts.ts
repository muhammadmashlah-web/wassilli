import type { Order } from '@/types/domain';
import { ACTIVE_STATUSES } from '@/features/orders/status';

export interface TimeWindow {
  start: number;
  end: number;
}

/**
 * The busy window of a scheduled order: from earliest pickup until the
 * delivery deadline (or latest pickup + 45 min if no deadline is given).
 */
export function orderWindow(o: Order): TimeWindow | null {
  const s = o.schedule;
  if (s.mode !== 'scheduled' || !s.pickupStart || !s.pickupEnd) return null;
  const start = new Date(s.pickupStart).getTime();
  const end = s.deadlineAt ? new Date(s.deadlineAt).getTime() : new Date(s.pickupEnd).getTime() + 45 * 60_000;
  return { start, end };
}

export function overlaps(a: TimeWindow, b: TimeWindow): boolean {
  return a.start < b.end && b.start < a.end;
}

/**
 * With a single courier, two scheduled orders whose windows overlap may not
 * both be possible. Returns a map orderId -> refs of conflicting orders.
 */
export function findConflicts(orders: Order[]): Record<string, string[]> {
  const active = orders.filter((o) => ACTIVE_STATUSES.includes(o.status) && orderWindow(o));
  const out: Record<string, string[]> = {};
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i],
        b = active[j];
      if (a.driverId && b.driverId && a.driverId !== b.driverId) continue; // different couriers
      if (overlaps(orderWindow(a)!, orderWindow(b)!)) {
        (out[a.id] ||= []).push(b.ref);
        (out[b.id] ||= []).push(a.ref);
      }
    }
  }
  return out;
}

export function conflictsFor(order: Order, others: Order[]): Order[] {
  const w = orderWindow(order);
  if (!w) return [];
  return others.filter((o) => o.id !== order.id && ACTIVE_STATUSES.includes(o.status) && orderWindow(o) && overlaps(w, orderWindow(o)!));
}
