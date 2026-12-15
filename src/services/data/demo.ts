import type {
  CartOrderInput,
  MerchantOrder,
  MerchantOrderState,
  OrderItem,
  Product,
  Store,
  AppNotification,
  AuditEntry,
  CustomerAccount,
  CustomerAddress,
  Promotion,
  BusinessSettings,
  CreatedOrder,
  Driver,
  DriverAvailability,
  GuestOrderView,
  LedgerEntry,
  Merchant,
  NewOrderInput,
  Order,
  OrderStatus,
  Place,
  PlaceCategoryDef,
  PublicMerchant,
  ServiceCategory,
  StaffUser,
} from '@/types/domain';
import { DEFAULT_CATEGORIES, DEFAULT_PLACE_CATEGORIES, DEFAULT_SETTINGS, IDLIB_CENTER } from '@/config/defaults';

import { canTransition } from '@/features/orders/status';
import { randomToken, sha256Hex, stopSummary, uuid } from '@/utils/format';
import { syrianMobile } from '@/utils/phone';
import { AuthError, NetworkError, RateLimitError, ValidationError, type DataProvider } from './types';
import { formatRef, toGuestView, validateAndBuild } from './orderFactory';
import { computeServiceStatus } from './serviceStatus';
import { addDays, businessToday, zonedToUtc } from '@/utils/time';
import { resolveSchedule } from '@/features/booking/schema';

/**
 * DEMO BACKEND
 * Simulates a server inside this browser's localStorage so the whole product
 * can be tried without any account. All seeded records are labelled
 * "تجريبي". Nothing leaves the device. Not for real customers.
 */

const DB_KEY = 'wassilli.demo.db.v1';
const SESSION_KEY = 'wassilli.demo.session';
const CUSTOMER_KEY = 'wassilli.demo.customer';
const MERCHANT_KEY = 'wassilli.demo.merchant';
export const DEMO_MERCHANT = { phone: '0933000000', password: 'demo1234' };
export const DEMO_CREDENTIALS = { email: 'demo@wassilli.app', password: 'demo1234' };

interface DemoDb {
  seq: number;
  settings: BusinessSettings;
  categories: ServiceCategory[];
  orders: (Order & { accessTokenHash: string; idempotencyKey: string })[];
  drivers: Driver[];
  places: Place[];
  placeCategories?: PlaceCategoryDef[];
  merchants: Merchant[];
  ledger: LedgerEntry[];
  audit: AuditEntry[];
  rate: { phone: string; at: number }[];
  promotions?: Promotion[];
  notifications?: (AppNotification & { accountId?: string | null })[];
  customers?: (CustomerAccount & { addresses: CustomerAddress[] })[];
  otps?: { phone: string; code: string; at: number; attempts: number }[];
  orderAccounts?: Record<string, string>;
  products?: Product[];
  merchantPasswords?: Record<string, string>;
  marketSeeded?: boolean;
}

const DEMO_TAG = '[تجريبي]';

function offset(dLat: number, dLng: number) {
  return { lat: +(IDLIB_CENTER.lat + dLat).toFixed(6), lng: +(IDLIB_CENTER.lng + dLng).toFixed(6) };
}

function seed(): DemoDb {
  const now = new Date();
  const iso = now.toISOString();
  const categories = DEFAULT_CATEGORIES.map((c) => ({ ...c, id: uuid() }));
  const driver: Driver = { id: uuid(), name: 'المندوب (تجريبي)', phone: '', availability: 'available', active: true, vehicle: 'موتور' };
  // Generic, clearly-labelled demo places – NOT real businesses.
  const placeDefs: [string, Place['category'], number, number][] = [
    ['صيدلية تجريبية', 'pharmacy', 0.004, 0.003],
    ['مخبر تحاليل تجريبي', 'lab', -0.003, 0.005],
    ['مطعم تجريبي', 'restaurant', 0.002, -0.006],
    ['مكتب شي إن تجريبي', 'shein', -0.005, -0.002],
    ['سوبرماركت تجريبي', 'supermarket', 0.006, 0.001],
    ['ساحة عامة (مثال)', 'landmark', 0.0, 0.0],
  ];
  const places: Place[] = placeDefs.map(([n, c, a, b]) => ({
    id: uuid(),
    nameAr: `${n} ${DEMO_TAG}`,
    category: c,
    address: 'عنوان تجريبي — للتجربة فقط',
    neighborhood: 'حي تجريبي',
    ...offset(a, b),
    phone: '',
    openingHours: '9:00 - 21:00',
    verification: 'demo',
    lastVerifiedAt: null,
  }));
  const merchant: Merchant = {
    id: uuid(),
    publicId: 'demo-' + randomToken(6),
    name: `محل تجريبي ${DEMO_TAG}`,
    contactPerson: 'صاحب المحل (تجريبي)',
    phone: '0933000000',
    address: 'عنوان تجريبي قرب الساحة',
    neighborhood: 'حي تجريبي',
    ...offset(0.003, -0.004),
    agreedRate: null,
    notes: 'محل وهمي لتجربة رابط الحجز و QR',
    active: true,
    isDemo: true,
    createdAt: iso,
  };
  const today = businessToday(now);
  const tomorrow = addDays(today, 1);
  const mk = (n: number, status: OrderStatus, opts: Partial<Order> & { sched?: [string, string, string, string?] } = {}): DemoDb['orders'][number] => {
    const created = new Date(now.getTime() - (10 - n) * 40 * 60_000).toISOString();
    const schedule = opts.sched
      ? resolveSchedule({ mode: 'scheduled', date: opts.sched[0], earliest: opts.sched[1], latest: opts.sched[2], deadline: opts.sched[3] })
      : { mode: 'asap' as const, pickupStart: null, pickupEnd: null, deadlineAt: null };
    const history = [{ status: 'pending' as OrderStatus, at: created }];
    if (status !== 'pending') history.push({ status, at: new Date(new Date(created).getTime() + 20 * 60_000).toISOString() });
    return {
      id: uuid(),
      ref: formatRef(n),
      createdAt: created,
      updatedAt: created,
      categoryId: categories[n % 4].id,
      categoryName: categories[n % 4].name,
      categoryKind: categories[n % 4].kind,
      pickup: { name: `مرسل تجريبي ${n}`, phone: '0933000001', neighborhood: 'حي تجريبي', street: 'قرب معلم تجريبي', details: 'بناء تجريبي', ...offset(0.004 - n * 0.001, 0.002) },
      dropoff: { name: `مستلم تجريبي ${n}`, phone: '0933000002', neighborhood: 'حي تجريبي آخر', street: 'شارع تجريبي', details: 'الطابق الثاني', ...offset(-0.003 + n * 0.0007, -0.004) },
      schedule,
      details: { description: 'غرض تجريبي', size: 'small', fragile: false, feePayer: 'sender', weightKg: null, collectAmount: null, purchaseAmount: null, notes: '' },
      customer: { name: `زبون تجريبي ${n}`, phone: '963933000003' },
      merchantId: null,
      status,
      history,
      fee: status === 'pending' ? null : null,
      feePaid: false,
      collectedCash: false,
      currency: DEFAULT_SETTINGS.currency.label,
      driverId: driver.id,
      whatsappOpenedAt: null,
      accessTokenHash: 'demo-seed-no-guest-access',
      idempotencyKey: uuid(),
      ...opts,
    };
  };
  const orders = [
    mk(1, 'pending'),
    mk(2, 'confirmed'),
    mk(3, 'in_transit'),
    mk(4, 'pending', { sched: [tomorrow, '10:00', '11:00', '12:00'] }),
    mk(5, 'confirmed', { sched: [tomorrow, '10:30', '11:30', '13:00'] }),
  ];
  const db: DemoDb = {
    seq: 5,
    settings: { ...DEFAULT_SETTINGS },
    categories,
    orders,
    drivers: [driver],
    places,
    placeCategories: DEFAULT_PLACE_CATEGORIES.map((c) => ({ ...c })),
    merchants: [merchant],
    ledger: [],
    audit: [],
    rate: [],
    ...extrasSeed(),
  };
  syncMerchantPlace(db, merchant);
  return db;
}

/** Clearly labelled demo banners/offers. Images are inline SVG, no network. */
function demoImage(bg: string, text: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="600"><rect width="1200" height="600" fill="${bg}"/><text x="600" y="320" font-family="sans-serif" font-size="72" font-weight="700" fill="#fff" text-anchor="middle">${text}</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
function extrasSeed(): Pick<DemoDb, 'promotions' | 'notifications' | 'customers' | 'otps' | 'orderAccounts'> {
  const iso = new Date().toISOString();
  return {
    promotions: [
      { id: uuid(), kind: 'banner', title: 'توصيل سريع بإدلب', subtitle: 'من باب لباب', imageUrl: demoImage('#16A34A', 'وصّللي — بانر تجريبي'), linkUrl: '/book', active: true, sortOrder: 1 },
      { id: uuid(), kind: 'banner', title: 'احجز موعد لبكرا', subtitle: '', imageUrl: demoImage('#17212B', 'احجز موعد مسبق'), linkUrl: '/book?schedule=1', active: true, sortOrder: 2 },
      { id: uuid(), kind: 'offer', title: `خصم على أول توصيل ${DEMO_TAG}`, subtitle: 'عرض تجريبي للتجربة فقط', imageUrl: demoImage('#F59E0B', 'عرض تجريبي'), priceText: '٢٠٪ خصم', active: true, sortOrder: 1 },
    ],
    notifications: [{ id: uuid(), kind: 'broadcast', title: 'أهلاً فيك بوصّللي 👋', body: 'هاد إشعار تجريبي. الإدارة فيها تبعت إشعارات لكل الزبائن من لوحة التحكم.', createdAt: iso, accountId: null }],
    customers: [],
    otps: [],
    orderAccounts: {},
  };
}

function extras(db: DemoDb) {
  if (!db.promotions) Object.assign(db, extrasSeed());
  return db as Required<DemoDb>;
}

function currentCustomerId(): string | null {
  return localStorage.getItem(CUSTOMER_KEY);
}

function requireCustomer(db: DemoDb) {
  const id = currentCustomerId();
  const c = id ? extras(db).customers.find((x) => x.id === id) : null;
  if (!c) throw new AuthError('سجّل دخول أول');
  return c;
}

const promoLive = (p: Promotion, now = Date.now()) => p.active && (!p.startsAt || Date.parse(p.startsAt) <= now) && (!p.endsAt || Date.parse(p.endsAt) > now);

function load(): DemoDb {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) return JSON.parse(raw) as DemoDb;
  } catch {
    /* corrupted – reseed */
  }
  const db = seed();
  save(db);
  return db;
}
function save(db: DemoDb) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

const clone = <T,>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

async function net<T>(fn: () => T | Promise<T>, latency = 250): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new NetworkError();
  await new Promise((r) => setTimeout(r, latency));
  return clone(await fn());
}

export function resetDemoData() {
  localStorage.removeItem(DB_KEY);
}

function requireStaff(): StaffUser {
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) throw new AuthError();
  return JSON.parse(raw) as StaffUser;
}

function audit(db: DemoDb, action: string, entity: string, entityId?: string) {
  const u = localStorage.getItem(SESSION_KEY);
  db.audit.unshift({ id: uuid(), at: new Date().toISOString(), actor: u ? (JSON.parse(u) as StaffUser).email : 'system', action, entity, entityId });
  db.audit = db.audit.slice(0, 500);
}

/** Same rule as the DB trigger: every merchant has one linked directory entry. */
function syncMerchantPlace(db: DemoDb, m: Merchant) {
  const fields = { nameAr: m.name, category: m.placeCategory || 'shop', address: m.address, neighborhood: m.neighborhood, lat: m.lat, lng: m.lng, listed: m.active && m.listed !== false, merchantId: m.id };
  const p = db.places.find((x) => x.merchantId === m.id);
  if (p) Object.assign(p, fields);
  else db.places.unshift({ id: uuid(), phone: '', openingHours: '', verification: 'verified', lastVerifiedAt: new Date().toISOString(), ...fields });
}

const cats = (db: DemoDb): PlaceCategoryDef[] => {
  if (!db.placeCategories) db.placeCategories = DEFAULT_PLACE_CATEGORIES.map((c) => ({ ...c }));
  return [...db.placeCategories].sort((a, b) => a.sortOrder - b.sortOrder);
};

export function createDemoProvider(opts: { latency?: number } = {}): DataProvider {
  const L = opts.latency ?? 250;
  const withDb = <T,>(fn: (db: DemoDb) => T, latency = L) =>
    net(() => {
      const db = load();
      const r = fn(db);
      save(db);
      return r;
    }, latency);

  const staff = <T,>(fn: (db: DemoDb) => T) =>
    withDb((db) => {
      requireStaff();
      return fn(db);
    });

  function mutateOrder(db: DemoDb, id: string, fn: (o: DemoDb['orders'][number]) => void): Order {
    const o = db.orders.find((x) => x.id === id);
    if (!o) throw new ValidationError('الطلب مو موجود');
    fn(o);
    o.updatedAt = new Date().toISOString();
    const { accessTokenHash: _a, idempotencyKey: _i, ...pub } = o;
    return pub;
  }
  const strip = (o: DemoDb['orders'][number]): Order => {
    const { accessTokenHash: _a, idempotencyKey: _i, ...pub } = o;
    return pub;
  };

  const api: DataProvider = {
    kind: 'demo',
    getSettings: () => withDb((db) => ({ ...db.settings, whatsappNumber: db.settings.whatsappNumber || DEFAULT_SETTINGS.whatsappNumber, contactPhone: db.settings.contactPhone || DEFAULT_SETTINGS.contactPhone }), 0),
    listCategories: (all = false) =>
      withDb((db) => db.categories.filter((c) => all || c.active).sort((a, b) => a.sortOrder - b.sortOrder), 0),
    getServiceStatus: () => withDb((db) => computeServiceStatus(db.settings, db.drivers), 0),
    searchPlaces: (q, limit = 8) =>
      withDb((db) => {
        const s = q.trim().toLowerCase();
        if (!s) return [];
        return db.places.filter((p) => p.listed !== false && (p.nameAr.toLowerCase().includes(s) || (p.nameEn || '').toLowerCase().includes(s) || (p.neighborhood || '').includes(s))).slice(0, limit);
      }, 60),
    browsePlaces: (category, limit = 200) =>
      withDb((db) => {
        const hidden = new Set(cats(db).filter((c) => !c.active).map((c) => c.id));
        return db.places
          .filter((p) => p.listed !== false && !hidden.has(p.category) && (!category || p.category === category))
          .sort((a, b) => a.nameAr.localeCompare(b.nameAr, 'ar'))
          .slice(0, limit);
      }, 60),
    listPlaceCategories: (all = false) => withDb((db) => cats(db).filter((c) => all || c.active), 0),
    getPublicMerchant: (publicId) =>
      withDb((db): PublicMerchant | null => {
        const m = db.merchants.find((x) => x.publicId === publicId && x.active);
        return m ? { publicId: m.publicId, name: m.name, pickupSummary: [m.neighborhood, m.address].filter(Boolean).join('، '), hasLocation: m.lat != null } : null;
      }),

    async createOrder(input: NewOrderInput): Promise<CreatedOrder> {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new NetworkError();
      const token = randomToken(24);
      const hash = await sha256Hex(token);
      return withDb((db) => {
        const existing = db.orders.find((o) => o.idempotencyKey === input.idempotencyKey);
        if (existing) {
          // Same submission retried: return the original order, don't duplicate.
          return { id: existing.id, ref: existing.ref, accessToken: '', duplicate: true, order: strip(existing) };
        }
        const now = Date.now();
        db.rate = db.rate.filter((r) => now - r.at < 3600_000);
        const merchant = input.merchantPublicId ? db.merchants.find((m) => m.publicId === input.merchantPublicId && m.active) ?? null : null;
        const built = validateAndBuild(input, { settings: db.settings, categories: db.categories, merchant });
        if (db.rate.filter((r) => r.phone === built.customer.phone).length >= 5) throw new RateLimitError();
        db.rate.push({ phone: built.customer.phone, at: now });
        db.seq += 1;
        const iso = new Date().toISOString();
        const order = { ...built, id: uuid(), ref: formatRef(db.seq), createdAt: iso, updatedAt: iso, history: [{ status: 'pending' as OrderStatus, at: iso }], driverId: db.drivers[0]?.id ?? null };
        db.orders.unshift({ ...order, accessTokenHash: hash, idempotencyKey: input.idempotencyKey });
        const acc = currentCustomerId();
        if (acc && extras(db).customers.some((c) => c.id === acc)) extras(db).orderAccounts[order.id] = acc;
        return { id: order.id, ref: order.ref, accessToken: token, duplicate: false, order };
      });
    },

    async getGuestOrders(tokens: string[]): Promise<GuestOrderView[]> {
      const hashes = await Promise.all(tokens.slice(0, 50).map(sha256Hex));
      return withDb((db) => db.orders.filter((o) => hashes.includes(o.accessTokenHash)).map(toGuestView), 120);
    },
    async markWhatsAppOpened(orderId, token) {
      const hash = await sha256Hex(token);
      await withDb((db) => {
        const o = db.orders.find((x) => x.id === orderId && x.accessTokenHash === hash);
        if (o && !o.whatsappOpenedAt) o.whatsappOpenedAt = new Date().toISOString();
      }, 0);
    },
    async cancelGuestOrder(orderId, token) {
      const hash = await sha256Hex(token);
      await withDb((db) => {
        const o = db.orders.find((x) => x.id === orderId && x.accessTokenHash === hash);
        if (!o) throw new ValidationError('الطلب مو موجود');
        if (o.status !== 'pending') throw new ValidationError('ما فيك تلغي الطلب بعد ما تأكد، تواصل معنا');
        o.status = 'cancelled';
        o.cancelReason = 'ألغاه الزبون';
        o.history.push({ status: 'cancelled', at: new Date().toISOString(), note: 'ألغاه الزبون', by: 'customer' });
      });
    },

    signIn: (email, password) =>
      net(() => {
        if (email.trim().toLowerCase() !== DEMO_CREDENTIALS.email || password !== DEMO_CREDENTIALS.password) throw new AuthError('بيانات الدخول غلط');
        const user: StaffUser = { id: 'demo-owner', email: DEMO_CREDENTIALS.email, displayName: 'صاحب الشغل (تجريبي)', roles: ['owner', 'courier'] };
        localStorage.setItem(SESSION_KEY, JSON.stringify(user));
        return user;
      }, 400),
    signOut: async () => localStorage.removeItem(SESSION_KEY),
    currentUser: async () => {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? (JSON.parse(raw) as StaffUser) : null;
    },

    listOrders: () => staff((db) => db.orders.map(strip).sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
    getOrder: (id) => staff((db) => {
      const o = db.orders.find((x) => x.id === id);
      return o ? strip(o) : null;
    }),
    updateOrderStatus: (id, status, note) =>
      staff((db) => {
        const r = mutateOrder(db, id, (o) => {
          if (!canTransition(o.status, status)) throw new ValidationError('ما فيك تنقل الطلب لهالحالة');
          o.status = status;
          if (status === 'cancelled' || status === 'rejected') o.cancelReason = note;
          o.history.push({ status, at: new Date().toISOString(), note, by: requireStaff().email });
          const acc = extras(db).orderAccounts[o.id];
          const title = ORDER_NOTIFY[status];
          if (acc && title) extras(db).notifications.unshift({ id: uuid(), kind: 'order', title, body: `طلب رقم ${o.ref}`, link: '/my-orders', createdAt: new Date().toISOString(), accountId: acc });
        });
        audit(db, `status:${status}`, 'order', id);
        return r;
      }),
    setOrderFee: (id, fee) =>
      staff((db) => {
        if (!(fee >= 0)) throw new ValidationError('الأجرة مو صحيحة');
        const r = mutateOrder(db, id, (o) => {
          if (o.feePaid) throw new ValidationError('الأجرة مدفوعة، ما فيك تغيّرها');
          o.fee = fee;
        });
        audit(db, 'set_fee', 'order', id);
        return r;
      }),
    markFeePaid: (id) =>
      staff((db) => {
        const r = mutateOrder(db, id, (o) => {
          if (o.fee == null) throw new ValidationError('حدد الأجرة أول');
          if (o.feePaid) return;
          o.feePaid = true;
          db.ledger.unshift({ id: uuid(), type: 'delivery_fee', amount: o.fee, date: new Date().toISOString(), orderId: o.id, orderRef: o.ref, merchantId: o.merchantId, note: '', createdAt: new Date().toISOString() });
        });
        audit(db, 'fee_paid', 'order', id);
        return r;
      }),
    markCashCollected: (id) =>
      staff((db) => {
        const r = mutateOrder(db, id, (o) => {
          const amt = o.details.collectAmount;
          if (!amt) throw new ValidationError('ما في مبلغ للتحصيل بهالطلب');
          if (o.collectedCash) return;
          o.collectedCash = true;
          db.ledger.unshift({ id: uuid(), type: 'cod_collected', amount: amt, date: new Date().toISOString(), orderId: o.id, orderRef: o.ref, merchantId: o.merchantId, note: 'تحصيل عند التسليم', createdAt: new Date().toISOString() });
        });
        audit(db, 'cod_collected', 'order', id);
        return r;
      }),

    saveSettings: (s) =>
      staff((db) => {
        db.settings = s;
        audit(db, 'update', 'business_settings');
      }),
    saveCategory: (c) =>
      staff((db) => {
        const i = db.categories.findIndex((x) => x.id === c.id);
        if (i >= 0) db.categories[i] = c;
        else db.categories.push({ ...c, id: c.id || uuid() });
        audit(db, i >= 0 ? 'update' : 'create', 'service_category', c.id);
        return i >= 0 ? c : db.categories[db.categories.length - 1];
      }),
    deleteCategory: (id) =>
      staff((db) => {
        db.categories = db.categories.filter((c) => c.id !== id);
        audit(db, 'delete', 'service_category', id);
      }),

    listDrivers: () => staff((db) => db.drivers),
    saveDriver: (d) =>
      staff((db) => {
        const i = db.drivers.findIndex((x) => x.id === d.id);
        const v = { ...d, id: d.id || uuid() };
        if (i >= 0) db.drivers[i] = v;
        else db.drivers.push(v);
        audit(db, 'save', 'driver', v.id);
        return v;
      }),
    setDriverAvailability: (id, a: DriverAvailability) =>
      staff((db) => {
        const d = db.drivers.find((x) => x.id === id);
        if (d) d.availability = a;
      }),

    listPlaces: () => staff((db) => db.places),
    savePlace: (p) =>
      staff((db) => {
        const v = { ...p, id: p.id || uuid() };
        const i = db.places.findIndex((x) => x.id === v.id);
        if (i >= 0) db.places[i] = v;
        else db.places.unshift(v);
        audit(db, 'save', 'place', v.id);
        return v;
      }),
    deletePlace: (id) =>
      staff((db) => {
        db.places = db.places.filter((p) => p.id !== id);
        audit(db, 'delete', 'place', id);
      }),

    savePlaceCategory: (c) =>
      staff((db) => {
        const list = cats(db);
        const v = { ...c, id: c.id || `c_${randomToken(4)}` };
        const i = list.findIndex((x) => x.id === v.id);
        if (i >= 0) list[i] = v;
        else list.push(v);
        db.placeCategories = list;
        audit(db, i >= 0 ? 'update' : 'create', 'place_category', v.id);
        return v;
      }),
    deletePlaceCategory: (id) =>
      staff((db) => {
        if (db.places.some((p) => p.category === id)) throw new ValidationError('في أماكن بهالتصنيف. انقلها لتصنيف تاني أو وقّف التصنيف بدل الحذف.');
        db.placeCategories = cats(db).filter((c) => c.id !== id);
        audit(db, 'delete', 'place_category', id);
      }),

    listMerchants: () => staff((db) => db.merchants),
    saveMerchant: (m) =>
      staff((db) => {
        const v = { ...m, id: m.id || uuid(), publicId: m.publicId || randomToken(9), createdAt: m.createdAt || new Date().toISOString() };
        const i = db.merchants.findIndex((x) => x.id === v.id);
        if (i >= 0) db.merchants[i] = v;
        else db.merchants.unshift(v);
        syncMerchantPlace(db, v);
        audit(db, 'save', 'merchant', v.id);
        return v;
      }),

    listLedger: () => staff((db) => db.ledger),
    addLedger: (e) =>
      staff((db) => {
        if (!(e.amount > 0)) throw new ValidationError('المبلغ لازم يكون أكبر من صفر');
        const v: LedgerEntry = { ...e, id: uuid(), createdAt: new Date().toISOString() };
        db.ledger.unshift(v);
        audit(db, `ledger:${e.type}`, 'ledger', v.id);
        return v;
      }),
    deleteLedger: (id) =>
      staff((db) => {
        db.ledger = db.ledger.filter((x) => x.id !== id);
        audit(db, 'delete', 'ledger', id);
      }),
    listAudit: () => staff((db) => db.audit),

    // ---- promotions ----
    listPromotions: (kind) => withDb((db) => extras(db).promotions.filter((p) => p.kind === kind && promoLive(p)).sort((a, b) => a.sortOrder - b.sortOrder), 0),
    listAllPromotions: () => staff((db) => [...extras(db).promotions].sort((a, b) => a.kind.localeCompare(b.kind) || a.sortOrder - b.sortOrder)),
    savePromotion: (p) =>
      staff((db) => {
        const list = extras(db).promotions;
        const v = { ...p, id: p.id || uuid() };
        const i = list.findIndex((x) => x.id === v.id);
        if (i >= 0) list[i] = v;
        else list.push(v);
        audit(db, 'save', 'promotion', v.id);
        return v;
      }),
    deletePromotion: (id) =>
      staff((db) => {
        db.promotions = extras(db).promotions.filter((p) => p.id !== id);
        audit(db, 'delete', 'promotion', id);
      }),
    uploadImage: async (file) => {
      requireStaff();
      return await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(new ValidationError('ما قدرنا نقرأ الصورة'));
        r.readAsDataURL(file);
      });
    },

    // ---- notifications ----
    listNotifications: () =>
      withDb((db) => {
        const acc = currentCustomerId();
        return extras(db)
          .notifications.filter((n) => !n.accountId || n.accountId === acc)
          .map(({ accountId: _a, ...n }) => n);
      }, 0),
    listSentNotifications: () =>
      staff((db) =>
        extras(db).notifications.map(({ accountId, ...n }) => ({ ...n, phone: accountId ? extras(db).customers.find((c) => c.id === accountId)?.phone : undefined })),
      ),
    sendNotification: (n) =>
      staff((db) => {
        if (n.title.trim().length < 2) throw new ValidationError('اكتب عنوان الإشعار');
        let accountId: string | null = null;
        if (n.phone) {
          const p = syrianMobile(n.phone);
          const c = extras(db).customers.find((x) => x.phone === p);
          if (!c) throw new ValidationError('ما في زبون مسجّل بهالرقم');
          accountId = c.id;
        }
        extras(db).notifications.unshift({ id: uuid(), kind: accountId ? 'direct' : 'broadcast', title: n.title.trim(), body: n.body.trim(), link: n.link || null, imageUrl: n.imageUrl || null, createdAt: new Date().toISOString(), accountId });
        audit(db, 'send', 'notification');
      }),
    deleteNotification: (id) =>
      staff((db) => {
        db.notifications = extras(db).notifications.filter((n) => n.id !== id);
      }),

    // ---- customer accounts ----
    requestOtp: (phone) =>
      withDb((db) => {
        const p = syrianMobile(phone);
        if (!p) throw new ValidationError('اكتب رقم موبايل سوري صحيح (09XXXXXXXX)');
        const now = Date.now();
        const e = extras(db);
        e.otps = e.otps.filter((o) => now - o.at < 600_000);
        if (e.otps.filter((o) => o.phone === p).length >= 3) throw new RateLimitError();
        const code = String(Math.floor(100000 + Math.random() * 900000));
        e.otps.push({ phone: p, code, at: now, attempts: 0 });
        return { devCode: code };
      }),
    verifyOtp: (phone, code) =>
      withDb((db) => {
        const p = syrianMobile(phone);
        const e = extras(db);
        const o = [...e.otps].reverse().find((x) => x.phone === p && Date.now() - x.at < 600_000);
        if (!o || o.attempts >= 5) throw new ValidationError('الكود انتهى، اطلب كود جديد');
        o.attempts += 1;
        if (o.code !== code.trim()) throw new ValidationError('الكود غلط');
        e.otps = e.otps.filter((x) => x !== o);
        let c = e.customers.find((x) => x.phone === p);
        if (!c) {
          c = { id: uuid(), phone: p, name: '', addresses: [] };
          e.customers.push(c);
        }
        localStorage.setItem(CUSTOMER_KEY, c.id);
        return { id: c.id, phone: c.phone, name: c.name };
      }, 300),
    currentCustomer: () =>
      withDb((db) => {
        const id = currentCustomerId();
        const c = id ? extras(db).customers.find((x) => x.id === id) : null;
        return c ? { id: c.id, phone: c.phone, name: c.name } : null;
      }, 0),
    updateCustomerName: (name) =>
      withDb((db) => {
        const c = requireCustomer(db);
        c.name = name.trim().slice(0, 80);
        return { id: c.id, phone: c.phone, name: c.name };
      }),
    customerSignOut: async () => localStorage.removeItem(CUSTOMER_KEY),
    listAddresses: () => withDb((db) => requireCustomer(db).addresses, 0),
    saveAddress: (a) =>
      withDb((db) => {
        const c = requireCustomer(db);
        const v = { ...a, id: a.id || uuid() };
        const i = c.addresses.findIndex((x) => x.id === v.id);
        if (i >= 0) c.addresses[i] = v;
        else {
          if (c.addresses.length >= 20) throw new ValidationError('وصلت للحد الأقصى من العناوين');
          c.addresses.push(v);
        }
        return v;
      }),
    deleteAddress: (id) =>
      withDb((db) => {
        const c = requireCustomer(db);
        c.addresses = c.addresses.filter((x) => x.id !== id);
      }),
    getMyOrders: () =>
      withDb((db) => {
        const id = currentCustomerId();
        if (!id) return [];
        const map = extras(db).orderAccounts;
        return db.orders.filter((o) => map[o.id] === id).map(toGuestView);
      }, 120),
  
    // ---- marketplace ----
    listStores: () => withDb((db) => market(db).merchants.filter((m) => m.active && m.listed !== false).map((m) => storeOf(db, m)).sort((a, b) => Number(b.isOpen) - Number(a.isOpen) || a.name.localeCompare(b.name, 'ar')), 80),
    getStore: (id) =>
      withDb((db) => {
        const m = market(db).merchants.find((x) => x.id === id);
        const own = !!m && canManage(m);
        if (!m || (!own && !(m.active && m.listed !== false))) return null;
        const products = (db.products || []).filter((p) => p.merchantId === m.id && (own || p.available)).sort((a, b) => a.sortOrder - b.sortOrder);
        return { store: storeOf(db, m), products };
      }, 80),
    searchProducts: (q, limit = 20) =>
      withDb((db) => {
        const s = q.trim().toLowerCase();
        if (!s) return [];
        const live = new Map(market(db).merchants.filter((m) => m.active && m.listed !== false).map((m) => [m.id, m.name]));
        return (db.products || [])
          .filter((p) => p.available && live.has(p.merchantId) && (p.name.toLowerCase().includes(s) || p.section.toLowerCase().includes(s)))
          .slice(0, limit)
          .map((p) => ({ ...p, storeName: live.get(p.merchantId)! }));
      }, 60),
    async createCartOrder(input: CartOrderInput) {
      const prep = await withDb((db) => {
        const m = market(db).merchants.find((x) => x.id === input.storeId && x.active && x.listed !== false);
        if (!m) throw new ValidationError('المتجر مو متاح حالياً');
        if (m.isOpen === false) throw new ValidationError('المتجر مسكّر هلق');
        if (!input.items.length) throw new ValidationError('السلة فاضية');
        const items: OrderItem[] = input.items.map((i) => {
          const p = (db.products || []).find((x) => x.id === i.productId && x.merchantId === m.id && x.available);
          if (!p) throw new ValidationError('في منتج بالسلة صار مو متوفر');
          if (!(i.qty >= 1 && i.qty <= 99)) throw new ValidationError('الكمية مو صحيحة');
          return { productId: p.id, name: p.name, price: p.price, qty: i.qty };
        });
        return { m, items, total: items.reduce((t, i) => t + i.price * i.qty, 0) };
      }, 0);
      const res = await api.createOrder({
        idempotencyKey: input.idempotencyKey,
        website: input.website,
        categoryId: null,
        customRequest: `طلب من ${prep.m.name}`,
        merchantPublicId: prep.m.publicId,
        pickup: { name: '', phone: '', neighborhood: '', street: '', details: '' },
        dropoff: { name: input.customer.name, phone: input.customer.phone, neighborhood: input.dropoff.neighborhood, street: input.dropoff.street, details: input.dropoff.details, lat: input.dropoff.lat, lng: input.dropoff.lng, instructions: input.dropoff.instructions },
        schedule: { mode: 'asap' },
        details: { description: prep.items.map((i) => `${i.name} × ${i.qty}`).join('، ').slice(0, 500), size: 'small', fragile: false, feePayer: 'customer', collectAmount: prep.total, storeName: prep.m.name, notes: input.notes || '' },
        customer: input.customer,
      });
      if (!res.duplicate) {
        await withDb((db) => {
          const o = db.orders.find((x) => x.id === res.id);
          if (o) Object.assign(o, { categoryName: 'طلب من متجر', categoryKind: 'shop', items: prep.items, itemsTotal: prep.total, merchantState: 'new' });
        }, 0);
      }
      return { ...res, itemsTotal: prep.total };
    },

    merchantSignIn: (phone, password) =>
      withDb((db) => {
        const p = syrianMobile(phone);
        const m = market(db).merchants.find((x) => x.loginPhone && x.loginPhone === p);
        if (!m || extras2(db).merchantPasswords[m.id] !== password) throw new AuthError('الرقم أو كلمة السر غلط');
        localStorage.setItem(MERCHANT_KEY, m.id);
        return m;
      }, 300),
    merchantRegister: (r) =>
      withDb((db) => {
        const p = syrianMobile(r.phone);
        if (!p) throw new ValidationError('اكتب رقم موبايل سوري صحيح (09XXXXXXXX)');
        if (r.password.length < 6) throw new ValidationError('كلمة السر لازم تكون 6 أحرف أو أكتر');
        if (r.storeName.trim().length < 2) throw new ValidationError('اكتب اسم المتجر');
        if (market(db).merchants.some((m) => m.loginPhone === p)) throw new ValidationError('هالرقم مسجّل قبل، جرّب تسجيل الدخول');
        const m: Merchant = { id: uuid(), publicId: randomToken(9), name: r.storeName.trim(), contactPerson: r.ownerName.trim(), phone: p, address: r.address.trim(), neighborhood: r.neighborhood.trim(), lat: null, lng: null, agreedRate: null, notes: '', active: true, listed: false, placeCategory: r.category || 'shop', isOpen: true, description: '', logoUrl: '', coverUrl: '', loginPhone: p, createdAt: new Date().toISOString() };
        db.merchants.unshift(m);
        extras2(db).merchantPasswords[m.id] = r.password;
        syncMerchantPlace(db, m);
        localStorage.setItem(MERCHANT_KEY, m.id);
        return m;
      }, 300),
    currentMerchant: () =>
      withDb((db) => {
        const id = localStorage.getItem(MERCHANT_KEY);
        return (id && market(db).merchants.find((m) => m.id === id)) || null;
      }, 0),
    merchantSignOut: async () => localStorage.removeItem(MERCHANT_KEY),

    saveStoreProfile: (id, p) =>
      withDb((db) => {
        const m = market(db).merchants.find((x) => x.id === id);
        if (!m || !canManage(m)) throw new AuthError();
        if (p.name.trim().length < 2) throw new ValidationError('اكتب اسم المتجر');
        Object.assign(m, { name: p.name.trim(), description: p.description, logoUrl: p.logoUrl, coverUrl: p.coverUrl, phone: p.phone, contactPerson: p.contactPerson, neighborhood: p.neighborhood, address: p.address, lat: p.lat, lng: p.lng, placeCategory: p.placeCategory, isOpen: p.isOpen });
        syncMerchantPlace(db, m);
        return m;
      }),
    listProducts: (merchantId) =>
      withDb((db) => {
        const m = market(db).merchants.find((x) => x.id === merchantId);
        if (!m || !canManage(m)) throw new AuthError();
        return (db.products || []).filter((p) => p.merchantId === merchantId).sort((a, b) => a.sortOrder - b.sortOrder);
      }, 80),
    saveProduct: (p) =>
      withDb((db) => {
        const m = market(db).merchants.find((x) => x.id === p.merchantId);
        if (!m || !canManage(m)) throw new AuthError();
        if (p.name.trim().length < 1) throw new ValidationError('اكتب اسم المنتج');
        if (!(p.price >= 0)) throw new ValidationError('السعر مو صحيح');
        const list = (db.products ||= []);
        const v = { ...p, name: p.name.trim(), id: p.id || uuid() };
        const i = list.findIndex((x) => x.id === v.id);
        if (i >= 0) list[i] = v;
        else list.push(v);
        return v;
      }),
    deleteProduct: (id) =>
      withDb((db) => {
        const p = (db.products || []).find((x) => x.id === id);
        const m = p && market(db).merchants.find((x) => x.id === p.merchantId);
        if (!m || !canManage(m)) throw new AuthError();
        db.products = (db.products || []).filter((x) => x.id !== id);
      }),
    listMerchantOrders: (merchantId) =>
      withDb((db) => {
        const id = merchantId || localStorage.getItem(MERCHANT_KEY);
        const m = id ? market(db).merchants.find((x) => x.id === id) : undefined;
        if (!m || !canManage(m)) throw new AuthError();
        return db.orders
          .filter((o) => o.merchantId === m.id && o.merchantState)
          .map((o): MerchantOrder => ({ id: o.id, ref: o.ref, createdAt: o.createdAt, status: o.status, merchantState: o.merchantState!, items: o.items || [], itemsTotal: o.itemsTotal || 0, currency: o.currency, customerName: o.customer.name, notes: o.details.notes }));
      }, 80),
    setMerchantOrderState: (orderId, state: MerchantOrderState) =>
      withDb((db) => {
        const o = db.orders.find((x) => x.id === orderId);
        const m = o ? market(db).merchants.find((x) => x.id === o.merchantId) : undefined;
        if (!o || !m || !o.merchantState || !canManage(m)) throw new AuthError();
        o.merchantState = state;
      }),
    setMerchantLogin: (merchantId, phone, password) =>
      staff((db) => {
        const p = syrianMobile(phone);
        if (!p) throw new ValidationError('اكتب رقم موبايل سوري صحيح (09XXXXXXXX)');
        if (password.length < 6) throw new ValidationError('كلمة السر لازم تكون 6 أحرف أو أكتر');
        const m = market(db).merchants.find((x) => x.id === merchantId);
        if (!m) throw new ValidationError('المتجر مو موجود');
        if (market(db).merchants.some((x) => x.id !== m.id && x.loginPhone === p)) throw new ValidationError('هالرقم مستعمل لمتجر تاني');
        m.loginPhone = p;
        extras2(db).merchantPasswords[m.id] = password;
      }),
    uploadStoreImage: async (file) =>
      await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(new ValidationError('ما قدرنا نقرأ الصورة'));
        r.readAsDataURL(file);
      }),
  };
  return api;
}

function canManage(m: Merchant) {
  return !!localStorage.getItem(SESSION_KEY) || localStorage.getItem(MERCHANT_KEY) === m.id;
}

function extras2(db: DemoDb) {
  db.merchantPasswords ||= {};
  return db as DemoDb & { merchantPasswords: Record<string, string> };
}

function storeOf(db: DemoDb, m: Merchant): Store {
  return {
    id: m.id,
    publicId: m.publicId,
    name: m.name,
    category: m.placeCategory || 'shop',
    description: m.description || '',
    logoUrl: m.logoUrl || '',
    coverUrl: m.coverUrl || '',
    neighborhood: m.neighborhood,
    address: m.address,
    isOpen: m.isOpen !== false,
    productCount: (db.products || []).filter((p) => p.merchantId === m.id && p.available).length,
  };
}

/** Adds clearly-labelled demo stores and products once (also to older demo data). */
function market(db: DemoDb): DemoDb {
  if (db.marketSeeded) return db;
  db.marketSeeded = true;
  db.products ||= [];
  const products = db.products;
  const addProducts = (merchantId: string, color: string, list: [string, string, number][]) =>
    list.forEach(([n, section, price], i) => products.push({ id: uuid(), merchantId, name: n, description: 'منتج تجريبي', price, imageUrl: demoImage(color, n), section, available: true, sortOrder: i }));
  const first = db.merchants[0];
  if (first) {
    Object.assign(first, { placeCategory: 'supermarket', listed: true, isOpen: true, description: 'سوبرماركت تجريبي للتجربة فقط', logoUrl: demoImage('#FF6B00', 'سوبرماركت'), coverUrl: demoImage('#17212B', 'سوبرماركت تجريبي'), loginPhone: syrianMobile(DEMO_MERCHANT.phone) });
    extras2(db).merchantPasswords[first.id] = DEMO_MERCHANT.password;
    syncMerchantPlace(db, first);
    addProducts(first.id, '#FF6B00', [['رز ١ كيلو', 'مواد غذائية', 18000], ['زيت دوار الشمس', 'مواد غذائية', 32000], ['حليب', 'ألبان', 9000], ['لبنة', 'ألبان', 15000]]);
  }
  const mk = (name: string, cat: string, color: string, nb: string, list: [string, string, number][]) => {
    const m: Merchant = { id: uuid(), publicId: 'demo-' + randomToken(6), name: `${name} ${DEMO_TAG}`, contactPerson: 'صاحب المتجر (تجريبي)', phone: '', address: 'عنوان تجريبي', neighborhood: nb, ...offset(Math.random() * 0.01 - 0.005, Math.random() * 0.01 - 0.005), agreedRate: null, notes: '', active: true, listed: true, placeCategory: cat, isOpen: true, description: `${name} — متجر تجريبي`, logoUrl: demoImage(color, name), coverUrl: demoImage(color, `${name} تجريبي`), isDemo: true, createdAt: new Date().toISOString() };
    db.merchants.push(m);
    syncMerchantPlace(db, m);
    addProducts(m.id, color, list);
  };
  mk('صيدلية تجريبية', 'pharmacy', '#16A34A', 'حي تجريبي', [['سيتامول', 'أدوية', 6000], ['فيتامين C', 'فيتامينات', 25000], ['معقم يدين', 'عناية', 12000]]);
  mk('مخبر تحاليل تجريبي', 'lab', '#2563EB', 'حي تجريبي آخر', [['تحليل سكر', 'تحاليل', 20000], ['تعداد دم كامل', 'تحاليل', 35000]]);
  return db;
}

const ORDER_NOTIFY: Partial<Record<OrderStatus, string>> = {
  confirmed: 'تأكد طلبك ✅',
  picking_up: 'المندوب بالطريق للاستلام 🛵',
  picked_up: 'استلمنا طلبك 📦',
  in_transit: 'طلبك بالطريق إلك 🛵',
  delivered: 'وصل طلبك 🎉',
  rejected: 'ما قدرنا ناخد طلبك',
  cancelled: 'انلغى طلبك',
};

// exported for tests
export const __demo = { load, save, DB_KEY, zonedToUtc, stopSummary };
