import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, Pencil, Plus, QrCode, Settings2, Store } from 'lucide-react';
import { Link } from 'react-router';
import QRCode from 'qrcode';
import { useApp, useProvider } from '@/app/AppContext';
import type { LedgerEntry, Merchant, Order } from '@/types/domain';
import { Badge, Button, Card, EmptyState, Input, Notice, Select, Sheet, Spinner, Textarea, Toggle } from '@/components/ui';
import { usePlaceCategories } from '@/features/places/usePlaceCategories';
import { useToast } from '@/components/ui/Toast';
import { MapView } from '@/components/map/MapView';
import { publicBaseUrl } from '@/config/env';
import { copyText } from '@/native/platform';
import { merchantBalances } from '@/features/finance/calc';
import { formatMoney } from '@/utils/format';
import { formatPhone } from '@/utils/phone';

const blank = (): Merchant => ({ id: '', publicId: '', name: '', contactPerson: '', phone: '', address: '', neighborhood: '', lat: null, lng: null, agreedRate: null, notes: '', active: true, placeCategory: 'shop', listed: true, createdAt: '' });

export function merchantLink(m: Merchant) {
  return `${publicBaseUrl()}/book?merchant=${encodeURIComponent(m.publicId)}`;
}

export default function Merchants() {
  const provider = useProvider();
  const { settings } = useApp();
  const toast = useToast();
  const [list, setList] = useState<Merchant[] | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [edit, setEdit] = useState<Merchant | null>(null);
  const [qr, setQr] = useState<{ m: Merchant; url: string } | null>(null);
  const cats = usePlaceCategories();
  const load = () => Promise.all([provider.listMerchants(), provider.listOrders(), provider.listLedger()]).then(([m, o, l]) => (setList(m), setOrders(o), setLedger(l)));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const balances = useMemo(() => merchantBalances(ledger), [ledger]);

  async function showQr(m: Merchant) {
    const url = await QRCode.toDataURL(merchantLink(m), { width: 512, margin: 2, color: { dark: '#17212B', light: '#FFFFFF' } });
    setQr({ m, url });
  }

  if (!list) return <Spinner />;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-[20px] font-extrabold">المتاجر والتجار</h2>
        <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setEdit(blank())}>
          محل جديد
        </Button>
      </div>
      <p className="text-[13px] text-muted">من هون بتتحكم بكل متجر: معلوماته، منتجاته، طلباته، ودخول صاحبه. لكل محل كمان رابط حجز و QR خاص.</p>
      {list.length === 0 && (
        <Card>
          <EmptyState icon={<Store className="size-8" />} title="ما في محلات لسا" />
        </Card>
      )}
      <ul className="space-y-3">
        {list.map((m) => {
          const count = orders.filter((o) => o.merchantId === m.id).length;
          const bal = balances[m.id] || 0;
          return (
            <li key={m.id}>
              <Card className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[16px] font-bold">{m.name}</p>
                    <p className="text-[13px] text-muted">
                      {m.contactPerson} {m.phone && <span className="ltr">· {formatPhone(m.phone)}</span>}
                    </p>
                    <p className="text-[13px] text-muted">{[m.neighborhood, m.address].filter(Boolean).join('، ')}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {!m.active && <Badge>موقّف</Badge>}
                    {m.active && m.listed !== false && <Badge tone="success">ظاهر للزبائن</Badge>}
                    {m.active && m.listed === false && <Badge>مخفي عن الزبائن</Badge>}
                    {m.isDemo && <Badge tone="warning">تجريبي</Badge>}
                    {m.loginPhone ? <Badge tone="info">عنده دخول</Badge> : <Badge>بدون دخول تاجر</Badge>}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 text-[12px]">
                  <Badge tone="info">{count} طلب</Badge>
                  {bal !== 0 && <Badge tone="danger">إله عندك {formatMoney(bal, settings.currency.label)}</Badge>}
                  {m.agreedRate != null && <Badge tone="brand">سعر متفق: {formatMoney(m.agreedRate, settings.currency.label)}</Badge>}
                  {m.lat == null && <Badge tone="warning">بدون موقع عالخريطة</Badge>}
                </div>
                {m.active && m.listed === false && m.loginPhone && (
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-amber-50 p-2.5">
                    <span className="text-[13px] font-semibold text-amber-900">متجر جديد عم يستنى موافقتك</span>
                    <Button
                      size="sm"
                      variant="success"
                      icon={<Check className="size-4" />}
                      onClick={async () => {
                        try {
                          await provider.saveMerchant({ ...m, listed: true });
                          toast('صار المتجر ظاهر للزبائن');
                          load();
                        } catch (e) {
                          toast((e as Error).message, 'error');
                        }
                      }}
                    >
                      وافق
                    </Button>
                  </div>
                )}
                <Link to={`/dashboard/stores/${m.id}`} className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-50 text-[14px] font-bold text-brand-dark">
                  <Settings2 className="size-4" /> إدارة المتجر والمنتجات
                </Link>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  <Button variant="outline" size="sm" icon={<QrCode className="size-4" />} onClick={() => showQr(m)}>
                    QR
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<Copy className="size-4" />}
                    onClick={async () => {
                      await copyText(merchantLink(m));
                      toast('انسخ الرابط');
                    }}
                  >
                    الرابط
                  </Button>
                  <Button variant="outline" size="sm" icon={<Pencil className="size-4" />} onClick={() => setEdit(m)}>
                    تعديل
                  </Button>
                </div>
              </Card>
            </li>
          );
        })}
      </ul>

      {edit && (
        <Sheet
          open
          onClose={() => setEdit(null)}
          title={edit.id ? 'تعديل المحل' : 'محل جديد'}
          footer={
            <Button
              block
              disabled={edit.name.trim().length < 2}
              onClick={async () => {
                try {
                  await provider.saveMerchant(edit);
                  toast('انحفظ المحل');
                  setEdit(null);
                  load();
                } catch (e) {
                  toast((e as Error).message, 'error');
                }
              }}
            >
              حفظ
            </Button>
          }
        >
          <div className="space-y-3">
            <Input label="اسم المحل" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            <Select label="التصنيف (يظهر للزبون)" value={edit.placeCategory || 'shop'} onChange={(e) => setEdit({ ...edit, placeCategory: e.target.value })}>
              {(cats.list || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <div className="grid grid-cols-2 gap-3">
              <Input label="الشخص المسؤول" value={edit.contactPerson} onChange={(e) => setEdit({ ...edit, contactPerson: e.target.value })} />
              <Input label="الهاتف" type="tel" dir="ltr" className="text-right" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input label="الحي" value={edit.neighborhood} onChange={(e) => setEdit({ ...edit, neighborhood: e.target.value })} />
              <Input label="سعر متفق عليه" optional type="number" value={edit.agreedRate ?? ''} onChange={(e) => setEdit({ ...edit, agreedRate: e.target.value === '' ? null : Number(e.target.value) })} />
            </div>
            <Textarea label="العنوان بالتفصيل (عنوان الاستلام الافتراضي)" rows={2} value={edit.address} onChange={(e) => setEdit({ ...edit, address: e.target.value })} />
            <p className="label">الموقع عالخريطة (اضغط لتحديد)</p>
            <MapView center={edit.lat != null ? { lat: edit.lat, lng: edit.lng! } : settings.serviceArea.center} markers={edit.lat != null ? [{ id: 'm', kind: 'pickup', lat: edit.lat, lng: edit.lng!, draggable: true }] : []} onMapClick={(p) => setEdit({ ...edit, lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) })} onMarkerDrag={(_, p) => setEdit({ ...edit, lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) })} onLocate={(p) => setEdit({ ...edit, lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) })} height={200} />
            <Textarea label="ملاحظات خاصة" optional rows={2} value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} />
            <Toggle label="فعّال (الرابط شغّال)" checked={edit.active} onChange={(v) => setEdit({ ...edit, active: v })} />
            <Toggle label="يظهر للزبائن بالواجهة والبحث" checked={edit.listed !== false} onChange={(v) => setEdit({ ...edit, listed: v })} />
            <Notice tone="info">الزبون بيشوف اسم المحل والتصنيف والعنوان والموقع بس. الهاتف والملاحظات والأسعار بتضل خاصة.</Notice>
          </div>
        </Sheet>
      )}

      {qr && (
        <Sheet open onClose={() => setQr(null)} title={`QR — ${qr.m.name}`}>
          <div className="flex flex-col items-center gap-3 pb-2">
            <img src={qr.url} alt={`رمز QR لحجز توصيل من ${qr.m.name}`} className="w-64 rounded-2xl border border-line" />
            <p className="ltr break-all text-center text-[12px] text-muted">{merchantLink(qr.m)}</p>
            <a href={qr.url} download={`qr-${qr.m.publicId}.png`} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-brand px-5 font-bold text-white">
              <Download className="size-5" /> تنزيل الصورة
            </a>
            <p className="text-center text-[12px] text-muted">اطبعه وحطه بالمحل. الزبون بيصوّره وبيطلب توصيل من هالمحل مباشرة.</p>
          </div>
        </Sheet>
      )}
    </div>
  );
}
