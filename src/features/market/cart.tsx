import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Cart, Product, Store } from '@/types/domain';

const KEY = 'wassilli.cart.v1';

interface CartState {
  cart: Cart | null;
  count: number;
  total: number;
  qtyOf: (productId: string) => number;
  /** Returns false when the cart holds another store's items (caller asks first). */
  add: (store: Pick<Store, 'id' | 'name'>, p: Product, force?: boolean) => boolean;
  setQty: (productId: string, qty: number) => void;
  clear: () => void;
}

const Ctx = createContext<CartState | null>(null);

function read(): Cart | null {
  try {
    const raw = localStorage.getItem(KEY);
    const c = raw ? (JSON.parse(raw) as Cart) : null;
    return c && Array.isArray(c.items) && c.items.length ? c : null;
  } catch {
    return null;
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<Cart | null>(read);

  useEffect(() => {
    if (cart?.items.length) localStorage.setItem(KEY, JSON.stringify(cart));
    else localStorage.removeItem(KEY);
  }, [cart]);

  // keep tabs in sync
  useEffect(() => {
    const onStorage = (e: StorageEvent) => e.key === KEY && setCart(read());
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const add = useCallback(
    (store: Pick<Store, 'id' | 'name'>, p: Product, force = false) => {
      if (cart && cart.storeId !== store.id && cart.items.length && !force) return false;
      setCart((c) => {
        const base: Cart = c && c.storeId === store.id ? c : { storeId: store.id, storeName: store.name, items: [] };
        const found = base.items.find((i) => i.productId === p.id);
        const items = found
          ? base.items.map((i) => (i.productId === p.id ? { ...i, qty: Math.min(99, i.qty + 1) } : i))
          : [...base.items, { productId: p.id, name: p.name, price: p.price, imageUrl: p.imageUrl, qty: 1 }];
        return { ...base, storeName: store.name, items };
      });
      return true;
    },
    [cart],
  );

  const setQty = useCallback((productId: string, qty: number) => {
    setCart((c) => {
      if (!c) return c;
      const items = qty <= 0 ? c.items.filter((i) => i.productId !== productId) : c.items.map((i) => (i.productId === productId ? { ...i, qty: Math.min(99, qty) } : i));
      return items.length ? { ...c, items } : null;
    });
  }, []);

  const value = useMemo<CartState>(() => {
    const items = cart?.items || [];
    return {
      cart,
      count: items.reduce((n, i) => n + i.qty, 0),
      total: items.reduce((t, i) => t + i.price * i.qty, 0),
      qtyOf: (id) => items.find((i) => i.productId === id)?.qty ?? 0,
      add,
      setQty,
      clear: () => setCart(null),
    };
  }, [cart, add, setQty]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const c = useContext(Ctx);
  if (!c) throw new Error('CartProvider missing');
  return c;
}
