// Guest order access tokens live only on the customer's device.
// They are random secrets; the server stores only their SHA-256 hash.
const KEY = 'wassilli.guest.orders.v1';

export interface GuestOrderRef {
  id: string;
  ref: string;
  token: string;
  createdAt: string;
}

export function listGuestRefs(): GuestOrderRef[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]') as GuestOrderRef[];
  } catch {
    return [];
  }
}

export function addGuestRef(r: GuestOrderRef) {
  const list = listGuestRefs().filter((x) => x.id !== r.id);
  list.unshift(r);
  localStorage.setItem(KEY, JSON.stringify(list.slice(0, 50)));
}

export function tokenFor(orderId: string): string | null {
  return listGuestRefs().find((r) => r.id === orderId)?.token ?? null;
}

export function forgetGuestOrders() {
  localStorage.removeItem(KEY);
}
