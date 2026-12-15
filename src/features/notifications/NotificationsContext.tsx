import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useApp } from '@/app/AppContext';
import type { AppNotification } from '@/types/domain';

const SEEN_KEY = 'wassilli.notifications.seenAt';
const SHOWN_KEY = 'wassilli.notifications.lastShown';

interface State {
  list: AppNotification[] | null;
  unread: number;
  seenAt: string;
  markAllSeen: () => void;
  reload: () => Promise<void>;
}
const Ctx = createContext<State | null>(null);

/** Shows a system notification (phone/desktop) while the app is open. */
function showSystem(n: AppNotification) {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const opts = { body: n.body, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', tag: n.id, data: { link: n.link || '/notifications' } };
    if (navigator.serviceWorker?.controller) navigator.serviceWorker.ready.then((r) => r.showNotification(n.title, opts)).catch(() => new Notification(n.title, opts));
    else new Notification(n.title, opts);
  } catch {
    /* not supported */
  }
}

export function canAskNotificationPermission() {
  return typeof Notification !== 'undefined' && Notification.permission === 'default';
}
export async function askNotificationPermission() {
  if (typeof Notification === 'undefined') return 'denied';
  return Notification.requestPermission();
}

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { provider, customer } = useApp();
  const [list, setList] = useState<AppNotification[] | null>(null);
  const [seenAt, setSeenAt] = useState(() => localStorage.getItem(SEEN_KEY) || '');
  const first = useRef(true);

  const reload = useCallback(async () => {
    if (!provider) return;
    try {
      const l = await provider.listNotifications();
      setList(l);
      const lastShown = localStorage.getItem(SHOWN_KEY) || '';
      const fresh = l.filter((n) => n.createdAt > lastShown);
      if (l[0]) localStorage.setItem(SHOWN_KEY, l[0].createdAt);
      // don't replay old ones on first launch, only those that arrive while open
      if (!first.current || lastShown) fresh.slice(0, 3).forEach(showSystem);
      first.current = false;
    } catch {
      setList((x) => x ?? []);
    }
  }, [provider]);

  useEffect(() => {
    reload();
    const t = setInterval(reload, 60_000);
    const onFocus = () => reload();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(t);
      window.removeEventListener('focus', onFocus);
    };
  }, [reload, customer?.id]);

  const markAllSeen = useCallback(() => {
    const at = list?.[0]?.createdAt || new Date().toISOString();
    localStorage.setItem(SEEN_KEY, at);
    setSeenAt(at);
  }, [list]);

  const unread = (list || []).filter((n) => n.createdAt > seenAt).length;
  return <Ctx.Provider value={{ list, unread, seenAt, markAllSeen, reload }}>{children}</Ctx.Provider>;
}

export function useNotifications(): State {
  const v = useContext(Ctx);
  if (!v) throw new Error('useNotifications outside provider');
  return v;
}
