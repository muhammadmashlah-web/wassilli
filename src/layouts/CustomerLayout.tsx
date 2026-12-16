import { NavLink, Outlet, Link } from "react-router";
import {
  Home,
  Tag,
  ClipboardList,
  UserRound,
  MapPin,
  Menu,
  Bell,
  ShoppingCart,
} from "lucide-react";
import { CartProvider, useCart } from "@/features/market/cart";
import {
  NotificationsProvider,
  useNotifications,
} from "@/features/notifications/NotificationsContext";
import { useState } from "react";
import { useApp } from "@/app/AppContext";
import { Logo } from "@/components/layout/Logo";
import { AvailabilityBadge } from "@/components/layout/AvailabilityBadge";
import { DemoBanner, OfflineBanner } from "@/components/layout/Banners";
import { Sheet } from "@/components/ui";
import { cn } from "@/utils/format";
import { AssistantChat } from "@/features/assistant/AssistantChat";

const NAV = [
  { to: "/", label: "الرئيسية", icon: Home, end: true },
  { to: "/offers", label: "العروض", icon: Tag },
  { to: "/cart", label: "السلة", icon: ShoppingCart },
  { to: "/my-orders", label: "طلباتي", icon: ClipboardList },
  { to: "/account", label: "حسابي", icon: UserRound },
];

export function CustomerHeader() {
  const { settings } = useApp();
  const [menu, setMenu] = useState(false);
  const { unread } = useNotifications();
  return (
    <header className="sticky top-0 z-[900] border-b border-line/60 bg-white/95 backdrop-blur pt-safe">
      <DemoBanner />
      <OfflineBanner />
      <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-2.5">
        <Link
          to="/"
          className="flex min-w-0 flex-1 items-center gap-2.5"
          aria-label={`${settings.brandName} — الرئيسية`}
        >
          <Logo size={40} />
          <div className="min-w-0">
            <p className="truncate text-[17px] font-extrabold leading-tight">
              {settings.brandName}
            </p>
            <p className="flex items-center gap-1 truncate text-[12px] text-muted">
              <MapPin className="size-3" aria-hidden /> {settings.cityName}
            </p>
          </div>
        </Link>
        <AvailabilityBadge className="hidden min-[360px]:inline-flex" />
        <Link
          to="/notifications"
          aria-label={unread ? `الإشعارات، ${unread} جديد` : "الإشعارات"}
          className="relative grid size-10 place-items-center rounded-full bg-gray-100 text-ink"
        >
          <Bell className="size-5" />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-danger px-1 text-[11px] font-bold leading-5 text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Link>
        <button
          aria-label="القائمة"
          onClick={() => setMenu(true)}
          className="grid size-10 place-items-center rounded-full bg-gray-100 text-ink"
        >
          <Menu className="size-5" />
        </button>
      </div>
      <div className="px-4 pb-2 min-[360px]:hidden">
        <AvailabilityBadge />
      </div>
      <Sheet open={menu} onClose={() => setMenu(false)} title="القائمة">
        <nav
          className="flex flex-col divide-y divide-line"
          onClick={() => setMenu(false)}
        >
          {[
            ["/book", "اطلب توصيل"],
            ["/account", "حسابي وعناويني"],
            ["/offers", "العروض"],
            ["/notifications", "الإشعارات"],
            ["/my-orders", "طلباتي"],
            ["/contact", "تواصل معنا"],
            ["/privacy", "سياسة الخصوصية"],
            ["/terms", "شروط الخدمة"],
            ["/merchant", "دخول التجار / سجّل متجرك"],
            ["/dashboard", "دخول الإدارة"],
          ].map(([to, label]) => (
            <Link key={to} to={to} className="py-3.5 text-[15px] font-medium">
              {label}
            </Link>
          ))}
        </nav>
      </Sheet>
    </header>
  );
}

export function BottomNav() {
  const { count } = useCart();
  return (
    <nav
      aria-label="التنقل الرئيسي"
      className="fixed inset-x-0 bottom-0 z-[900] border-t border-line bg-white/97 backdrop-blur pb-safe"
    >
      <ul className="mx-auto grid h-[var(--nav-h)] max-w-2xl grid-cols-5">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  "relative flex h-full flex-col items-center justify-center gap-1 text-[12px] font-semibold transition",
                  isActive ? "text-brand" : "text-muted",
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span
                      className="absolute top-0 h-[3px] w-10 rounded-b-full bg-brand"
                      aria-hidden
                    />
                  )}
                  <span className="relative">
                    <Icon
                      className="size-6"
                      strokeWidth={isActive ? 2.3 : 1.8}
                      aria-hidden
                    />
                    {to === "/cart" && count > 0 && (
                      <span className="absolute -right-2 -top-1.5 grid min-w-[18px] place-items-center rounded-full bg-brand px-1 text-[10px] font-extrabold leading-[18px] text-white">
                        {count > 99 ? "99+" : count}
                      </span>
                    )}
                  </span>
                  {label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default function CustomerLayout() {
  return (
    <NotificationsProvider>
      <CartProvider>
        <div className="min-h-dvh">
          <CustomerHeader />
          <main className="pb-nav mx-auto max-w-2xl">
            <Outlet />
          </main>
          <BottomNav />
          <AssistantChat />
        </div>
      </CartProvider>
    </NotificationsProvider>
  );
}
