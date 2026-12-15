// Phone helpers. WhatsApp click-to-chat needs full international format
// with digits only (no +, no leading zeros). Syria = 963.

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export function toLatinDigits(s: string): string {
  return s.replace(/[٠-٩۰-۹]/g, (ch) => {
    const i = ARABIC_DIGITS.indexOf(ch);
    return String(i >= 0 ? i : PERSIAN_DIGITS.indexOf(ch));
  });
}

/**
 * Normalise a phone number to international digits.
 * - "0933 123 456"   -> "963933123456"
 * - "+963 933123456" -> "963933123456"
 * - "00963933123456" -> "963933123456"
 * - "933123456"      -> "963933123456" (9 digits starting with 9 = Syrian mobile)
 * - "+90 555 ..."    -> "90555..." (other countries kept, e.g. Turkish lines common in Idlib)
 * Returns "" if it cannot be a valid number.
 */
export function normalizePhone(input: string, defaultCountry = '963'): string {
  let s = toLatinDigits(input || '').trim();
  const hadPlus = s.startsWith('+');
  s = s.replace(/[^\d]/g, '');
  if (!s) return '';
  if (s.startsWith('00')) s = s.slice(2);
  else if (!hadPlus) {
    if (s.startsWith('0')) s = defaultCountry + s.slice(1);
    else if (s.length === 9 && s.startsWith('9') && defaultCountry === '963') s = '963' + s;
  }
  if (s.length < 10 || s.length > 15) return '';
  return s;
}

export function isValidPhone(input: string): boolean {
  return normalizePhone(input) !== '';
}

/** For display: +963 933 123 456 */
export function formatPhone(intl: string): string {
  const n = normalizePhone(intl);
  if (!n) return intl;
  if (n.startsWith('963') && n.length === 12) return `+963 ${n.slice(3, 6)} ${n.slice(6, 9)} ${n.slice(9)}`;
  return `+${n}`;
}

export function telLink(phone: string): string {
  const n = normalizePhone(phone);
  return n ? `tel:+${n}` : '';
}

/** Syrian mobile only (09XXXXXXXX / +9639XXXXXXXX). Returns "9639XXXXXXXX" or "". */
export function syrianMobile(input: string): string {
  const n = normalizePhone(input);
  return /^9639\d{8}$/.test(n) ? n : '';
}
