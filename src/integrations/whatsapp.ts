import type { Order, Stop } from '@/types/domain';
import { mapLink } from './geo';
import { formatClock, formatBusinessDate } from '@/utils/time';
import { normalizePhone, formatPhone } from '@/utils/phone';

/**
 * WhatsApp Click-to-Chat (official, free): https://wa.me/<number>?text=<encoded>
 * The message opens as a DRAFT in WhatsApp – nothing is sent until the
 * customer taps send. We never claim a message was delivered.
 */
export function waLink(number: string, text: string): string | null {
  const n = normalizePhone(number);
  if (!n) return null; // never send to a fake / unconfigured number
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}

function stopText(s: Stop): string {
  const parts = [s.name, s.neighborhood, s.street, s.details].filter((x) => x && x.trim());
  return parts.join('، ') || 'محدد عالخريطة';
}

export function requestedTimeText(o: Pick<Order, 'schedule'>): { pickup: string; deadline: string } {
  const s = o.schedule;
  if (s.mode !== 'scheduled' || !s.date) return { pickup: 'بأقرب وقت ممكن', deadline: '—' };
  return {
    pickup: `${formatBusinessDate(s.date)}، بين ${formatClock(s.earliest!)} و ${formatClock(s.latest!)}`,
    deadline: s.deadline ? `${formatBusinessDate(s.date)}، ${formatClock(s.deadline)}` : '—',
  };
}

/** Structured Arabic order message (customer -> business). */
export function buildOrderMessage(o: Order): string {
  const t = requestedTimeText(o);
  const medical = o.categoryKind === 'medical';
  const lines: string[] = [
    '🛵 عندك طلب توصيل جديد',
    `من: ${stopText(o.pickup)}`,
    `إلى: ${stopText(o.dropoff)}`,
    `لازم يوصل: ${t.deadline !== '—' ? t.deadline : o.schedule.mode === 'scheduled' ? t.pickup : 'بأقرب وقت ممكن'}`,
    '',
    '— التفاصيل —',
    `رقم الطلب: ${o.ref}`,
    `نوع الخدمة: ${o.categoryName}${o.customRequest ? ` (${o.customRequest})` : ''}`,
    `اسم الزبون: ${o.customer.name}`,
    `رقم الهاتف: ${formatPhone(o.customer.phone)}`,
    '',
    `مكان الاستلام: ${stopText(o.pickup)}`,
  ];
  if (o.pickup.lat != null && o.pickup.lng != null) lines.push(`خريطة الاستلام: ${mapLink(o.pickup.lat, o.pickup.lng)}`);
  lines.push(`مكان التسليم: ${stopText(o.dropoff)}`);
  if (o.dropoff.lat != null && o.dropoff.lng != null) lines.push(`خريطة التسليم: ${mapLink(o.dropoff.lat, o.dropoff.lng)}`);
  lines.push('', `موعد الاستلام: ${t.pickup}`, `آخر موعد للتسليم: ${t.deadline}`, '');
  // Medical orders: never put sensitive details in an ordinary WhatsApp message.
  lines.push(`تفاصيل الطلب: ${medical ? 'طلب طبي — التفاصيل محفوظة بالنظام فقط' : o.details.description}`);
  if (!medical && o.details.collectAmount) lines.push(`مبلغ للتحصيل: ${o.details.collectAmount} ${o.currency}`);
  if (!medical && o.details.notes) lines.push(`ملاحظات: ${o.details.notes}`);
  lines.push('', 'يرجى تأكيد الطلب وتحديد أجرة التوصيل.');
  return lines.join('\n');
}

/** Short message from courier to customer (dashboard quick action). */
export function buildCourierToCustomerMessage(o: Order, currencyLabel: string, brandName: string): string {
  const fee = o.fee != null ? `${o.fee} ${currencyLabel}` : 'رح نحددها قريباً';
  return [`مرحبا ${o.customer.name}، معك ${brandName} 👋`, `بخصوص طلبك رقم ${o.ref}.`, `أجرة التوصيل: ${fee}`].join('\n');
}
