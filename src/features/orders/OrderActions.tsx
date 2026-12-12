import { useState } from 'react';
import { Check, Phone, MessageCircle, MapPinned, X, Banknote, Ban, ArrowLeftCircle, AlertTriangle, HandCoins } from 'lucide-react';
import type { Order, OrderStatus } from '@/types/domain';
import { useApp, useProvider } from '@/app/AppContext';
import { Button, ConfirmDialog, Input, Sheet, Textarea, Notice } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import { NEXT_ACTION_LABEL, nextForwardStatus, canTransition } from './status';
import { telLink } from '@/utils/phone';
import { openExternal } from '@/native/platform';
import { waLink, buildCourierToCustomerMessage } from '@/integrations/whatsapp';
import { navigationLink } from '@/integrations/geo';
import { formatMoney } from '@/utils/format';

/** All courier quick actions for one order. Destructive ones require confirmation. */
export function OrderActions({ order, onChange, compact, conflicts = [] }: { order: Order; onChange: (o: Order) => void; compact?: boolean; conflicts?: string[] }) {
  const provider = useProvider();
  const { settings } = useApp();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [feeOpen, setFeeOpen] = useState(false);
  const [fee, setFee] = useState(order.fee?.toString() ?? '');
  const [confirm, setConfirm] = useState<null | 'cancelled' | 'rejected' | 'accept'>(null);
  const [reason, setReason] = useState('');

  async function act(key: string, fn: () => Promise<Order>, msg: string) {
    setBusy(key);
    try {
      onChange(await fn());
      toast(msg);
      return true;
    } catch (e) {
      toast((e as Error).message || 'صار خطأ', 'error');
      return false;
    } finally {
      setBusy(null);
    }
  }
  const setStatus = (s: OrderStatus, note?: string) => act(s, () => provider.updateOrderStatus(order.id, s, note), 'انحفظت الحالة');

  const next = nextForwardStatus(order.status);
  const target = order.status === 'picking_up' || order.status === 'confirmed' ? order.pickup : order.dropoff;
  const wa = waLink(order.customer.phone, buildCourierToCustomerMessage(order, settings.currency.label, settings.brandName));

  const contact = (
    <div className="grid grid-cols-3 gap-2">
      <a href={telLink(order.customer.phone)} className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-line bg-white text-[13px] font-semibold" aria-label="اتصال بالزبون">
        <Phone className="size-4" /> اتصال
      </a>
      <button disabled={!wa} onClick={() => wa && openExternal(wa)} className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-line bg-white text-[13px] font-semibold text-[#1FAF38] disabled:opacity-40">
        <MessageCircle className="size-4" /> واتساب
      </button>
      <button disabled={target.lat == null} onClick={() => target.lat != null && openExternal(navigationLink(target.lat, target.lng!))} className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-line bg-white text-[13px] font-semibold disabled:opacity-40" title={target.lat == null ? 'ما في موقع عالخريطة' : undefined}>
        <MapPinned className="size-4" /> الخريطة
      </button>
    </div>
  );

  return (
    <div className="space-y-2">
      {order.status === 'pending' && (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="success" onClick={() => (conflicts.length ? setConfirm('accept') : setStatus('confirmed'))} loading={busy === 'confirmed'} icon={<Check className="size-4" />}>
            قبول الطلب
          </Button>
          <Button variant="secondary" onClick={() => setFeeOpen(true)} icon={<Banknote className="size-4" />}>
            {order.fee != null ? `الأجرة: ${formatMoney(order.fee, settings.currency.label)}` : 'تحديد الأجرة'}
          </Button>
        </div>
      )}
      {next && (
        <div className="flex gap-2">
          <Button block onClick={() => setStatus(next)} loading={busy === next} icon={<ArrowLeftCircle className="size-5" />}>
            {NEXT_ACTION_LABEL[order.status]}
          </Button>
          {!order.feePaid && (
            <Button variant="secondary" onClick={() => setFeeOpen(true)} icon={<Banknote className="size-4" />} className="shrink-0">
              {order.fee != null ? formatMoney(order.fee, settings.currency.label) : 'الأجرة'}
            </Button>
          )}
        </div>
      )}
      {order.status === 'delivered' && (
        <div className="grid grid-cols-2 gap-2">
          {order.fee == null ? (
            <Button variant="secondary" onClick={() => setFeeOpen(true)} icon={<Banknote className="size-4" />}>
              تحديد الأجرة
            </Button>
          ) : (
            <Button variant={order.feePaid ? 'outline' : 'success'} disabled={order.feePaid} loading={busy === 'paid'} onClick={() => act('paid', () => provider.markFeePaid(order.id), 'انسجلت الأجرة بالحسابات')} icon={<Check className="size-4" />}>
              {order.feePaid ? 'الأجرة مقبوضة ✓' : 'قبضت الأجرة'}
            </Button>
          )}
          {!!order.details.collectAmount && (
            <Button variant={order.collectedCash ? 'outline' : 'secondary'} disabled={order.collectedCash} loading={busy === 'cod'} onClick={() => act('cod', () => provider.markCashCollected(order.id), 'انسجل المبلغ المحصّل')} icon={<HandCoins className="size-4" />}>
              {order.collectedCash ? 'المبلغ محصّل ✓' : `حصّلت ${formatMoney(order.details.collectAmount, settings.currency.label)}`}
            </Button>
          )}
        </div>
      )}
      {!compact && contact}
      {compact && ['confirmed', 'picking_up', 'picked_up', 'in_transit', 'pending'].includes(order.status) && contact}
      {(canTransition(order.status, 'cancelled') || canTransition(order.status, 'rejected')) && !compact && (
        <div className="flex gap-2 pt-1">
          {canTransition(order.status, 'rejected') && (
            <Button variant="ghost" size="sm" className="text-danger" onClick={() => setConfirm('rejected')} icon={<Ban className="size-4" />}>
              رفض
            </Button>
          )}
          <Button variant="ghost" size="sm" className="text-danger" onClick={() => setConfirm('cancelled')} icon={<X className="size-4" />}>
            إلغاء الطلب
          </Button>
        </div>
      )}

      <Sheet
        open={feeOpen}
        onClose={() => setFeeOpen(false)}
        title="تحديد أجرة التوصيل"
        footer={
          <Button
            block
            loading={busy === 'fee'}
            onClick={async () => {
              const v = Number(fee);
              if (!(v >= 0) || fee === '') return toast('اكتب رقم صحيح', 'error');
              if (await act('fee', () => provider.setOrderFee(order.id, v), 'انحفظت الأجرة')) setFeeOpen(false);
            }}
          >
            حفظ الأجرة
          </Button>
        }
      >
        <Input label={`الأجرة (${settings.currency.label})`} type="number" inputMode="numeric" min={0} value={fee} onChange={(e) => setFee(e.target.value)} autoFocus />
        <p className="mt-2 text-[13px] text-muted">الأجرة اللي اتفقت عليها مع الزبون. بتظهر للزبون بصفحة "طلباتي".</p>
      </Sheet>

      <ConfirmDialog
        open={confirm === 'cancelled' || confirm === 'rejected'}
        title={confirm === 'rejected' ? 'رفض الطلب؟' : 'إلغاء الطلب؟'}
        message={`الطلب ${order.ref} رح ${confirm === 'rejected' ? 'ينرفض' : 'ينلغى'} وما فيك ترجعه.`}
        confirmLabel={confirm === 'rejected' ? 'إيه، ارفضه' : 'إيه، ألغيه'}
        loading={busy === confirm}
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          if (await setStatus(confirm as OrderStatus, reason || undefined)) {
            setConfirm(null);
            setReason('');
          }
        }}
      >
        <div className="mt-3">
          <Textarea label="السبب" optional rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirm === 'accept'}
        title="في تعارض بالمواعيد"
        message={`هالطلب موعده متداخل مع: ${conflicts.join('، ')}. مع مندوب واحد ممكن ما تلحّق. متأكد بدك تقبله؟`}
        confirmLabel="قبول رغم التعارض"
        tone="primary"
        loading={busy === 'confirmed'}
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          if (await setStatus('confirmed')) setConfirm(null);
        }}
      >
        <Notice tone="warning" className="mt-3">
          <AlertTriangle className="inline size-4" /> اتفق مع الزبون على وقت تاني إذا لازم.
        </Notice>
      </ConfirmDialog>
    </div>
  );
}
