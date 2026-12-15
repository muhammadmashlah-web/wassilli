import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { BusinessSettings, CustomerAccount, ServiceCategory, ServiceStatus, StaffUser } from '@/types/domain';
import { DEFAULT_SETTINGS } from '@/config/defaults';
import { getProvider, type DataProvider } from '@/services/data';

interface AppState {
  provider: DataProvider | null;
  settings: BusinessSettings;
  categories: ServiceCategory[];
  status: ServiceStatus | null;
  user: StaffUser | null;
  ready: boolean;
  loadError: boolean;
  refreshSettings: () => Promise<void>;
  refreshStatus: () => Promise<void>;
  setUser: (u: StaffUser | null) => void;
  /** Signed-in customer (phone account), or null for guests. */
  customer: CustomerAccount | null;
  setCustomer: (c: CustomerAccount | null) => void;
}

const Ctx = createContext<AppState | null>(null);
const SETTINGS_CACHE = 'wassilli.settings.cache';

function applyBrand(s: BusinessSettings) {
  const root = document.documentElement;
  root.style.setProperty('--color-brand', s.colors.primary);
  root.style.setProperty('--color-brand-dark', s.colors.primaryDark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', s.colors.primary);
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [provider, setProvider] = useState<DataProvider | null>(null);
  const [settings, setSettings] = useState<BusinessSettings>(() => {
    // public settings are safe to cache for offline start
    try {
      const c = localStorage.getItem(SETTINGS_CACHE);
      return c ? { ...DEFAULT_SETTINGS, ...JSON.parse(c) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [status, setStatus] = useState<ServiceStatus | null>(null);
  const [user, setUser] = useState<StaffUser | null>(null);
  const [customer, setCustomer] = useState<CustomerAccount | null>(null);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const refreshSettings = useCallback(async () => {
    const p = await getProvider();
    const [s, c] = await Promise.all([p.getSettings(), p.listCategories()]);
    setSettings(s);
    setCategories(c);
    applyBrand(s);
    localStorage.setItem(SETTINGS_CACHE, JSON.stringify(s));
  }, []);

  const refreshStatus = useCallback(async () => {
    const p = await getProvider();
    try {
      setStatus(await p.getServiceStatus());
    } catch {
      setStatus(null);
    }
  }, []);

  useEffect(() => {
    applyBrand(settings);
    (async () => {
      const p = await getProvider();
      setProvider(p);
      try {
        await refreshSettings();
        await refreshStatus();
      } catch {
        setLoadError(true);
      }
      try {
        setUser(await p.currentUser());
      } catch {
        /* not signed in */
      }
      try {
        setCustomer(await p.currentCustomer());
      } catch {
        /* guest */
      }
      setReady(true);
    })();
    const t = setInterval(refreshStatus, 60_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <Ctx.Provider value={{ provider, settings, categories, status, user, ready, loadError, refreshSettings, refreshStatus, setUser, customer, setCustomer }}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside provider');
  return v;
}

/** Non-null provider for screens rendered after the app is ready. */
export function useProvider(): DataProvider {
  const { provider } = useApp();
  if (!provider) throw new Error('provider not ready');
  return provider;
}
