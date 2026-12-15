import { Tag } from 'lucide-react';
import type { Promotion } from '@/types/domain';
import { cn } from '@/utils/format';
import { PromoLink } from './PromoLink';

export function OfferCard({ offer, onPlace, compact }: { offer: Promotion; onPlace?: (placeId: string) => void; compact?: boolean }) {
  const ends = offer.endsAt ? new Date(offer.endsAt) : null;
  return (
    <PromoLink promo={offer} onPlace={onPlace} className={cn('card block overflow-hidden text-right transition active:scale-[0.99]', compact ? 'w-[220px] shrink-0' : 'w-full')}>
      <div className="relative aspect-[2/1] bg-brand-50">
        {offer.imageUrl ? <img src={offer.imageUrl} alt="" loading="lazy" className="size-full object-cover" /> : <Tag className="absolute inset-0 m-auto size-10 text-brand" aria-hidden />}
        {offer.priceText && <span className="absolute right-2 top-2 rounded-full bg-danger px-2.5 py-1 text-[12px] font-extrabold text-white">{offer.priceText}</span>}
      </div>
      <div className="p-3">
        <p className="line-clamp-1 text-[14px] font-bold">{offer.title}</p>
        {offer.subtitle && <p className={cn('text-[12px] text-muted', compact ? 'line-clamp-1' : 'line-clamp-3')}>{offer.subtitle}</p>}
        {ends && <p className="mt-1 text-[11px] font-semibold text-brand-dark">لحتى {ends.toLocaleDateString('ar-SY', { day: 'numeric', month: 'long' })}</p>}
      </div>
    </PromoLink>
  );
}
