import {
  CalendarClock,
  FileText,
  FlaskConical,
  Package,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Stethoscope,
  Store,
  Pill,
  Utensils,
  Shirt,
  Building2,
  GraduationCap,
  Landmark,
  MapPin,
  Hospital,
  Wrench,
  Gift,
  Truck,
  type LucideIcon,
} from 'lucide-react';
import type { PlaceCategory } from '@/types/domain';

/** Icon registry – the admin picks an icon key for each service category. */
export const ICONS: Record<string, LucideIcon> = {
  package: Package,
  store: Store,
  'shopping-bag': ShoppingBag,
  'file-text': FileText,
  stethoscope: Stethoscope,
  'shopping-cart': ShoppingCart,
  'calendar-clock': CalendarClock,
  sparkles: Sparkles,
  flask: FlaskConical,
  pill: Pill,
  utensils: Utensils,
  shirt: Shirt,
  gift: Gift,
  truck: Truck,
  wrench: Wrench,
};

export function CategoryIcon({ name, className }: { name: string; className?: string }) {
  const I = ICONS[name] || Package;
  return <I className={className} aria-hidden strokeWidth={1.8} />;
}

export const PLACE_CATEGORY_LABELS: Record<PlaceCategory, string> = {
  hospital: 'مشفى',
  lab: 'مخبر تحاليل',
  pharmacy: 'صيدلية',
  restaurant: 'مطعم',
  clothing: 'ألبسة',
  shein: 'مكتب شي إن',
  supermarket: 'سوبرماركت',
  shop: 'محل تجاري',
  engineering: 'مكتب هندسي',
  school: 'مدرسة',
  landmark: 'معلم عام',
  other: 'غير ذلك',
};

export const PLACE_ICONS: Record<PlaceCategory, LucideIcon> = {
  hospital: Hospital,
  lab: FlaskConical,
  pharmacy: Pill,
  restaurant: Utensils,
  clothing: Shirt,
  shein: ShoppingBag,
  supermarket: ShoppingCart,
  shop: Store,
  engineering: Building2,
  school: GraduationCap,
  landmark: Landmark,
  other: MapPin,
};
