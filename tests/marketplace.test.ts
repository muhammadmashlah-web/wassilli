import { beforeEach, describe, expect, it } from 'vitest';
import { createDemoProvider, DEMO_CREDENTIALS, DEMO_MERCHANT } from '@/services/data/demo';
import { uuid } from '@/utils/format';

beforeEach(() => localStorage.clear());

describe('marketplace (demo backend)', () => {
  it('customer orders a cart; the store sees it; prices come from the store', async () => {
    const p = createDemoProvider({ latency: 0 });
    const stores = await p.listStores();
    expect(stores.length).toBeGreaterThanOrEqual(3);
    const pharmacy = stores.find((s) => s.category === 'pharmacy')!;
    const data = (await p.getStore(pharmacy.id))!;
    expect(data.products.length).toBeGreaterThan(0);
    const [a, b] = data.products;
    const res = await p.createCartOrder({
      idempotencyKey: uuid() + uuid(),
      storeId: pharmacy.id,
      items: [
        { productId: a.id, qty: 2 },
        { productId: b.id, qty: 1 },
      ],
      customer: { name: 'زبون تجربة', phone: '0933123456' },
      dropoff: { neighborhood: 'حي تجريبي', street: 'شارع', details: '' },
    });
    expect(res.itemsTotal).toBe(a.price * 2 + b.price);

    // staff sees the items
    await p.signIn(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password);
    const o = (await p.getOrder(res.id))!;
    expect(o.items?.length).toBe(2);
    expect(o.merchantState).toBe('new');
    expect(o.details.collectAmount).toBe(res.itemsTotal);
    await p.signOut();

    // a hidden or other store owner cannot see it; the demo supermarket owner can see only its own
    const m = await p.merchantSignIn(DEMO_MERCHANT.phone, DEMO_MERCHANT.password);
    expect(m.id).not.toBe(pharmacy.id);
    await expect(p.listMerchantOrders(pharmacy.id)).rejects.toThrow();
    expect(await p.listMerchantOrders()).toEqual([]);
  });

  it('a registered store stays hidden until the admin approves it', async () => {
    const p = createDemoProvider({ latency: 0 });
    const m = await p.merchantRegister({ phone: '0944111222', password: 'secret1', storeName: 'صيدلية الأمل', ownerName: 'أبو أحمد', category: 'pharmacy', neighborhood: 'الجامعة', address: '' });
    const prod = await p.saveProduct({ id: '', merchantId: m.id, name: 'بنادول', description: '', price: 5000, imageUrl: '', section: 'أدوية', available: true, sortOrder: 0 });
    expect(prod.id).toBeTruthy();
    await p.merchantSignOut();
    expect((await p.listStores()).some((s) => s.id === m.id)).toBe(false);
    expect(await p.getStore(m.id)).toBeNull();

    await p.signIn(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password);
    const all = await p.listMerchants();
    await p.saveMerchant({ ...all.find((x) => x.id === m.id)!, listed: true });
    await p.signOut();
    const s = await p.getStore(m.id);
    expect(s?.products.map((x) => x.name)).toEqual(['بنادول']);
  });
});
