import type { CustomerAddress, Place, Stop } from '@/types/domain';
import { loadDraft, saveDraft } from '@/services/drafts';

const emptyStop: Stop = { name: '', phone: '', neighborhood: '', street: '', details: '', lat: null, lng: null };

export function stopFromPlace(p: Place): Stop {
  return { ...emptyStop, name: p.nameAr, phone: p.phone || '', neighborhood: p.neighborhood || '', details: p.address || '', lat: p.lat, lng: p.lng, placeId: p.id };
}

export function stopFromAddress(a: CustomerAddress, name = '', phone = ''): Stop {
  return { ...emptyStop, name, phone, neighborhood: a.neighborhood, street: a.street, details: a.details, lat: a.lat, lng: a.lng };
}

/** Prepare a booking draft whose pickup is a directory place (store, pharmacy…). */
export function draftWithPickupPlace(p: Place) {
  const d = loadDraft();
  saveDraft({ step: 1, data: { ...(d?.data || {}), pickup: stopFromPlace(p) } });
}
