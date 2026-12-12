import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { AlertTriangle, CalendarX, Clock, Flag, MapPin } from 'lucide-react';
import { useOrders } from '@/features/orders/useOrders';
import { Badge, Card, EmptyState, Notice, Spinner } from '@/components/ui';
import { addDays, businessDateOf, businessToday, formatClock, formatTime } from '@/utils/time';
import { STATUS_LABELS, STATUS_TONE, ACTIVE_STATUSES } from '@/features/orders/status';
import { findConflicts } from '@/features/schedule/conflicts';
import type { Order, OrderStatus } from '@/types/domain';
import { cn, stopSummary } from '@/utils/format';

const WD = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

/** Business date an order belongs to on the agenda. */
function agendaDate(o: Order): string {
  return o.schedule.mode === 'scheduled' && o.schedule.date ? o.schedule.date : businessDateOf(o.createdAt);
}
function sortKey(o: Order): string {
  return o.schedule.pickupStart || o.createdAt;
}

export default function Schedule() {
  const { orders, error } = useOrders();
  const today = businessToday();
  const [date, setDate] = useState(today);
  const [status, setStatus] = useState<'all' | 'active' | OrderStatus>('active');
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 1));
  const conflicts = useMemo(() => (orders ? findConflicts(orders) : {}), [orders]);

  const items = useMemo(() => {
    return (orders || [])
      .filter((o) => agendaDate(o) === date)
      .filter((o) => (status === 'all' ? true : status === 'active' ? ACTIVE_STATUSES.includes(o.status) : o.status === status))
      .sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
  }, [orders, date, status]);

  const countFor = (d: string) => (orders || []).filter((o) => agendaDate(o) === d && ACTIVE_STATUSES.includes(o.status)).length;
  const upcoming = (orders || []).filter((o) => o.schedule.mode === 'scheduled' && ACTIVE_STATUSES.includes(o.status) && o.schedule.date! > date).length;

  return (
    <div className="space-y-4">
      <h2 className="text-[20px] font-extrabold">الجدول اليومي</h2>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" aria-label="اختيار اليوم">
        {days.map((d) => {
          const [y, m, dd] = d.split('-').map(Number);
          const wd = new Date(Date.UTC(y, m - 1, dd)).getUTCDay();
          const n = countFor(d);
          return (
            <button key={d} onClick={() => setDate(d)} aria-pressed={d === date} className={cn('flex min-w-[58px] shrink-0 flex-col items-center rounded-2xl px-2 py-2', d === date ? 'bg-brand text-white' : 'bg-white shadow-[var(--shadow-soft)]')}>
              <span className="text-[11px] opacity-80">{d === today ? 'اليوم' : WD[wd]}</span>
              <span className="text-[18px] font-extrabold">{dd}</span>
              <span className={cn('mt-0.5 h-1.5 w-1.5 rounded-full', n ? (d === date ? 'bg-white' : 'bg-brand') : 'bg-transparent')} />
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-2">
        <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="input w-auto" aria-label="تاريخ" />
        <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="الحالة">
          <option value="active">الشغالة</option>
          <option value="all">الكل</option>
          {(Object.keys(STATUS_LABELS) as OrderStatus[]).map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </div>
      {upcoming > 0 && <p className="text-[13px] text-muted">في {upcoming} طلب مجدول بعد هاليوم.</p>}
      {error && <Notice tone="warning">{error}</Notice>}
      {!orders && !error && <Spinner />}
      {orders && items.length === 0 && (
        <Card>
          <EmptyState icon={<CalendarX className="size-8" />} title="ما في توصيلات بهاليوم" />
        </Card>
      )}
      <ol className="relative space-y-3 border-r-2 border-dashed border-line pr-5">
        {items.map((o) => {
          const sched = o.schedule.mode === 'scheduled';
          const c = conflicts[o.id];
          return (
            <li key={o.id} className="relative">
              <span className={cn('absolute -right-[29px] top-4 size-4 rounded-full border-[3px] border-bg', c ? 'bg-warning' : o.status === 'delivered' ? 'bg-success' : 'bg-brand')} />
              <Link to={`/dashboard/orders/${o.id}`}>
                <Card className="p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-[15px] font-extrabold">
                      <Clock className="size-4 text-brand" />
                      {sched ? `${formatClock(o.schedule.earliest!)} - ${formatClock(o.schedule.latest!)}` : `بأقرب وقت (${formatTime(o.createdAt)})`}
                    </p>
                    <Badge tone={STATUS_TONE[o.status]}>{STATUS_LABELS[o.status]}</Badge>
                  </div>
                  <p className="mt-1 text-[13px] text-muted">
                    <span className="ltr">{o.ref}</span> · {o.customer.name} · {o.categoryName}
                  </p>
                  <p className="mt-1.5 flex gap-1.5 text-[13px]">
                    <MapPin className="size-4 shrink-0 text-brand" /> <span className="line-clamp-1">{stopSummary(o.pickup)}</span>
                  </p>
                  <p className="flex gap-1.5 text-[13px]">
                    <Flag className="size-4 shrink-0" /> <span className="line-clamp-1">{stopSummary(o.dropoff)}</span>
                  </p>
                  {o.schedule.deadline && <p className="mt-1 text-[12px] font-semibold text-danger">آخر موعد للتسليم: {formatClock(o.schedule.deadline)}</p>}
                  {c && (
                    <p className="mt-1.5 flex items-center gap-1 text-[12px] font-semibold text-amber-700">
                      <AlertTriangle className="size-4" /> تعارض مع {c.join('، ')}
                    </p>
                  )}
                </Card>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
