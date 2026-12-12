import type { BusinessSettings, PlaceCategoryDef, ServiceCategory } from '@/types/domain';

/**
 * Default business configuration.
 * Everything here can be changed from the admin panel (stored in the
 * database / browser), so the owner never needs to touch code.
 *
 * Idlib City centre: 35.93062 N, 36.63393 E (WGS84, verified against
 * geodatos.net). The service radius is a starting assumption to adjust.
 */
export const IDLIB_CENTER = { lat: 35.93062, lng: 36.63393 };

export const DEFAULT_SETTINGS: BusinessSettings = {
  brandName: 'وصّللي',
  brandNameLatin: 'Wassilli',
  logoUrl: '',
  colors: { primary: '#FF6B00', primaryDark: '#E85D04' },
  contactPhone: '963945822424', // business number supplied by the owner
  whatsappNumber: '963945822424', // business WhatsApp supplied by the owner (2026-12-12)
  cityName: 'مدينة إدلب',
  serviceArea: { center: IDLIB_CENTER, radiusKm: 6, zoom: 14 },
  hours: {
    0: { open: '09:00', close: '21:00' },
    1: { open: '09:00', close: '21:00' },
    2: { open: '09:00', close: '21:00' },
    3: { open: '09:00', close: '21:00' },
    4: { open: '09:00', close: '21:00' },
    5: null,
    6: { open: '09:00', close: '21:00' },
  },
  currency: { code: 'SYP', label: 'ل.س' },
  pricing: {
    enabled: false, // Phase 1: the courier confirms every price manually
    baseFee: null,
    perKm: null,
    includedKm: null,
    urgencySurcharge: null,
    waitingPerMinute: null,
    returnTripPercent: null,
    zones: [],
  },
  allowScheduledWhileBusy: true,
  medicalSpecimensEnabled: false, // off until handling procedures are verified
  content: {
    welcomeTitle: 'أهلاً وسهلاً 👋',
    welcomeQuestion: 'شو بدك نوصّلك اليوم؟',
    welcomeSubtitle: 'خدمة توصيل ضمن مدينة إدلب، من باب لباب.',
    aboutText: 'وصّللي خدمة توصيل محلية بالموتور ضمن مدينة إدلب. منستلم من عندك ومنسلّم لعند اللي بدك ياه.',
  },
  notifications: { whatsappBusinessApiEnabled: false },
};

export const DEFAULT_CATEGORIES: Omit<ServiceCategory, 'id'>[] = [
  { name: 'توصيل طرد أو غرض', icon: 'package', kind: 'parcel', active: true, sortOrder: 1, description: 'أي غرض من مكان لمكان' },
  { name: 'طلب من محل', icon: 'store', kind: 'shop', active: true, sortOrder: 2, description: 'منجيبلك طلبك من المحل' },
  { name: 'طلبات شي إن', icon: 'shopping-bag', kind: 'shein', active: true, sortOrder: 3, description: 'استلام طلبيات SHEIN' },
  { name: 'أوراق ووثائق', icon: 'file-text', kind: 'documents', active: true, sortOrder: 4, description: 'مغلفات وأوراق رسمية' },
  { name: 'توصيل طبي', icon: 'stethoscope', kind: 'medical', active: true, sortOrder: 5, description: 'أوراق ومغلفات طبية مختومة' },
  { name: 'مشتريات', icon: 'shopping-cart', kind: 'purchases', active: true, sortOrder: 6, description: 'منشتريلك ومنوصّلك' },
  { name: 'توصيل مجدول', icon: 'calendar-clock', kind: 'scheduled', active: true, sortOrder: 7, description: 'حدد موعد مسبق' },
  { name: 'طلب خاص', icon: 'sparkles', kind: 'custom', active: true, sortOrder: 8, description: 'احكيلنا شو بدك' },
];

/** Built-in place categories (seeded; the admin can rename, hide or add more). */
export const DEFAULT_PLACE_CATEGORIES: PlaceCategoryDef[] = [
  ['shop', 'محل تجاري', 'store'],
  ['supermarket', 'سوبرماركت', 'shopping-cart'],
  ['restaurant', 'مطعم', 'utensils'],
  ['pharmacy', 'صيدلية', 'pill'],
  ['lab', 'مخبر تحاليل', 'flask'],
  ['hospital', 'مشفى', 'hospital'],
  ['clothing', 'ألبسة', 'shirt'],
  ['shein', 'مكتب شي إن', 'shopping-bag'],
  ['engineering', 'مكتب هندسي', 'building'],
  ['school', 'مدرسة', 'school'],
  ['landmark', 'معلم عام', 'landmark'],
  ['other', 'غير ذلك', 'map-pin'],
].map(([id, name, icon], i) => ({ id, name, icon, sortOrder: i + 1, active: true }));
