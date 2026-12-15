import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ClipboardList, RefreshCw, MapPin, Flag, XCircle } from 'lucide-react';
import { useProvider } from '@/app/AppContext';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Notice, Spinner } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import { listGuestRefs, tokenFor } from '@/services/guestOrders';
import type { GuestOrderView } from '@/types/domain';
import { PROGRESS_STEPS, STATUS_LABELS, STATUS_TONE, progressIndex } from '@/features/orders/status';
import { formatDateTime, formatBusinessDate, formatClock } from '@/utils/time';
import { formatMoney, cn } from '@/utils/format';
import { NetworkError } from '@/services/data';

export default function MyOrders() {
  const provider = useProvider();
  const toast = useToast();
  const [orders, setOrders] = useState<GuestOrderView[] | null>(null);
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [cancel, setCancel] = useState<GuestOrderView | null>(null);
  const [cancelling, setCancelling] = useState(false);

  async function load() {
    setLoading(true);
    setError(undefined);
    try {
      const tokens = listGuestRefs().map((r) => r.token);
      const [guest, mine] = await Promise.all([tokens.length ? provider.getGuestOrders(tokens) : [], provider.getMyOrders().catch(() => [] as GuestOrderView[])]);
      const seen = new Set<string>();
      setOrders([...guest, ...mine].filter((o) => (seen.has(o.id) ? false : (seen.add(o.id), true))).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    } catch (e) {
      setError(e instanceof NetworkError ? 'ما في اتصال. حاول كمان شوي.' : 'ما قدرنا نجيب الطلبات.');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function doCancel() {
    if (!cancel) return;
    setCancelling(true);
    try {
      await provider.cancelGuestOrder(cancel.id, tokenFor(cancel.id) || '');
      toast('انلغى الطلب');
      setCancel(null);
      load();
    } catch (e) {
      toast((e as Error).message || 'ما قدرنا نلغي', 'error');
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="space-y-4 px-4 pt-4">
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-extrabold">طلباتي</h1>
        <Button variant="ghost" size="sm" onClick={load} loading={loading} icon={<RefreshCw className="size-4" />}>
          تحديث
        </Button>
      </div>
      <p className="text-[13px] text-muted">هون بتشوف الطلبات اللي بعتتها من هالجهاز بس. ما حدا غيرك بيقدر يشوفها.</p>
      {error && <Notice tone="warning">{error}</Notice>}
      {orders === null && !error && <Spinner />}
      {orders && orders.length === 0 && (
        <EmptyState icon={<ClipboardList className="size-8" />} title="ما عندك طلبات لسا" action={<Link to="/book" className="inline-flex min-h-12 items-center rounded-xl bg-brand px-5 font-bold text-white">اطلب توصيل</Link>}>
          أول ما تبعت طلب، بيطلع هون وبتقدر تتابع حالته.
        </EmptyState>
      )}
      <ul className="space-y-3">
        {orders?.map((o) => {
          const idx = progressIndex(o.status);
          return (
            <li key={o.id}>
              <Card className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="ltr text-[16px] font-extrabold">{o.ref}</p>
                    <p className="text-[13px] text-muted">
                      {o.categoryName} · {formatDateTime(o.createdAt)}
                    </p>
                  </div>
                  <Badge tone={STATUS_TONE[o.status]}>{STATUS_LABELS[o.status]}</Badge>
                </div>
                <div className="mt-3 space-y-1.5 text-[13px]">
                  <p className="flex gap-2">
                    <MapPin className="size-4 shrink-0 text-brand" aria-hidden /> {o.pickupSummary}
                  </p>
                  <p className="flex gap-2">
                    <Flag className="size-4 shrink-0 text-ink" aria-hidden /> {o.dropoffSummary}
                  </p>
                  {o.schedule.mode === 'scheduled' && o.schedule.date && (
                    <p className="text-muted">
                      موعد: {formatBusinessDate(o.schedule.date)}، {formatClock(o.schedule.earliest!)} - {formatClock(o.schedule.latest!)}
                    </p>
                  )}
                  {o.fee != null && <p className="font-semibold">الأجرة: {formatMoney(o.fee, o.currency)}</p>}
                </div>
                {idx >= 0 ? (
                  <ol className="mt-4 flex items-center gap-1" aria-label="مراحل الطلب">
                    {PROGRESS_STEPS.map((s, i) => (
                      <li key={s.status} className="flex flex-1 flex-col items-center gap-1">
                        <span className={cn('h-1.5 w-full rounded-full', i <= idx ? 'bg-brand' : 'bg-gray-200')} />
                        <span className={cn('text-[10px] leading-tight', i <= idx ? 'font-semibold text-ink' : 'text-muted')}>{s.label}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-3 flex items-center gap-1 text-[13px] text-muted">
                    <XCircle className="size-4" /> {STATUS_LABELS[o.status]}
                  </p>
                )}
                {o.status === 'pending' && tokenFor(o.id) && (
                  <button className="mt-3 text-[13px] font-semibold text-danger" onClick={() => setCancel(o)}>
                    إلغاء الطلب
                  </button>
                )}
              </Card>
            </li>
          );
        })}
      </ul>
      <ConfirmDialog open={!!cancel} title="إلغاء الطلب؟" message={`أكيد بدك تلغي الطلب ${cancel?.ref ?? ''}؟ ما فيك ترجعه بعدين.`} confirmLabel="إيه، ألغيه" onConfirm={doCancel} onCancel={() => setCancel(null)} loading={cancelling} />
    </div>
  );
}
