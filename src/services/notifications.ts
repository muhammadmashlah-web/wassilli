import type { Order } from '@/types/domain';
import { buildOrderMessage, waLink } from '@/integrations/whatsapp';

/**
 * Notification adapter layer.
 * Phase 1: WhatsApp Click-to-Chat — opens a pre-filled DRAFT that the
 * customer sends manually. Nothing is sent automatically.
 * Future: WhatsApp Business Platform (Cloud API) — requires Meta business
 * verification, an approved phone number and message templates, and must
 * be called from a server (secrets never in the frontend). Availability for
 * Syrian businesses must be verified before relying on it.
 */
export interface NotificationAdapter {
  id: 'whatsapp_click' | 'whatsapp_api';
  /** Returns a URL to open, or null when not possible. Never claims delivery. */
  prepareOrderHandoff(order: Order, businessNumber: string): { url: string | null; text: string };
}

export const whatsappClickToChat: NotificationAdapter = {
  id: 'whatsapp_click',
  prepareOrderHandoff(order, businessNumber) {
    const text = buildOrderMessage(order);
    return { url: waLink(businessNumber, text), text };
  },
};

/** Placeholder for a server-side integration (Supabase Edge Function). Not active. */
export const whatsappBusinessApi: NotificationAdapter = {
  id: 'whatsapp_api',
  prepareOrderHandoff(order) {
    return { url: null, text: buildOrderMessage(order) };
  },
};

export function getNotificationAdapter(): NotificationAdapter {
  return whatsappClickToChat;
}
