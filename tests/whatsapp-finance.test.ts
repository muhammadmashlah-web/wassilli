import { describe, expect, it } from 'vitest';
import { buildOrderMessage, waLink } from '@/integrations/whatsapp';
import { ledgerToCsv, merchantBalances, summarize, unpaidOrders, filterPeriod } from '@/features/finance/calc';
import { findConflicts } from '@/features/schedule/conflicts';
import { resolveSchedule } from '@/features/booking/schema';
import type { LedgerEntry, Order } from '@/types/domain';

export function makeOrder(over: Partial<Order> = {}): Order {
  return {
    id: 'o1',
    ref: 'WS-000124',
    createdAt: '2026-12-12T08:00:00Z',
    updatedAt: '2026-12-12T08:00:00Z',
    categoryId: 'c1',
    categoryName: 'توصيل طرد أو غرض',
    categoryKind: 'parcel',
    pickup: { name: 'محل الأمل', phone: '963933000001', neighborhood: 'الحي الشمالي', street: 'جنب الجامع', details: 'الطابق الأرضي', lat: 35.93, lng: 36.63 },
    dropoff: { name: 'سارة', phone: '963933000002', neighborhood: 'حي القصور', street: 'شارع الثورة', details: 'بناية 3', lat: null, lng: null },
    schedule: { mode: 'asap' },
    details: { description: 'كيس أواعي & هدية', size: 'small', fragile: false, feePayer: 'sender', notes: 'اتصل قبل' },
    customer: { name: 'محمد', phone: '963933123456' },
    status: 'pending',
    history: [],
    fee: null,
    feePaid: false,
    collectedCash: false,
    currency: 'ل.س',
    ...over,
  };
}

describe('WhatsApp click-to-chat', () => {
  it('builds the structured Arabic message', () => {
    const m = buildOrderMessage(makeOrder());
    expect(m).toContain('طلب توصيل جديد');
    expect(m).toContain('رقم الطلب: WS-000124');
    expect(m).toContain('نوع الخدمة: توصيل طرد أو غرض');
    expect(m).toContain('اسم الزبون: محمد');
    expect(m).toContain('رقم الهاتف: +963 933 123 456');
    expect(m).toContain('خريطة الاستلام: https://www.google.com/maps/search/?api=1&query=35.930000,36.630000');
    expect(m).not.toContain('خريطة التسليم'); // no pin -> no fake map link
    expect(m).toContain('موعد الاستلام: بأقرب وقت ممكن');
    expect(m).toContain('يرجى تأكيد الطلب وتحديد أجرة التوصيل.');
  });
  it('URL-encodes correctly and round-trips', () => {
    const text = buildOrderMessage(makeOrder());
    const url = waLink('0933 111 222', text)!;
    expect(url.startsWith('https://wa.me/963933111222?text=')).toBe(true);
    expect(url).not.toMatch(/[\s&](?!$)/.source ? / / : /x/);
    expect(decodeURIComponent(url.split('?text=')[1])).toBe(text);
  });
  it('refuses to build a link without a configured number', () => {
    expect(waLink('', 'x')).toBeNull();
    expect(waLink('123', 'x')).toBeNull();
  });
  it('never puts medical details in WhatsApp', () => {
    const m = buildOrderMessage(makeOrder({ categoryKind: 'medical', details: { description: 'نتيجة تحليل فلان', size: 'small', fragile: false, feePayer: 'sender', notes: 'سري' } }));
    expect(m).not.toContain('نتيجة تحليل');
    expect(m).not.toContain('سري');
    expect(m).toContain('التفاصيل محفوظة بالنظام فقط');
  });
  it('includes scheduled times', () => {
    const m = buildOrderMessage(makeOrder({ schedule: resolveSchedule({ mode: 'scheduled', date: '2026-12-13', earliest: '10:00', latest: '11:00', deadline: '12:00' }) }));
    expect(m).toMatch(/موعد الاستلام: .*10:00 ص.*11:00 ص/);
    expect(m).toMatch(/آخر موعد للتسليم: .*12:00 م/);
  });
});

const e = (type: LedgerEntry['type'], amount: number, extra: Partial<LedgerEntry> = {}): LedgerEntry => ({ id: Math.random().toString(), type, amount, date: new Date().toISOString(), createdAt: '', ...extra });

describe('finance', () => {
  it('money collected for merchants is not revenue', () => {
    const s = summarize([e('delivery_fee', 10000), e('cod_collected', 500000, { merchantId: 'm1' }), e('fuel', 3000), e('expense', 1000), e('customer_purchase', 20000)]);
    expect(s.revenue).toBe(10000);
    expect(s.expenses).toBe(4000);
    expect(s.net).toBe(6000);
  });
  it('tracks merchant balances', () => {
    expect(merchantBalances([e('cod_collected', 500, { merchantId: 'm1' }), e('cod_settled', 200, { merchantId: 'm1' })])).toEqual({ m1: 300 });
  });
  it('lists unpaid delivered orders', () => {
    expect(unpaidOrders([makeOrder({ status: 'delivered', fee: 5000 }), makeOrder({ id: 'o2', status: 'delivered', fee: 5000, feePaid: true })])).toHaveLength(1);
  });
  it('period filter keeps today', () => expect(filterPeriod([e('fuel', 1)], 'today')).toHaveLength(1));
  it('CSV export has BOM and blocks formula injection', () => {
    const csv = ledgerToCsv([e('expense', 10, { note: '=HYPERLINK("x")' })]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
  });
});

describe('schedule conflicts (single courier)', () => {
  it('flags overlapping windows', () => {
    const a = makeOrder({ id: 'a', ref: 'WS-1', status: 'confirmed', schedule: resolveSchedule({ mode: 'scheduled', date: '2026-12-13', earliest: '10:00', latest: '11:00', deadline: '12:00' }) });
    const b = makeOrder({ id: 'b', ref: 'WS-2', status: 'pending', schedule: resolveSchedule({ mode: 'scheduled', date: '2026-12-13', earliest: '11:30', latest: '12:30' }) });
    const c = makeOrder({ id: 'c', ref: 'WS-3', status: 'pending', schedule: resolveSchedule({ mode: 'scheduled', date: '2026-12-13', earliest: '15:00', latest: '16:00' }) });
    const r = findConflicts([a, b, c]);
    expect(r.a).toEqual(['WS-2']);
    expect(r.c).toBeUndefined();
  });
  it('ignores cancelled orders', () => {
    const a = makeOrder({ id: 'a', status: 'cancelled', schedule: resolveSchedule({ mode: 'scheduled', date: '2026-12-13', earliest: '10:00', latest: '11:00' }) });
    const b = makeOrder({ id: 'b', status: 'pending', schedule: resolveSchedule({ mode: 'scheduled', date: '2026-12-13', earliest: '10:00', latest: '11:00' }) });
    expect(findConflicts([a, b])).toEqual({});
  });
});
