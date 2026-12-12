import type { NewOrderInput, Stop } from '@/types/domain';

// Local drafts keep only what is needed to resume a booking if the
// connection drops. Cleared as soon as the server confirms the order.
const DRAFT_KEY = 'wassilli.booking.draft.v1';
const SAVED_LOC_KEY = 'wassilli.saved.locations.v1';

export interface BookingDraft {
  step: number;
  data: Partial<NewOrderInput> & { categoryId?: string | null };
  savedAt: string;
  pendingSubmit?: boolean; // user pressed send but the server never confirmed
}

export function loadDraft(): BookingDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as BookingDraft;
    // drafts expire after 3 days
    if (Date.now() - new Date(d.savedAt).getTime() > 3 * 86400_000) {
      localStorage.removeItem(DRAFT_KEY);
      return null;
    }
    return d;
  } catch {
    return null;
  }
}

export function saveDraft(d: Omit<BookingDraft, 'savedAt'>) {
  localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...d, savedAt: new Date().toISOString() }));
}

export function clearDraft() {
  localStorage.removeItem(DRAFT_KEY);
}

export interface SavedLocation extends Stop {
  label: string;
  usedAt: string;
}

export function listSavedLocations(): SavedLocation[] {
  try {
    return JSON.parse(localStorage.getItem(SAVED_LOC_KEY) || '[]') as SavedLocation[];
  } catch {
    return [];
  }
}

/** Remember an address on this device only (never uploaded separately). */
export function rememberLocation(s: Stop) {
  const label = [s.name, s.neighborhood, s.street].filter(Boolean).join(' - ') || 'موقع محفوظ';
  const key = (x: Stop) => `${x.neighborhood}|${x.street}|${x.details}|${x.lat?.toFixed?.(4)}|${x.lng?.toFixed?.(4)}`;
  const list = listSavedLocations().filter((x) => key(x) !== key(s));
  list.unshift({ ...s, label, usedAt: new Date().toISOString() });
  localStorage.setItem(SAVED_LOC_KEY, JSON.stringify(list.slice(0, 8)));
}

export function forgetSavedLocations() {
  localStorage.removeItem(SAVED_LOC_KEY);
}
