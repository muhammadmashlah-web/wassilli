import { NavLink, Navigate, Outlet, useLocation, Link } from 'react-router';
import { LayoutDashboard, ListChecks, CalendarDays, Wallet, MoreHorizontal, LogOut, Settings, Tags, Store, MapPinned, Bike, ScrollText, Globe, Images, BellRing } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp } from '@/app/AppContext';
import { DemoBanner, OfflineBanner } from '@/components/layout/Banners';
import { Logo } from '@/components/layout/Logo';
import { Sheet, Spinner } from '@/components/ui';
import { cn } from '@/utils/format';
import type { Driver, DriverAvailability } from '@/types/domain';
import { useToast } from '@/components/ui/Toast';

const NAV = [
  { to: '/dashboard', label: 'الرئيسية', icon: LayoutDashboard, end: true },
  { to: '/dashboard/orders', label: 'الطلبات', icon: ListChecks },
  { to: '/dashboard/schedule', label: 'الجدول', icon: CalendarDays },
  { to: '/dashboard/finance', label: 'المالية', icon: Wallet },
];

const MORE = [
  { to: '/dashboard/settings', label: 'إعدادات الشغل', icon: Settings },
  { to: '/dashboard/categories', label: 'أنواع الخدمات', icon: Tags },
  { to: '/dashboard/merchants', label: 'المتاجر والمنتجات', icon: Store },
  { to: '/dashboard/promotions', label: 'البانرات والعروض', icon: Images },
  { to: '/dashboard/notifications', label: 'إرسال إشعارات', icon: BellRing },
  { to: '/dashboard/places', label: 'دليل الأماكن', icon: MapPinned },
  { to: '/dashboard/drivers', label: 'المندوبين', icon: Bike },
  { to: '/dashboard/audit', label: 'سجل العمليات', icon: ScrollText },
  { to: '/', label: 'واجهة الزبون', icon: Globe },
];

export const AVAILABILITY_LABELS: Record<DriverAvailability, string> = {
  available: 'متاح لاستقبال الطلبات',
  busy: 'مشغول حالياً',
  offline: 'غير متاح',
};

function AvailabilitySwitch() {
  const { provider, refreshStatus } = useApp();
  const toast = useToast();
  const [driver, setDriver] = useState<Driver | null>(null);
  useEffect(() => {
    provider?.listDrivers().then((d) => setDriver(d.find((x) => x.active) ?? null)).catch(() => {});
  }, [provider]);
  if (!driver) return null;
  const set = async (a: DriverAvailability) => {
    const prev = driver;
    setDriver({ ...driver, availability: a });
    try {
      await provider!.setDriverAvailability(driver.id, a);
      await refreshStatus();
      toast('انحفظت الحالة');
    } catch {
      setDriver(prev);
      toast('ما انحفظت الحالة', 'error');
    }
  };
  const colors: Record<DriverAvailability, string> = { available: 'bg-success', busy: 'bg-warning', offline: 'bg-gray-400' };
  return (
    <label className="relative flex items-center gap-2 rounded-full border border-line bg-white py-1 pl-2 pr-3 text-[13px] font-semibold">
      <span className={cn('size-2.5 rounded-full', colors[driver.availability])} aria-hidden />
      <span className="sr-only">حالة المندوب</span>
      <select value={driver.availability} onChange={(e) => set(e.target.value as DriverAvailability)} className="appearance-none bg-transparent pl-1 outline-none">
        {(Object.keys(AVAILABILITY_LABELS) as DriverAvailability[]).map((k) => (
          <option key={k} value={k}>
            {AVAILABILITY_LABELS[k]}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function DashboardLayout() {
  const { user, ready, provider, setUser } = useApp();
  const loc = useLocation();
  const [more, setMore] = useState(false);
  if (!ready) return <Spinner />;
  if (!user) return <Navigate to="/dashboard/login" replace state={{ from: loc.pathname }} />;
  const signOut = async () => {
    await provider?.signOut();
    setUser(null);
  };
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-[900] border-b border-line bg-white pt-safe">
        <DemoBanner />
        <OfflineBanner />
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-2.5">
          <Link to="/dashboard" className="flex flex-1 items-center gap-2">
            <Logo size={34} />
            <h1 className="text-[17px] font-extrabold">إدارة التوصيل</h1>
          </Link>
          <AvailabilitySwitch />
        </div>
      </header>
      <main className="pb-nav mx-auto max-w-3xl px-4 pt-4">
        <Outlet />
      </main>
      <nav aria-label="تنقل اللوحة" className="fixed inset-x-0 bottom-0 z-[900] border-t border-line bg-white pb-safe">
        <ul className="mx-auto grid h-[var(--nav-h)] max-w-3xl grid-cols-5">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <li key={to}>
              <NavLink to={to} end={end} className={({ isActive }) => cn('relative flex h-full flex-col items-center justify-center gap-1 text-[11px] font-semibold', isActive ? 'text-brand' : 'text-muted')}>
                {({ isActive }) => (
                  <>
                    {isActive && <span className="absolute top-0 h-[3px] w-9 rounded-b-full bg-brand" />}
                    <Icon className="size-6" strokeWidth={isActive ? 2.3 : 1.8} />
                    {label}
                  </>
                )}
              </NavLink>
            </li>
          ))}
          <li>
            <button onClick={() => setMore(true)} className={cn('flex h-full w-full flex-col items-center justify-center gap-1 text-[11px] font-semibold', MORE.some((m) => loc.pathname.startsWith(m.to) && m.to !== '/') ? 'text-brand' : 'text-muted')}>
              <MoreHorizontal className="size-6" /> المزيد
            </button>
          </li>
        </ul>
      </nav>
      <Sheet open={more} onClose={() => setMore(false)} title="المزيد">
        <ul className="divide-y divide-line" onClick={() => setMore(false)}>
          {MORE.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <Link to={to} className="flex items-center gap-3 py-3.5 text-[15px] font-medium">
                <Icon className="size-5 text-muted" /> {label}
              </Link>
            </li>
          ))}
          <li>
            <button onClick={signOut} className="flex w-full items-center gap-3 py-3.5 text-[15px] font-medium text-danger">
              <LogOut className="size-5" /> تسجيل خروج
            </button>
          </li>
        </ul>
        <p className="pt-3 text-[12px] text-muted">مسجّل باسم: {user.email}</p>
      </Sheet>
    </div>
  );
}
