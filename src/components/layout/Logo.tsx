import { useApp } from '@/app/AppContext';

export function Logo({ size = 40 }: { size?: number }) {
  const { settings } = useApp();
  if (settings.logoUrl) return <img src={settings.logoUrl} alt={settings.brandName} width={size} height={size} className="rounded-xl object-cover" style={{ width: size, height: size }} />;
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden className="shrink-0">
      <rect width="512" height="512" rx="120" fill="var(--color-brand)" />
      <path d="M286 104c-63 0-114 51-114 114 0 82 96 172 104 179a15 15 0 0 0 20 0c8-7 104-97 104-179 0-63-51-114-114-114z" fill="#fff" />
      <circle cx="286" cy="218" r="44" fill="var(--color-brand)" />
      <rect x="84" y="196" width="78" height="22" rx="11" fill="#fff" opacity=".95" />
      <rect x="104" y="244" width="62" height="22" rx="11" fill="#fff" opacity=".75" />
      <rect x="128" y="292" width="46" height="22" rx="11" fill="#fff" opacity=".55" />
    </svg>
  );
}
