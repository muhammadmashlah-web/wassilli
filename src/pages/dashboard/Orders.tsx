import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Search, Inbox } from 'lucide-react';
import { useOrders } from '@/features/orders/useOrders';
import { OrderCard } from '@/features/orders/OrderCard';
import { Card, EmptyState, Notice, Spinner } from '@/components/ui';
import { businessDateOf, businessToday } from '@/utils/time';
import { IN_PROGRESS_STATUSES, ACTIVE_STATUSES } from '@/features/orders/status';
import type { Order } from '@/types/domain';
import { cn } from '@/utils/format';
import { findConflicts } from '@/features/schedule/conflicts';

const FILTERS: { key: string; label: string; test: (o: Order) => boolean }[] = [
  { key: 'active', label: 'الشغالة', test: (o) => ACTIVE_STATUSES.includes(o.status) },
  { key: 'pending', label: 'جديدة', test: (o) => o.status === 'pending' },
  { key: 'confirmed', label: 'مؤكدة', test: (o) => o.status === 'confirmed' },
  { key: 'progress', label: 'قيد التوصيل', test: (o) => IN_PROGRESS_STATUSES.includes(o.status) },
  { key: 'today', label: 'اليوم', test: (o) => businessDateOf(o.createdAt) === businessToday() },
  { key: 'scheduled', label: 'مجدولة', test: (o) => o.schedule.mode === 'scheduled' },
  { key: 'delivered', label: 'تم التسليم', test: (o) => o.status === 'delivered' },
  { key: 'closed', label: 'ملغاة/مرفوضة', test: (o) => o.status === 'cancelled' || o.status === 'rejected' },
  { key: 'all', label: 'الكل', test: () => true },
];

export default function Orders() {
  const { orders, error, replace } = useOrders();
  const [params, setParams] = useSearchParams();
  const f = params.get('f') || 'active';
  const [q, setQ] = useState('');
  const filter = FILTERS.find((x) => x.key === f) || FILTERS[0];
  const conflicts = useMemo(() => (orders ? findConflicts(orders) : {}), [orders]);
  const list = useMemo(() => {
    const s = q.trim();
    return (orders || []).filter(filter.test).filter((o) => !s || o.ref.includes(s.toUpperCase()) || o.customer.name.includes(s) || o.customer.phone.includes(s.replace(/^0/, '')) || o.dropoff.name.includes(s));
  }, [orders, filter, q]);

  return (
    <div className="space-y-3">
      <h2 className="text-[20px] font-extrabold">الطلبات</h2>
      <div className="relative">
        <Search className="pointer-events-none absolute right-3 top-1/2 size-5 -translate-y-1/2 text-muted" />
        <input className="input pr-10" placeholder="ابحث برقم الطلب أو الاسم أو الهاتف" value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث" />
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="تصفية">
        {FILTERS.map((x) => (
          <button key={x.key} role="tab" aria-selected={x.key === filter.key} onClick={() => setParams({ f: x.key })} className={cn('min-h-9 shrink-0 rounded-full px-3.5 text-[13px] font-semibold', x.key === filter.key ? 'bg-ink text-white' : 'bg-white text-muted shadow-[var(--shadow-soft)]')}>
            {x.label} {orders && <span className="opacity-60">({orders.filter(x.test).length})</span>}
          </button>
        ))}
      </div>
      {error && <Notice tone="warning">{error}</Notice>}
      {!orders && !error && <Spinner />}
      {orders && list.length === 0 && (
        <Card>
          <EmptyState icon={<Inbox className="size-8" />} title="ما في طلبات هون" />
        </Card>
      )}
      <ul className="space-y-3">
        {list.map((o) => (
          <li key={o.id}>
            <OrderCard order={o} onChange={replace} conflicts={conflicts[o.id]} />
          </li>
        ))}
      </ul>
    </div>
  );
}
