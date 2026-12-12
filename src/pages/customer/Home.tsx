import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ArrowLeft, Bike, Clock, MapPin, MessageCircle, ShieldCheck, Navigation, Sparkles, Send } from 'lucide-react';
import { openAssistant } from '@/features/assistant/AssistantChat';
import { useApp } from '@/app/AppContext';
import { MapView, type MapMarker } from '@/components/map/MapView';
import { CategoryIcon } from '@/components/icons';
import { Button, Notice } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import { loadDraft, saveDraft } from '@/services/drafts';
import type { GeoPoint } from '@/types/domain';
import { cn } from '@/utils/format';
import { isInsideServiceArea } from '@/integrations/geo';

const emptyStop = { name: '', phone: '', neighborhood: '', street: '', details: '' };

export default function Home() {
  const { settings, categories, status } = useApp();
  const navigate = useNavigate();
  const toast = useToast();
  const [active, setActive] = useState<'pickup' | 'dropoff'>('pickup');
  const [pickup, setPickup] = useState<GeoPoint | null>(null);
  const [dropoff, setDropoff] = useState<GeoPoint | null>(null);

  const markers = useMemo(() => {
    const m: MapMarker[] = [];
    if (pickup) m.push({ id: 'pickup', kind: 'pickup', ...pickup, label: 'مكان الاستلام', draggable: true });
    if (dropoff) m.push({ id: 'dropoff', kind: 'dropoff', ...dropoff, label: 'مكان التسليم', draggable: true });
    return m;
  }, [pickup, dropoff]);

  function setPoint(p: GeoPoint) {
    if (!isInsideServiceArea(p, settings.serviceArea.center, settings.serviceArea.radiusKm)) toast('هالنقطة برّا منطقة الخدمة المعتادة، فيك تطلب ومنأكدلك إذا ممكن', 'info');
    if (active === 'pickup') {
      setPickup(p);
      if (!dropoff) setActive('dropoff');
    } else setDropoff(p);
  }

  function start(categoryId?: string) {
    const d = loadDraft();
    const data = { ...(d?.data || {}) };
    if (categoryId !== undefined) data.categoryId = categoryId;
    if (pickup) data.pickup = { ...emptyStop, ...(data.pickup || {}), lat: pickup.lat, lng: pickup.lng };
    if (dropoff) data.dropoff = { ...emptyStop, ...(data.dropoff || {}), lat: dropoff.lat, lng: dropoff.lng };
    saveDraft({ step: categoryId ? 2 : d?.step && !categoryId ? d.step : 1, data });
    navigate('/book');
  }

  const draft = loadDraft();

  return (
    <div className="space-y-5 px-4 pt-4">
      <section aria-labelledby="welcome">
        <p className="text-[15px] text-muted">{settings.content.welcomeTitle}</p>
        <h1 id="welcome" className="mt-0.5 text-[26px] font-extrabold leading-tight">
          {settings.content.welcomeQuestion}
        </h1>
        <p className="mt-1 text-[15px] text-muted">{settings.content.welcomeSubtitle}</p>
      </section>

      <form
        className="card flex items-center gap-2 p-2 pr-3"
        onSubmit={(e) => {
          e.preventDefault();
          const v = new FormData(e.currentTarget).get('q')?.toString().trim();
          openAssistant(v || undefined);
          e.currentTarget.reset();
        }}
      >
        <Sparkles className="size-5 shrink-0 text-brand" aria-hidden />
        <input name="q" aria-label="اكتب طلبك للمساعد" placeholder="اكتب طلبك… مثلاً: توصيلي هلق" maxLength={300} className="min-h-11 min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
        <button type="submit" aria-label="اسأل المساعد" className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand text-white">
          <Send className="size-5 -scale-x-100" aria-hidden />
        </button>
      </form>

      {draft && (
        <Notice tone="warning" title={draft.pendingSubmit ? 'عندك طلب ما انبعت' : 'عندك طلب ما كمّلته'}>
          <button className="mt-1 font-bold text-brand-dark underline" onClick={() => navigate('/book')}>
            كمّل الطلب
          </button>
        </Notice>
      )}

      <section aria-label="الخريطة" className="card overflow-hidden p-2">
        <div className="flex gap-2 p-1 pb-2">
          {(['pickup', 'dropoff'] as const).map((k) => {
            const set = k === 'pickup' ? pickup : dropoff;
            return (
              <button
                key={k}
                onClick={() => setActive(k)}
                aria-pressed={active === k}
                className={cn('flex min-h-11 flex-1 items-center gap-2 rounded-xl border px-3 text-[13px] font-semibold transition', active === k ? 'border-brand bg-brand-50 text-brand-dark' : 'border-line text-muted')}
              >
                <span className={cn('size-2.5 rounded-full', k === 'pickup' ? 'bg-brand' : 'bg-ink')} />
                {k === 'pickup' ? 'الاستلام' : 'التسليم'}
                <span className="mr-auto text-[11px] font-normal">{set ? 'محدد ✓' : 'اضغط عالخريطة'}</span>
              </button>
            );
          })}
        </div>
        <MapView
          center={settings.serviceArea.center}
          zoom={settings.serviceArea.zoom}
          serviceArea={settings.serviceArea}
          markers={markers}
          onMapClick={setPoint}
          onMarkerDrag={(id, p) => (id === 'pickup' ? setPickup(p) : setDropoff(p))}
          onLocate={setPoint}
          onLocateError={(r) => toast(r === 'denied' ? 'ما سمحت بالموقع. فيك تحدد عالخريطة أو تكتب العنوان' : 'ما قدرنا نجيب موقعك', 'error')}
          height={240}
        />
        <p className="px-2 pt-2 text-[12px] text-muted">
          اختياري: حدد النقاط عالخريطة، أو كمّل بدونها واكتب العنوان بإيدك.
        </p>
      </section>

      <Button size="lg" block onClick={() => start()} icon={<Bike className="size-6" />} className="text-[17px]">
        اطلب توصيل هلق
      </Button>

      <section aria-labelledby="cats">
        <h2 id="cats" className="mb-3 text-[17px] font-bold">
          شو نوع التوصيل؟
        </h2>
        <ul className="grid grid-cols-2 gap-3 min-[400px]:grid-cols-3">
          {categories.map((c) => (
            <li key={c.id}>
              <button onClick={() => start(c.id)} className="card flex h-full min-h-[104px] w-full flex-col items-start gap-2 p-3.5 text-right transition active:scale-[0.98]">
                <span className="grid size-11 place-items-center rounded-xl bg-brand-50 text-brand">
                  <CategoryIcon name={c.icon} className="size-6" />
                </span>
                <span className="text-[14px] font-bold leading-snug">{c.name}</span>
              </button>
            </li>
          ))}
          {categories.length === 0 && <li className="col-span-full text-sm text-muted">ما في خدمات متاحة حالياً.</li>}
        </ul>
      </section>

      {status?.availability === 'closed' && (
        <Notice tone="info" title="نحنا خارج أوقات الدوام هلق">
          فيك تبعت طلبك أو تحجز موعد، ومنرد عليك أول ما نبلّش الدوام.
        </Notice>
      )}

      <section aria-labelledby="how" className="card p-4">
        <h2 id="how" className="mb-3 text-[16px] font-bold">
          كيف بتشتغل الخدمة؟
        </h2>
        <ol className="space-y-3">
          {[
            [MapPin, 'حدد من وين لوين', 'عالخريطة أو اكتب العنوان بإيدك.'],
            [MessageCircle, 'ابعت الطلب', 'منسجّل طلبك وبتبعتلنا ياه عالواتساب.'],
            [ShieldCheck, 'منأكدلك', 'المندوب بيأكد الموعد والأجرة قبل ما يتحرك.'],
            [Navigation, 'منوصّل', 'من باب لباب، وبتتابع حالة طلبك من "طلباتي".'],
          ].map(([Icon, t, d], i) => {
            const I = Icon as typeof MapPin;
            return (
              <li key={i} className="flex gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gray-100 text-ink">
                  <I className="size-[18px]" aria-hidden />
                </span>
                <div>
                  <p className="text-[14px] font-bold">{t as string}</p>
                  <p className="text-[13px] text-muted">{d as string}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="flex items-center justify-between rounded-2xl bg-ink p-4 text-white">
        <div className="flex items-center gap-3">
          <Clock className="size-6 text-brand" aria-hidden />
          <div>
            <p className="text-[14px] font-bold">بدك تحجز لبكرا؟</p>
            <p className="text-[12px] text-white/70">حدد موعد استلام مسبق</p>
          </div>
        </div>
        <Link to="/book?schedule=1" className="flex items-center gap-1 rounded-xl bg-white/10 px-3 py-2 text-[13px] font-semibold">
          احجز موعد <ArrowLeft className="size-4" />
        </Link>
      </section>
    </div>
  );
}
