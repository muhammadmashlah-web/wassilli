import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  CartOrderInput,
  MerchantOrder,
  Product,
  Store,
  AppNotification,
  BusinessSettings,
  CustomerAccount,
  CustomerAddress,
  Promotion,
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
  [/store closed/, 'المتجر مسكّر هلق، جرّب بعدين'],
  [/store unavailable/, 'المتجر مو متاح حالياً'],
  [/product unavailable/, 'في منتج بالسلة صار مو متوفر، شيله وجرّب كمان مرة'],
  [/cart empty/, 'السلة فاضية'],
  [/invalid quantity/, 'الكمية مو صحيحة'],
  [/dropoff location required/, 'اكتب عنوان التوصيل'],
  [/invalid customer name|invalid recipient name/, 'اكتب اسمك'],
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

const ORDER_SELECT = '*, order_stops(*), order_status_history(status, note, at, actor_label), order_items(product_id, name, price, qty, created_at)';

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
    items: ((r.order_items || []) as Row[])
      .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
      .map((i) => ({ productId: i.product_id, name: i.name, price: Number(i.price), qty: i.qty })),
    itemsTotal: r.items_total != null ? Number(r.items_total) : null,
    merchantState: r.merchant_state ?? null,
  };
}

const catFromRow = (r: Row): ServiceCategory => ({ id: r.id, name: r.name, description: r.description ?? '', icon: r.icon, kind: r.kind, active: r.active, sortOrder: r.sort_order });
const placeFromRow = (r: Row): Place => ({ id: r.id, nameAr: r.name_ar, nameEn: r.name_en ?? '', category: r.category, address: r.address, neighborhood: r.neighborhood ?? '', lat: r.lat, lng: r.lng, phone: r.phone ?? '', openingHours: r.opening_hours ?? '', verification: r.verification, lastVerifiedAt: r.last_verified_at, mapsUrl: r.maps_url ?? '', merchantId: r.merchant_id ?? null, listed: r.listed ?? true });
const placeCatFromRow = (r: Row): PlaceCategoryDef => ({ id: r.id, name: r.name, icon: r.icon, sortOrder: r.sort_order, active: r.active });
const merchantFromRow = (r: Row): Merchant => ({ id: r.id, publicId: r.public_id, name: r.name, contactPerson: r.contact_person, phone: r.phone, address: r.address, neighborhood: r.neighborhood, lat: r.lat, lng: r.lng, agreedRate: r.agreed_rate != null ? Number(r.agreed_rate) : null, notes: r.notes ?? '', active: r.active, placeCategory: r.place_category ?? 'shop', listed: r.listed ?? true, createdAt: r.created_at, description: r.description ?? '', logoUrl: r.logo_url ?? '', coverUrl: r.cover_url ?? '', isOpen: r.is_open ?? true, loginPhone: r.login_phone ?? null });
const productFromRow = (r: Row): Product => ({ id: r.id, merchantId: r.merchant_id, name: r.name, description: r.description ?? '', price: Number(r.price), imageUrl: r.image_url ?? '', section: r.section ?? '', available: r.available, sortOrder: r.sort_order ?? 0 });
const storeFromJson = (r: Row): Store => ({ id: r.id, publicId: r.publicId, name: r.name, category: r.category ?? 'shop', description: r.description ?? '', logoUrl: r.logoUrl ?? '', coverUrl: r.coverUrl ?? '', neighborhood: r.neighborhood ?? '', address: r.address ?? '', isOpen: r.isOpen !== false, productCount: Number(r.productCount ?? 0) });
const MERCHANT_ERRORS: Record<string, string> = {
  invalid_phone: 'اكتب رقم موبايل سوري صحيح (09XXXXXXXX)',
  weak_password: 'كلمة السر لازم تكون 6 أحرف أو أكتر',
  store_name: 'اكتب اسم المتجر',
  phone_taken: 'هالرقم مسجّل لمتجر قبل. جرّب تسجيل الدخول',
  rate_limited: 'جرّبت كتير. استنى شوي',
  forbidden: 'ما عندك صلاحية',
  not_found: 'المتجر مو موجود',
};
const merchantEmail = (phone: string) => `m${phone}@merchant.wassilli.app`;
const driverFromRow = (r: Row): Driver => ({ id: r.id, name: r.name, phone: r.phone, availability: r.availability, active: r.active, vehicle: r.vehicle });

const promoFromRow = (r: Row): Promotion => ({ id: r.id, kind: r.kind, title: r.title, subtitle: r.subtitle, imageUrl: r.image_url, linkUrl: r.link_url, placeId: r.place_id, priceText: r.price_text, startsAt: r.starts_at, endsAt: r.ends_at, active: r.active, sortOrder: r.sort_order });
const notifFromRow = (r: Row): AppNotification => ({ id: r.id, kind: r.kind, title: r.title, body: r.body, link: r.link, imageUrl: r.image_url, createdAt: r.created_at });
const addressFromRow = (r: Row): CustomerAddress => ({ id: r.id, kind: r.kind, label: r.label, neighborhood: r.neighborhood, street: r.street, details: r.details, lat: r.lat, lng: r.lng });

const OTP_ERRORS: Record<string, string> = {
  invalid_phone: 'اكتب رقم موبايل سوري صحيح (09XXXXXXXX)',
  rate_limited: 'طلبت كود كتير. استنى شوي وجرّب كمان مرة',
  sms_failed: 'ما قدرنا نبعت الرسالة هلق. جرّب بعد شوي',
  expired: 'الكود انتهى، اطلب كود جديد',
  wrong_code: 'الكود غلط',
  too_many_attempts: 'جرّبت كتير. اطلب كود جديد',
};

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

  async function customer(): Promise<CustomerAccount | null> {
    const { data } = await sb.auth.getSession();
    const u = data.session?.user;
    if (!u) return null;
    const r = (await run(sb.from('customer_profiles').select('id, phone, name').eq('id', u.id).maybeSingle())) as Row | null;
    return r ? { id: r.id, phone: r.phone, name: r.name } : null;
  }
  async function mustCustomer() {
    const c = await customer();
    if (!c) throw new AuthError('سجّل دخول أول');
    return c;
  }
  async function phoneAuth(body: Record<string, string>) {
    const { data, error } = await sb.functions.invoke('phone-auth', { body });
    let payload: Row | null = data as Row | null;
    if (error) {
      try {
        payload = await (error as any).context?.json?.();
      } catch {
        payload = null;
      }
      if (!payload) throw new NetworkError(String(error.message || error));
    }
    if (payload?.error) {
      if (payload.error === 'rate_limited') throw new RateLimitError();
      throw new ValidationError(OTP_ERRORS[payload.error] || 'صار خطأ، جرّب كمان مرة');
    }
    return payload as Row;
  }

  async function merchantAccount(body: Record<string, string>) {
    const { data, error } = await sb.functions.invoke('merchant-account', { body });
    let payload: Row | null = data as Row | null;
    if (error) {
      try {
        payload = await (error as any).context?.json?.();
      } catch {
        payload = null;
      }
      if (!payload) throw new NetworkError(String(error.message || error));
    }
    if (payload?.error) {
      if (payload.error === 'rate_limited') throw new RateLimitError();
      throw new ValidationError(MERCHANT_ERRORS[payload.error] || 'صار خطأ، جرّب كمان مرة');
    }
    return payload as Row;
  }
  async function myMerchant(): Promise<Merchant | null> {
    const { data } = await sb.auth.getSession();
    const u = data.session?.user;
    if (!u) return null;
    const r = (await run(sb.from('merchants').select('*').eq('owner_user_id', u.id).maybeSingle())) as Row | null;
    return r ? merchantFromRow(r) : null;
  }
  async function signInMerchant(phone: string, password: string) {
    const { syrianMobile } = await import('@/utils/phone');
    const p = syrianMobile(phone);
    if (!p) throw new ValidationError(MERCHANT_ERRORS.invalid_phone);
    const { error } = await sb.auth.signInWithPassword({ email: merchantEmail(p), password });
    if (error) throw new AuthError(/fetch/i.test(error.message) ? 'ما في اتصال' : 'الرقم أو كلمة السر غلط');
    const m = await myMerchant();
    if (!m) {
      await sb.auth.signOut();
      throw new AuthError('هالحساب مو مربوط بمتجر');
    }
    return m;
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
      const rows = (await run(sb.from('places').select('*').eq('listed', true).or(`name_ar.ilike.%${s}%,name_en.ilike.%${s}%,neighborhood.ilike.%${s}%`).limit(limit))) as Row[];
      return rows.map(placeFromRow);
    },
    async browsePlaces(category, limit = 300) {
      let q = sb.from('places').select('*').eq('listed', true).order('name_ar').limit(limit);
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
      const row = { name: m.name, contact_person: m.contactPerson, phone: m.phone, address: m.address, neighborhood: m.neighborhood, lat: m.lat, lng: m.lng, agreed_rate: m.agreedRate ?? null, notes: m.notes || null, active: m.active, place_category: m.placeCategory || 'shop', listed: m.listed !== false };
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

    // ---- promotions ----
    async listPromotions(kind) {
      const now = Date.now();
      const rows = (await run(sb.from('promotions').select('*').eq('kind', kind).eq('active', true).order('sort_order').limit(50))) as Row[];
      return rows.map(promoFromRow).filter((p) => (!p.startsAt || Date.parse(p.startsAt) <= now) && (!p.endsAt || Date.parse(p.endsAt) > now));
    },
    async listAllPromotions() {
      return ((await run(sb.from('promotions').select('*').order('kind').order('sort_order'))) as Row[]).map(promoFromRow);
    },
    async savePromotion(p) {
      const row = { kind: p.kind, title: p.title, subtitle: p.subtitle, image_url: p.imageUrl, link_url: p.linkUrl || null, place_id: p.placeId || null, price_text: p.priceText || null, starts_at: p.startsAt || null, ends_at: p.endsAt || null, active: p.active, sort_order: p.sortOrder, updated_at: new Date().toISOString() };
      const r = p.id ? ((await run(sb.from('promotions').update(row).eq('id', p.id).select().single())) as Row) : ((await run(sb.from('promotions').insert(row).select().single())) as Row);
      return promoFromRow(r);
    },
    async deletePromotion(id) {
      await run(sb.from('promotions').delete().eq('id', id));
    },
    async uploadImage(file, name) {
      const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
      const path = `promos/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${name.replace(/[^a-z0-9]/gi, '').slice(0, 20) || 'img'}.${ext}`;
      const { error } = await sb.storage.from('media').upload(path, file, { contentType: file.type || 'image/jpeg', upsert: false });
      if (error) throw mapError(error);
      return sb.storage.from('media').getPublicUrl(path).data.publicUrl;
    },

    // ---- notifications ----
    async listNotifications() {
      return ((await run(sb.from('customer_notifications').select('*').order('created_at', { ascending: false }).limit(50))) as Row[]).map(notifFromRow);
    },
    async listSentNotifications() {
      const rows = (await run(sb.from('customer_notifications').select('*, customer_profiles(phone)').order('created_at', { ascending: false }).limit(200))) as Row[];
      return rows.map((r) => ({ ...notifFromRow(r), phone: r.customer_profiles?.phone }));
    },
    async sendNotification(n) {
      if (n.title.trim().length < 2) throw new ValidationError('اكتب عنوان الإشعار');
      let accountId: string | null = null;
      if (n.phone) {
        const { syrianMobile } = await import('@/utils/phone');
        const p = syrianMobile(n.phone);
        const r = p ? ((await run(sb.from('customer_profiles').select('id').eq('phone', p).maybeSingle())) as Row | null) : null;
        if (!r) throw new ValidationError('ما في زبون مسجّل بهالرقم');
        accountId = r.id;
      }
      const { data } = await sb.auth.getUser();
      await run(sb.from('customer_notifications').insert({ account_id: accountId, kind: accountId ? 'direct' : 'broadcast', title: n.title.trim(), body: n.body.trim(), link: n.link || null, image_url: n.imageUrl || null, created_by: data.user?.id ?? null }));
    },
    async deleteNotification(id) {
      await run(sb.from('customer_notifications').delete().eq('id', id));
    },

    // ---- customer accounts ----
    async requestOtp(phone) {
      const r = await phoneAuth({ action: 'send', phone });
      return { devCode: r.devCode || undefined };
    },
    async verifyOtp(phone, code) {
      const r = await phoneAuth({ action: 'verify', phone, code });
      const { error } = await sb.auth.verifyOtp({ type: 'magiclink', token_hash: r.tokenHash });
      if (error) throw new AuthError('ما قدرنا نكمّل تسجيل الدخول، جرّب كمان مرة');
      const c = await customer();
      if (!c) throw new AuthError('ما قدرنا نكمّل تسجيل الدخول، جرّب كمان مرة');
      return c;
    },
    currentCustomer: () => customer().catch(() => null),
    async updateCustomerName(name) {
      const c = await mustCustomer();
      const r = (await run(sb.from('customer_profiles').update({ name: name.trim().slice(0, 80) }).eq('id', c.id).select('id, phone, name').single())) as Row;
      return { id: r.id, phone: r.phone, name: r.name };
    },
    async customerSignOut() {
      await sb.auth.signOut();
    },
    async listAddresses() {
      await mustCustomer();
      return ((await run(sb.from('customer_addresses').select('*').order('created_at'))) as Row[]).map(addressFromRow);
    },
    async saveAddress(a) {
      const c = await mustCustomer();
      const row = { account_id: c.id, kind: a.kind, label: a.label.trim().slice(0, 40), neighborhood: a.neighborhood.trim().slice(0, 80), street: a.street.trim().slice(0, 120), details: a.details.trim().slice(0, 300), lat: a.lat, lng: a.lng, updated_at: new Date().toISOString() };
      const r = a.id ? ((await run(sb.from('customer_addresses').update(row).eq('id', a.id).select().single())) as Row) : ((await run(sb.from('customer_addresses').insert(row).select().single())) as Row);
      return addressFromRow(r);
    },
    async deleteAddress(id) {
      await run(sb.from('customer_addresses').delete().eq('id', id));
    },
    async getMyOrders() {
      if (!(await customer())) return [];
      return ((await run(sb.rpc('get_my_orders'))) as GuestOrderView[]) || [];
    },

    // ---- marketplace ----
    async listStores() {
      return (((await run(sb.rpc('list_stores'))) as Row[]) || []).map(storeFromJson);
    },
    async getStore(id) {
      const s = (await run(sb.rpc('get_store', { p_id: id }))) as Row | null;
      if (!s) return null;
      const products = ((await run(sb.from('products').select('*').eq('merchant_id', id).order('sort_order').order('name').limit(500))) as Row[]).map(productFromRow);
      return { store: storeFromJson(s), products };
    },
    async searchProducts(query, limit = 20) {
      const s = query.trim().replace(/[%_,()]/g, ' ');
      if (!s) return [];
      const [rows, stores] = await Promise.all([
        run(sb.from('products').select('*').eq('available', true).or(`name.ilike.%${s}%,section.ilike.%${s}%`).limit(limit * 2)) as Promise<Row[]>,
        run(sb.rpc('list_stores')).then((r) => ((r as Row[]) || []).map(storeFromJson)),
      ]);
      const names = new Map(stores.map((x) => [x.id, x.name]));
      return rows.map(productFromRow).filter((p) => names.has(p.merchantId)).slice(0, limit).map((p) => ({ ...p, storeName: names.get(p.merchantId)! }));
    },
    async createCartOrder(input: CartOrderInput) {
      const res = (await run(sb.rpc('create_cart_order', { p: input }))) as Row;
      const now = new Date().toISOString();
      const order: Order = {
        id: res.id,
        ref: res.ref,
        createdAt: now,
        updatedAt: now,
        categoryId: null,
        categoryName: 'طلب من متجر',
        categoryKind: 'shop',
        pickup: { name: '', phone: '', neighborhood: '', street: '', details: '' },
        dropoff: { name: input.customer.name, phone: input.customer.phone, neighborhood: input.dropoff.neighborhood, street: input.dropoff.street, details: input.dropoff.details },
        schedule: { mode: 'asap', pickupStart: null, pickupEnd: null, deadlineAt: null },
        details: { description: '', size: 'small', fragile: false, feePayer: 'customer', notes: input.notes },
        customer: input.customer,
        status: 'pending',
        history: [{ status: 'pending', at: now }],
        fee: null,
        feePaid: false,
        collectedCash: false,
        currency: '',
      };
      return { id: res.id, ref: res.ref, accessToken: res.accessToken, duplicate: !!res.duplicate, order, itemsTotal: Number(res.itemsTotal ?? 0) };
    },

    merchantSignIn: signInMerchant,
    async merchantRegister(r) {
      await merchantAccount({ action: 'register', ...r });
      return signInMerchant(r.phone, r.password);
    },
    currentMerchant: () => myMerchant().catch(() => null),
    async merchantSignOut() {
      await sb.auth.signOut();
    },
    async saveStoreProfile(id, p) {
      if (p.name.trim().length < 2) throw new ValidationError('اكتب اسم المتجر');
      const row = { name: p.name.trim().slice(0, 120), description: p.description.trim().slice(0, 1000), logo_url: p.logoUrl, cover_url: p.coverUrl, phone: p.phone.trim(), contact_person: p.contactPerson.trim(), neighborhood: p.neighborhood.trim(), address: p.address.trim(), lat: p.lat, lng: p.lng, place_category: p.placeCategory || 'shop', is_open: p.isOpen };
      return merchantFromRow((await run(sb.from('merchants').update(row).eq('id', id).select().single())) as Row);
    },
    async listProducts(merchantId) {
      return ((await run(sb.from('products').select('*').eq('merchant_id', merchantId).order('sort_order').order('name'))) as Row[]).map(productFromRow);
    },
    async saveProduct(p) {
      if (!p.name.trim()) throw new ValidationError('اكتب اسم المنتج');
      if (!(p.price >= 0)) throw new ValidationError('السعر مو صحيح');
      const row = { merchant_id: p.merchantId, name: p.name.trim().slice(0, 120), description: p.description.trim().slice(0, 1000), price: p.price, image_url: p.imageUrl, section: p.section.trim().slice(0, 60), available: p.available, sort_order: p.sortOrder, updated_at: new Date().toISOString() };
      const r = p.id ? ((await run(sb.from('products').update(row).eq('id', p.id).select().single())) as Row) : ((await run(sb.from('products').insert(row).select().single())) as Row);
      return productFromRow(r);
    },
    async deleteProduct(id) {
      await run(sb.from('products').delete().eq('id', id));
    },
    async listMerchantOrders(merchantId) {
      const rows = ((await run(sb.rpc('merchant_orders', { p_merchant: merchantId ?? null }))) as Row[]) || [];
      return rows.map((r): MerchantOrder => ({ ...(r as MerchantOrder), itemsTotal: Number(r.itemsTotal ?? 0), items: (r.items || []).map((i: Row) => ({ ...i, price: Number(i.price) })) }));
    },
    async setMerchantOrderState(orderId, state) {
      await run(sb.rpc('merchant_set_state', { p_order: orderId, p_state: state }));
    },
    async setMerchantLogin(merchantId, phone, password) {
      await merchantAccount({ action: 'set_login', merchantId, phone, password });
    },
    async uploadStoreImage(file, name) {
      const { data } = await sb.auth.getSession();
      const uid = data.session?.user.id;
      const mine = uid ? await myMerchant() : null;
      const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
      const base = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${name.replace(/[^a-z0-9]/gi, '').slice(0, 20) || 'img'}.${ext}`;
      const path = mine ? `m/${uid}/${base}` : `stores/${base}`;
      const { error } = await sb.storage.from('media').upload(path, file, { contentType: file.type || 'image/jpeg', upsert: false });
      if (error) throw mapError(error);
      return sb.storage.from('media').getPublicUrl(path).data.publicUrl;
    },
  };
}
