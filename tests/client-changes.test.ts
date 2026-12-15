import { beforeEach, describe, expect, it } from 'vitest';
import { createDemoProvider, DEMO_CREDENTIALS, resetDemoData } from '@/services/data/demo';
import { AuthError, ValidationError } from '@/services/data/types';
import type { Merchant, NewOrderInput } from '@/types/domain';
import { syrianMobile } from '@/utils/phone';

const p = createDemoProvider({ latency: 0 });

beforeEach(() => {
  localStorage.clear();
  resetDemoData();
});

const merchant = (over: Partial<Merchant> = {}): Merchant => ({ id: '', publicId: '', name: 'شموع وهج', contactPerson: 'أبو أحمد', phone: '0933111222', address: 'السوق', neighborhood: 'المركز', lat: 35.93, lng: 36.63, agreedRate: null, notes: 'سري', active: true, placeCategory: 'shop', createdAt: '', ...over });

describe('merchants appear for customers', () => {
  it('a new merchant shows in the directory and in search, without its private phone', async () => {
    await p.signIn(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password);
    const m = await p.saveMerchant(merchant());
    await p.signOut();
    const found = await p.searchPlaces('شموع');
    expect(found.map((x) => x.nameAr)).toContain('شموع وهج');
    expect(found[0].merchantId).toBe(m.id);
    expect(found[0].phone).toBe('');
    expect((await p.browsePlaces()).some((x) => x.merchantId === m.id)).toBe(true);
  });

  it('hidden or stopped merchants disappear, and renames follow', async () => {
    await p.signIn(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password);
    const m = await p.saveMerchant(merchant());
    await p.saveMerchant({ ...m, name: 'شموع وهج الجديدة' });
    expect((await p.searchPlaces('الجديدة')).length).toBe(1);
    await p.saveMerchant({ ...m, listed: false });
    expect(await p.searchPlaces('شموع')).toEqual([]);
    await p.saveMerchant({ ...m, listed: true, active: false });
    expect(await p.searchPlaces('شموع')).toEqual([]);
  });
});

describe('phone accounts', () => {
  it('normalises Syrian mobiles only', () => {
    expect(syrianMobile('0933123456')).toBe('963933123456');
    expect(syrianMobile('+963 933 123 456')).toBe('963933123456');
    expect(syrianMobile('٠٩٣٣١٢٣٤٥٦')).toBe('963933123456');
    expect(syrianMobile('0113334444')).toBe('');
    expect(syrianMobile('+905551112233')).toBe('');
  });

  it('signs in with a code, saves addresses, and rejects a wrong code', async () => {
    await expect(p.requestOtp('0113334444')).rejects.toBeInstanceOf(ValidationError);
    const { devCode } = await p.requestOtp('0933123456');
    expect(devCode).toMatch(/^\d{6}$/);
    await expect(p.verifyOtp('0933123456', devCode === '000000' ? '111111' : '000000')).rejects.toBeInstanceOf(ValidationError);
    const acc = await p.verifyOtp('0933123456', devCode!);
    expect(acc.phone).toBe('963933123456');
    expect((await p.updateCustomerName('محمد')).name).toBe('محمد');
    await p.saveAddress({ id: '', kind: 'home', label: '', neighborhood: 'الحي الشمالي', street: '', details: 'بناية 4', lat: null, lng: null });
    await p.saveAddress({ id: '', kind: 'work', label: '', neighborhood: 'المركز', street: '', details: '', lat: 35.9, lng: 36.6 });
    expect((await p.listAddresses()).map((a) => a.kind)).toEqual(['home', 'work']);
    await p.customerSignOut();
    expect(await p.currentCustomer()).toBeNull();
    await expect(p.listAddresses()).rejects.toBeInstanceOf(AuthError);
  });

  it('links orders to the account and notifies on status changes', async () => {
    const { devCode } = await p.requestOtp('0933123456');
    await p.verifyOtp('0933123456', devCode!);
    const input: NewOrderInput = {
      idempotencyKey: crypto.randomUUID(),
      categoryId: null,
      customRequest: 'جيبلي شموع',
      pickup: { name: 'شموع وهج', phone: '', neighborhood: 'المركز', street: '', details: 'السوق', lat: null, lng: null },
      dropoff: { name: 'سارة', phone: '0933000002', neighborhood: 'حي القصور', street: '', details: 'بناية 3', lat: null, lng: null },
      schedule: { mode: 'asap' },
      details: { description: 'علبة شموع', size: 'small', fragile: false, feePayer: 'sender' },
      customer: { name: 'محمد', phone: '0933123456' },
    };
    const o = await p.createOrder(input);
    expect((await p.getMyOrders()).map((x) => x.id)).toEqual([o.id]);
    await p.signIn(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password);
    await p.updateOrderStatus(o.id, 'confirmed');
    const mine = await p.listNotifications();
    expect(mine.some((n) => n.kind === 'order' && n.body.includes(o.ref))).toBe(true);
  });
});

describe('banners, offers and notifications', () => {
  it('only shows active, in-date promotions to customers', async () => {
    await p.signIn(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password);
    const base = { id: '', kind: 'offer' as const, title: 'عرض', subtitle: '', imageUrl: 'https://x/y.jpg', active: true, sortOrder: 9 };
    await p.savePromotion({ ...base, title: 'منتهي', endsAt: new Date(Date.now() - 1000).toISOString() });
    await p.savePromotion({ ...base, title: 'موقف', active: false });
    await p.savePromotion({ ...base, title: 'شغال' });
    const titles = (await p.listPromotions('offer')).map((x) => x.title);
    expect(titles).toContain('شغال');
    expect(titles).not.toContain('منتهي');
    expect(titles).not.toContain('موقف');
    expect((await p.listAllPromotions()).length).toBeGreaterThanOrEqual(5);
  });

  it('broadcasts reach guests; direct ones only their owner', async () => {
    const { devCode } = await p.requestOtp('0944555666');
    await p.verifyOtp('0944555666', devCode!);
    await p.customerSignOut();
    await p.signIn(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password);
    await p.sendNotification({ title: 'عرض للكل', body: '' });
    await p.sendNotification({ title: 'إلك بس', body: '', phone: '0944555666' });
    await expect(p.sendNotification({ title: 'مين؟', body: '', phone: '0999999999' })).rejects.toBeInstanceOf(ValidationError);
    await p.signOut();
    const guest = (await p.listNotifications()).map((n) => n.title);
    expect(guest).toContain('عرض للكل');
    expect(guest).not.toContain('إلك بس');
    const { devCode: c2 } = await p.requestOtp('0944555666');
    await p.verifyOtp('0944555666', c2!);
    expect((await p.listNotifications()).map((n) => n.title)).toContain('إلك بس');
  });
});
