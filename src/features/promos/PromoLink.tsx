import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { Promotion } from '@/types/domain';

/** Wraps a banner/offer with its link: internal path, external URL, or nothing. */
export function PromoLink({ promo, className, children, onPlace }: { promo: Promotion; className?: string; children: ReactNode; onPlace?: (placeId: string) => void }) {
  const url = (promo.linkUrl || '').trim();
  if (promo.placeId && onPlace)
    return (
      <button type="button" className={className} onClick={() => onPlace(promo.placeId!)}>
        {children}
      </button>
    );
  if (url.startsWith('/'))
    return (
      <Link to={url} className={className}>
        {children}
      </Link>
    );
  if (/^https?:\/\//i.test(url))
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className={className}>
        {children}
      </a>
    );
  return <div className={className}>{children}</div>;
}
