import { useCallback, useEffect, useMemo, useState } from 'react';
import { useProvider } from '@/app/AppContext';
import { DEFAULT_PLACE_CATEGORIES } from '@/config/defaults';
import type { PlaceCategoryDef } from '@/types/domain';

/** Place categories from the backend, with the built-in list as a fallback. */
export function usePlaceCategories(includeInactive = false) {
  const provider = useProvider();
  const [list, setList] = useState<PlaceCategoryDef[] | null>(null);
  const reload = useCallback(
    () =>
      provider
        .listPlaceCategories(includeInactive)
        .then(setList)
        .catch(() => setList(DEFAULT_PLACE_CATEGORIES)),
    [provider, includeInactive],
  );
  useEffect(() => {
    reload();
  }, [reload]);
  const byId = useMemo(() => new Map((list || DEFAULT_PLACE_CATEGORIES).map((c) => [c.id, c])), [list]);
  const label = useCallback((id: string) => byId.get(id)?.name || DEFAULT_PLACE_CATEGORIES.find((c) => c.id === id)?.name || 'غير ذلك', [byId]);
  const icon = useCallback((id: string) => byId.get(id)?.icon || 'map-pin', [byId]);
  return { list, reload, label, icon };
}
