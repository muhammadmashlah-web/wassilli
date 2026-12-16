import { createContext, useContext, useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router';
import { ClipboardList, ExternalLink, LogOut, Package, Store } from 'lucide-react';
import { useApp } from '@/app/AppContext';
import type { Merchant } from '@/types/domain';
import { DemoBanner, OfflineBanner } from '@/components/layout/Banners';
import { Notice, Spinner } from '@/components/ui';
import { cn } from '@/utils/format';
import { StoreLogo } from '@/features/market/components';

interface MerchantCtx {
  merchant: Merchant;
  setMerchant: (m: Merchant) => void;
}
const Ctx = createContext<MerchantCtx | null>(null);
export function useMerchant() {
  const c = useContext(Ctx);
  if (!c) throw new Error('MerchantLayout missing');
  return c;
}

const NAV = [
  { to: '/merchant', label: 'الطلبات', icon: ClipboardList, end: true },
  { to: '/merchant/products', label: 'المنتجات', icon: Package },
  { to: '/merchant/store', label: 'متجري', icon: Store },
];

export default function MerchantLayout() {
  const { provider } = useApp();
  const loc = useLocation();
  const [merchant, setMerchant] = useState<Merchant | null | undefined>(undefined);
  useEffect(() => {
    provider
      ?.currentMerchant()
      .then(setMerchant)
      .catch(() => setMerchant(null));
  }, [provider]);

  if (merchant === undefined) return <Spinner />;
  if (!merchant) return <Navigate to="/merchant/login" replace state={{ from: loc.pathname }} />;

  const signOut = async () => {
    await provider?.merchantSignOut();
    setMerchant(null);
  };

  return (
    <Ctx.Provider value={{ merchant, setMerchant }}>
      <div className="min-h-dvh">
        <header className="sticky top-0 z-[900] border-b border-line bg-white pt-safe">
          <DemoBanner />
          <OfflineBanner />
          <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-2.5">
            <StoreLogo store={merchant} size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[16px] font-extrabold">{merchant.name}</p>
              <p className="text-[12px] text-muted">لوحة التاجر</p>
            </div>
            <button onClick={signOut} aria-label="تسجيل خروج" className="grid size-10 place-items-center rounded-full bg-gray-100 text-danger">
              <LogOut className="size-5" />
            </button>
          </div>
        </header>
        <main className="pb-nav mx-auto max-w-2xl space-y-3 px-4 pt-4">
          {merchant.listed === false && (
            <Notice tone="warning" title="متجرك عم يستنى موافقة الإدارة">
              جهّز متجرك ومنتجاتك هلق. بس توافق الإدارة بيصير يطلع للزبائن.
            </Notice>
          )}
          {merchant.listed !== false && (
            <Link to={`/store/${merchant.id}`} className="flex items-center gap-1 text-[13px] font-bold text-brand-dark">
              <ExternalLink className="size-4" /> شوف متجرك متل ما بيشوفه الزبون
            </Link>
          )}
          <Outlet />
        </main>
        <nav aria-label="تنقل التاجر" className="fixed inset-x-0 bottom-0 z-[900] border-t border-line bg-white pb-safe">
          <ul className="mx-auto grid h-[var(--nav-h)] max-w-2xl grid-cols-3">
            {NAV.map(({ to, label, icon: Icon, end }) => (
              <li key={to}>
                <NavLink to={to} end={end} className={({ isActive }) => cn('relative flex h-full flex-col items-center justify-center gap-1 text-[12px] font-semibold', isActive ? 'text-brand' : 'text-muted')}>
                  {({ isActive }) => (
                    <>
                      {isActive && <span className="absolute top-0 h-[3px] w-10 rounded-b-full bg-brand" />}
                      <Icon className="size-6" strokeWidth={isActive ? 2.3 : 1.8} />
                      {label}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </Ctx.Provider>
  );
}
