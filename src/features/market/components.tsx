import { Link } from 'react-router';
import { Minus, Plus, Store as StoreIcon, ImageOff } from 'lucide-react';
import type { Product, Store } from '@/types/domain';
import { cn, formatMoney } from '@/utils/format';
import { CategoryIcon } from '@/components/icons';

export function OpenBadge({ open, className }: { open: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[12px] font-bold shadow-sm', open ? 'text-success' : 'text-danger', className)}>
      <span className={cn('size-2 rounded-full', open ? 'bg-success' : 'bg-danger')} aria-hidden />
      {open ? 'مفتوح' : 'مغلق'}
    </span>
  );
}

export function StoreLogo({ store, size = 56, icon }: { store: { logoUrl?: string; name: string }; size?: number; icon?: string }) {
  return (
    <span className="grid shrink-0 place-items-center overflow-hidden rounded-2xl border-2 border-white bg-brand-50 text-brand shadow-sm" style={{ width: size, height: size }}>
      {store.logoUrl ? <img src={store.logoUrl} alt="" className="size-full object-cover" loading="lazy" /> : icon ? <CategoryIcon name={icon} className="size-1/2" /> : <StoreIcon className="size-1/2" />}
    </span>
  );
}

/** Big store card for the home list (cover, logo, name, open/closed). */
export function StoreCard({ store, categoryLabel, icon }: { store: Store; categoryLabel: string; icon: string }) {
  return (
    <Link to={`/store/${store.id}`} className={cn('card block overflow-hidden transition active:scale-[0.99]', !store.isOpen && 'opacity-80')}>
      <div className="relative aspect-[2.4/1] bg-gradient-to-l from-brand-100 to-brand-50">
        {store.coverUrl ? (
          <img src={store.coverUrl} alt="" className={cn('size-full object-cover', !store.isOpen && 'grayscale')} loading="lazy" />
        ) : (
          <div className="grid size-full place-items-center text-brand/40">
            <CategoryIcon name={icon} className="size-14" />
          </div>
        )}
        <OpenBadge open={store.isOpen} className="absolute right-3 top-3" />
      </div>
      <div className="flex items-center gap-3 p-3">
        <div className="-mt-9">
          <StoreLogo store={store} size={60} icon={icon} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[16px] font-extrabold">{store.name}</p>
          <p className="truncate text-[12px] text-muted">{[categoryLabel, store.neighborhood, store.productCount ? `${store.productCount} منتج` : ''].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
    </Link>
  );
}

export function QtyStepper({ qty, onChange, size = 'md' }: { qty: number; onChange: (q: number) => void; size?: 'sm' | 'md' }) {
  const s = size === 'sm' ? 'size-8' : 'size-9';
  return (
    <div className="inline-flex items-center gap-1 rounded-full bg-brand-50 p-0.5">
      <button aria-label="زيد واحد" onClick={() => onChange(qty + 1)} disabled={qty >= 99} className={cn('grid place-items-center rounded-full bg-brand text-white disabled:opacity-50', s)}>
        <Plus className="size-4" />
      </button>
      <span className="min-w-6 text-center text-[15px] font-extrabold" aria-live="polite">
        {qty}
      </span>
      <button aria-label="نقّص واحد" onClick={() => onChange(qty - 1)} className={cn('grid place-items-center rounded-full bg-white text-brand-dark', s)}>
        <Minus className="size-4" />
      </button>
    </div>
  );
}

export function ProductImage({ src, className }: { src: string; className?: string }) {
  return (
    <span className={cn('grid shrink-0 place-items-center overflow-hidden rounded-xl bg-gray-100 text-muted/60', className)}>
      {src ? <img src={src} alt="" className="size-full object-cover" loading="lazy" /> : <ImageOff className="size-6" />}
    </span>
  );
}

export function ProductRow({ product, currency, qty, onAdd, onQty, disabled }: { product: Product; currency: string; qty: number; onAdd: () => void; onQty: (q: number) => void; disabled?: boolean }) {
  return (
    <div className="card flex gap-3 p-3">
      <ProductImage src={product.imageUrl} className="size-24" />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="line-clamp-2 text-[15px] font-bold leading-snug">{product.name}</p>
        {product.description && <p className="mt-0.5 line-clamp-2 text-[12px] text-muted">{product.description}</p>}
        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          <span className="text-[15px] font-extrabold text-brand-dark">{formatMoney(product.price, currency)}</span>
          {qty > 0 ? (
            <QtyStepper qty={qty} onChange={onQty} size="sm" />
          ) : (
            <button onClick={onAdd} disabled={disabled} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-brand px-3.5 text-[13px] font-bold text-white disabled:opacity-50">
              <Plus className="size-4" /> أضف
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
