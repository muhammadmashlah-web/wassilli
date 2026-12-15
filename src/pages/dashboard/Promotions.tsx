import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Images, Pencil, Plus, Tag, Trash2 } from 'lucide-react';
import { useProvider } from '@/app/AppContext';
import type { Place, Promotion, PromotionKind } from '@/types/domain';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Input, Notice, Segmented, Select, Sheet, Spinner, Textarea, Toggle } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import { resizeImage } from '@/utils/image';

const blank = (kind: PromotionKind, sortOrder: number): Promotion => ({ id: '', kind, title: '', subtitle: '', imageUrl: '', linkUrl: '', placeId: null, priceText: '', startsAt: null, endsAt: null, active: true, sortOrder });
const LINKS = [
  ['', 'بدون رابط'],
  ['/book', 'صفحة طلب توصيل'],
  ['/book?schedule=1', 'حجز موعد مسبق'],
  ['/offers', 'صفحة العروض'],
  ['/account', 'صفحة الحساب'],
  ['/contact', 'تواصل معنا'],
] as const;

const toDateInput = (iso?: string | null) => (iso ? iso.slice(0, 10) : '');
const fromDateInput = (v: string, end = false) => (v ? new Date(`${v}T${end ? '23:59:59' : '00:00:00'}`).toISOString() : null);

function status(p: Promotion) {
  const now = Date.now();
  if (!p.active) return <Badge>موقّف</Badge>;
  if (p.endsAt && Date.parse(p.endsAt) <= now) return <Badge tone="danger">منتهي</Badge>;
  if (p.startsAt && Date.parse(p.startsAt) > now) return <Badge tone="warning">لسا ما بلّش</Badge>;
  return <Badge tone="success">ظاهر</Badge>;
}

export default function Promotions() {
  const provider = useProvider();
  const toast = useToast();
  const [list, setList] = useState<Promotion[] | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [tab, setTab] = useState<PromotionKind>('banner');
  const [edit, setEdit] = useState<Promotion | null>(null);
  const [linkMode, setLinkMode] = useState<'page' | 'place' | 'url'>('page');
  const [del, setDel] = useState<Promotion | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = () =>
    provider
      .listAllPromotions()
      .then(setList)
      .catch(() => setList([]));
  useEffect(() => {
    load();
    provider.listPlaces().then(setPlaces).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function open(p: Promotion) {
    setLinkMode(p.placeId ? 'place' : p.linkUrl && !p.linkUrl.startsWith('/') ? 'url' : 'page');
    setEdit(p);
  }

  async function onFile(f?: File) {
    if (!f || !edit) return;
    setUploading(true);
    try {
      const blob = await resizeImage(f);
      const url = await provider.uploadImage(blob, f.name);
      setEdit((e) => (e ? { ...e, imageUrl: url } : e));
    } catch (e) {
      toast((e as Error).message || 'ما قدرنا نرفع الصورة', 'error');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function save() {
    if (!edit) return;
    if (!edit.imageUrl && edit.kind === 'banner') return toast('ضيف صورة للبانر', 'error');
    if (edit.kind === 'offer' && edit.title.trim().length < 2) return toast('اكتب عنوان العرض', 'error');
    setSaving(true);
    try {
      const v = { ...edit, placeId: linkMode === 'place' ? edit.placeId : null, linkUrl: linkMode === 'place' ? null : edit.linkUrl || null };
      await provider.savePromotion(v);
      toast('انحفظ');
      setEdit(null);
      load();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  }

  if (!list) return <Spinner />;
  const shown = list.filter((p) => p.kind === tab);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-[20px] font-extrabold">البانرات والعروض</h2>
        <Button size="sm" icon={<Plus className="size-4" />} onClick={() => open(blank(tab, (shown.at(-1)?.sortOrder ?? 0) + 1))}>
          {tab === 'banner' ? 'بانر جديد' : 'عرض جديد'}
        </Button>
      </div>
      <Segmented<PromotionKind>
        ariaLabel="النوع"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'banner', label: 'صور الواجهة (بانرات)' },
          { value: 'offer', label: 'العروض' },
        ]}
      />
      <Notice tone="info">{tab === 'banner' ? 'البانرات بتظهر بأعلى الصفحة الرئيسية وبتتقلب لحالها. المقاس الأفضل عرضي 2:1 (مثلاً 1200×600).' : 'العروض بتظهر بالصفحة الرئيسية وبصفحة "العروض". فيك تربط العرض بمحل، فلما الزبون يضغط عليه بيبلّش طلب من هالمحل.'}</Notice>
      {shown.length === 0 ? (
        <Card>
          <EmptyState icon={tab === 'banner' ? <Images className="size-8" /> : <Tag className="size-8" />} title={tab === 'banner' ? 'ما في بانرات لسا' : 'ما في عروض لسا'} />
        </Card>
      ) : (
        <ul className="space-y-3">
          {shown.map((p) => (
            <li key={p.id}>
              <Card className="flex gap-3 overflow-hidden p-2">
                <div className="aspect-[2/1] w-32 shrink-0 overflow-hidden rounded-xl bg-gray-100">{p.imageUrl && <img src={p.imageUrl} alt="" className="size-full object-cover" loading="lazy" />}</div>
                <div className="min-w-0 flex-1 py-1">
                  <p className="truncate font-bold">{p.title || 'بدون عنوان'}</p>
                  <p className="truncate text-[12px] text-muted">{p.priceText || p.subtitle}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {status(p)}
                    <Badge>ترتيب {p.sortOrder}</Badge>
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <Button variant="ghost" size="sm" aria-label="تعديل" icon={<Pencil className="size-4" />} onClick={() => open(p)} />
                  <Button variant="ghost" size="sm" aria-label="حذف" icon={<Trash2 className="size-4 text-danger" />} onClick={() => setDel(p)} />
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {edit && (
        <Sheet
          open
          onClose={() => setEdit(null)}
          title={edit.id ? 'تعديل' : edit.kind === 'banner' ? 'بانر جديد' : 'عرض جديد'}
          footer={
            <Button block loading={saving} disabled={uploading} onClick={save}>
              حفظ
            </Button>
          }
        >
          <div className="space-y-3">
            <div>
              <p className="label">الصورة</p>
              <button type="button" onClick={() => fileRef.current?.click()} className="relative grid aspect-[2/1] w-full place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-line bg-gray-50">
                {edit.imageUrl ? <img src={edit.imageUrl} alt="" className="absolute inset-0 size-full object-cover" /> : null}
                <span className="relative flex items-center gap-2 rounded-xl bg-white/90 px-3 py-2 text-[13px] font-bold">
                  <ImagePlus className="size-5" /> {uploading ? 'عم نرفع…' : edit.imageUrl ? 'غيّر الصورة' : 'اختار صورة'}
                </span>
              </button>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
              <Input className="mt-2" placeholder="أو الصق رابط صورة https://…" dir="ltr" value={edit.imageUrl.startsWith('data:') ? '' : edit.imageUrl} onChange={(e) => setEdit({ ...edit, imageUrl: e.target.value.trim() })} />
            </div>
            <Input label="العنوان" optional={edit.kind === 'banner'} value={edit.title} maxLength={120} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
            <Textarea label={edit.kind === 'banner' ? 'سطر تحت العنوان' : 'تفاصيل العرض'} optional rows={2} value={edit.subtitle} maxLength={500} onChange={(e) => setEdit({ ...edit, subtitle: e.target.value })} />
            {edit.kind === 'offer' && <Input label="شارة السعر/الخصم" optional placeholder="مثلاً: ٢٠٪ خصم" value={edit.priceText || ''} maxLength={60} onChange={(e) => setEdit({ ...edit, priceText: e.target.value })} />}

            <div>
              <p className="label">لما الزبون يضغط</p>
              <Segmented<'page' | 'place' | 'url'>
                ariaLabel="نوع الرابط"
                value={linkMode}
                onChange={setLinkMode}
                options={[
                  { value: 'page', label: 'صفحة بالتطبيق' },
                  { value: 'place', label: 'طلب من محل' },
                  { value: 'url', label: 'رابط خارجي' },
                ]}
              />
              <div className="mt-2">
                {linkMode === 'page' && (
                  <Select aria-label="الصفحة" value={edit.linkUrl || ''} onChange={(e) => setEdit({ ...edit, linkUrl: e.target.value })}>
                    {LINKS.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </Select>
                )}
                {linkMode === 'place' && (
                  <Select aria-label="المحل" value={edit.placeId || ''} onChange={(e) => setEdit({ ...edit, placeId: e.target.value || null })}>
                    <option value="">اختار محل…</option>
                    {places
                      .filter((p) => p.listed !== false)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nameAr}
                        </option>
                      ))}
                  </Select>
                )}
                {linkMode === 'url' && <Input dir="ltr" placeholder="https://…" value={edit.linkUrl || ''} onChange={(e) => setEdit({ ...edit, linkUrl: e.target.value.trim() })} />}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Input label="من تاريخ" optional type="date" value={toDateInput(edit.startsAt)} onChange={(e) => setEdit({ ...edit, startsAt: fromDateInput(e.target.value) })} />
              <Input label="لتاريخ" optional type="date" value={toDateInput(edit.endsAt)} onChange={(e) => setEdit({ ...edit, endsAt: fromDateInput(e.target.value, true) })} />
            </div>
            <Input label="الترتيب" type="number" value={edit.sortOrder} onChange={(e) => setEdit({ ...edit, sortOrder: Number(e.target.value) || 0 })} />
            <Toggle label="ظاهر" checked={edit.active} onChange={(v) => setEdit({ ...edit, active: v })} />
          </div>
        </Sheet>
      )}

      <ConfirmDialog
        open={!!del}
        title="حذف؟"
        message={`رح ينحذف "${del?.title || 'بدون عنوان'}" نهائياً. إذا بدك تخفيه مؤقتاً وقّفه بدل الحذف.`}
        confirmLabel="احذف"
        onCancel={() => setDel(null)}
        onConfirm={async () => {
          if (!del) return;
          await provider.deletePromotion(del.id).catch((e) => toast((e as Error).message, 'error'));
          setDel(null);
          load();
        }}
      />
    </div>
  );
}
