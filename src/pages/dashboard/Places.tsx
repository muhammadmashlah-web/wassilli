import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Link2, MapPinned, Plus, Search, Settings2, Trash2, CheckCircle2 } from 'lucide-react';
import { useApp, useProvider } from '@/app/AppContext';
import type { Place } from '@/types/domain';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Input, Notice, Select, Sheet, Spinner, Segmented } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import { MapView, type MapMarker } from '@/components/map/MapView';
import { CategoryIcon } from '@/components/icons';
import { usePlaceCategories } from '@/features/places/usePlaceCategories';
import { PlaceCategoriesSheet } from '@/features/places/PlaceCategoriesSheet';
import { googleMapsUrl, isShortMapsLink, parseMapsLink, parseMapsPlaceName } from '@/utils/mapsLink';
import { formatShortDate } from '@/utils/time';

const blank = (lat: number | null = null, lng: number | null = null, category = 'shop'): Place => ({ id: '', nameAr: '', nameEn: '', category, address: '', neighborhood: '', lat, lng, phone: '', openingHours: '', verification: 'verified', lastVerifiedAt: new Date().toISOString(), mapsUrl: '' });
const VER = { verified: ['موثّق', 'success'], unverified: ['غير موثّق', 'warning'], demo: ['تجريبي', 'neutral'] } as const;

export default function Places() {
  const provider = useProvider();
  const { settings } = useApp();
  const toast = useToast();
  const [list, setList] = useState<Place[] | null>(null);
  const [edit, setEdit] = useState<Place | null>(null);
  const [del, setDel] = useState<Place | null>(null);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [view, setView] = useState<'list' | 'map'>('list');
  const cats = usePlaceCategories(true);
  const [catsOpen, setCatsOpen] = useState(false);
  const [link, setLink] = useState<{ state: 'idle' | 'loading' | 'ok' | 'fail' | 'short'; msg?: string }>({ state: 'idle' });
  const catList = cats.list || [];
  const defCat = catList.find((c) => c.active)?.id || 'shop';

  async function applyLink(raw: string, base: Place) {
    const url = raw.trim();
    let next: Place = { ...base, mapsUrl: url };
    setEdit(next);
    if (!url) return setLink({ state: 'idle' });
    let p = parseMapsLink(url);
    let name = parseMapsPlaceName(url);
    if (!p && isShortMapsLink(url)) {
      if (!provider.resolveMapsLink) return setLink({ state: 'short' });
      setLink({ state: 'loading' });
      const r = await provider.resolveMapsLink(url).catch(() => null);
      if (r) {
        p = { lat: r.lat, lng: r.lng };
        name ||= r.name || '';
      }
    }
    if (!p) return setLink({ state: 'fail' });
    next = { ...next, lat: p.lat, lng: p.lng, nameAr: next.nameAr || name };
    setEdit(next);
    setLink({ state: 'ok' });
  }
  const openEdit = (p: Place) => {
    setLink({ state: 'idle' });
    setEdit(p);
  };
  const load = () => provider.listPlaces().then(setList);
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const filtered = useMemo(() => (list || []).filter((p) => (!cat || p.category === cat) && (!q.trim() || p.nameAr.includes(q.trim()) || (p.nameEn || '').toLowerCase().includes(q.trim().toLowerCase()))), [list, q, cat]);
  const markers: MapMarker[] = filtered.filter((p) => p.lat != null).map((p) => ({ id: p.id, kind: 'place', lat: p.lat!, lng: p.lng!, label: p.nameAr, color: p.verification === 'verified' ? '#16A34A' : '#F59E0B', onClick: () => openEdit(p) }));

  if (!list) return <Spinner />;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-[20px] font-extrabold">دليل الأماكن</h2>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" icon={<Settings2 className="size-4" />} onClick={() => setCatsOpen(true)}>
            التصنيفات
          </Button>
          <Button size="sm" icon={<Plus className="size-4" />} onClick={() => openEdit(blank(null, null, cat || defCat))}>
            مكان جديد
          </Button>
        </div>
      </div>
      <Notice tone="info">ضيف المحلات والمخابر والمشافي وغيرها: بس الاسم ورابط المكان من جوجل مابس. الزبون بيشوفهن بصفحة الطلب وبيختار منهن مكان الاستلام أو التسليم.</Notice>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute right-3 top-1/2 size-5 -translate-y-1/2 text-muted" />
          <input className="input pr-10" placeholder="ابحث" value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث" />
        </div>
        <select className="input w-36" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="التصنيف">
          <option value="">كل التصنيفات</option>
          {catList.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <Segmented ariaLabel="طريقة العرض" value={view} onChange={setView} options={[{ value: 'list', label: 'قائمة' }, { value: 'map', label: 'خريطة' }]} />
      {view === 'map' ? (
        <Card className="p-2">
          <MapView center={settings.serviceArea.center} zoom={settings.serviceArea.zoom} markers={markers} onMapClick={(p) => openEdit(blank(+p.lat.toFixed(6), +p.lng.toFixed(6), cat || defCat))} height={420} />
          <p className="p-2 text-[12px] text-muted">اضغط على أي نقطة فاضية عالخريطة لتضيف مكان جديد فيها.</p>
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState icon={<MapPinned className="size-8" />} title="ما في أماكن" />
        </Card>
      ) : (
        <Card className="divide-y divide-line">
          {filtered.map((p) => {
            const [vl, vt] = VER[p.verification];
            return (
              <button key={p.id} onClick={() => openEdit(p)} className="flex w-full items-center gap-3 p-3 text-right">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gray-100">
                  <CategoryIcon name={cats.icon(p.category)} className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{p.nameAr}</span>
                  <span className="block truncate text-[12px] text-muted">
                    {cats.label(p.category)} · {p.address || p.neighborhood || (p.lat != null ? 'محدد عالخريطة' : 'بدون موقع')}
                  </span>
                </span>
                {p.merchantId && <Badge tone="info">من المحلات</Badge>}
                {p.listed === false && <Badge>مخفي</Badge>}
                <Badge tone={vt}>{vl}</Badge>
              </button>
            );
          })}
        </Card>
      )}

      {edit && (
        <Sheet
          open
          onClose={() => setEdit(null)}
          title={edit.id ? 'تعديل المكان' : 'مكان جديد'}
          footer={
            <div className="flex gap-2">
              <Button
                block
                disabled={edit.nameAr.trim().length < 2 || link.state === 'loading'}
                onClick={async () => {
                  try {
                    await provider.savePlace(edit);
                    toast('انحفظ المكان');
                    setEdit(null);
                    load();
                  } catch (e) {
                    toast((e as Error).message, 'error');
                  }
                }}
              >
                حفظ
              </Button>
              {edit.id && (
                <Button variant="ghost" className="text-danger" icon={<Trash2 className="size-4" />} onClick={() => (setDel(edit), setEdit(null))}>
                  حذف
                </Button>
              )}
            </div>
          }
        >
          <div className="space-y-3">
            {edit.merchantId && <Notice tone="info">هالمكان مربوط بمحل من صفحة "المحلات والتجار". عدّل الاسم والعنوان والموقع من هنيك، لأن أي تعديل هون بيرجع متل المحل لما ينحفظ.</Notice>}
            <div>
              <label className="label" htmlFor="maps-link">
                رابط المكان من جوجل مابس
              </label>
              <div className="relative">
                <Link2 className="pointer-events-none absolute right-3 top-1/2 size-5 -translate-y-1/2 text-muted" />
                <input
                  id="maps-link"
                  dir="ltr"
                  className="input pr-10 text-left"
                  placeholder="https://maps.app.goo.gl/..."
                  value={edit.mapsUrl || ''}
                  onChange={(e) => setEdit({ ...edit, mapsUrl: e.target.value })}
                  onPaste={(e) => {
                    e.preventDefault();
                    applyLink(e.clipboardData.getData('text'), edit);
                  }}
                  onBlur={(e) => link.state === 'idle' && e.target.value && applyLink(e.target.value, edit)}
                />
              </div>
              <p className={'mt-1 text-[12px] ' + (link.state === 'fail' || link.state === 'short' ? 'text-danger' : link.state === 'ok' ? 'text-success' : 'text-muted')}>
                {link.state === 'loading'
                  ? 'عم نجيب الموقع من الرابط…'
                  : link.state === 'ok'
                    ? '✓ انحدد الموقع من الرابط. تأكد من الدبوس تحت.'
                    : link.state === 'fail'
                      ? 'ما قدرنا نطلع الموقع من هالرابط. حط الدبوس عالخريطة تحت بإيدك.'
                      : link.state === 'short'
                        ? 'الروابط المختصرة بتشتغل بس عالموقع الحقيقي. هون حط الدبوس عالخريطة.'
                        : 'افتح المكان بجوجل مابس ← مشاركة ← نسخ الرابط، والصقه هون. أو حط الدبوس عالخريطة.'}
              </p>
              {link.state !== 'loading' && edit.mapsUrl && link.state === 'idle' && (
                <Button size="sm" variant="outline" className="mt-1" onClick={() => applyLink(edit.mapsUrl || '', edit)}>
                  جيب الموقع من الرابط
                </Button>
              )}
            </div>
            <Input label="اسم المكان" value={edit.nameAr} onChange={(e) => setEdit({ ...edit, nameAr: e.target.value })} placeholder="مثلاً: مخبر الشفاء" />
            <Select label="التصنيف" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>
              {catList.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.active ? '' : ' (مخفي)'}
                </option>
              ))}
            </Select>
            <MapView center={edit.lat != null ? { lat: edit.lat, lng: edit.lng! } : settings.serviceArea.center} zoom={16} markers={edit.lat != null ? [{ id: 'p', kind: 'pickup', lat: edit.lat, lng: edit.lng!, draggable: true }] : []} onMapClick={(p) => setEdit({ ...edit, lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) })} onMarkerDrag={(_, p) => setEdit({ ...edit, lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) })} onLocate={(p) => setEdit({ ...edit, lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) })} height={200} />
            {edit.lat != null && (
              <a className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand" href={googleMapsUrl({ lat: edit.lat, lng: edit.lng! })} target="_blank" rel="noreferrer">
                <ExternalLink className="size-3.5" /> {edit.lat.toFixed(5)}, {edit.lng!.toFixed(5)} · افتح بجوجل مابس
              </a>
            )}
            <details className="rounded-xl border border-line p-3">
              <summary className="cursor-pointer text-[14px] font-semibold">تفاصيل إضافية (اختياري)</summary>
              <div className="mt-3 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <Input label="الاسم بالإنكليزي" optional dir="ltr" value={edit.nameEn} onChange={(e) => setEdit({ ...edit, nameEn: e.target.value })} />
                  <Input label="الحي" optional value={edit.neighborhood} onChange={(e) => setEdit({ ...edit, neighborhood: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input label="الهاتف" optional type="tel" dir="ltr" className="text-right" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} />
                  <Input label="أوقات الدوام" optional value={edit.openingHours} onChange={(e) => setEdit({ ...edit, openingHours: e.target.value })} placeholder="9 الصبح - 10 بالليل" />
                </div>
                <Input label="وصف العنوان" optional value={edit.address} onChange={(e) => setEdit({ ...edit, address: e.target.value })} placeholder="مثلاً: جنب دوار ..." />
              </div>
            </details>
            <div className="flex items-center justify-between rounded-xl border border-line p-3">
              <div>
                <p className="text-[14px] font-semibold">حالة التوثيق: {VER[edit.verification][0]}</p>
                {edit.lastVerifiedAt && <p className="text-[12px] text-muted">آخر تحقق: {formatShortDate(edit.lastVerifiedAt)}</p>}
              </div>
              <Button size="sm" variant={edit.verification === 'verified' ? 'outline' : 'success'} icon={<CheckCircle2 className="size-4" />} onClick={() => setEdit({ ...edit, verification: 'verified', lastVerifiedAt: new Date().toISOString() })}>
                {edit.verification === 'verified' ? 'تحقق مرة تانية' : 'تأكدت منه'}
              </Button>
            </div>
          </div>
        </Sheet>
      )}
      {catsOpen && cats.list && <PlaceCategoriesSheet list={cats.list} onClose={() => setCatsOpen(false)} onChanged={cats.reload} />}
      <ConfirmDialog
        open={!!del}
        title="حذف المكان؟"
        message={`"${del?.nameAr}" رح ينحذف من الدليل.`}
        confirmLabel="حذف"
        onCancel={() => setDel(null)}
        onConfirm={async () => {
          await provider.deletePlace(del!.id);
          setDel(null);
          load();
        }}
      />
    </div>
  );
}
