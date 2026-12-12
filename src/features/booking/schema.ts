import { z } from 'zod';
import { isValidPhone } from '@/utils/phone';
import { businessToday, minutesOf, zonedToUtc } from '@/utils/time';
import type { OrderSchedule } from '@/types/domain';

const phone = z
  .string()
  .trim()
  .min(1, 'رقم الهاتف مطلوب')
  .refine(isValidPhone, 'رقم الهاتف مو صحيح، مثال: 0933123456');

const optionalPhone = z
  .string()
  .trim()
  .refine((v) => v === '' || isValidPhone(v), 'رقم الهاتف مو صحيح');

const coord = z.number().finite().nullable().optional();

export const stopSchema = z
  .object({
    name: z.string().trim().max(80, 'الاسم طويل كتير'),
    phone: optionalPhone,
    neighborhood: z.string().trim().max(80),
    street: z.string().trim().max(120),
    details: z.string().trim().max(300),
    lat: coord,
    lng: coord,
    placeId: z.string().nullable().optional(),
    instructions: z.string().trim().max(300).optional(),
  })
  .refine((s) => (s.lat != null && s.lng != null) || s.neighborhood.length >= 2 || s.street.length >= 2 || s.details.length >= 4, {
    message: 'حدد الموقع عالخريطة أو اكتب الحي وأقرب معلم',
    path: ['details'],
  });

export const pickupSchema = stopSchema;

export const dropoffSchema = stopSchema.and(
  z.object({
    name: z.string().trim().min(2, 'اكتب اسم المستلم'),
    phone,
  }),
);

export const scheduleSchema = z
  .object({
    mode: z.enum(['asap', 'scheduled']),
    date: z.string().optional(),
    earliest: z.string().optional(),
    latest: z.string().optional(),
    deadline: z.string().optional(),
  })
  .superRefine((s, ctx) => {
    if (s.mode !== 'scheduled') return;
    const issues = validateScheduleWindow(s as OrderSchedule);
    for (const [path, message] of issues) ctx.addIssue({ code: 'custom', path: [path], message });
  });

/**
 * Validate a scheduled window in business time (Asia/Damascus).
 * Returns a list of [field, message] problems.
 */
export function validateScheduleWindow(s: OrderSchedule, now = new Date()): [string, string][] {
  const out: [string, string][] = [];
  const timeRe = /^\d{2}:\d{2}$/;
  if (!s.date || !/^\d{4}-\d{2}-\d{2}$/.test(s.date)) out.push(['date', 'اختار تاريخ الاستلام']);
  if (!s.earliest || !timeRe.test(s.earliest)) out.push(['earliest', 'حدد أبكر وقت للاستلام']);
  if (!s.latest || !timeRe.test(s.latest)) out.push(['latest', 'حدد آخر وقت للاستلام']);
  if (out.length) return out;
  if (s.date! < businessToday(now)) {
    out.push(['date', 'هالتاريخ صار بالماضي']);
    return out;
  }
  const start = zonedToUtc(s.date!, s.earliest!);
  const end = zonedToUtc(s.date!, s.latest!);
  if (start.getTime() < now.getTime() + 15 * 60_000) out.push(['earliest', 'أبكر وقت لازم يكون بعد ربع ساعة من هلق على الأقل']);
  if (minutesOf(s.latest!) <= minutesOf(s.earliest!)) out.push(['latest', 'آخر وقت للاستلام لازم يكون بعد أبكر وقت']);
  else if (end.getTime() - start.getTime() < 15 * 60_000) out.push(['latest', 'خلّي فرق ربع ساعة على الأقل بين الوقتين']);
  if (s.deadline) {
    if (!timeRe.test(s.deadline)) out.push(['deadline', 'الوقت مو صحيح']);
    else if (minutesOf(s.deadline) <= minutesOf(s.latest!)) out.push(['deadline', 'آخر موعد للتسليم لازم يكون بعد آخر وقت للاستلام']);
  }
  const maxDays = 30;
  const limit = new Date(now.getTime() + maxDays * 86400_000);
  if (start > limit) out.push(['date', `فيك تحجز لحد ${maxDays} يوم لقدام بس`]);
  return out;
}

/** Fill derived UTC instants for a schedule. */
export function resolveSchedule(s: OrderSchedule): OrderSchedule {
  if (s.mode !== 'scheduled' || !s.date || !s.earliest || !s.latest) {
    return { mode: 'asap', pickupStart: null, pickupEnd: null, deadlineAt: null };
  }
  return {
    mode: 'scheduled',
    date: s.date,
    earliest: s.earliest,
    latest: s.latest,
    deadline: s.deadline || undefined,
    pickupStart: zonedToUtc(s.date, s.earliest).toISOString(),
    pickupEnd: zonedToUtc(s.date, s.latest).toISOString(),
    deadlineAt: s.deadline ? zonedToUtc(s.date, s.deadline).toISOString() : null,
  };
}

const nanToNull = (v: unknown) => (typeof v === 'number' && Number.isNaN(v) ? null : v);
const optionalAmount = z.preprocess(nanToNull, z.number({ error: 'المبلغ مو صحيح' }).min(0, 'المبلغ مو صحيح').max(1e12, 'المبلغ مو صحيح').nullable().optional());

export const detailsSchema = z.object({
  description: z.string().trim().min(3, 'احكيلنا شو الغرض باختصار').max(500),
  size: z.enum(['small', 'medium', 'large']),
  weightKg: z.preprocess(nanToNull, z.number({ error: 'الوزن مو صحيح' }).gt(0, 'الوزن لازم يكون أكبر من صفر').max(30, 'الوزن لازم يكون لحد 30 كغ (موتور)').nullable().optional()),
  fragile: z.boolean(),
  handling: z.string().trim().max(300).optional(),
  collectAmount: optionalAmount,
  purchaseAmount: optionalAmount,
  storeName: z.string().trim().max(120).optional(),
  sheinCode: z.string().trim().max(60).optional(),
  sealed: z.boolean().optional(),
  medicalConfirmed: z.boolean().optional(),
  feePayer: z.enum(['sender', 'recipient', 'customer']),
  notes: z.string().trim().max(500).optional(),
});

export const customerSchema = z.object({
  name: z.string().trim().min(2, 'اكتب اسمك').max(80),
  phone,
});

export type StopForm = z.input<typeof stopSchema>;
export type DetailsForm = z.input<typeof detailsSchema>;
