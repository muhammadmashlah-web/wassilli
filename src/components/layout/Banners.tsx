import { useEffect, useState } from 'react';
import { FlaskConical, RefreshCw, WifiOff } from 'lucide-react';
import { isDemoMode } from '@/config/env';
import { useOnline } from '@/hooks/useOnline';

export function DemoBanner() {
  if (!isDemoMode) return null;
  return (
    <div className="flex items-center justify-center gap-1.5 bg-ink px-3 py-1.5 text-center text-[12px] font-medium text-white">
      <FlaskConical className="size-3.5 shrink-0 text-brand" aria-hidden />
      نسخة تجريبية: الطلبات بتنحفظ على هالجهاز بس وما بتوصل لحدا.
    </div>
  );
}

export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div role="status" className="flex items-center justify-center gap-2 bg-amber-500 px-3 py-2 text-[13px] font-semibold text-white">
      <WifiOff className="size-4" aria-hidden /> ما في اتصال بالإنترنت. منحفظ شغلك عالجهاز لحتى يرجع النت.
    </div>
  );
}

/** Controlled service-worker update: never reloads without the user's tap. */
export function UpdatePrompt() {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [update, setUpdate] = useState<((reload?: boolean) => Promise<void>) | null>(null);
  useEffect(() => {
    if (import.meta.env.DEV || import.meta.env.VITE_ROUTER === 'memory' || !('serviceWorker' in navigator)) return;
    import('virtual:pwa-register').then(({ registerSW }) => {
      const fn = registerSW({
        onNeedRefresh() {
          setNeedRefresh(true);
        },
      });
      setUpdate(() => fn);
    });
  }, []);
  if (!needRefresh) return null;
  return (
    <div className="fixed inset-x-3 bottom-[calc(var(--nav-h)+var(--safe-bottom)+12px)] z-[1200] mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-ink p-3 text-white shadow-[var(--shadow-lift)]">
      <RefreshCw className="size-5 shrink-0 text-brand" aria-hidden />
      <p className="flex-1 text-sm">في نسخة جديدة من التطبيق.</p>
      <button className="rounded-xl bg-brand px-4 py-2 text-sm font-bold" onClick={() => update?.(true)}>
        تحديث
      </button>
      <button className="px-2 text-sm text-white/70" onClick={() => setNeedRefresh(false)}>
        لاحقاً
      </button>
    </div>
  );
}
