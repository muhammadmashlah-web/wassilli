import type {
  CartOrderInput,
  MerchantOrder,
  MerchantOrderState,
  MerchantRegistration,
  Product,
  Store,
  StoreProfile,
  AppNotification,
  AuditEntry,
  CustomerAccount,
  CustomerAddress,
  NewNotification,
  Promotion,
  PromotionKind,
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
  ServiceStatus,
  StaffUser,
} from '@/types/domain';

export class NetworkError extends Error {
  constructor(msg = 'network') {
    super(msg);
    this.name = 'NetworkError';
  }
}
export class ValidationError extends Error {
  constructor(msg: string) {
    super(msg);
    this.name = 'ValidationError';
  }
}
export class RateLimitError extends Error {
  constructor(msg = 'rate_limited') {
    super(msg);
    this.name = 'RateLimitError';
  }
}
export class AuthError extends Error {
  constructor(msg = 'unauthorized') {
    super(msg);
    this.name = 'AuthError';
  }
}

/**
 * Backend-agnostic data access. The UI only talks to this interface, so the
 * provider can be swapped (demo/localStorage, Supabase, or a custom API for
 * hosting inside Syria) without touching screens.
 */
export interface DataProvider {
  readonly kind: 'demo' | 'supabase';

  // ---- public (guest) ----
  getSettings(): Promise<BusinessSettings>;
  listCategories(includeInactive?: boolean): Promise<ServiceCategory[]>;
  getServiceStatus(): Promise<ServiceStatus>;
  searchPlaces(query: string, limit?: number): Promise<Place[]>;
  /** Public directory listing for the booking picker (optionally one category). */
  browsePlaces(category?: string, limit?: number): Promise<Place[]>;
  listPlaceCategories(includeInactive?: boolean): Promise<PlaceCategoryDef[]>;
  getPublicMerchant(publicId: string): Promise<PublicMerchant | null>;
  createOrder(input: NewOrderInput): Promise<CreatedOrder>;
  getGuestOrders(accessTokens: string[]): Promise<GuestOrderView[]>;
  markWhatsAppOpened(orderId: string, accessToken: string): Promise<void>;
  cancelGuestOrder(orderId: string, accessToken: string): Promise<void>;

  // ---- auth ----
  signIn(email: string, password: string): Promise<StaffUser>;
  /** One-time admin activation with a setup code (real backend only). */
  completeAdminSetup?(email: string, code: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  currentUser(): Promise<StaffUser | null>;

  // ---- staff ----
  listOrders(): Promise<Order[]>;
  getOrder(id: string): Promise<Order | null>;
  updateOrderStatus(id: string, status: OrderStatus, note?: string): Promise<Order>;
  setOrderFee(id: string, fee: number): Promise<Order>;
  markFeePaid(id: string): Promise<Order>;
  markCashCollected(id: string): Promise<Order>;

  saveSettings(s: BusinessSettings): Promise<void>;
  saveCategory(c: ServiceCategory): Promise<ServiceCategory>;
  deleteCategory(id: string): Promise<void>;

  listDrivers(): Promise<Driver[]>;
  saveDriver(d: Driver): Promise<Driver>;
  setDriverAvailability(id: string, a: DriverAvailability): Promise<void>;

  listPlaces(): Promise<Place[]>;
  savePlace(p: Place): Promise<Place>;
  deletePlace(id: string): Promise<void>;
  savePlaceCategory(c: PlaceCategoryDef): Promise<PlaceCategoryDef>;
  deletePlaceCategory(id: string): Promise<void>;
  /** Resolve a Google Maps short link to coordinates (needs the backend). */
  resolveMapsLink?(url: string): Promise<{ lat: number; lng: number; name?: string } | null>;

  listMerchants(): Promise<Merchant[]>;
  saveMerchant(m: Merchant): Promise<Merchant>;

  listLedger(): Promise<LedgerEntry[]>;
  addLedger(e: Omit<LedgerEntry, 'id' | 'createdAt'>): Promise<LedgerEntry>;
  deleteLedger(id: string): Promise<void>;

  listAudit(): Promise<AuditEntry[]>;

  // ---- banners & offers ----
  /** Public: active, in-date promotions of one kind, in display order. */
  listPromotions(kind: PromotionKind): Promise<Promotion[]>;
  /** Staff: everything, including inactive and expired. */
  listAllPromotions(): Promise<Promotion[]>;
  savePromotion(p: Promotion): Promise<Promotion>;
  deletePromotion(id: string): Promise<void>;
  /** Staff: store an image and return its public URL. */
  uploadImage(file: Blob, name: string): Promise<string>;

  // ---- notifications ----
  /** Broadcasts for everyone plus the signed-in customer's own. Newest first. */
  listNotifications(): Promise<AppNotification[]>;
  /** Staff: everything that was sent. */
  listSentNotifications(): Promise<(AppNotification & { phone?: string })[]>;
  sendNotification(n: NewNotification): Promise<void>;
  deleteNotification(id: string): Promise<void>;

  // ---- customer accounts (phone + one-time code) ----
  /** Sends a code by SMS. devCode is only returned while no SMS provider is set up. */
  requestOtp(phone: string): Promise<{ devCode?: string }>;
  verifyOtp(phone: string, code: string): Promise<CustomerAccount>;
  currentCustomer(): Promise<CustomerAccount | null>;
  updateCustomerName(name: string): Promise<CustomerAccount>;
  customerSignOut(): Promise<void>;
  listAddresses(): Promise<CustomerAddress[]>;
  saveAddress(a: CustomerAddress): Promise<CustomerAddress>;
  deleteAddress(id: string): Promise<void>;
  /** Orders placed while signed in (any device). */
  getMyOrders(): Promise<GuestOrderView[]>;

  // ---- marketplace: public ----
  /** Listed, active stores (customers see only these). */
  listStores(): Promise<Store[]>;
  /** A store and its available products (owner/admin also see hidden ones). */
  getStore(id: string): Promise<{ store: Store; products: Product[] } | null>;
  /** Search products across all listed stores. */
  searchProducts(query: string, limit?: number): Promise<(Product & { storeName: string })[]>;
  createCartOrder(input: CartOrderInput): Promise<CreatedOrder & { itemsTotal: number }>;

  // ---- marketplace: store owner (merchant) ----
  merchantSignIn(phone: string, password: string): Promise<Merchant>;
  merchantRegister(r: MerchantRegistration): Promise<Merchant>;
  /** The store of the signed-in merchant, or null. */
  currentMerchant(): Promise<Merchant | null>;
  merchantSignOut(): Promise<void>;

  // ---- marketplace: shared by store owner and admin (the backend checks who may) ----
  saveStoreProfile(merchantId: string, p: StoreProfile): Promise<Merchant>;
  listProducts(merchantId: string): Promise<Product[]>;
  saveProduct(p: Product): Promise<Product>;
  deleteProduct(id: string): Promise<void>;
  listMerchantOrders(merchantId?: string): Promise<MerchantOrder[]>;
  setMerchantOrderState(orderId: string, state: MerchantOrderState): Promise<void>;
  /** Admin: create or reset the store owner's login. */
  setMerchantLogin(merchantId: string, phone: string, password: string): Promise<void>;
  /** Store owner: upload an image (logo, cover, product photo). */
  uploadStoreImage(file: Blob, name: string): Promise<string>;
}

