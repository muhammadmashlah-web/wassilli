import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { LocateFixed, MapPin, ShoppingCart, Store as StoreIcon, Trash2 } from 'lucide-react';
import { useApp } from '@/app/AppContext';
import type { CustomerAddress, Order, Store } from '@/types/domain';
import { Button, Card, EmptyState, Input, Notice, Textarea } from '@/components/ui';
import { formatMoney, uuid } from '@/utils/format';
import { isValidPhone, normalizePhone } from '@/utils/phone';
import { addGuestRef } from '@/services/guestOrders';
import { NetworkError, RateLimitError, ValidationError } from '@/services/data/types';
import { useCart } from '@/features/market/cart';
import { ProductImage, QtyStepper } from '@/features/market/components';
import { ADDRESS_KIND_LABEL } from '@/features/account/addressKinds';
import { LAST_ORDER_KEY } from './Book';

const CONTACT_KEY = 'wassilli.cart.contact';

export default function CartPage() {
  const { provider, settings, customer } = useApp();
  const navigate = useNavigate();
  const cart = useCart();
  const currency = settings.currency.label;
  const [store, setStore] = useState<Store | null>(null);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [addrId, setAddrId] = useState<string>('');
  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem(CONTACT_KEY) || '{}') as Record<string, string>;
    } catch {
      return {};
    }
  })();
  const [name, setName] = useState(customer?.name || saved.name || '');
  const [phone, setPhone] = useState(customer?.phone ? '0' + customer.phone.slice(3) : saved.phone || '');
  const [neighborhood, setNeighborhood] = useState(saved.neighborhood || '');
  const [street, setStreet] = useState(saved.street || '');
  const [details, setDetails] = useState(saved.details || '');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const [locating, setLocating] = useState(false);
  const key = useRef(uuid() + uuid());

  useEffect(() => {
    if (!provider || !cart.cart) return;
    provider
      .getStore(cart.cart.storeId)
      .then((d) => setStore(d?.store ?? null))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, cart.cart?.storeId]);

  useEffect(() => {
    if (!provider || !customer) return;
    provider
      .listAddresses()
      .then((a) => {
        setAddresses(a);
        if (a[0]) setAddrId(a[0].id);
      })
      .catch(() => {});
  }, [provider, customer]);

  if (!cart.cart || cart.count === 0)
    return (
      <div className="px-4 pt-8">
        <EmptyState icon={<ShoppingCart className="size-7" />} title="السلة فاضية" action={<Link to="/" className="font-bold text-brand-dark">تصفّح المتاجر</Link>}>
          اختار متجر وضيف منه اللي بدك ياه.
        </EmptyState>
      </div>
    );

  const c = cart.cart;
  const addr = addresses.find((a) => a.id === addrId);

  function locate() {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setCoords({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6) });
        setLocating(false);
      },
      () => {
        setLocating(false);
        setError('ما قدرنا نحدد موقعك. اكتب العنوان بإيدك.');
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  async function submit() {
    setError(undefined);
    const drop = addr ? { neighborhood: addr.neighborhood, street: addr.street, details: addr.details, lat: addr.lat, lng: addr.lng } : { neighborhood: neighborhood.trim(), street: street.trim(), details: details.trim(), lat: coords?.lat ?? null, lng: coords?.lng ?? null };
    if (name.trim().length < 2) return setError('اكتب اسمك');
    if (!isValidPhone(phone)) return setError('اكتب رقم موبايل صحيح');
    if (!drop.lat && (drop.neighborhood + drop.street + drop.details).length < 3) return setError('اكتب عنوان التوصيل (الحي والشارع)');
    setSending(true);
    try {
      const res = await provider!.createCartOrder({
        idempotencyKey: key.current,
        storeId: c.storeId,
        items: c.items.map((i) => ({ productId: i.productId, qty: i.qty })),
        customer: { name: name.trim(), phone: normalizePhone(phone) },
        dropoff: { ...drop, instructions: '' },
        notes: notes.trim(),
      });
      if (!addr) localStorage.setItem(CONTACT_KEY, JSON.stringify({ name: name.trim(), phone, neighborhood, street, details }));
      else localStorage.setItem(CONTACT_KEY, JSON.stringify({ ...saved, name: name.trim(), phone }));
      if (res.accessToken) addGuestRef({ id: res.id, ref: res.ref, token: res.accessToken, createdAt: new Date().toISOString() });
      // local copy for the confirmation page and the WhatsApp message
      const order: Order = {
        ...res.order,
        currency,
        categoryName: `طلب من متجر`,
        customRequest: c.storeName,
        pickup: { name: c.storeName, phone: '', neighborhood: store?.neighborhood || '', street: '', details: store?.address || '' },
        dropoff: { ...res.order.dropoff, ...drop, name: name.trim(), phone: normalizePhone(phone) },
        details: { ...res.order.details, description: c.items.map((i) => `${i.name} × ${i.qty}`).join('، '), collectAmount: res.itemsTotal || cart.total, notes: notes.trim() },
      };
      sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify({ order, token: res.accessToken, duplicate: res.duplicate }));
      cart.clear();
      navigate(`/order-sent/${res.id}`, { replace: true });
    } catch (e) {
      if (e instanceof NetworkError) setError('ما في اتصال. تأكد من النت وجرّب كمان مرة (ما رح ينبعت الطلب مرتين).');
      else if (e instanceof RateLimitError) setError('بعتت طلبات كتير بوقت قصير. استنى شوي.');
      else if (e instanceof ValidationError) setError(e.message);
      else setError('صار خطأ، جرّب كمان مرة');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-4 px-4 pt-4">
      <h1 className="text-[22px] font-extrabold">السلة</h1>

      <Card className="p-3">
        <Link to={`/store/${c.storeId}`} className="mb-2 flex items-center gap-2 text-[15px] font-bold">
          <StoreIcon className="size-5 text-brand" /> {c.storeName}
        </Link>
        <ul className="divide-y divide-line">
          {c.items.map((i) => (
            <li key={i.productId} className="flex items-center gap-3 py-2.5">
              <ProductImage src={i.imageUrl} className="size-14" />
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-[14px] font-bold">{i.name}</p>
                <p className="text-[13px] text-muted">{formatMoney(i.price * i.qty, currency)}</p>
              </div>
              <QtyStepper qty={i.qty} onChange={(n) => cart.setQty(i.productId, n)} size="sm" />
            </li>
          ))}
        </ul>
        <div className="mt-2 flex items-center justify-between border-t border-line pt-3">
          <span className="text-[15px] font-bold">مجموع المنتجات</span>
          <span className="text-[17px] font-extrabold text-brand-dark">{formatMoney(cart.total, currency)}</span>
        </div>
        <p className="mt-1 text-[12px] text-muted">أجرة التوصيل منأكدها معك قبل ما نتحرك. الدفع كاش عند الاستلام.</p>
        <button onClick={cart.clear} className="mt-2 flex items-center gap-1 text-[13px] font-semibold text-danger">
          <Trash2 className="size-4" /> فضّي السلة
        </button>
      </Card>

      {store && !store.isOpen && <Notice tone="warning">المتجر مسكّر هلق، ما فيك تطلب لحتى يفتح.</Notice>}

      <Card className="space-y-3 p-4">
        <h2 className="flex items-center gap-2 text-[16px] font-bold">
          <MapPin className="size-5 text-brand" /> لوين نوصّل؟
        </h2>
        {addresses.length > 0 && (
          <div className="space-y-2">
            {addresses.map((a) => (
              <label key={a.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-line p-3 has-[:checked]:border-brand has-[:checked]:bg-brand-50">
                <input type="radio" name="addr" checked={addrId === a.id} onChange={() => setAddrId(a.id)} className="accent-[var(--color-brand)]" />
                <span className="min-w-0">
                  <span className="block text-[14px] font-bold">{a.label || ADDRESS_KIND_LABEL[a.kind]}</span>
                  <span className="block truncate text-[12px] text-muted">{[a.neighborhood, a.street, a.details].filter(Boolean).join('، ')}</span>
                </span>
              </label>
            ))}
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line p-3 has-[:checked]:border-brand has-[:checked]:bg-brand-50">
              <input type="radio" name="addr" checked={addrId === ''} onChange={() => setAddrId('')} className="accent-[var(--color-brand)]" />
              <span className="text-[14px] font-bold">عنوان جديد</span>
            </label>
          </div>
        )}
        {!addr && (
          <>
            <Input label="الحي" value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} maxLength={80} placeholder="مثلاً: حي الجامعة" />
            <Input label="الشارع أو أقرب معلم" value={street} onChange={(e) => setStreet(e.target.value)} maxLength={120} />
            <Input label="تفاصيل" optional value={details} onChange={(e) => setDetails(e.target.value)} maxLength={300} placeholder="البناء، الطابق…" />
            <Button variant="outline" size="sm" onClick={locate} loading={locating} icon={<LocateFixed className="size-4" />}>
              {coords ? 'تحدد موقعك ✓' : 'استعمل موقعي الحالي'}
            </Button>
          </>
        )}
      </Card>

      <Card className="space-y-3 p-4">
        <Input label="اسمك" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" />
        <Input label="رقم موبايلك" type="tel" dir="ltr" className="text-right" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="09XXXXXXXX" autoComplete="tel" />
        <Textarea label="ملاحظات للمتجر" optional value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} rows={2} />
      </Card>

      {error && <Notice tone="danger">{error}</Notice>}
      <Button size="lg" block onClick={submit} loading={sending} disabled={!!store && !store.isOpen} className="text-[17px]">
        اطلب الآن · {formatMoney(cart.total, currency)}
      </Button>
      <div className="h-2" />
    </div>
  );
}
