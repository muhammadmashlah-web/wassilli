import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ArrowLeft, Bike, Clock, MapPin, MessageCircle, ShieldCheck, Navigation, Sparkles, Search, Store, ChevronLeft, X } from 'lucide-react';
import { openAssistant } from '@/features/assistant/AssistantChat';
import { useApp } from '@/app/AppContext';
import { CategoryIcon } from '@/components/icons';
import { Button, Notice } from '@/components/ui';
import { loadDraft, saveDraft } from '@/services/drafts';
import type { Place, Promotion } from '@/types/domain';
import { BannerCarousel } from '@/features/promos/BannerCarousel';
import { OfferCard } from '@/features/promos/OfferCard';
import { PlacePicker } from '@/features/places/PlacePicker';
import { usePlaceCategories } from '@/features/places/usePlaceCategories';
import { draftWithPickupPlace } from '@/features/booking/startFrom';

export default function Home() {
  const { settings, categories, status, provider, customer } = useApp();
  const navigate = useNavigate();
  const cats = usePlaceCategories();
  const [banners, setBanners] = useState<Promotion[]>([]);
  const [offers, setOffers] = useState<Promotion[]>([]);
  const [places, setPlaces] = useState<Place[]>([]);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Place[] | null>(null);
  const [allOpen, setAllOpen] = useState(false);

  useEffect(() => {
    if (!provider) return;
    provider.listPromotions('banner').then(setBanners).catch(() => {});
    provider.listPromotions('offer').then(setOffers).catch(() => {});
    provider.browsePlaces(undefined, 300).then(setPlaces).catch(() => {});
  }, [provider]);

  // live store search (our own directory, includes shops added by the admin)
  useEffect(() => {
    const s = q.trim();
    if (s.length < 2 || !provider) {
      setResults(null);
      return;
    }
    const t = setTimeout(() => provider.searchPlaces(s, 8).then(setResults).catch(() => setResults([])), 200);
    return () => clearTimeout(t);
  }, [q, provider]);

  const stores = useMemo(() => [...places].sort((a, b) => Number(!!b.merchantId) - Number(!!a.merchantId)).slice(0, 8), [places]);

  function start(categoryId?: string) {
    const d = loadDraft();
    const data = { ...(d?.data || {}) };
    if (categoryId !== undefined) data.categoryId = categoryId;
    saveDraft({ step: categoryId ? 2 : d?.step && !categoryId ? d.step : 1, data });
    navigate('/book');
  }

  function orderFrom(p: Place) {
    draftWithPickupPlace(p);
    navigate('/book');
  }
  function orderFromId(id: string) {
    const p = places.find((x) => x.id === id);
    if (p) orderFrom(p);
    else navigate('/book');
  }

  const draft = loadDraft();
  const firstName = customer?.name?.split(' ')[0];

  return (
    <div className="space-y-5 px-4 pt-4">
      <section aria-labelledby="welcome">
        <p className="text-[15px] text-muted">{firstName ? `أهلين ${firstName} 👋` : settings.content.welcomeTitle}</p>
        <h1 id="welcome" className="mt-0.5 text-[26px] font-extrabold leading-tight">
          {settings.content.welcomeQuestion}
        </h1>
      </section>

      <BannerCarousel banners={banners} onPlace={orderFromId} />

      <section aria-label="البحث" className="relative">
        <form
          className="card flex items-center gap-2 p-2 pr-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (results?.length) return orderFrom(results[0]);
            openAssistant(q.trim() || undefined);
            setQ('');
          }}
        >
          <Search className="size-5 shrink-0 text-muted" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="ابحث عن محل أو مكان" placeholder="ابحث عن محل، صيدلية، مطعم…" maxLength={100} className="min-h-11 min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
          {q && (
            <button type="button" aria-label="مسح" onClick={() => setQ('')} className="grid size-9 place-items-center text-muted">
              <X className="size-4" />
            </button>
          )}
          <button type="button" aria-label="اسأل المساعد" onClick={() => openAssistant(q.trim() || undefined)} className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand text-white">
            <Sparkles className="size-5" aria-hidden />
          </button>
        </form>
        {results && (
          <div className="card absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-y-auto p-1">
            {results.length === 0 ? (
              <div className="p-3 text-[13px] text-muted">
                ما لقينا "{q}" بالدليل.{' '}
                <button className="font-bold text-brand-dark underline" onClick={() => openAssistant(q)}>
                  اسأل المساعد
                </button>
              </div>
            ) : (
              results.map((p) => (
                <button key={p.id} onClick={() => orderFrom(p)} className="flex w-full items-center gap-3 rounded-xl p-2 text-right hover:bg-gray-50">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand">
                    <CategoryIcon name={cats.icon(p.category)} className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{p.nameAr}</span>
                    <span className="block truncate text-[12px] text-muted">{[cats.label(p.category), p.neighborhood].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="text-[12px] font-bold text-brand-dark">اطلب منه</span>
                </button>
              ))
            )}
          </div>
        )}
      </section>

      {draft && (
        <Notice tone="warning" title={draft.pendingSubmit ? 'عندك طلب ما انبعت' : 'عندك طلب ما كمّلته'}>
          <button className="mt-1 font-bold text-brand-dark underline" onClick={() => navigate('/book')}>
            كمّل الطلب
          </button>
        </Notice>
      )}

      <Button size="lg" block onClick={() => start()} icon={<Bike className="size-6" />} className="text-[17px]">
        اطلب توصيل هلق
      </Button>

      <section aria-labelledby="cats">
        <h2 id="cats" className="mb-3 text-[17px] font-bold">
          شو نوع التوصيل؟
        </h2>
        <ul className="grid grid-cols-3 gap-2.5">
          {categories.map((c) => (
            <li key={c.id}>
              <button onClick={() => start(c.id)} className="card flex h-full min-h-[96px] w-full flex-col items-center justify-center gap-2 p-2.5 text-center transition active:scale-[0.98]">
                <span className="grid size-11 place-items-center rounded-xl bg-brand-50 text-brand">
                  <CategoryIcon name={c.icon} className="size-6" />
                </span>
                <span className="text-[13px] font-bold leading-snug">{c.name}</span>
              </button>
            </li>
          ))}
          {categories.length === 0 && <li className="col-span-full text-sm text-muted">ما في خدمات متاحة حالياً.</li>}
        </ul>
      </section>

      {offers.length > 0 && (
        <section aria-labelledby="offers">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="offers" className="text-[17px] font-bold">
              العروض 🔥
            </h2>
            <Link to="/offers" className="flex items-center text-[13px] font-bold text-brand-dark">
              كل العروض <ChevronLeft className="size-4" />
            </Link>
          </div>
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
            {offers.slice(0, 8).map((o) => (
              <OfferCard key={o.id} offer={o} compact onPlace={orderFromId} />
            ))}
          </div>
        </section>
      )}

      {stores.length > 0 && (
        <section aria-labelledby="stores">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="stores" className="text-[17px] font-bold">
              المحلات والأماكن
            </h2>
            <button onClick={() => setAllOpen(true)} className="flex items-center text-[13px] font-bold text-brand-dark">
              عرض الكل <ChevronLeft className="size-4" />
            </button>
          </div>
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
            {stores.map((p) => (
              <button key={p.id} onClick={() => orderFrom(p)} className="card flex w-[150px] shrink-0 flex-col items-start gap-2 p-3 text-right">
                <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand">{p.merchantId ? <Store className="size-5" /> : <CategoryIcon name={cats.icon(p.category)} className="size-5" />}</span>
                <span className="line-clamp-1 text-[14px] font-bold">{p.nameAr}</span>
                <span className="line-clamp-1 text-[12px] text-muted">{p.neighborhood || cats.label(p.category)}</span>
              </button>
            ))}
          </div>
        </section>
      )}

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
            [MapPin, 'حدد من وين لوين', 'اختار محل، أو عنوان محفوظ، أو اكتب العنوان.'],
            [MessageCircle, 'ابعت الطلب', 'منسجّل طلبك وبتبعتلنا ياه عالواتساب.'],
            [ShieldCheck, 'منأكدلك', 'المندوب بيأكد الموعد والأجرة قبل ما يتحرك.'],
            [Navigation, 'منوصّل', 'من باب لباب، وبتجيك إشعارات بحالة طلبك.'],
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

      {allOpen && <PlacePicker title="المحلات والأماكن" onClose={() => setAllOpen(false)} onPick={orderFrom} />}
    </div>
  );
}
