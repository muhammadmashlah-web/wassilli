import { useCallback, useEffect, useState } from 'react';
import { useProvider } from '@/app/AppContext';
import type { Order } from '@/types/domain';

export function useOrders(pollMs = 30_000) {
  const provider = useProvider();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string>();
  const load = useCallback(async () => {
    try {
      setOrders(await provider.listOrders());
      setError(undefined);
    } catch (e) {
      setError((e as Error).message === 'network' ? 'ما في اتصال' : 'ما قدرنا نحمّل الطلبات');
    }
  }, [provider]);
  useEffect(() => {
    load();
    if (!pollMs) return;
    const t = setInterval(load, pollMs);
    return () => clearInterval(t);
  }, [load, pollMs]);
  const replace = useCallback((o: Order) => setOrders((list) => (list ? list.map((x) => (x.id === o.id ? o : x)) : list)), []);
  return { orders, error, reload: load, replace };
}
