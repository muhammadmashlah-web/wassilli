// Business scheduling always uses the Asia/Damascus timezone, regardless
// of the phone's own timezone setting.
export const BUSINESS_TZ = 'Asia/Damascus';

const partsFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: BUSINESS_TZ,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  weekday: 'short',
});

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number; // 0 = Sunday
}

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function zonedParts(date: Date, tz = BUSINESS_TZ): ZonedParts {
  const fmt = tz === BUSINESS_TZ ? partsFmt : new Intl.DateTimeFormat('en-US', { ...partsFmt.resolvedOptions(), timeZone: tz } as Intl.DateTimeFormatOptions);
  const p: Record<string, string> = {};
  for (const part of fmt.formatToParts(date)) p[part.type] = part.value;
  return {
    year: +p.year,
    month: +p.month,
    day: +p.day,
    hour: +p.hour % 24,
    minute: +p.minute,
    second: +p.second,
    weekday: WEEKDAYS[p.weekday] ?? 0,
  };
}

function offsetMs(date: Date, tz: string): number {
  const z = zonedParts(date, tz);
  const asUtc = Date.UTC(z.year, z.month - 1, z.day, z.hour, z.minute, z.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** Convert a business-local wall-clock date + time to a UTC Date. */
export function zonedToUtc(dateStr: string, timeStr: string, tz = BUSINESS_TZ): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let ts = guess - offsetMs(new Date(guess), tz);
  // second pass handles DST boundaries
  ts = guess - offsetMs(new Date(ts), tz);
  return new Date(ts);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Today's date in the business timezone, as YYYY-MM-DD. */
export function businessToday(now = new Date()): string {
  const z = zonedParts(now);
  return `${z.year}-${pad(z.month)}-${pad(z.day)}`;
}

export function businessDateOf(iso: string | Date): string {
  const z = zonedParts(typeof iso === 'string' ? new Date(iso) : iso);
  return `${z.year}-${pad(z.month)}-${pad(z.day)}`;
}

export function businessTimeOf(iso: string | Date): string {
  const z = zonedParts(typeof iso === 'string' ? new Date(iso) : iso);
  return `${pad(z.hour)}:${pad(z.minute)}`;
}

export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/** Monday-based start of week is not used locally; weeks start on Saturday in Syria. */
export function startOfBusinessWeek(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 Sun … 6 Sat
  const diff = (wd + 1) % 7; // days since Saturday
  return addDays(dateStr, -diff);
}

const dateFmt = new Intl.DateTimeFormat('ar-SY-u-nu-latn', { timeZone: BUSINESS_TZ, weekday: 'long', day: 'numeric', month: 'long' });
const shortDateFmt = new Intl.DateTimeFormat('ar-SY-u-nu-latn', { timeZone: BUSINESS_TZ, day: 'numeric', month: 'short' });
const timeFmt = new Intl.DateTimeFormat('ar-SY-u-nu-latn', { timeZone: BUSINESS_TZ, hour: 'numeric', minute: '2-digit', hour12: true });

export function formatDate(iso: string | Date): string {
  return dateFmt.format(typeof iso === 'string' ? new Date(iso) : iso);
}
export function formatShortDate(iso: string | Date): string {
  return shortDateFmt.format(typeof iso === 'string' ? new Date(iso) : iso);
}
export function formatTime(iso: string | Date): string {
  return timeFmt.format(typeof iso === 'string' ? new Date(iso) : iso);
}
export function formatDateTime(iso: string | Date): string {
  return `${formatDate(iso)}، ${formatTime(iso)}`;
}
/** Format a YYYY-MM-DD business date (no time). */
export function formatBusinessDate(dateStr: string): string {
  return formatDate(zonedToUtc(dateStr, '12:00'));
}
/** "14:30" -> "2:30 م" */
export function formatClock(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h < 12 ? 'ص' : 'م';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad(m)} ${suffix}`;
}

export function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}
