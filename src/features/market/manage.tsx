// Store management UI shared by the store owner (merchant panel) and the admin.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChefHat, ImagePlus, PackageCheck, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { useApp, useProvider } from '@/app/AppContext';
import type { Merchant, MerchantOrder, MerchantOrderState, Product, StoreProfile } from '@/types/domain';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Input, Select, Sheet, Spinner, Textarea, Toggle } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import { resizeImage } from '@/utils/image';
import { cn, formatMoney } from '@/utils/format';
import { usePlaceCategories } from '@/features/places/usePlaceCategories';
import { STATUS_LABELS } from '@/features/orders/status';
import { ProductImage } from './components';

/** Image picker that resizes and uploads, showing a preview. */
export function ImageField({ label, value, onChange, shape = 'square', hint }: { label: string; value: string; onChange: (url: string) => void; shape?: 'square' | 'wide'; hint?: string }) {
  const provider = useProvider();
  const toast = useToast();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function pick(f?: File) {
    if (!f) return;
    setBusy(true);
    try {
      const blob = await resizeImage(f, shape === 'wide' ? 1600 : 900);
      onChange(await provider.uploadStoreImage(blob, f.name));
    } catch (e) {
      toast((e as Error).message || 'ما قدرنا نرفع الصورة', 'error');
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = '';
    }
  }
  return (
    <div>
      <p className="label">{label}</p>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => ref.current?.click()} className={cn('relative grid shrink-0 place-items-center overflow-hidden rounded-xl border-2 border-dashed border-line bg-gray-50 text-muted', shape === 'wide' ? 'h-24 w-48' : 'size-24')}>
          {value ? <img src={value} alt="" className="size-full object-cover" /> : <ImagePlus className="size-7" />}
          {busy && <span className="absolute inset-0 grid place-items-center bg-white/70"><Spinner label="" /></span>}
        </button>
        <div className="space-y-1">
          <Button size="sm" variant="outline" onClick={() => ref.current?.click()} loading={busy}>
            {value ? 'غيّر الصورة' : 'اختار صورة'}
          </Button>
          {value && (
            <button type="button" onClick={() => onChange('')} className="block text-[13px] font-semibold text-danger">
              شيل الصورة
            </button>
          )}
          {hint && <p className="text-[12px] text-muted">{hint}</p>}
        </div>
      </div>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  );
}

const profileOf = (m: Merchant): StoreProfile => ({
  name: m.name,
  description: m.description || '',
  logoUrl: m.logoUrl || '',
  coverUrl: m.coverUrl || '',
  phone: m.phone || '',
  contactPerson: m.contactPerson || '',
  neighborhood: m.neighborhood || '',
  address: m.address || '',
  lat: m.lat,
  lng: m.lng,
  placeCategory: m.placeCategory || 'shop',
  isOpen: m.isOpen !== false,
});

export function StoreProfileForm({ merchant, onSaved }: { merchant: Merchant; onSaved: (m: Merchant) => void }) {
  const provider = useProvider();
  const toast = useToast();
  const cats = usePlaceCategories();
  const [f, setF] = useState<StoreProfile>(() => profileOf(merchant));
  const [saving, setSaving] = useState(false);
  useEffect(() => setF(profileOf(merchant)), [merchant]);
  const set = <K extends keyof StoreProfile>(k: K, v: StoreProfile[K]) => setF((x) => ({ ...x, [k]: v }));

  async function save() {
    setSaving(true);
    try {
      const m = await provider.saveStoreProfile(merchant.id, f);
      onSaved(m);
      toast('انحفظ المتجر');
    } catch (e) {
      toast((e as Error).message || 'ما انحفظ', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="space-y-4 p-4">
      <Toggle checked={f.isOpen} onChange={(v) => set('isOpen', v)} label={f.isOpen ? 'المتجر مفتوح هلق' : 'المتجر مسكّر هلق'} description="لما يكون مسكّر، الزبون بيشوف المنتجات بس ما فيه يطلب." />
      <Input label="اسم المتجر" value={f.name} onChange={(e) => set('name', e.target.value)} maxLength={120} />
      <Select label="نوع المتجر" value={f.placeCategory} onChange={(e) => set('placeCategory', e.target.value)}>
        {(cats.list || []).map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </Select>
      <Textarea label="وصف قصير" optional value={f.description} onChange={(e) => set('description', e.target.value)} maxLength={1000} rows={3} placeholder="شو بتبيع، أوقات الدوام…" />
      <ImageField label="شعار المتجر (لوغو)" value={f.logoUrl} onChange={(v) => set('logoUrl', v)} />
      <ImageField label="صورة الغلاف" value={f.coverUrl} onChange={(v) => set('coverUrl', v)} shape="wide" hint="صورة عريضة بتطلع فوق بصفحة المتجر" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="اسم صاحب المتجر" value={f.contactPerson} onChange={(e) => set('contactPerson', e.target.value)} maxLength={80} />
        <Input label="رقم تلفون المتجر" type="tel" dir="ltr" className="text-right" value={f.phone} onChange={(e) => set('phone', e.target.value)} maxLength={20} />
        <Input label="الحي" value={f.neighborhood} onChange={(e) => set('neighborhood', e.target.value)} maxLength={80} />
        <Input label="العنوان" value={f.address} onChange={(e) => set('address', e.target.value)} maxLength={300} />
      </div>
      <Button block onClick={save} loading={saving} icon={<Check className="size-5" />}>
        احفظ
      </Button>
    </Card>
  );
}

const blankProduct = (merchantId: string, sortOrder: number): Product => ({ id: '', merchantId, name: '', description: '', price: 0, imageUrl: '', section: '', available: true, sortOrder });

export function ProductsManager({ merchantId }: { merchantId: string }) {
  const provider = useProvider();
  const { settings } = useApp();
  const toast = useToast();
  const [list, setList] = useState<Product[] | null>(null);
  const [edit, setEdit] = useState<Product | null>(null);
  const [price, setPrice] = useState('');
  const [del, setDel] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);
  const load = useCallback(
    () =>
      provider
        .listProducts(merchantId)
        .then(setList)
        .catch(() => setList([])),
    [provider, merchantId],
  );
  useEffect(() => {
    load();
  }, [load]);

  const sections = [...new Set((list || []).map((p) => p.section).filter(Boolean))];

  function open(p: Product) {
    setEdit(p);
    setPrice(p.id ? String(p.price) : '');
  }

  async function save() {
    if (!edit) return;
    const n = Number(price.replace(/[^\d.]/g, ''));
    if (!price.trim() || !Number.isFinite(n)) return toast('اكتب السعر', 'error');
    setSaving(true);
    try {
      await provider.saveProduct({ ...edit, price: n });
      setEdit(null);
      toast('انحفظ المنتج');
      load();
    } catch (e) {
      toast((e as Error).message || 'ما انحفظ', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function toggle(p: Product) {
    setList((l) => l?.map((x) => (x.id === p.id ? { ...x, available: !x.available } : x)) ?? l);
    try {
      await provider.saveProduct({ ...p, available: !p.available });
    } catch {
      toast('ما انحفظ', 'error');
      load();
    }
  }

  async function remove() {
    if (!del) return;
    try {
      await provider.deleteProduct(del.id);
      toast('انحذف المنتج');
      load();
    } catch (e) {
      toast((e as Error).message || 'ما انحذف', 'error');
    } finally {
      setDel(null);
    }
  }

  if (!list) return <Spinner />;
  return (
    <div className="space-y-3">
      <Button block onClick={() => open(blankProduct(merchantId, list.length))} icon={<Plus className="size-5" />}>
        أضف منتج
      </Button>
      {list.length === 0 && <EmptyState icon={<PackageCheck className="size-7" />} title="ما في منتجات لسا">ضيف أول منتج مع صورته وسعره.</EmptyState>}
      {list.map((p) => (
        <Card key={p.id} className={cn('flex items-center gap-3 p-3', !p.available && 'opacity-60')}>
          <ProductImage src={p.imageUrl} className="size-16" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold">{p.name}</p>
            <p className="text-[13px] text-muted">
              {formatMoney(p.price, settings.currency.label)}
              {p.section && ` · ${p.section}`}
            </p>
            {!p.available && <Badge tone="warning">مخفي / مو متوفر</Badge>}
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <button onClick={() => toggle(p)} className={cn('rounded-full px-2.5 py-1 text-[12px] font-bold', p.available ? 'bg-success/10 text-success' : 'bg-gray-100 text-muted')}>
              {p.available ? 'متوفر' : 'مو متوفر'}
            </button>
            <div className="flex gap-1">
              <button aria-label="تعديل" onClick={() => open(p)} className="grid size-9 place-items-center rounded-full bg-gray-100">
                <Pencil className="size-4" />
              </button>
              <button aria-label="حذف" onClick={() => setDel(p)} className="grid size-9 place-items-center rounded-full bg-danger/10 text-danger">
                <Trash2 className="size-4" />
              </button>
            </div>
          </div>
        </Card>
      ))}

      <Sheet
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit?.id ? 'تعديل منتج' : 'منتج جديد'}
        footer={
          <Button block onClick={save} loading={saving} icon={<Check className="size-5" />}>
            احفظ المنتج
          </Button>
        }
      >
        {edit && (
          <div className="space-y-3">
            <ImageField label="صورة المنتج" value={edit.imageUrl} onChange={(v) => setEdit({ ...edit, imageUrl: v })} />
            <Input label="اسم المنتج" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} maxLength={120} />
            <Input label={`السعر (${settings.currency.label})`} inputMode="decimal" dir="ltr" className="text-right" value={price} onChange={(e) => setPrice(e.target.value)} />
            <Input label="القسم" optional value={edit.section} onChange={(e) => setEdit({ ...edit, section: e.target.value })} maxLength={60} list="product-sections" hint="مثلاً: أدوية، عناية، ألبان" />
            <datalist id="product-sections">
              {sections.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
            <Textarea label="وصف" optional value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} maxLength={1000} rows={2} />
            <Toggle checked={edit.available} onChange={(v) => setEdit({ ...edit, available: v })} label="متوفر ويطلع للزبون" />
          </div>
        )}
      </Sheet>
      <ConfirmDialog open={!!del} title="حذف المنتج" message={`أكيد بدك تحذف "${del?.name ?? ''}"؟`} confirmLabel="احذف" onConfirm={remove} onCancel={() => setDel(null)} />
    </div>
  );
}

const STATE_LABEL: Record<MerchantOrderState, string> = { new: 'جديد', accepted: 'عم يتجهز', ready: 'جاهز للاستلام', rejected: 'مرفوض' };
const STATE_TONE: Record<MerchantOrderState, 'warning' | 'info' | 'success' | 'danger'> = { new: 'warning', accepted: 'info', ready: 'success', rejected: 'danger' };

export function MerchantOrdersList({ merchantId }: { merchantId?: string }) {
  const provider = useProvider();
  const { settings } = useApp();
  const toast = useToast();
  const [list, setList] = useState<MerchantOrder[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(
    () =>
      provider
        .listMerchantOrders(merchantId)
        .then(setList)
        .catch(() => setList((l) => l ?? [])),
    [provider, merchantId],
  );
  useEffect(() => {
    load();
    const t = setInterval(load, 20_000);
    return () => clearInterval(t);
  }, [load]);

  async function setState(o: MerchantOrder, s: MerchantOrderState) {
    setBusy(o.id);
    try {
      await provider.setMerchantOrderState(o.id, s);
      await load();
    } catch (e) {
      toast((e as Error).message || 'ما انحفظ', 'error');
    } finally {
      setBusy(null);
    }
  }

  if (!list) return <Spinner />;
  const fresh = list.filter((o) => o.merchantState === 'new' && !['cancelled', 'rejected'].includes(o.status)).length;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-[14px] text-muted">{fresh ? `عندك ${fresh} طلب جديد` : 'ما في طلبات جديدة'}</p>
        <button onClick={load} className="flex items-center gap-1 text-[13px] font-bold text-brand-dark">
          <RefreshCw className="size-4" /> تحديث
        </button>
      </div>
      {list.length === 0 && <EmptyState icon={<ChefHat className="size-7" />} title="ما وصلك طلبات لسا">لما زبون يطلب من متجرك بيطلع الطلب هون.</EmptyState>}
      {list.map((o) => {
        const dead = ['cancelled', 'rejected'].includes(o.status);
        return (
          <Card key={o.id} className={cn('p-4', o.merchantState === 'new' && !dead && 'ring-2 ring-brand')}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div>
                <p className="font-extrabold">
                  <span className="ltr">{o.ref}</span> · {o.customerName}
                </p>
                <p className="text-[12px] text-muted">{new Date(o.createdAt).toLocaleString('ar-SY', { dateStyle: 'short', timeStyle: 'short' })}</p>
              </div>
              {dead ? <Badge tone="danger">{STATUS_LABELS[o.status]}</Badge> : <Badge tone={STATE_TONE[o.merchantState]}>{STATE_LABEL[o.merchantState]}</Badge>}
            </div>
            <ul className="space-y-1 text-[14px]">
              {o.items.map((i, k) => (
                <li key={k} className="flex justify-between gap-2">
                  <span>
                    {i.name} <b>× {i.qty}</b>
                  </span>
                  <span className="text-muted">{formatMoney(i.price * i.qty, o.currency || settings.currency.label)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 flex justify-between border-t border-line pt-2 font-bold">
              <span>المجموع</span>
              <span>{formatMoney(o.itemsTotal, o.currency || settings.currency.label)}</span>
            </p>
            {o.notes && <p className="mt-1 rounded-lg bg-brand-50 p-2 text-[13px]">ملاحظة: {o.notes}</p>}
            {!dead && (
              <div className="mt-3 flex flex-wrap gap-2">
                {o.merchantState === 'new' && (
                  <>
                    <Button size="sm" onClick={() => setState(o, 'accepted')} loading={busy === o.id} icon={<Check className="size-4" />}>
                      قبول وتجهيز
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setState(o, 'rejected')} disabled={busy === o.id} icon={<X className="size-4" />}>
                      مو متوفر
                    </Button>
                  </>
                )}
                {o.merchantState === 'accepted' && (
                  <Button size="sm" variant="success" onClick={() => setState(o, 'ready')} loading={busy === o.id} icon={<PackageCheck className="size-4" />}>
                    الطلب جاهز
                  </Button>
                )}
                {o.merchantState === 'ready' && <p className="text-[13px] text-success">المندوب جاي ياخده 🛵</p>}
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}
