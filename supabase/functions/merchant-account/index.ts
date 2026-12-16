// Supabase Edge Function: store (merchant) accounts.
//
// Merchants sign in with their mobile number and a password. The auth user
// gets a synthetic, never-mailed address  m<phone>@merchant.wassilli.app,
// so no e-mail or SMS is needed.
//
//   POST { action: "register", phone, password, storeName, ownerName, category, neighborhood, address }
//        -> { ok, email }   creates the account and a hidden store that the admin approves
//   POST { action: "set_login", merchantId, phone, password }   (admin only, Authorization header)
//        -> { ok, email }   creates or resets the login of an existing store
//
// The client then signs in with supabase.auth.signInWithPassword({ email, password }).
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
const emailFor = (phone: string) => `m${phone}@merchant.wassilli.app`;
const clean = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const body = await req.json().catch(() => ({}));
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });

  const phone = syrianMobile(body.phone);
  if (!phone) return json({ error: 'invalid_phone' }, 400);
  const password = String(body.password || '');
  if (password.length < 6 || password.length > 72) return json({ error: 'weak_password' }, 400);
  const email = emailFor(phone);

  async function findUserId(): Promise<string | null> {
    const { data } = await db.from('merchants').select('owner_user_id').eq('login_phone', phone).not('owner_user_id', 'is', null).maybeSingle();
    if (data?.owner_user_id) return data.owner_user_id;
    const { data: link } = await db.auth.admin.generateLink({ type: 'magiclink', email });
    return link?.user?.id ?? null;
  }

  if (body.action === 'register') {
    const storeName = clean(body.storeName, 120);
    if (storeName.length < 2) return json({ error: 'store_name' }, 400);
    const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim();
    if (ip) {
      const since = new Date(Date.now() - 60 * 60_000).toISOString();
      const { count } = await db.from('rate_limits').select('bucket', { count: 'exact', head: true }).eq('bucket', 'mreg:' + ip).gte('at', since);
      if ((count ?? 0) >= 5) return json({ error: 'rate_limited' }, 429);
      await db.from('rate_limits').insert({ bucket: 'mreg:' + ip });
    }
    const { data: taken } = await db.from('merchants').select('id').eq('login_phone', phone).maybeSingle();
    if (taken) return json({ error: 'phone_taken' }, 409);

    const { data: created, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { phone, kind: 'merchant', name: clean(body.ownerName, 80) } });
    if (error || !created?.user) return json({ error: 'phone_taken' }, 409);
    const uid = created.user.id;
    await db.from('user_roles').insert({ user_id: uid, role: 'merchant' });
    const { data: cat } = await db.from('place_categories').select('id').eq('id', clean(body.category, 40)).maybeSingle();
    const { error: mErr } = await db.from('merchants').insert({
      name: storeName,
      contact_person: clean(body.ownerName, 80),
      phone,
      neighborhood: clean(body.neighborhood, 80),
      address: clean(body.address, 300),
      place_category: cat?.id ?? 'shop',
      owner_user_id: uid,
      login_phone: phone,
      active: true,
      listed: false, // hidden until the admin approves it
    });
    if (mErr) {
      await db.auth.admin.deleteUser(uid);
      return json({ error: 'server' }, 500);
    }
    return json({ ok: true, email });
  }

  if (body.action === 'set_login') {
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: caller } = await db.auth.getUser(token);
    if (!caller?.user) return json({ error: 'forbidden' }, 403);
    const { data: roles } = await db.from('user_roles').select('role').eq('user_id', caller.user.id);
    if (!(roles || []).some((r: { role: string }) => ['owner', 'admin', 'dispatcher'].includes(r.role))) return json({ error: 'forbidden' }, 403);

    const { data: m } = await db.from('merchants').select('id, owner_user_id, login_phone, contact_person').eq('id', String(body.merchantId || '')).maybeSingle();
    if (!m) return json({ error: 'not_found' }, 404);
    const { data: other } = await db.from('merchants').select('id').eq('login_phone', phone).neq('id', m.id).maybeSingle();
    if (other) return json({ error: 'phone_taken' }, 409);

    let uid: string | null = m.owner_user_id;
    if (uid) {
      const { error } = await db.auth.admin.updateUserById(uid, { email, password, email_confirm: true });
      if (error) return json({ error: 'phone_taken' }, 409);
    } else {
      const { data: created, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { phone, kind: 'merchant', name: m.contact_person } });
      if (created?.user) uid = created.user.id;
      else if (error) {
        uid = await findUserId();
        if (uid) await db.auth.admin.updateUserById(uid, { password });
      }
      if (!uid) return json({ error: 'server' }, 500);
      await db.from('user_roles').upsert({ user_id: uid, role: 'merchant' }, { onConflict: 'user_id,role' });
    }
    const { error: uErr } = await db.from('merchants').update({ owner_user_id: uid, login_phone: phone }).eq('id', m.id);
    if (uErr) return json({ error: 'server' }, 500);
    return json({ ok: true, email });
  }

  return json({ error: 'action' }, 400);
});
