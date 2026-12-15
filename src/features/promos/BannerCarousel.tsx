import { useEffect, useRef, useState } from 'react';
import type { Promotion } from '@/types/domain';
import { cn } from '@/utils/format';
import { PromoLink } from './PromoLink';

/** Admin-managed home banners: swipeable, auto-advancing, RTL aware. */
export function BannerCarousel({ banners, onPlace }: { banners: Promotion[]; onPlace?: (placeId: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onScroll = () => setIndex(Math.round(Math.abs(el.scrollLeft) / Math.max(1, el.clientWidth)));
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (banners.length < 2) return;
    const t = setInterval(() => {
      const el = ref.current;
      if (!el || document.hidden) return;
      const next = (index + 1) % banners.length;
      // RTL: scrollLeft goes negative
      const dir = getComputedStyle(el).direction === 'rtl' ? -1 : 1;
      el.scrollTo({ left: dir * next * el.clientWidth, behavior: 'smooth' });
    }, 5000);
    return () => clearInterval(t);
  }, [index, banners.length]);

  if (!banners.length) return null;
  return (
    <section aria-label="إعلانات" className="relative">
      <div ref={ref} className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto rounded-2xl">
        {banners.map((b, i) => (
          <PromoLink key={b.id} promo={b} onPlace={onPlace} className="relative block aspect-[2/1] w-full shrink-0 snap-center overflow-hidden bg-gray-100 text-right">
            <img src={b.imageUrl} alt={b.title || 'إعلان'} loading={i === 0 ? 'eager' : 'lazy'} className="size-full object-cover" />
            {(b.title || b.subtitle) && (
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 pt-8 text-white">
                {b.title && <p className="text-[16px] font-extrabold leading-tight">{b.title}</p>}
                {b.subtitle && <p className="text-[12px] text-white/85">{b.subtitle}</p>}
              </div>
            )}
          </PromoLink>
        ))}
      </div>
      {banners.length > 1 && (
        <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1.5" aria-hidden>
          {banners.map((b, i) => (
            <span key={b.id} className={cn('h-1.5 rounded-full bg-white/70 transition-all', i === index ? 'w-5 bg-white' : 'w-1.5')} />
          ))}
        </div>
      )}
    </section>
  );
}
