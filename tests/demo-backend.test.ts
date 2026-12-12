import { beforeEach, describe, expect, it } from 'vitest';
import { createDemoProvider, DEMO_CREDENTIALS, resetDemoData } from '@/services/data/demo';
import { AuthError, NetworkError, RateLimitError, ValidationError } from '@/services/data/types';
import type { NewOrderInput } from '@/types/domain';
import { addDays, businessToday } from '@/utils/time';
import { summarize, filterPeriod } from '@/features/finance/calc';

const p = createDemoProvider({ latency: 0 });

function input(over: Partial<NewOrderInput> = {}): NewOrderInput {
  return {
    idempotencyKey: crypto.randomUUID(),
    categoryId: null,
    customRequest: 'جيبلي مفتاح',
    pickup: { name: '', phone: '', neighborhood: 'الحي الشمالي', street: 'جنب الجامع', details: '', lat: null, lng: null },
    dropoff: { name: 'سارة', phone: '0933000002', neighborhood: 'حي القصور', street: '', details: 'بناية 3', lat: null, lng: null },
    schedule: { mode: 'asap' },
    details: { description: 'مفتاح بيت', size: 'small', fragile: false, feePayer: 'sender' },
    customer: { name: 'محمد', phone: '0933123456' },
    ...over,
  };
}

function setOnline(v: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => v });
}

beforeEach(async () => {
  localStorage.clear();
  resetDemoData();
  setOnline(true);
});

describe('guest ordering (no registration)', () => {
  it('creates an order with manual addresses only', async () => {
    const r = await p.createOrder(input());
    expect(r.ref).toMatch(/^WS-\d{6}$/);
    expect(r.accessToken.length).toBeGreaterThan(20);
    expect(r.order.status).toBe('pending');
    expect(r.order.customer.phone).toBe('963933123456');
  });
  it('creates an order with map pins', async () => {
    const r = await p.createOrder(input({ pickup: { name: '', phone: '', neighborhood: '', street: '', details: '', lat: 35.931, lng: 36.634 }, dropoff: { name: 'سارة', phone: '0933000002', neighborhood: '', street: '', details: '', lat: 35.925, lng: 36.64 } }));
    expect(r.order.pickup.lat).toBe(35.931);
  });
  it('repeated submission with the same key does not duplicate', async () => {
    const i = input();
    const a = await p.createOrder(i);
    const b = await p.createOrder(i);
    expect(b.duplicate).toBe(true);
    expect(b.id).toBe(a.id);
    await p.signIn(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password);
    const all = await p.listOrders();
    expect(all.filter((o) => o.id === a.id)).toHaveLength(1);
  });
  it('fails clearly when offline and nothing is saved server-side', async () => {
    setOnline(false);
    await expect(p.createOrder(input())).rejects.toBeInstanceOf(NetworkError);
    setOnline(true);
    await p.signIn(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password);
    expect((await p.listOrders()).some((o) => o.customer.name === 'محمد')).toBe(false);
  });
  it('rejects invalid schedules server-side', async () => {
    await expect(p.createOrder(input({ schedule: { mode: 'scheduled', date: '2020-01-01', earliest: '10:00', latest: '11:00' } }))).rejects.toBeInstanceOf(ValidationError);
    const ok = await p.createOrder(input({ schedule: { mode: 'scheduled', date: addDays(businessToday(), 1), earliest: '10:00', latest: '11:00', deadline: '12:00' } }));
    expect(ok.order.schedule.pickupStart).toBeTruthy();
  });
  it('blocks the honeypot and rate-limits spam', async () => {
    await expect(p.createOrder(input({ website: 'http://spam' }))).rejects.toBeInstanceOf(ValidationError);
    for (let i = 0; i < 5; i++) await p.createOrder(input());
    await expect(p.createOrder(input())).rejects.toBeInstanceOf(RateLimitError);
  });
  it('medical orders need explicit provider approval', async () => {
    const cats = await p.listCategories();
    const med = cats.find((c) => c.kind === 'medical')!;
    await expect(p.createOrder(input({ categoryId: med.id, customRequest: undefined }))).rejects.toThrow(/موافقة/);
    const ok = await p.createOrder(input({ categoryId: med.id, customRequest: undefined, details: { description: 'مغلف مختوم', size: 'small', fragile: false, feePayer: 'sender', medicalConfirmed: true } }));
    expect(ok.order.categoryKind).toBe('medical');
  });
});

describe('guest privacy', () => {
  it('a customer only sees orders whose token they hold', async () => {
    const a = await p.createOrder(input({ customer: { name: 'زبون أ', phone: '0933111111' } }));
    const b = await p.createOrder(input({ customer: { name: 'زبون ب', phone: '0933222222' } }));
    const seenByA = await p.getGuestOrders([a.accessToken]);
    expect(seenByA.map((o) => o.id)).toEqual([a.id]);
    expect(seenByA.map((o) => o.id)).not.toContain(b.id);
    expect(await p.getGuestOrders(['guessed-token'])).toEqual([]);
    // guest view exposes no phone numbers or names
    expect(JSON.stringify(seenByA)).not.toContain('933111111');
  });
  it('a guest cannot cancel someone else’s order', async () => {
    const a = await p.createOrder(input());
    const b = await p.createOrder(input({ customer: { name: 'غيره', phone: '0933999999' } }));
    await expect(p.cancelGuestOrder(b.id, a.accessToken)).rejects.toBeInstanceOf(ValidationError);
  });
});

describe('staff dashboard', () => {
  it('unauthenticated users cannot read orders or finance', async () => {
    await expect(p.listOrders()).rejects.toBeInstanceOf(AuthError);
    await expect(p.listLedger()).rejects.toBeInstanceOf(AuthError);
    await expect(p.signIn(DEMO_CREDENTIALS.email, 'wrong')).rejects.toBeInstanceOf(AuthError);
  });
  it('courier confirms, prices, delivers, gets paid -> daily revenue', async () => {
    const { id } = await p.createOrder(input({ details: { description: 'علبة', size: 'small', fragile: false, feePayer: 'sender', collectAmount: 250000 } }));
    await p.signIn(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password);
    await p.setOrderFee(id, 15000);
    await p.updateOrderStatus(id, 'confirmed');
    await expect(p.updateOrderStatus(id, 'delivered')).rejects.toBeInstanceOf(ValidationError);
    for (const s of ['picking_up', 'picked_up', 'in_transit', 'delivered'] as const) await p.updateOrderStatus(id, s);
    const o = await p.markFeePaid(id);
    expect(o.feePaid).toBe(true);
    await p.markCashCollected(id);
    expect(o.history.map((h) => h.status)).toEqual(['pending', 'confirmed', 'picking_up', 'picked_up', 'in_transit', 'delivered']);
    await expect(p.setOrderFee(id, 1)).rejects.toBeInstanceOf(ValidationError);
    const ledger = await p.listLedger();
    const s = summarize(filterPeriod(ledger, 'today'));
    expect(s.revenue).toBe(15000); // COD 250000 not counted
    expect(ledger.some((l) => l.type === 'cod_collected' && l.amount === 250000)).toBe(true);
    const audit = await p.listAudit();
    expect(audit.some((a) => a.action === 'status:delivered')).toBe(true);
  });
  it('customer status page reflects courier confirmation', async () => {
    const r = await p.createOrder(input());
    await p.signIn(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password);
    await p.updateOrderStatus(r.id, 'confirmed');
    const [g] = await p.getGuestOrders([r.accessToken]);
    expect(g.status).toBe('confirmed');
  });
});

describe('place directory with admin categories', () => {
  it('admin adds a category and a place; guests browse it by category', async () => {
    await p.signIn(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password);
    const cat = await p.savePlaceCategory({ id: '', name: 'محلات موبايلات', icon: 'store', sortOrder: 99, active: true });
    expect(cat.id).toBeTruthy();
    await p.savePlace({ id: '', nameAr: 'محل الأمل', category: cat.id, address: '', lat: 35.93, lng: 36.63, verification: 'verified', mapsUrl: 'https://maps.google.com/?q=35.93,36.63' });
    await p.signOut();
    const listed = await p.browsePlaces(cat.id);
    expect(listed.map((x) => x.nameAr)).toEqual(['محل الأمل']);
    expect((await p.listPlaceCategories()).some((c) => c.id === cat.id)).toBe(true);
  });
  it('hidden categories disappear for guests and used ones cannot be deleted', async () => {
    await p.signIn(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password);
    const lab = (await p.listPlaceCategories(true)).find((c) => c.id === 'lab')!;
    await expect(p.deletePlaceCategory('lab')).rejects.toBeInstanceOf(ValidationError);
    await p.savePlaceCategory({ ...lab, active: false });
    expect((await p.browsePlaces()).some((x) => x.category === 'lab')).toBe(false);
    expect((await p.listPlaceCategories()).some((c) => c.id === 'lab')).toBe(false);
  });
});
