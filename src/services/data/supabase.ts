import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  BusinessSettings,
  CreatedOrder,
  Driver,
  GuestOrderView,
  LedgerEntry,
  LedgerType,
  Merchant,
  NewOrderInput,
  Order,
  OrderStatus,
  Place,
  PlaceCategoryDef,
  Role,
  ServiceCategory,
  StaffUser,
  Stop,
} from '@/types/domain';
import { DEFAULT_SETTINGS } from '@/config/defaults';
import { env } from '@/config/env';
import { AuthError, NetworkError, RateLimitError, ValidationError, type DataProvider } from './types';
import { resolveSchedule } from '@/features/booking/schema';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

function mapError(e: any): Error {
  const msg: string = e?.message || String(e);
  if (/Failed to fetch|NetworkError|network|fetch failed|Load failed/i.test(msg)) return new NetworkError(msg);
  if (/rate_limited/.test(msg) || e?.code === 'P0429') return new RateLimitError();
  if (/JWT|not authorized|forbidden|permission denied|42501/i.test(msg) || e?.code === '42501') return new AuthError(msg);
  if (e?.code === '22023' || /invalid|required|cannot|unavailable/i.test(msg)) return new ValidationError(translate(msg));
  return new Error(msg);
}

const MESSAGES: [RegExp, string][] = [
  [/pickup time in the past/, 'وقت الاستلام صار بالماضي'],
  [/invalid pickup window/, 'وقت الاستلام مو صحيح'],
  [/invalid deadline/, 'آخر موعد للتسليم لازم يكون بعد آخر وقت للاستلام'],
  [/invalid customer phone|invalid recipient phone/, 'رقم الهاتف مو صحيح'],
  [/medical confirmation/, 'لازم تأكيد موافقة الجهة الطبية'],
  [/category unavailable/, 'الخدمة المختارة مو متاحة حالياً'],
  [/invalid status transition/, 'ما فيك تنقل الطلب لهالحالة'],
  [/fee already paid/, 'الأجرة مدفوعة، ما فيك تغيّرها'],
  [/cannot cancel/, 'ما فيك تلغي الطلب بعد ما تأكد، تواصل معنا'],
];
function translate(msg: string) {
  for (const [re, ar] of MESSAGES) if (re.test(msg)) return ar;
  return 'في معلومات ناقصة أو مو صحيحة';
}

async function run<T>(p: PromiseLike<{ data: T; error: any }>): Promise<T> {
  let res: { data: T; error: any };
  try {
    res = await p;
  } catch (e) {
    throw mapError(e);
  }
  if (res.error) throw mapError(res.error);
  return res.data;
}

function stopFromRow(r?: Row): Stop {
  return {
    name: r?.name ?? '',
    phone: r?.phone ?? '',
    neighborhood: r?.neighborhood ?? '',
    street: r?.street ?? '',
    details: r?.details ?? '',
    lat: r?.lat ?? null,
    lng: r?.lng ?? null,
    placeId: r?.place_id ?? null,
    instructions: r?.instructions ?? '',
  };
}

const ORDER_SELECT = '*, order_stops(*), order_status_history(status, note, at, actor_label)';

function orderFromRow(r: Row): Order {
  const stops: Row[] = r.order_stops || [];
  return {
    id: r.id,
    ref: r.ref,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    categoryId: r.category_id,
    categoryName: r.category_name,
    categoryKind: r.category_kind,
    customRequest: r.custom_request ?? undefined,
    pickup: stopFromRow(stops.find((s) => s.kind === 'pickup')),
    dropoff: stopFromRow(stops.find((s) => s.kind === 'dropoff')),
    schedule:
      r.schedule_mode === 'scheduled'
        ? { mode: 'scheduled', date: r.schedule_date, earliest: r.earliest_time, latest: r.latest_time, deadline: r.deadline_time ?? undefined, pickupStart: r.pickup_start, pickupEnd: r.pickup_end, deadlineAt: r.deadline_at }
        : { mode: 'asap', pickupStart: null, pickupEnd: null, deadlineAt: null },
    details: { size: 'small', fragile: false, feePayer: 'sender', description: '', ...(r.details || {}) },
    customer: { name: r.customer_name, phone: r.customer_phone },
    merchantId: r.merchant_id,
    status: r.status,
    history: (r.order_status_history || []).sort((a: Row, b: Row) => a.at.localeCompare(b.at)).map((h: Row) => ({ status: h.status, at: h.at, note: h.note ?? undefined, by: h.actor_label ?? undefined })),
    fee: r.fee != null ? Number(r.fee) : null,
    feePaid: r.fee_paid,
    collectedCash: r.collected_cash,
    currency: r.currency,
    driverId: r.driver_id,
    whatsappOpenedAt: r.whatsapp_opened_at,
    cancelReason: r.cancel_reason ?? undefined,
  };
}

const catFromRow = (r: Row): ServiceCategory => ({ id: r.id, name: r.name, description: r.description ?? '', icon: r.icon, kind: r.kind, active: r.active, sortOrder: r.sort_order });
const placeFromRow = (r: Row): Place => ({ id: r.id, nameAr: r.name_ar, nameEn: r.name_en ?? '', category: r.category, address: r.address, neighborhood: r.neighborhood ?? '', lat: r.lat, lng: r.lng, phone: r.phone ?? '', openingHours: r.opening_hours ?? '', verification: r.verification, lastVerifiedAt: r.last_verified_at, mapsUrl: r.maps_url ?? '' });
const placeCatFromRow = (r: Row): PlaceCategoryDef => ({ id: r.id, name: r.name, icon: r.icon, sortOrder: r.sort_order, active: r.active });
const merchantFromRow = (r: Row): Merchant => ({ id: r.id, publicId: r.public_id, name: r.name, contactPerson: r.contact_person, phone: r.phone, address: r.address, neighborhood: r.neighborhood, lat: r.lat, lng: r.lng, agreedRate: r.agreed_rate != null ? Number(r.agreed_rate) : null, notes: r.notes ?? '', active: r.active, createdAt: r.created_at });
const driverFromRow = (r: Row): Driver => ({ id: r.id, name: r.name, phone: r.phone, availability: r.availability, active: r.active, vehicle: r.vehicle });

const PAYMENT_KINDS: LedgerType[] = ['delivery_fee', 'other_income', 'cod_collected', 'customer_purchase', 'purchase_reimbursed'];

export async function createSupabaseProvider(): Promise<DataProvider> {
  const { createClient } = await import('@supabase/supabase-js');
  const sb: SupabaseClient = createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'wassilli.auth' },
  });

  async function staffUser(): Promise<StaffUser | null> {
    const { data } = await sb.auth.getUser();
    const u = data.user;
    if (!u) return null;
    let roles = (await run(sb.from('user_roles').select('role').eq('user_id', u.id))) as Row[];
    if (!roles.length) {
      // first-run bootstrap (works only while no owner exists)
      const claimed = await run(sb.rpc('claim_first_owner'));
      if (claimed) roles = (await run(sb.from('user_roles').select('role').eq('user_id', u.id))) as Row[];
    }
    const r = roles.map((x) => x.role as Role);
    if (!r.some((x) => ['owner', 'admin', 'dispatcher', 'courier'].includes(x))) return null;
    return { id: u.id, email: u.email ?? '', displayName: (u.user_metadata?.name as string) || u.email || '', roles: r };
  }

  const getOrder = async (id: string) => {
    const r = (await run(sb.from('orders').select(ORDER_SELECT).eq('id', id).maybeSingle())) as Row | null;
    return r ? orderFromRow(r) : null;
  };
  const mustOrder = async (id: string) => {
    const o = await getOrder(id);
    if (!o) throw new ValidationError('الطلب مو موجود');
    return o;
  };

  return {
    kind: 'supabase',
    async getSettings() {
      const r = (await run(sb.from('business_settings').select('data').eq('id', 1).maybeSingle())) as Row | null;
      return { ...DEFAULT_SETTINGS, ...(r?.data || {}) } as BusinessSettings;
    },
    async listCategories(all = false) {
      let q = sb.from('service_categories').select('*').order('sort_order');
      if (!all) q = q.eq('active', true);
      return ((await run(q)) as Row[]).map(catFromRow);
    },
    async getServiceStatus() {
      return (await run(sb.rpc('get_service_status'))) as any;
    },
    async searchPlaces(query, limit = 8) {
      const s = query.trim().replace(/[%_,()]/g, ' ');
      if (!s) return [];
      const rows = (await run(sb.from('places').select('*').or(`name_ar.ilike.%${s}%,name_en.ilike.%${s}%,neighborhood.ilike.%${s}%`).limit(limit))) as Row[];
      return rows.map(placeFromRow);
    },
    async browsePlaces(category, limit = 300) {
      let q = sb.from('places').select('*').order('name_ar').limit(limit);
      if (category) q = q.eq('category', category);
      return ((await run(q)) as Row[]).map(placeFromRow);
    },
    async listPlaceCategories(all = false) {
      let q = sb.from('place_categories').select('*').order('sort_order');
      if (!all) q = q.eq('active', true);
      return ((await run(q)) as Row[]).map(placeCatFromRow);
    },
    async getPublicMerchant(publicId) {
      return ((await run(sb.rpc('get_public_merchant', { p_public_id: publicId }))) as any) || null;
    },
    async createOrder(input: NewOrderInput): Promise<CreatedOrder> {
      const payload = { ...input, schedule: input.schedule.mode === 'scheduled' ? input.schedule : { mode: 'asap' } };
      const res = (await run(sb.rpc('create_guest_order', { p: payload }))) as Row;
      // Build a local view of what was submitted (guests can't read the table directly)
      const order: Order = {
        id: res.id,
        ref: res.ref,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        categoryId: input.categoryId,
        categoryName: '',
        categoryKind: 'parcel',
        customRequest: input.customRequest,
        pickup: input.pickup,
        dropoff: input.dropoff,
        schedule: resolveSchedule(input.schedule),
        details: input.details,
        customer: input.customer,
        status: 'pending',
        history: [{ status: 'pending', at: new Date().toISOString() }],
        fee: null,
        feePaid: false,
        collectedCash: false,
        currency: '',
      };
      return { id: res.id, ref: res.ref, accessToken: res.accessToken, duplicate: !!res.duplicate, order };
    },
    async getGuestOrders(tokens) {
      if (!tokens.length) return [];
      return ((await run(sb.rpc('get_guest_orders', { p_tokens: tokens }))) as GuestOrderView[]) || [];
    },
    async markWhatsAppOpened(orderId, token) {
      await run(sb.rpc('guest_mark_whatsapp', { p_order: orderId, p_token: token }));
    },
    async cancelGuestOrder(orderId, token) {
      await run(sb.rpc('guest_cancel_order', { p_order: orderId, p_token: token }));
    },

    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new AuthError('بيانات الدخول غلط');
      const u = await staffUser();
      if (!u) {
        await sb.auth.signOut();
        throw new AuthError('هالحساب ما عنده صلاحية دخول للوحة');
      }
      return u;
    },
    async completeAdminSetup(email, code, password) {
      const { error } = await sb.rpc('complete_admin_setup', { p_email: email, p_code: code, p_password: password });
      if (error) throw new AuthError(/weak/.test(error.message) ? 'كلمة السر لازم تكون 8 أحرف أو أكتر' : 'كود التفعيل أو الإيميل مو صحيح، أو الكود انستعمل قبل');
    },
    async signOut() {
      await sb.auth.signOut();
    },
    currentUser: staffUser,

    async listOrders() {
      const rows = (await run(sb.from('orders').select(ORDER_SELECT).order('created_at', { ascending: false }).limit(500))) as Row[];
      return rows.map(orderFromRow);
    },
    getOrder,
    async updateOrderStatus(id, status: OrderStatus, note) {
      await run(sb.rpc('set_order_status', { p_order: id, p_status: status, p_note: note ?? null }));
      return mustOrder(id);
    },
    async setOrderFee(id, fee) {
      await run(sb.from('orders').update({ fee }).eq('id', id));
      return mustOrder(id);
    },
    async markFeePaid(id) {
      await run(sb.rpc('mark_fee_paid', { p_order: id }));
      return mustOrder(id);
    },
    async markCashCollected(id) {
      await run(sb.rpc('mark_cash_collected', { p_order: id }));
      return mustOrder(id);
    },

    async saveSettings(s) {
      await run(sb.from('business_settings').upsert({ id: 1, data: s, updated_at: new Date().toISOString() }));
    },
    async saveCategory(c) {
      const row = { name: c.name, description: c.description, icon: c.icon, kind: c.kind, active: c.active, sort_order: c.sortOrder };
      const r = c.id
        ? ((await run(sb.from('service_categories').update(row).eq('id', c.id).select().single())) as Row)
        : ((await run(sb.from('service_categories').insert(row).select().single())) as Row);
      return catFromRow(r);
    },
    async deleteCategory(id) {
      await run(sb.from('service_categories').delete().eq('id', id));
    },

    async listDrivers() {
      return ((await run(sb.from('drivers').select('*').order('created_at'))) as Row[]).map(driverFromRow);
    },
    async saveDriver(d) {
      const row = { name: d.name, phone: d.phone, active: d.active, vehicle: d.vehicle, availability: d.availability };
      const r = d.id ? ((await run(sb.from('drivers').update(row).eq('id', d.id).select().single())) as Row) : ((await run(sb.from('drivers').insert(row).select().single())) as Row);
      return driverFromRow(r);
    },
    async setDriverAvailability(id, a) {
      await run(sb.rpc('set_driver_availability', { p_driver: id, p_availability: a }));
    },

    async listPlaces() {
      return ((await run(sb.from('places').select('*').order('created_at', { ascending: false }).limit(1000))) as Row[]).map(placeFromRow);
    },
    async savePlace(p) {
      const row = { name_ar: p.nameAr, name_en: p.nameEn || null, category: p.category, address: p.address, neighborhood: p.neighborhood || null, lat: p.lat, lng: p.lng, phone: p.phone || null, opening_hours: p.openingHours || null, verification: p.verification, last_verified_at: p.lastVerifiedAt || null, maps_url: p.mapsUrl || null };
      const r = p.id ? ((await run(sb.from('places').update(row).eq('id', p.id).select().single())) as Row) : ((await run(sb.from('places').insert(row).select().single())) as Row);
      return placeFromRow(r);
    },
    async deletePlace(id) {
      await run(sb.from('places').delete().eq('id', id));
    },

    async savePlaceCategory(c) {
      const row = { name: c.name, icon: c.icon, sort_order: c.sortOrder, active: c.active };
      const r = c.id ? ((await run(sb.from('place_categories').update(row).eq('id', c.id).select().single())) as Row) : ((await run(sb.from('place_categories').insert(row).select().single())) as Row);
      return placeCatFromRow(r);
    },
    async deletePlaceCategory(id) {
      const used = (await run(sb.from('places').select('id').eq('category', id).limit(1))) as Row[];
      if (used.length) throw new ValidationError('في أماكن بهالتصنيف. انقلها لتصنيف تاني أو وقّف التصنيف بدل الحذف.');
      await run(sb.from('place_categories').delete().eq('id', id));
    },
    async resolveMapsLink(url) {
      const { data, error } = await sb.functions.invoke('resolve-maps-link', { body: { url } });
      if (error || !data || data.lat == null) return null;
      return { lat: data.lat, lng: data.lng, name: data.name || '' };
    },

    async listMerchants() {
      return ((await run(sb.from('merchants').select('*').order('created_at', { ascending: false }))) as Row[]).map(merchantFromRow);
    },
    async saveMerchant(m) {
      const row = { name: m.name, contact_person: m.contactPerson, phone: m.phone, address: m.address, neighborhood: m.neighborhood, lat: m.lat, lng: m.lng, agreed_rate: m.agreedRate ?? null, notes: m.notes || null, active: m.active };
      const r = m.id ? ((await run(sb.from('merchants').update(row).eq('id', m.id).select().single())) as Row) : ((await run(sb.from('merchants').insert(row).select().single())) as Row);
      return merchantFromRow(r);
    },

    async listLedger() {
      const rows = (await run(sb.from('ledger_entries').select('*').order('date', { ascending: false }).limit(2000))) as Row[];
      return rows.map((r) => ({ id: `${r.source}:${r.id}`, type: r.type, amount: Number(r.amount), date: r.date, orderId: r.order_id, orderRef: r.order_ref, merchantId: r.merchant_id, note: r.note ?? '', createdAt: r.created_at }));
    },
    async addLedger(e) {
      let source: string, r: Row;
      if (PAYMENT_KINDS.includes(e.type)) {
        source = 'payments';
        r = (await run(sb.from('payments').insert({ kind: e.type, amount: e.amount, occurred_at: e.date, order_id: e.orderId || null, merchant_id: e.merchantId || null, note: e.note || null }).select().single())) as Row;
      } else if (e.type === 'cod_settled') {
        if (!e.merchantId) throw new ValidationError('اختار المحل');
        source = 'merchant_settlements';
        r = (await run(sb.from('merchant_settlements').insert({ merchant_id: e.merchantId, amount: e.amount, occurred_at: e.date, note: e.note || null }).select().single())) as Row;
      } else {
        source = 'expenses';
        r = (await run(sb.from('expenses').insert({ category: e.type === 'fuel' ? 'fuel' : 'other', amount: e.amount, occurred_at: e.date, note: e.note || null }).select().single())) as Row;
      }
      return { ...e, id: `${source}:${r.id}`, createdAt: r.created_at } as LedgerEntry;
    },
    async deleteLedger(id) {
      const [source, uuid] = id.split(':');
      if (!['payments', 'merchant_settlements', 'expenses'].includes(source)) throw new ValidationError('bad id');
      await run(sb.from(source).delete().eq('id', uuid));
    },
    async listAudit() {
      const rows = (await run(sb.from('audit_logs').select('*').order('at', { ascending: false }).limit(200))) as Row[];
      return rows.map((r) => ({ id: String(r.id), at: r.at, actor: r.actor_label || r.actor || 'system', action: r.action, entity: r.entity, entityId: r.entity_id }));
    },
  };
}
