import { Link } from 'react-router';
import { MapPin, Flag, Clock, AlertTriangle, CalendarClock } from 'lucide-react';
import type { Order } from '@/types/domain';
import { Badge, Card } from '@/components/ui';
import { STATUS_LABELS, STATUS_TONE } from './status';
import { formatMoney, stopSummary } from '@/utils/format';
import { formatTime, formatShortDate, formatClock } from '@/utils/time';
import { requestedTimeText } from '@/integrations/whatsapp';
import { OrderActions } from './OrderActions';

export function OrderCard({ order, onChange, conflicts }: { order: Order; onChange: (o: Order) => void; conflicts?: string[] }) {
  const t = requestedTimeText(order);
  return (
    <Card className="p-4">
      <Link to={`/dashboard/orders/${order.id}`} className="block">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="flex items-center gap-2">
              <span className="ltr text-[15px] font-extrabold">{order.ref}</span>
              <span className="text-[12px] text-muted">
                {formatShortDate(order.createdAt)} {formatTime(order.createdAt)}
              </span>
            </p>
            <p className="truncate text-[13px] text-muted">
              {order.categoryName} · {order.customer.name}
            </p>
          </div>
          <Badge tone={STATUS_TONE[order.status]}>{STATUS_LABELS[order.status]}</Badge>
        </div>
        <div className="mt-3 space-y-1.5 text-[13px]">
          <p className="flex gap-2">
            <MapPin className="size-4 shrink-0 text-brand" aria-label="الاستلام" />
            <span className="line-clamp-1">{stopSummary(order.pickup)}</span>
          </p>
          <p className="flex gap-2">
            <Flag className="size-4 shrink-0" aria-label="التسليم" />
            <span className="line-clamp-1">{stopSummary(order.dropoff)}</span>
          </p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
            <span className="flex items-center gap-1">
              {order.schedule.mode === 'scheduled' ? <CalendarClock className="size-4" /> : <Clock className="size-4" />}
              {order.schedule.mode === 'scheduled' ? `${formatShortDate(order.schedule.pickupStart!)} ${formatClock(order.schedule.earliest!)}-${formatClock(order.schedule.latest!)}` : t.pickup}
            </span>
            {order.schedule.deadline && <span>التسليم قبل {formatClock(order.schedule.deadline)}</span>}
            <span className="font-semibold text-ink">{order.fee != null ? formatMoney(order.fee, order.currency) : 'الأجرة: لسا'}</span>
          </p>
        </div>
        {conflicts && conflicts.length > 0 && (
          <p className="mt-2 flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1.5 text-[12px] font-semibold text-amber-800">
            <AlertTriangle className="size-4" /> تعارض مع {conflicts.join('، ')}
          </p>
        )}
      </Link>
      <div className="mt-3 border-t border-line pt-3">
        <OrderActions order={order} onChange={onChange} compact conflicts={conflicts} />
      </div>
    </Card>
  );
}
