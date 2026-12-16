// Strongly typed domain model shared by every module.
// Backend adapters (demo/localStorage, Supabase) map to and from these types.

export type UUID = string;
export type ISODateTime = string; // UTC ISO-8601 instant

export const ORDER_STATUSES = [
  'pending',
  'confirmed',
  'picking_up',
  'picked_up',
  'in_transit',
  'delivered',
  'rejected',
  'cancelled',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type CategoryKind =
  | 'parcel'
  | 'shop'
  | 'shein'
  | 'documents'
  | 'medical'
  | 'purchases'
  | 'scheduled'
  | 'custom';

export interface ServiceCategory {
  id: UUID;
  name: string; // Arabic label shown to customers
  description?: string;
  icon: string; // key in the icon registry
  kind: CategoryKind;
  active: boolean;
  sortOrder: number;
}

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface Stop {
  name: string; // business or contact name / recipient name
  phone: string;
  neighborhood: string;
  street: string; // street or nearest landmark
  details: string; // detailed address (building, floor, door…)
  lat?: number | null;
  lng?: number | null;
  placeId?: UUID | null;
  instructions?: string;
}

export type ScheduleMode = 'asap' | 'scheduled';

export interface OrderSchedule {
  mode: ScheduleMode;
  /** Business-local (Asia/Damascus) wall-clock values entered by the customer */
  date?: string; // YYYY-MM-DD
  earliest?: string; // HH:mm
  latest?: string; // HH:mm
  deadline?: string; // HH:mm (same date) – requested delivery deadline
  /** Derived UTC instants (computed from the above) */
  pickupStart?: ISODateTime | null;
  pickupEnd?: ISODateTime | null;
  deadlineAt?: ISODateTime | null;
}

export type PackageSize = 'small' | 'medium' | 'large';
export type FeePayer = 'sender' | 'recipient' | 'customer';

export interface OrderDetails {
  description: string;
  size: PackageSize;
  weightKg?: number | null;
  fragile: boolean;
  handling?: string;
  collectAmount?: number | null; // cash to collect on behalf of a merchant (NOT revenue)
  purchaseAmount?: number | null; // approx. amount the courier pays for purchases
  storeName?: string;
  sheinCode?: string;
  sealed?: boolean;
  medicalConfirmed?: boolean;
  feePayer: FeePayer;
  notes?: string;
}

export interface StatusEvent {
  status: OrderStatus;
  at: ISODateTime;
  note?: string;
  by?: string;
}

export interface Order {
  id: UUID;
  ref: string; // human readable, e.g. WS-000124
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
  categoryId: UUID | null;
  categoryName: string;
  categoryKind: CategoryKind;
  customRequest?: string;
  pickup: Stop;
  dropoff: Stop;
  schedule: OrderSchedule;
  details: OrderDetails;
  customer: { name: string; phone: string };
  merchantId?: UUID | null;
  status: OrderStatus;
  history: StatusEvent[];
  fee: number | null; // confirmed by courier, manual in Phase 1
  feePaid: boolean;
  collectedCash: boolean; // COD collected from recipient
  /** Store orders: what was bought, and the store's preparation state. */
  items?: OrderItem[];
  itemsTotal?: number | null;
  merchantState?: MerchantOrderState | null;
  currency: string;
  driverId?: UUID | null;
  whatsappOpenedAt?: ISODateTime | null;
  cancelReason?: string;
}

/** What a guest is allowed to see about their own order. */
export type GuestOrderView = Pick<
  Order,
  'id' | 'ref' | 'createdAt' | 'categoryName' | 'status' | 'fee' | 'currency' | 'schedule' | 'history'
> & {
  pickupSummary: string;
  dropoffSummary: string;
};

export interface NewOrderInput {
  idempotencyKey: string;
  categoryId: UUID | null;
  customRequest?: string;
  merchantPublicId?: string | null;
  pickup: Stop;
  dropoff: Stop;
  schedule: OrderSchedule;
  details: OrderDetails;
  customer: { name: string; phone: string };
  /** honeypot – must stay empty (spam prevention) */
  website?: string;
}

export interface CreatedOrder {
  id: UUID;
  ref: string;
  accessToken: string; // secret, stored only on the customer's device
  duplicate: boolean;
  order: Order;
}

export type DriverAvailability = 'available' | 'busy' | 'offline';

export interface Driver {
  id: UUID;
  name: string;
  phone: string;
  availability: DriverAvailability;
  active: boolean;
  vehicle: string;
}

/** Key of a place category. The built-in keys below are seeded; the admin can add more. */
export type PlaceCategory = string;

export interface PlaceCategoryDef {
  id: string; // stable key, e.g. 'hospital' or 'c_x7k2'
  name: string;
  icon: string; // key in ICONS
  sortOrder: number;
  active: boolean;
}

export type VerificationStatus = 'unverified' | 'verified' | 'demo';

export interface Place {
  id: UUID;
  nameAr: string;
  nameEn?: string;
  category: PlaceCategory;
  address: string;
  neighborhood?: string;
  lat: number | null;
  lng: number | null;
  phone?: string;
  openingHours?: string;
  verification: VerificationStatus;
  lastVerifiedAt?: ISODateTime | null;
  /** Google Maps link the admin pasted (kept so drivers can open it). */
  mapsUrl?: string;
  /** Set when this directory entry mirrors a merchant (kept in sync by the backend). */
  merchantId?: UUID | null;
  /** Shown to customers (search, directory, home). */
  listed?: boolean;
}

export interface Merchant {
  id: UUID;
  publicId: string; // random, non-guessable, used in /book?merchant=
  name: string;
  contactPerson: string;
  phone: string;
  address: string;
  neighborhood: string;
  lat: number | null;
  lng: number | null;
  agreedRate?: number | null;
  notes?: string;
  active: boolean;
  /** Directory category used when the shop is shown to customers. */
  placeCategory?: string;
  /** Show the shop in the customer app (directory, search, home). */
  listed?: boolean;
  isDemo?: boolean;
  createdAt: ISODateTime;
  description?: string;
  logoUrl?: string;
  coverUrl?: string;
  isOpen?: boolean;
  /** Mobile number the store owner signs in with (empty = no login yet). */
  loginPhone?: string | null;
}

export interface PublicMerchant {
  publicId: string;
  name: string;
  pickupSummary: string;
  hasLocation: boolean;
}

export type LedgerType =
  | 'delivery_fee' // revenue
  | 'other_income' // revenue
  | 'cod_collected' // money held for a merchant (liability, NOT revenue)
  | 'cod_settled' // money handed back to a merchant
  | 'customer_purchase' // courier paid for a customer's purchase (receivable)
  | 'purchase_reimbursed' // customer paid the purchase back
  | 'fuel' // expense
  | 'expense'; // other operating expense

export interface LedgerEntry {
  id: UUID;
  type: LedgerType;
  amount: number; // positive number, meaning comes from type
  date: ISODateTime;
  orderId?: UUID | null;
  orderRef?: string | null;
  merchantId?: UUID | null;
  note?: string;
  createdAt: ISODateTime;
}

export interface WeeklyHours {
  /** 0 = Sunday … 6 = Saturday. null = closed */
  [day: number]: { open: string; close: string } | null;
}

export interface PricingRules {
  enabled: boolean; // when false, no estimate is ever shown
  baseFee: number | null;
  perKm: number | null;
  includedKm: number | null;
  urgencySurcharge: number | null;
  waitingPerMinute: number | null;
  returnTripPercent: number | null;
  zones: { id: string; name: string; fee: number | null }[];
}

export interface BusinessSettings {
  brandName: string;
  brandNameLatin: string;
  logoUrl: string;
  colors: { primary: string; primaryDark: string };
  contactPhone: string; // international digits, e.g. 9639XXXXXXXX
  whatsappNumber: string; // international digits, empty = not configured
  cityName: string;
  serviceArea: { center: GeoPoint; radiusKm: number; zoom: number };
  hours: WeeklyHours;
  currency: { code: string; label: string };
  pricing: PricingRules;
  allowScheduledWhileBusy: boolean;
  medicalSpecimensEnabled: boolean;
  content: { welcomeTitle: string; welcomeQuestion: string; welcomeSubtitle: string; aboutText: string };
  notifications: { whatsappBusinessApiEnabled: boolean };
}

export interface ServiceStatus {
  open: boolean;
  availability: DriverAvailability | 'closed' | 'unknown';
  acceptsScheduled: boolean;
}

export interface AuditEntry {
  id: UUID;
  at: ISODateTime;
  actor: string;
  action: string;
  entity: string;
  entityId?: string;
}

export type Role = 'owner' | 'admin' | 'dispatcher' | 'courier' | 'merchant' | 'customer';

export interface StaffUser {
  id: UUID;
  email: string;
  displayName: string;
  roles: Role[];
}

// ---------- customer accounts, notifications, promotions ----------

export type AddressKind = 'home' | 'work' | 'other';

export interface CustomerAccount {
  id: UUID;
  /** International digits, 9639XXXXXXXX */
  phone: string;
  name: string;
}

export interface CustomerAddress {
  id: UUID;
  kind: AddressKind;
  label: string;
  neighborhood: string;
  street: string;
  details: string;
  lat: number | null;
  lng: number | null;
}

export interface AppNotification {
  id: UUID;
  kind: 'broadcast' | 'direct' | 'order';
  title: string;
  body: string;
  link?: string | null;
  imageUrl?: string | null;
  createdAt: ISODateTime;
}

export interface NewNotification {
  title: string;
  body: string;
  link?: string;
  imageUrl?: string;
  /** Empty = send to everyone. Otherwise the customer's phone. */
  phone?: string;
}

export type PromotionKind = 'banner' | 'offer';

export interface Promotion {
  id: UUID;
  kind: PromotionKind;
  title: string;
  subtitle: string;
  imageUrl: string;
  linkUrl?: string | null;
  placeId?: UUID | null;
  priceText?: string | null;
  startsAt?: ISODateTime | null;
  endsAt?: ISODateTime | null;
  active: boolean;
  sortOrder: number;
}

// ---------- marketplace (stores, products, cart) ----------

/** What a customer sees about a store. */
export interface Store {
  id: UUID;
  publicId: string;
  name: string;
  /** Place category key (pharmacy, lab, supermarket…) */
  category: string;
  description: string;
  logoUrl: string;
  coverUrl: string;
  neighborhood: string;
  address: string;
  isOpen: boolean;
  productCount: number;
}

export interface Product {
  id: UUID;
  merchantId: UUID;
  name: string;
  description: string;
  price: number;
  imageUrl: string;
  /** Section inside the store menu, e.g. "أدوية" or "عناية". */
  section: string;
  available: boolean;
  sortOrder: number;
}

export interface CartItem {
  productId: UUID;
  name: string;
  price: number;
  imageUrl: string;
  qty: number;
}

export interface Cart {
  storeId: UUID;
  storeName: string;
  items: CartItem[];
}

export interface CartOrderInput {
  idempotencyKey: string;
  storeId: UUID;
  items: { productId: UUID; qty: number }[];
  customer: { name: string; phone: string };
  dropoff: Pick<Stop, 'neighborhood' | 'street' | 'details' | 'lat' | 'lng' | 'instructions'>;
  notes?: string;
  website?: string;
}

export interface OrderItem {
  productId?: UUID | null;
  name: string;
  price: number;
  qty: number;
}

export type MerchantOrderState = 'new' | 'accepted' | 'ready' | 'rejected';

/** An order as the store sees it (no customer phone or address: we deliver). */
export interface MerchantOrder {
  id: UUID;
  ref: string;
  createdAt: ISODateTime;
  status: OrderStatus;
  merchantState: MerchantOrderState;
  items: OrderItem[];
  itemsTotal: number;
  currency: string;
  customerName: string;
  notes?: string | null;
}

/** Store profile fields the store owner (or admin) can edit. */
export interface StoreProfile {
  name: string;
  description: string;
  logoUrl: string;
  coverUrl: string;
  phone: string;
  contactPerson: string;
  neighborhood: string;
  address: string;
  lat: number | null;
  lng: number | null;
  placeCategory: string;
  isOpen: boolean;
}

export interface MerchantRegistration {
  phone: string;
  password: string;
  storeName: string;
  ownerName: string;
  category: string;
  neighborhood: string;
  address: string;
}
