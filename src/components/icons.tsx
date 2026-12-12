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
  hospital: Hospital,
  building: Building2,
  school: GraduationCap,
  landmark: Landmark,
  'map-pin': MapPin,
};

export function CategoryIcon({ name, className }: { name: string; className?: string }) {
  const I = ICONS[name] || Package;
  return <I className={className} aria-hidden strokeWidth={1.8} />;
}
