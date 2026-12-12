import type { BusinessSettings, Merchant, NewOrderInput, Order, ServiceCategory, Stop } from '@/types/domain';
import { customerSchema, detailsSchema, dropoffSchema, pickupSchema, resolveSchedule, validateScheduleWindow } from '@/features/booking/schema';
import { normalizePhone } from '@/utils/phone';
import { ValidationError } from './types';
import { stopSummary } from '@/utils/format';

const clean = (s?: string | null) => (s ?? '').toString().trim();

function cleanStop(s: Stop): Stop {
  return {
    name: clean(s.name),
    phone: s.phone ? normalizePhone(s.phone) : '',
    neighborhood: clean(s.neighborhood),
    street: clean(s.street),
    details: clean(s.details),
    lat: typeof s.lat === 'number' && Number.isFinite(s.lat) ? +s.lat.toFixed(6) : null,
    lng: typeof s.lng === 'number' && Number.isFinite(s.lng) ? +s.lng.toFixed(6) : null,
    placeId: s.placeId || null,
    instructions: clean(s.instructions),
  };
}

/**
 * Server-side style validation shared by the demo backend.
 * (The Supabase backend performs the equivalent checks in SQL – see
 * supabase/migrations/0003_functions.sql – never trust the client alone.)
 */
export function validateAndBuild(
  input: NewOrderInput,
  ctx: { settings: BusinessSettings; categories: ServiceCategory[]; merchant: Merchant | null; now?: Date },
): Omit<Order, 'id' | 'ref' | 'createdAt' | 'updatedAt' | 'history'> {
  if (input.website) throw new ValidationError('spam');
  const cat = input.categoryId ? ctx.categories.find((c) => c.id === input.categoryId && c.active) : null;
  if (input.categoryId && !cat) throw new ValidationError('الخدمة المختارة مو متاحة حالياً');
  const kind = cat?.kind ?? 'custom';
  if (!cat && clean(input.customRequest).length < 3) throw new ValidationError('اكتب شو الطلب الخاص');

  let pickup = cleanStop(input.pickup);
  if (ctx.merchant) {
    // merchant link: pickup comes from the merchant's verified record, not from the client
    pickup = {
      name: ctx.merchant.name,
      phone: ctx.merchant.phone,
      neighborhood: ctx.merchant.neighborhood,
      street: '',
      details: ctx.merchant.address,
      lat: ctx.merchant.lat,
      lng: ctx.merchant.lng,
      placeId: null,
      instructions: pickup.instructions,
    };
  } else {
    const r = pickupSchema.safeParse(pickup);
    if (!r.success) throw new ValidationError(r.error.issues[0].message);
  }
  const dropoff = cleanStop(input.dropoff);
  const rd = dropoffSchema.safeParse(dropoff);
  if (!rd.success) throw new ValidationError(rd.error.issues[0].message);

  if (input.schedule.mode === 'scheduled') {
    const issues = validateScheduleWindow(input.schedule, ctx.now);
    if (issues.length) throw new ValidationError(issues[0][1]);
  }
  const det = detailsSchema.safeParse(input.details);
  if (!det.success) throw new ValidationError(det.error.issues[0].message);
  if (kind === 'medical' && !det.data.medicalConfirmed) throw new ValidationError('لازم تأكيد موافقة الجهة الطبية على التغليف والنقل');
  const cust = customerSchema.safeParse(input.customer);
  if (!cust.success) throw new ValidationError(cust.error.issues[0].message);

  return {
    categoryId: cat?.id ?? null,
    categoryName: cat?.name ?? 'طلب خاص',
    categoryKind: kind,
    customRequest: clean(input.customRequest) || undefined,
    pickup,
    dropoff,
    schedule: resolveSchedule(input.schedule),
    details: { ...det.data, handling: det.data.handling || '', notes: det.data.notes || '' },
    customer: { name: cust.data.name, phone: normalizePhone(cust.data.phone) },
    merchantId: ctx.merchant?.id ?? null,
    status: 'pending',
    fee: null,
    feePaid: false,
    collectedCash: false,
    currency: ctx.settings.currency.label,
    driverId: null,
    whatsappOpenedAt: null,
  };
}

export function formatRef(n: number): string {
  return `WS-${String(n).padStart(6, '0')}`;
}

export function toGuestView(o: Order) {
  return {
    id: o.id,
    ref: o.ref,
    createdAt: o.createdAt,
    categoryName: o.categoryName,
    status: o.status,
    fee: o.fee,
    currency: o.currency,
    schedule: o.schedule,
    history: o.history.map((h) => ({ status: h.status, at: h.at })),
    pickupSummary: stopSummary(o.pickup),
    dropoffSummary: stopSummary(o.dropoff),
  };
}
