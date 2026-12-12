import { useEffect, useMemo, useState } from 'react';
import { MapPinned, Plus, Search, Trash2, CheckCircle2 } from 'lucide-react';
import { useApp, useProvider } from '@/app/AppContext';
import type { Place, PlaceCategory } from '@/types/domain';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Input, Notice, Select, Sheet, Spinner, Segmented } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import { MapView, type MapMarker } from '@/components/map/MapView';
import { PLACE_CATEGORY_LABELS, PLACE_ICONS } from '@/components/icons';
import { formatShortDate } from '@/utils/time';

const blank = (lat: number | null = null, lng: number | null = null): Place => ({ id: '', nameAr: '', nameEn: '', category: 'shop', address: '', neighborhood: '', lat, lng, phone: '', openingHours: '', verification: 'unverified', lastVerifiedAt: null });
const VER = { verified: ['موثّق', 'success'], unverified: ['غير موثّق', 'warning'], demo: ['تجريبي', 'neutral'] } as const;

export default function Places() {
  const provider = useProvider();
  const { settings } = useApp();
  const toast = useToast();
  const [list, setList] = useState<Place[] | null>(null);
  const [edit, setEdit] = useState<Place | null>(null);
  const [del, setDel] = useState<Place | null>(null);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<'' | PlaceCategory>('');
  const [view, setView] = useState<'list' | 'map'>('list');
  const load = () => provider.listPlaces().then(setList);
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const filtered = useMemo(() => (list || []).filter((p) => (!cat || p.category === cat) && (!q.trim() || p.nameAr.includes(q.trim()) || (p.nameEn || '').toLowerCase().includes(q.trim().toLowerCase()))), [list, q, cat]);
  const markers: MapMarker[] = filtered.filter((p) => p.lat != null).map((p) => ({ id: p.id, kind: 'place', lat: p.lat!, lng: p.lng!, label: p.nameAr, color: p.verification === 'verified' ? '#16A34A' : '#F59E0B', onClick: () => setEdit(p) }));

  if (!list) return <Spinner />;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-[20px] font-extrabold">دليل الأماكن</h2>
        <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setEdit(blank())}>
          مكان جديد
        </Button>
      </div>
      <Notice tone="info">أضف بس أماكن حقيقية تأكدت منها. الأماكن المكتوب عليها "تجريبي" وهمية للتجربة واحذفها قبل التشغيل. هالدليل بيظهر للزبون بالبحث.</Notice>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute right-3 top-1/2 size-5 -translate-y-1/2 text-muted" />
          <input className="input pr-10" placeholder="ابحث" value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث" />
        </div>
        <select className="input w-36" value={cat} onChange={(e) => setCat(e.target.value as PlaceCategory | '')} aria-label="التصنيف">
          <option value="">كل التصنيفات</option>
          {Object.entries(PLACE_CATEGORY_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <Segmented ariaLabel="طريقة العرض" value={view} onChange={setView} options={[{ value: 'list', label: 'قائمة' }, { value: 'map', label: 'خريطة' }]} />
      {view === 'map' ? (
        <Card className="p-2">
          <MapView center={settings.serviceArea.center} zoom={settings.serviceArea.zoom} markers={markers} onMapClick={(p) => setEdit(blank(+p.lat.toFixed(6), +p.lng.toFixed(6)))} height={420} />
          <p className="p-2 text-[12px] text-muted">اضغط على أي نقطة فاضية عالخريطة لتضيف مكان جديد فيها.</p>
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState icon={<MapPinned className="size-8" />} title="ما في أماكن" />
        </Card>
      ) : (
        <Card className="divide-y divide-line">
          {filtered.map((p) => {
            const I = PLACE_ICONS[p.category];
            const [vl, vt] = VER[p.verification];
            return (
              <button key={p.id} onClick={() => setEdit(p)} className="flex w-full items-center gap-3 p-3 text-right">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gray-100">
                  <I className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{p.nameAr}</span>
                  <span className="block truncate text-[12px] text-muted">
                    {PLACE_CATEGORY_LABELS[p.category]} · {p.address || 'بدون عنوان'}
                  </span>
                </span>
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
                disabled={edit.nameAr.trim().length < 2}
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
            <Input label="الاسم بالعربي" value={edit.nameAr} onChange={(e) => setEdit({ ...edit, nameAr: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <Input label="الاسم بالإنكليزي" optional dir="ltr" value={edit.nameEn} onChange={(e) => setEdit({ ...edit, nameEn: e.target.value })} />
              <Select label="التصنيف" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value as PlaceCategory })}>
                {Object.entries(PLACE_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input label="الحي" optional value={edit.neighborhood} onChange={(e) => setEdit({ ...edit, neighborhood: e.target.value })} />
              <Input label="الهاتف" optional type="tel" dir="ltr" className="text-right" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} />
            </div>
            <Input label="وصف العنوان" value={edit.address} onChange={(e) => setEdit({ ...edit, address: e.target.value })} />
            <Input label="أوقات الدوام" optional value={edit.openingHours} onChange={(e) => setEdit({ ...edit, openingHours: e.target.value })} placeholder="مثلاً: 9 الصبح - 10 بالليل" />
            <MapView center={edit.lat != null ? { lat: edit.lat, lng: edit.lng! } : settings.serviceArea.center} zoom={16} markers={edit.lat != null ? [{ id: 'p', kind: 'pickup', lat: edit.lat, lng: edit.lng!, draggable: true }] : []} onMapClick={(p) => setEdit({ ...edit, lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) })} onMarkerDrag={(_, p) => setEdit({ ...edit, lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) })} onLocate={(p) => setEdit({ ...edit, lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) })} height={200} />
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
