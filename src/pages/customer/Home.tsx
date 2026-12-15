import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ArrowLeft, Bike, Clock, MapPin, MessageCircle, ShieldCheck, Navigation, Sparkles, Search, Store, ChevronLeft, X } from 'lucide-react';
import { openAssistant } from '@/features/assistant/AssistantChat';
import { useApp } from '@/app/AppContext';
import { CategoryIcon } from '@/components/icons';
import { Button, Notice } from '@/components/ui';
import { loadDraft, saveDraft } from '@/services/drafts';
import type { Place, Product, Promotion, Store as StoreT } from '@/types/domain';
import { StoreCard, ProductImage } from '@/features/market/components';
import { cn, formatMoney } from '@/utils/format';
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
  const [storeList, setStoreList] = useState<StoreT[] | null>(null);
  const [productHits, setProductHits] = useState<(Product & { storeName: string })[]>([]);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    if (!provider) return;
    provider.listPromotions('banner').then(setBanners).catch(() => {});
    provider.listPromotions('offer').then(setOffers).catch(() => {});
    provider.browsePlaces(undefined, 300).then(setPlaces).catch(() => {});
    provider
      .listStores()
      .then(setStoreList)
      .catch(() => setStoreList([]));
  }, [provider]);

  // live store search (our own directory, includes shops added by the admin)
  useEffect(() => {
    const s = q.trim();
    if (s.length < 2 || !provider) {
      setResults(null);
      setProductHits([]);
      return;
    }
    const t = setTimeout(() => {
      provider.searchPlaces(s, 8).then(setResults).catch(() => setResults([]));
      provider.searchProducts(s, 8).then(setProductHits).catch(() => setProductHits([]));
    }, 200);
    return () => clearTimeout(t);
  }, [q, provider]);

  // directory places that are not marketplace stores (hospitals, landmarks…)
  const stores = useMemo(() => places.filter((p) => !p.merchantId).slice(0, 8), [places]);
  const storeCats = useMemo(() => {
    const ids = [...new Set((storeList || []).map((s) => s.category))];
    const order = new Map((cats.list || []).map((c) => [c.id, c.sortOrder]));
    return ids.sort((a, b) => (order.get(a) ?? 99) - (order.get(b) ?? 99));
  }, [storeList, cats.list]);
  const shownStores = useMemo(() => (storeList || []).filter((s) => !filter || s.category === filter), [storeList, filter]);
  const storeHits = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s.length < 2 ? [] : (storeList || []).filter((x) => x.name.toLowerCase().includes(s)).slice(0, 5);
  }, [q, storeList]);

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

      <section aria-label="البحث" className="relative">
        <form
          className="card flex items-center gap-2 p-2 pr-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (storeHits.length) return navigate(`/store/${storeHits[0].id}`);
            if (productHits.length) return navigate(`/store/${productHits[0].merchantId}`);
            if (results?.length) return orderFrom(results[0]);
            openAssistant(q.trim() || undefined);
            setQ('');
          }}
        >
          <Search className="size-5 shrink-0 text-muted" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="ابحث عن محل أو مكان" placeholder="شو بدك تطلب اليوم؟ دوّر على متجر أو منتج…" maxLength={100} className="min-h-11 min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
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
          <div className="card absolute inset-x-0 top-full z-20 mt-1 max-h-96 overflow-y-auto p-1">
            {storeHits.map((st) => (
              <button key={st.id} onClick={() => navigate(`/store/${st.id}`)} className="flex w-full items-center gap-3 rounded-xl p-2 text-right hover:bg-gray-50">
                <ProductImage src={st.logoUrl} className="size-10" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{st.name}</span>
                  <span className="block truncate text-[12px] text-muted">متجر · {cats.label(st.category)}</span>
                </span>
                <span className="text-[12px] font-bold text-brand-dark">افتح</span>
              </button>
            ))}
            {productHits.map((p) => (
              <button key={p.id} onClick={() => navigate(`/store/${p.merchantId}`)} className="flex w-full items-center gap-3 rounded-xl p-2 text-right hover:bg-gray-50">
                <ProductImage src={p.imageUrl} className="size-10" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{p.name}</span>
                  <span className="block truncate text-[12px] text-muted">{p.storeName}</span>
                </span>
                <span className="text-[12px] font-bold text-brand-dark">{formatMoney(p.price, settings.currency.label)}</span>
              </button>
            ))}
            {results.length === 0 && storeHits.length + productHits.length > 0 ? null : results.length === 0 ? (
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


      {storeCats.length > 0 && (
        <section aria-label="أقسام المتاجر" className="no-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1">
          {storeCats.map((id) => (
            <button key={id} onClick={() => setFilter((f) => (f === id ? '' : id))} className={cn('flex w-[104px] shrink-0 flex-col items-center gap-2 rounded-2xl p-3 text-center shadow-[var(--shadow-soft)] transition active:scale-[0.98]', filter === id ? 'bg-brand text-white' : 'bg-white')}>
              <span className={cn('grid size-12 place-items-center rounded-full', filter === id ? 'bg-white/20 text-white' : 'bg-brand-50 text-brand')}>
                <CategoryIcon name={cats.icon(id)} className="size-6" />
              </span>
              <span className="line-clamp-1 text-[13px] font-bold">{cats.label(id)}</span>
            </button>
          ))}
          <button onClick={() => start()} className="flex w-[104px] shrink-0 flex-col items-center gap-2 rounded-2xl bg-white p-3 text-center shadow-[var(--shadow-soft)] transition active:scale-[0.98]">
            <span className="grid size-12 place-items-center rounded-full bg-ink text-white">
              <Bike className="size-6" />
            </span>
            <span className="line-clamp-1 text-[13px] font-bold">توصيل غرض</span>
          </button>
        </section>
      )}

      <BannerCarousel banners={banners} onPlace={orderFromId} />

      {storeList && storeList.length > 0 && (
        <section aria-labelledby="market">
          {storeCats.length > 1 && (
            <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
              {['', ...storeCats].map((id) => (
                <button key={id || 'all'} onClick={() => setFilter(id)} className={cn('min-h-10 shrink-0 rounded-full px-4 text-[14px] font-bold transition', filter === id ? 'bg-ink text-white' : 'bg-brand-50 text-brand-dark')}>
                  {id ? cats.label(id) : 'الكل'}
                </button>
              ))}
            </div>
          )}
          <h2 id="market" className="mb-3 text-[18px] font-extrabold">
            {filter ? cats.label(filter) : 'المتاجر'}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {shownStores.map((st) => (
              <StoreCard key={st.id} store={st} categoryLabel={cats.label(st.category)} icon={cats.icon(st.category)} />
            ))}
          </div>
        </section>
      )}

      {draft && (
        <Notice tone="warning" title={draft.pendingSubmit ? 'عندك طلب ما انبعت' : 'عندك طلب ما كمّلته'}>
          <button className="mt-1 font-bold text-brand-dark underline" onClick={() => navigate('/book')}>
            كمّل الطلب
          </button>
        </Notice>
      )}

      <section className="rounded-2xl bg-ink p-4 text-white">
        <p className="text-[16px] font-extrabold">بدك توصّل غرض من أي مكان؟</p>
        <p className="mb-3 text-[13px] text-white/70">طرد، أغراض من محل مو موجود هون، أوراق… منجيبلك ياه.</p>
        <Button size="lg" block onClick={() => start()} icon={<Bike className="size-6" />} className="text-[17px]">
          اطلب توصيل هلق
        </Button>
      </section>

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
              أماكن تانية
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
