import { useEffect, useState } from 'react';
import { isNative } from '@/native/platform';

/** Connection state (browser events + Capacitor Network plugin on Android). */
export function useOnline(): boolean {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    let remove: (() => void) | undefined;
    if (isNative()) {
      import('@capacitor/network').then(async ({ Network }) => {
        const s = await Network.getStatus();
        setOnline(s.connected);
        const h = await Network.addListener('networkStatusChange', (st) => setOnline(st.connected));
        remove = () => h.remove();
      });
    }
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
      remove?.();
    };
  }, []);
  return online;
}
