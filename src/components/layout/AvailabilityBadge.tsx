import { useApp } from '@/app/AppContext';
import { cn } from '@/utils/format';

const MAP = {
  available: ['متاحين هلق', 'bg-green-50 text-green-700', 'bg-success'],
  busy: ['مشغولين هلق، فيك تحجز موعد', 'bg-amber-50 text-amber-800', 'bg-warning'],
  offline: ['مو متاحين هلق', 'bg-gray-100 text-gray-600', 'bg-gray-400'],
  closed: ['خارج أوقات الدوام', 'bg-gray-100 text-gray-600', 'bg-gray-400'],
  unknown: ['الحالة مو معروفة', 'bg-gray-100 text-gray-600', 'bg-gray-300'],
} as const;

/** Shows the REAL availability from the backend – never a fake "online" label. */
export function AvailabilityBadge({ className }: { className?: string }) {
  const { status } = useApp();
  const key = status?.availability ?? 'unknown';
  const [label, cls, dot] = MAP[key];
  return (
    <span className={cn('chip', cls, className)}>
      <span className={cn('size-2 rounded-full', dot)} aria-hidden />
      {label}
    </span>
  );
}
