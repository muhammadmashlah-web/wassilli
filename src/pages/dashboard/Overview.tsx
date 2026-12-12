import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, Inbox } from 'lucide-react';
import { useApp, useProvider } from '@/app/AppContext';
import { useOrders } from '@/features/orders/useOrders';
import { OrderCard } from '@/features/orders/OrderCard';
import { Card, EmptyState, Notice, Spinner, SectionTitle } from '@/components/ui';
import { businessDateOf, businessToday } from '@/utils/time';
import { IN_PROGRESS_STATUSES, ACTIVE_STATUSES } from '@/features/orders/status';
import { filterPeriod, summarize } from '@/features/finance/calc';
import type { LedgerEntry } from '@/types/domain';
import { formatMoney, cn } from '@/utils/format';
import { findConflicts } from '@/features/schedule/conflicts';

export default function Overview() {
  const { orders, error, replace } = useOrders(20_000);
  const provider = useProvider();
  const { settings } = useApp();
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  useEffect(() => {
    provider.listLedger().then(setLedger).catch(() => {});
  }, [provider, orders]);

  const stats = useMemo(() => {
    if (!orders) return null;
    const today = businessToday();
    const todays = orders.filter((o) => businessDateOf(o.createdAt) === today);
    return {
      today: todays.length,
      pending: orders.filter((o) => o.status === 'pending').length,
      confirmed: orders.filter((o) => o.status === 'confirmed').length,
      inProgress: orders.filter((o) => IN_PROGRESS_STATUSES.includes(o.status)).length,
      deliveredToday: orders.filter((o) => o.status === 'delivered' && o.history.some((h) => h.status === 'delivered' && businessDateOf(h.at) === today)).length,
      scheduled: orders.filter((o) => o.schedule.mode === 'scheduled' && ACTIVE_STATUSES.includes(o.status)).length,
    };
  }, [orders]);
  const revenueToday = summarize(filterPeriod(ledger, 'today')).revenue;
  const conflicts = useMemo(() => (orders ? findConflicts(orders) : {}), [orders]);

  if (!orders && !error) return <Spinner />;
  const tiles: [string, number | string, string, string][] = stats
    ? [
        ['طلبات اليوم', stats.today, '/dashboard/orders?f=today', ''],
        ['طلبات جديدة', stats.pending, '/dashboard/orders?f=pending', stats.pending ? 'text-warning' : ''],
        ['طلبات مؤكدة', stats.confirmed, '/dashboard/orders?f=confirmed', ''],
        ['قيد التوصيل', stats.inProgress, '/dashboard/orders?f=progress', stats.inProgress ? 'text-brand' : ''],
        ['تم التسليم اليوم', stats.deliveredToday, '/dashboard/orders?f=delivered', 'text-success'],
        ['طلبات مجدولة', stats.scheduled, '/dashboard/schedule', ''],
      ]
    : [];
  const active = (orders || []).filter((o) => ACTIVE_STATUSES.includes(o.status)).slice(0, 6);

  return (
    <div className="space-y-5">
      {error && <Notice tone="warning">{error}</Notice>}
      <section aria-label="إحصائيات" className="grid grid-cols-2 gap-3 min-[480px]:grid-cols-3">
        {tiles.map(([label, value, to, cls]) => (
          <Link key={label} to={to} className="card p-3.5">
            <p className="text-[12px] font-semibold text-muted">{label}</p>
            <p className={cn('mt-1 text-[26px] font-extrabold leading-none', cls)}>{value}</p>
          </Link>
        ))}
        <Link to="/dashboard/finance" className="card col-span-2 flex items-center justify-between bg-ink p-4 text-white min-[480px]:col-span-3">
          <div>
            <p className="text-[12px] font-semibold text-white/70">إيرادات اليوم (أجور التوصيل المقبوضة)</p>
            <p className="mt-1 text-[24px] font-extrabold">{formatMoney(revenueToday, settings.currency.label)}</p>
          </div>
          <ArrowLeft className="size-5" />
        </Link>
      </section>

      <section>
        <SectionTitle action={<Link to="/dashboard/orders" className="text-[13px] font-semibold text-brand-dark">كل الطلبات</Link>}>الطلبات الشغالة</SectionTitle>
        {active.length === 0 ? (
          <Card>
            <EmptyState icon={<Inbox className="size-8" />} title="ما في طلبات شغالة">
              الطلبات الجديدة بتطلع هون أول ما يبعتها الزبون.
            </EmptyState>
          </Card>
        ) : (
          <ul className="space-y-3">
            {active.map((o) => (
              <li key={o.id}>
                <OrderCard order={o} onChange={replace} conflicts={conflicts[o.id]} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
