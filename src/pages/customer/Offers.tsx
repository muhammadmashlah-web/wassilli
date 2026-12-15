import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Tag } from 'lucide-react';
import { useProvider } from '@/app/AppContext';
import type { Place, Promotion } from '@/types/domain';
import { EmptyState, Spinner } from '@/components/ui';
import { OfferCard } from '@/features/promos/OfferCard';
import { draftWithPickupPlace } from '@/features/booking/startFrom';

export default function Offers() {
  const provider = useProvider();
  const navigate = useNavigate();
  const [offers, setOffers] = useState<Promotion[] | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  useEffect(() => {
    provider
      .listPromotions('offer')
      .then(setOffers)
      .catch(() => setOffers([]));
    provider.browsePlaces().then(setPlaces).catch(() => {});
  }, [provider]);

  function onPlace(id: string) {
    const p = places.find((x) => x.id === id);
    if (p) draftWithPickupPlace(p);
    navigate('/book');
  }

  return (
    <div className="space-y-4 px-4 pt-4">
      <h1 className="text-[22px] font-extrabold">العروض 🔥</h1>
      {!offers ? (
        <Spinner />
      ) : offers.length === 0 ? (
        <EmptyState icon={<Tag className="size-8" />} title="ما في عروض هلق">
          تابعنا، العروض الجديدة بتنزل هون وبتوصلك إشعار فيها.
        </EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2">
          {offers.map((o) => (
            <OfferCard key={o.id} offer={o} onPlace={onPlace} />
          ))}
        </div>
      )}
    </div>
  );
}
