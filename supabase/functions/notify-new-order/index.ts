// Supabase Edge Function: sends an automatic WhatsApp message to the business
// number for every NEW order, using the official WhatsApp Cloud API (Meta).
//
// Why a template: Meta only allows free-form text inside a 24h customer-care
// window. Business-initiated alerts must use an approved template. Create one
// called `new_order` (Arabic, Utility) with body:
//   🛵 عندك طلب توصيل جديد {{1}}
//   من: {{2}}
//   إلى: {{3}}
//   لازم يوصل: {{4}}
//
// Trigger: Supabase Dashboard → Database → Webhooks → INSERT on public.orders
// → this function, with header `x-webhook-secret: <WEBHOOK_SECRET>`.
//
// Secrets (supabase secrets set …), never in the frontend:
//   WHATSAPP_TOKEN            permanent system-user token
//   WHATSAPP_PHONE_NUMBER_ID  sender number id from Meta
//   NOTIFY_TO                 e.g. 963945822424 (business WhatsApp)
//   WEBHOOK_SECRET            random string shared with the DB webhook
//   WHATSAPP_TEMPLATE         optional, default new_order
//   WHATSAPP_LANG             optional, default ar
//   GRAPH_VERSION             optional, default v23.0
import { createClient } from 'npm:@supabase/supabase-js@2';

const env = (k: string, d = '') => Deno.env.get(k) ?? d;

function place(s?: { name?: string; neighborhood?: string; street?: string }) {
  return [s?.name, s?.neighborhood, s?.street].filter((x) => x && x.trim()).join('، ') || 'محدد عالخريطة';
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  if (!env('WEBHOOK_SECRET') || req.headers.get('x-webhook-secret') !== env('WEBHOOK_SECRET')) {
    return new Response('unauthorized', { status: 401 });
  }
  const body = await req.json().catch(() => null);
  const order = body?.record;
  if (body?.type !== 'INSERT' || !order?.id) return new Response('ignored', { status: 200 });

  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const { data: stops } = await db.from('order_stops').select('kind,name,neighborhood,street').eq('order_id', order.id);
  const pickup = stops?.find((s) => s.kind === 'pickup');
  const dropoff = stops?.find((s) => s.kind === 'dropoff');
  const deadline =
    order.schedule_mode === 'scheduled' && order.deadline_at
      ? new Date(order.deadline_at).toLocaleString('ar-SY', { timeZone: 'Asia/Damascus', dateStyle: 'medium', timeStyle: 'short' })
      : 'بأقرب وقت ممكن';

  const res = await fetch(`https://graph.facebook.com/${env('GRAPH_VERSION', 'v23.0')}/${env('WHATSAPP_PHONE_NUMBER_ID')}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('WHATSAPP_TOKEN')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: env('NOTIFY_TO'),
      type: 'template',
      template: {
        name: env('WHATSAPP_TEMPLATE', 'new_order'),
        language: { code: env('WHATSAPP_LANG', 'ar') },
        components: [
          {
            type: 'body',
            parameters: [order.ref, place(pickup), place(dropoff), deadline].map((text) => ({ type: 'text', text: String(text).slice(0, 200) })),
          },
        ],
      },
    }),
  });
  const out = await res.text();
  // Record the real outcome; never pretend it was delivered.
  await db.from('audit_logs').insert({ actor_label: 'notify-new-order', action: res.ok ? 'whatsapp_notify_sent' : 'whatsapp_notify_failed', entity: 'order', entity_id: order.id, details: { status: res.status } }).then(() => {}, () => {});
  return new Response(out, { status: res.ok ? 200 : 502, headers: { 'Content-Type': 'application/json' } });
});
