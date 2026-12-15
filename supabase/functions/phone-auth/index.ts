// Supabase Edge Function: customer sign-in with a Syrian mobile number and a
// one-time code (OTP).
//
//   POST { action: "send",   phone }        -> { ok, devCode? }
//   POST { action: "verify", phone, code }  -> { tokenHash }
//
// On a correct code the function creates (or finds) the customer's auth user
// and returns a one-time magic-link token hash. The app exchanges it with
// supabase.auth.verifyOtp({ type: 'magiclink', token_hash }) for a normal
// session. No Supabase phone-provider setup is needed.
//
// SMS provider is pluggable (secrets, never in the frontend):
//   SMS_PROVIDER = twilio | whatsapp | http | (empty)
//   twilio:   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM (number or Messaging Service SID "MG...")
//   whatsapp: WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_OTP_TEMPLATE (Meta "authentication"
//             template with one {{1}} code parameter and a copy-code button), WHATSAPP_LANG (default ar)
//   http:     any local SMS gateway (e.g. a Syriatel/MTN bulk-SMS reseller):
//             SMS_HTTP_URL     e.g. https://gw.example/send?user=X&pass=Y&to={phone}&text={message}
//             SMS_HTTP_METHOD  GET (default) or POST
//             SMS_HTTP_BODY    optional POST body template with {phone} {message} {code}
//             SMS_HTTP_HEADERS optional JSON object of headers
//             SMS_PHONE_FORMAT intl (9639…, default) | local (09…) | plus (+9639…)
//   OTP_DEV_MODE: while no SMS_PROVIDER is set, the code is returned in the response (default on, owner's choice 2026-12-15); set "false" to turn off.
//             set. FOR TESTING ONLY: anyone could sign in as any number.
//   OTP_SECRET  optional extra pepper for hashing codes.
import { createClient } from 'npm:@supabase/supabase-js@2';

const env = (k: string, d = '') => Deno.env.get(k) ?? d;
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const AR = '٠١٢٣٤٥٦٧٨٩';
function syrianMobile(input: string): string {
  let s = String(input || '').replace(/[٠-٩]/g, (c) => String(AR.indexOf(c))).replace(/[^\d+]/g, '');
  s = s.replace(/^\+/, '').replace(/^00/, '');
  if (s.startsWith('09')) s = '963' + s.slice(1);
  else if (s.length === 9 && s.startsWith('9')) s = '963' + s;
  return /^9639\d{8}$/.test(s) ? s : '';
}

async function sha256(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
const hashCode = (phone: string, code: string) => sha256(`${phone}:${code}:${env('OTP_SECRET', 'wassilli')}`);

function randomCode() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return String(100000 + (a[0] % 900000));
}

function formatFor(phone: string) {
  const f = env('SMS_PHONE_FORMAT', 'intl');
  if (f === 'local') return '0' + phone.slice(3);
  if (f === 'plus') return '+' + phone;
  return phone;
}

async function sendSms(phone: string, code: string): Promise<boolean> {
  const message = `رمز التحقق لوصّللي: ${code}\nلا تشاركه مع حدا.`;
  const provider = env('SMS_PROVIDER');
  if (provider === 'twilio') {
    const sid = env('TWILIO_ACCOUNT_SID');
    const from = env('TWILIO_FROM');
    const form = new URLSearchParams({ To: '+' + phone, Body: message });
    form.set(from.startsWith('MG') ? 'MessagingServiceSid' : 'From', from);
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: 'Basic ' + btoa(`${sid}:${env('TWILIO_AUTH_TOKEN')}`), 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form,
    });
    return r.ok;
  }
  if (provider === 'whatsapp') {
    const r = await fetch(`https://graph.facebook.com/${env('GRAPH_VERSION', 'v23.0')}/${env('WHATSAPP_PHONE_NUMBER_ID')}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env('WHATSAPP_TOKEN')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: phone,
        type: 'template',
        template: {
          name: env('WHATSAPP_OTP_TEMPLATE', 'otp_code'),
          language: { code: env('WHATSAPP_LANG', 'ar') },
          components: [
            { type: 'body', parameters: [{ type: 'text', text: code }] },
            { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: code }] },
          ],
        },
      }),
    });
    return r.ok;
  }
  if (provider === 'http') {
    const to = formatFor(phone);
    const fill = (t: string, enc: boolean) =>
      t.replaceAll('{phone}', enc ? encodeURIComponent(to) : to).replaceAll('{message}', enc ? encodeURIComponent(message) : message).replaceAll('{code}', code);
    const method = env('SMS_HTTP_METHOD', 'GET').toUpperCase();
    let headers: Record<string, string> = {};
    try {
      headers = JSON.parse(env('SMS_HTTP_HEADERS', '{}'));
    } catch { /* ignore */ }
    const r = await fetch(fill(env('SMS_HTTP_URL'), true), { method, headers, body: method === 'GET' ? undefined : fill(env('SMS_HTTP_BODY'), false) });
    return r.ok;
  }
  return false;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const body = await req.json().catch(() => ({}));
  const phone = syrianMobile(body.phone);
  if (!phone) return json({ error: 'invalid_phone' }, 400);
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || null;
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });

  if (body.action === 'send') {
    const since = new Date(Date.now() - 15 * 60_000).toISOString();
    const { count: perPhone } = await db.from('phone_otps').select('id', { count: 'exact', head: true }).eq('phone', phone).gte('created_at', since);
    const { count: perIp } = ip ? await db.from('phone_otps').select('id', { count: 'exact', head: true }).eq('ip', ip).gte('created_at', since) : { count: 0 };
    if ((perPhone ?? 0) >= 3 || (perIp ?? 0) >= 10) return json({ error: 'rate_limited' }, 429);

    const code = randomCode();
    await db.from('phone_otps').insert({ phone, code_hash: await hashCode(phone, code), expires_at: new Date(Date.now() + 10 * 60_000).toISOString(), ip });

    if (env('SMS_PROVIDER')) {
      const ok = await sendSms(phone, code).catch(() => false);
      return ok ? json({ ok: true }) : json({ error: 'sms_failed' }, 502);
    }
    if (env('OTP_DEV_MODE', 'true') !== 'false') return json({ ok: true, devCode: code });
    return json({ error: 'sms_failed' }, 503);
  }

  if (body.action === 'verify') {
    const code = String(body.code || '').replace(/[٠-٩]/g, (c) => String(AR.indexOf(c))).replace(/\D/g, '');
    const { data: otp } = await db.from('phone_otps').select('*').eq('phone', phone).eq('used', false).gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (!otp) return json({ error: 'expired' }, 400);
    if (otp.attempts >= 5) return json({ error: 'too_many_attempts' }, 400);
    if ((await hashCode(phone, code)) !== otp.code_hash) {
      await db.from('phone_otps').update({ attempts: otp.attempts + 1 }).eq('id', otp.id);
      return json({ error: 'wrong_code' }, 400);
    }
    await db.from('phone_otps').update({ used: true }).eq('id', otp.id);

    // Customer auth users use a synthetic, never-mailed address tied to the phone.
    const email = `${phone}@phone.wassilli.app`;
    let userId: string | null = null;
    const { data: prof } = await db.from('customer_profiles').select('id').eq('phone', phone).maybeSingle();
    if (prof) userId = prof.id;
    else {
      const { data: created, error } = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { phone, kind: 'customer' } });
      if (created?.user) userId = created.user.id;
      else if (error) {
        // user exists without a profile (e.g. an earlier half-finished sign-in)
        const { data: link } = await db.auth.admin.generateLink({ type: 'magiclink', email });
        userId = link?.user?.id ?? null;
      }
      if (!userId) return json({ error: 'server' }, 500);
      await db.from('customer_profiles').upsert({ id: userId, phone }, { onConflict: 'id' });
    }
    const { data: link, error: linkErr } = await db.auth.admin.generateLink({ type: 'magiclink', email });
    if (linkErr || !link?.properties?.hashed_token) return json({ error: 'server' }, 500);
    return json({ tokenHash: link.properties.hashed_token });
  }

  return json({ error: 'action' }, 400);
});
