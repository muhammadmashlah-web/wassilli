import type { OrderStatus } from '@/types/domain';

export const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'بانتظار التأكيد',
  confirmed: 'مؤكد',
  picking_up: 'المندوب بالطريق للاستلام',
  picked_up: 'تم الاستلام',
  in_transit: 'قيد التوصيل',
  delivered: 'تم التسليم',
  rejected: 'مرفوض',
  cancelled: 'ملغى',
};

export const STATUS_TONE: Record<OrderStatus, 'neutral' | 'brand' | 'info' | 'success' | 'danger' | 'warning'> = {
  pending: 'warning',
  confirmed: 'info',
  picking_up: 'brand',
  picked_up: 'brand',
  in_transit: 'brand',
  delivered: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
};

/** The only allowed transitions. Enforced in the UI, the demo backend and a DB trigger. */
export const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['confirmed', 'rejected', 'cancelled'],
  confirmed: ['picking_up', 'cancelled'],
  picking_up: ['picked_up', 'cancelled'],
  picked_up: ['in_transit', 'cancelled'],
  in_transit: ['delivered', 'cancelled'],
  delivered: [],
  rejected: [],
  cancelled: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export const ACTIVE_STATUSES: OrderStatus[] = ['pending', 'confirmed', 'picking_up', 'picked_up', 'in_transit'];
export const IN_PROGRESS_STATUSES: OrderStatus[] = ['picking_up', 'picked_up', 'in_transit'];
export const FINAL_STATUSES: OrderStatus[] = ['delivered', 'rejected', 'cancelled'];

/** Customer-facing progress steps (shown on "طلباتي"). */
export const PROGRESS_STEPS: { status: OrderStatus; label: string }[] = [
  { status: 'pending', label: 'انسجل الطلب' },
  { status: 'confirmed', label: 'أكّده المندوب' },
  { status: 'picked_up', label: 'استلمنا الغرض' },
  { status: 'in_transit', label: 'بالطريق' },
  { status: 'delivered', label: 'وصل' },
];

export function progressIndex(status: OrderStatus): number {
  switch (status) {
    case 'pending':
      return 0;
    case 'confirmed':
    case 'picking_up':
      return 1;
    case 'picked_up':
      return 2;
    case 'in_transit':
      return 3;
    case 'delivered':
      return 4;
    default:
      return -1;
  }
}

/** Label for the courier's primary "next step" button. */
export const NEXT_ACTION_LABEL: Partial<Record<OrderStatus, string>> = {
  confirmed: 'بدء الاستلام',
  picking_up: 'تأكيد الاستلام',
  picked_up: 'بدء التوصيل',
  in_transit: 'تم التسليم',
};

export function nextForwardStatus(s: OrderStatus): OrderStatus | null {
  const map: Partial<Record<OrderStatus, OrderStatus>> = {
    confirmed: 'picking_up',
    picking_up: 'picked_up',
    picked_up: 'in_transit',
    in_transit: 'delivered',
  };
  return map[s] ?? null;
}
