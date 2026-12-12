export function formatMoney(amount: number | null | undefined, currencyLabel: string): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  return `${new Intl.NumberFormat('en-US').format(Math.round(amount * 100) / 100)} ${currencyLabel}`;
}

export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

export function uuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Cryptographically random URL-safe token (for guest access & merchant links). */
export function randomToken(bytes = 24): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return btoa(String.fromCharCode(...arr)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function stopSummary(s: { name?: string; neighborhood?: string; street?: string; details?: string }): string {
  return [s.neighborhood, s.street, s.details].filter((x) => x && x.trim()).join('، ') || s.name || '—';
}
