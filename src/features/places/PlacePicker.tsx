import { useEffect, useMemo, useState } from 'react';
import { MapPinned, Search } from 'lucide-react';
import { useProvider } from '@/app/AppContext';
import type { Place } from '@/types/domain';
import { EmptyState, Sheet, Spinner } from '@/components/ui';
import { CategoryIcon } from '@/components/icons';
import { cn } from '@/utils/format';
import { usePlaceCategories } from './usePlaceCategories';

/** Customer: pick a saved place (store, lab, hospital…) by category. */
export function PlacePicker({ title, onPick, onClose }: { title: string; onPick: (p: Place) => void; onClose: () => void }) {
  const provider = useProvider();
  const cats = usePlaceCategories();
  const [all, setAll] = useState<Place[] | null>(null);
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    provider
      .browsePlaces()
      .then(setAll)
      .catch(() => setAll([]));
  }, [provider]);
  const active = useMemo(() => new Set((cats.list || []).map((c) => c.id)), [cats.list]);
  const visible = useMemo(() => (all || []).filter((p) => !cats.list || active.has(p.category)), [all, active, cats.list]);
  const usedCats = useMemo(() => (cats.list || []).filter((c) => visible.some((p) => p.category === c.id)), [cats.list, visible]);
  const s = q.trim().toLowerCase();
  const shown = visible.filter((p) => (!cat || p.category === cat) && (!s || p.nameAr.toLowerCase().includes(s) || (p.nameEn || '').toLowerCase().includes(s) || (p.neighborhood || '').includes(s)));

  return (
    <Sheet open onClose={onClose} title={title}>
      {!all ? (
        <Spinner />
      ) : visible.length === 0 ? (
        <EmptyState icon={<MapPinned className="size-8" />} title="لسا ما في أماكن محفوظة" />
      ) : (
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute right-3 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden />
            <input className="input pr-10" placeholder="ابحث باسم المكان" value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث بالأماكن" />
          </div>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="التصنيفات">
            {[{ id: '', name: 'الكل', icon: 'map-pin' }, ...usedCats].map((c) => (
              <button
                type="button"
                role="tab"
                aria-selected={cat === c.id}
                key={c.id || 'all'}
                onClick={() => setCat(c.id)}
                className={cn('flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-semibold', cat === c.id ? 'border-brand bg-brand text-white' : 'border-line bg-white')}
              >
                <CategoryIcon name={c.icon} className="size-4" />
                {c.name}
              </button>
            ))}
          </div>
          {shown.length === 0 ? (
            <p className="p-4 text-center text-[13px] text-muted">ما في نتائج.</p>
          ) : (
            <div className="divide-y divide-line">
              {shown.map((p) => (
                <button type="button" key={p.id} onClick={() => onPick(p)} className="flex w-full items-center gap-3 py-2.5 text-right">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand">
                    <CategoryIcon name={cats.icon(p.category)} className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{p.nameAr}</span>
                    <span className="block truncate text-[12px] text-muted">{[cats.label(p.category), p.neighborhood, p.address].filter(Boolean).join(' · ')}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
