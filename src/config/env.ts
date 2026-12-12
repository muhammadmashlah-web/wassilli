// Centralised, typed access to build-time environment variables.
const e = import.meta.env;

export const env = {
  supabaseUrl: (e.VITE_SUPABASE_URL as string | undefined)?.trim() || '',
  supabaseAnonKey: (e.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '',
  appEnv: ((e.VITE_APP_ENV as string | undefined) || (e.PROD ? 'production' : 'development')) as
    | 'development'
    | 'production',
  publicBaseUrl: (e.VITE_PUBLIC_BASE_URL as string | undefined)?.trim() || '',
  tileUrl:
    (e.VITE_MAP_TILE_URL as string | undefined)?.trim() || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  tileAttribution:
    (e.VITE_MAP_ATTRIBUTION as string | undefined)?.trim() ||
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  geocoder: ((e.VITE_GEOCODER as string | undefined) || 'nominatim') as 'nominatim' | 'none',
  nominatimUrl: (e.VITE_NOMINATIM_URL as string | undefined)?.trim() || 'https://nominatim.openstreetmap.org',
};

/** Demo mode = no backend credentials configured. Data lives in this browser only. */
export const isDemoMode = !env.supabaseUrl || !env.supabaseAnonKey;

export function publicBaseUrl(): string {
  if (env.publicBaseUrl) return env.publicBaseUrl.replace(/\/$/, '');
  if (typeof window !== 'undefined') return window.location.origin + (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
  return '';
}
