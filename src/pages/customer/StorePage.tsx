import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowRight, MapPin, Search, ShoppingCart, X } from 'lucide-react';
import { useApp } from '@/app/AppContext';
import type { Product, Store } from '@/types/domain';
import { ConfirmDialog, EmptyState, Notice, Spinner } from '@/components/ui';
import { cn, formatMoney } from '@/utils/format';
import { usePlaceCategories } from '@/features/places/usePlaceCategories';
import { useCart } from '@/features/market/cart';
import { OpenBadge, ProductRow, StoreLogo } from '@/features/market/components';

export default function StorePage() {
  const { id = '' } = useParams();
  const { provider, settings } = useApp();
  const navigate = useNavigate();
  const cats = usePlaceCategories();
  const cart = useCart();
  const [data, setData] = useState<{ store: Store; products: Product[] } | null | undefined>(undefined);
  const [section, setSection] = useState('');
  const [q, setQ] = useState('');
  const [swap, setSwap] = useState<Product | null>(null);

  useEffect(() => {
    provider
      ?.getStore(id)
      .then(setData)
      .catch(() => setData(null));
  }, [provider, id]);

  const sections = useMemo(() => [...new Set((data?.products || []).filter((p) => p.available).map((p) => p.section).filter(Boolean))], [data]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data?.products || []).filter((p) => p.available && (!section || p.section === section) && (!s || p.name.toLowerCase().includes(s)));
  }, [data, section, q]);

  if (data === undefined) return <Spinner />;
  if (!data)
    return (
      <div className="px-4 pt-6">
        <EmptyState icon={<MapPin className="size-7" />} title="المتجر مو موجود" action={<Link to="/" className="font-bold text-brand-dark">رجوع للمتاجر</Link>} />
      </div>
    );

  const { store } = data;
  const currency = settings.currency.label;
  const inThisStore = cart.cart?.storeId === store.id;

  function add(p: Product) {
    if (!cart.add(store, p)) setSwap(p);
  }

  return (
    <div className="pb-24">
      <div className="relative aspect-[2.2/1] bg-gradient-to-l from-brand-100 to-brand-50">
        {store.coverUrl && <img src={store.coverUrl} alt="" className={cn('size-full object-cover', !store.isOpen && 'grayscale')} />}
        <button onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))} aria-label="رجوع" className="absolute right-3 top-3 grid size-10 place-items-center rounded-full bg-white/95 shadow">
          <ArrowRight className="size-5" />
        </button>
        <OpenBadge open={store.isOpen} className="absolute left-3 top-3" />
      </div>
      <div className="px-4">
        <div className="flex items-start gap-3">
          <div className="-mt-10">
            <StoreLogo store={store} size={84} icon={cats.icon(store.category)} />
          </div>
          <div className="min-w-0 pt-2">
            <h1 className="truncate text-[22px] font-extrabold leading-tight">{store.name}</h1>
            <p className="truncate text-[13px] text-muted">{[cats.label(store.category), store.neighborhood].filter(Boolean).join(' · ')}</p>
          </div>
        </div>
        {store.description && <p className="mt-3 whitespace-pre-line text-[14px] text-ink/80">{store.description}</p>}
        {!store.isOpen && (
          <Notice tone="warning" className="mt-3">
            المتجر مسكّر هلق. فيك تتفرج عالمنتجات، وتطلب لما يفتح.
          </Notice>
        )}

        <div className="card mt-4 flex items-center gap-2 px-3">
          <Search className="size-5 shrink-0 text-muted" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="دوّر بمنتجات المتجر…" aria-label="دوّر بمنتجات المتجر" className="min-h-12 min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
          {q && (
            <button aria-label="مسح" onClick={() => setQ('')} className="text-muted">
              <X className="size-4" />
            </button>
          )}
        </div>

        {sections.length > 1 && (
          <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
            {['', ...sections].map((s) => (
              <button key={s || 'all'} onClick={() => setSection(s)} className={cn('min-h-10 shrink-0 rounded-full px-4 text-[14px] font-bold transition', section === s ? 'bg-ink text-white' : 'bg-brand-50 text-brand-dark')}>
                {s || 'الكل'}
              </button>
            ))}
          </div>
        )}

        <div className="mt-3 space-y-2.5">
          {shown.map((p) => (
            <ProductRow key={p.id} product={p} currency={currency} qty={inThisStore ? cart.qtyOf(p.id) : 0} onAdd={() => add(p)} onQty={(n) => cart.setQty(p.id, n)} />
          ))}
          {shown.length === 0 && <p className="py-10 text-center text-[14px] text-muted">{data.products.length ? 'ما في منتجات بهالبحث.' : 'المتجر لسا ما ضاف منتجات.'}</p>}
        </div>
      </div>

      {inThisStore && cart.count > 0 && (
        <div className="bottom-nav-offset fixed inset-x-0 z-[800] px-4 pb-3">
          <Link to="/cart" className="mx-auto flex max-w-2xl items-center gap-3 rounded-2xl bg-brand px-4 py-3.5 text-white shadow-[var(--shadow-lift)]">
            <span className="relative">
              <ShoppingCart className="size-6" />
              <span className="absolute -right-2 -top-2 grid min-w-5 place-items-center rounded-full bg-white px-1 text-[11px] font-extrabold leading-5 text-brand-dark">{cart.count}</span>
            </span>
            <span className="flex-1 text-[16px] font-bold">عرض السلة</span>
            <span className="text-[15px] font-extrabold">{formatMoney(cart.total, currency)}</span>
          </Link>
        </div>
      )}

      <ConfirmDialog
        open={!!swap}
        title="السلة فيها منتجات من متجر تاني"
        message={`فيك تطلب من متجر واحد بكل طلب. بدك تفضّي السلة (${cart.cart?.storeName ?? ''}) وتبلّش من ${store.name}؟`}
        confirmLabel="فضّي السلة وأضف"
        tone="primary"
        onCancel={() => setSwap(null)}
        onConfirm={() => {
          if (swap) cart.add(store, swap, true);
          setSwap(null);
        }}
      />
    </div>
  );
}
