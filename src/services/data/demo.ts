import type {
  AuditEntry,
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
  return {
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
  };
}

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

  return {
    kind: 'demo',
    getSettings: () => withDb((db) => ({ ...db.settings, whatsappNumber: db.settings.whatsappNumber || DEFAULT_SETTINGS.whatsappNumber, contactPhone: db.settings.contactPhone || DEFAULT_SETTINGS.contactPhone }), 0),
    listCategories: (all = false) =>
      withDb((db) => db.categories.filter((c) => all || c.active).sort((a, b) => a.sortOrder - b.sortOrder), 0),
    getServiceStatus: () => withDb((db) => computeServiceStatus(db.settings, db.drivers), 0),
    searchPlaces: (q, limit = 8) =>
      withDb((db) => {
        const s = q.trim().toLowerCase();
        if (!s) return [];
        return db.places.filter((p) => p.nameAr.toLowerCase().includes(s) || (p.nameEn || '').toLowerCase().includes(s) || (p.neighborhood || '').includes(s)).slice(0, limit);
      }, 60),
    browsePlaces: (category, limit = 200) =>
      withDb((db) => {
        const hidden = new Set(cats(db).filter((c) => !c.active).map((c) => c.id));
        return db.places
          .filter((p) => !hidden.has(p.category) && (!category || p.category === category))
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
  };
}

// exported for tests
export const __demo = { load, save, DB_KEY, zonedToUtc, stopSummary };
