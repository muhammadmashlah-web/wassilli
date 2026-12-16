import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ChevronRight, Copy, ExternalLink } from 'lucide-react';
import { useApp, useProvider } from '@/app/AppContext';
import type { Order, Stop } from '@/types/domain';
import { Badge, Card, Notice, Spinner } from '@/components/ui';
import { STATUS_LABELS, STATUS_TONE } from '@/features/orders/status';
import { OrderActions } from '@/features/orders/OrderActions';
import { MapView, type MapMarker } from '@/components/map/MapView';
import { formatDateTime, formatClock, formatBusinessDate } from '@/utils/time';
import { formatMoney } from '@/utils/format';
import { formatPhone, telLink } from '@/utils/phone';
import { mapLink, straightLineKm } from '@/integrations/geo';
import { buildOrderMessage } from '@/integrations/whatsapp';
import { copyText, openExternal } from '@/native/platform';
import { useToast } from '@/components/ui/Toast';
import { conflictsFor } from '@/features/schedule/conflicts';

const SIZE = { small: 'صغير', medium: 'وسط', large: 'كبير' };
const PAYER = { sender: 'المرسل', recipient: 'المستلم', customer: 'صاحب الطلب' };

function StopBlock({ title, s, color }: { title: string; s: Stop; color: string }) {
  return (
    <div className="space-y-1 text-[14px]">
      <p className="flex items-center gap-2 text-[12px] font-bold text-muted">
        <span className="size-2.5 rounded-full" style={{ background: color }} /> {title}
      </p>
      {s.name && <p className="font-bold">{s.name}</p>}
      {s.phone && (
        <a href={telLink(s.phone)} className="ltr font-semibold text-brand-dark">
          {formatPhone(s.phone)}
        </a>
      )}
      <p>{[s.neighborhood, s.street, s.details].filter(Boolean).join('، ') || '—'}</p>
      {s.instructions && <p className="text-muted">📝 {s.instructions}</p>}
      {s.lat != null && s.lng != null && (
        <button onClick={() => openExternal(mapLink(s.lat!, s.lng!))} className="flex items-center gap-1 text-[13px] font-semibold text-brand-dark">
          <ExternalLink className="size-3.5" /> فتح بالخرائط
        </button>
      )}
    </div>
  );
}

export default function OrderDetail() {
  const { id } = useParams();
  const provider = useProvider();
  const { settings } = useApp();
  const toast = useToast();
  const [order, setOrder] = useState<Order | null | undefined>();
  const [all, setAll] = useState<Order[]>([]);
  useEffect(() => {
    provider.getOrder(id!).then(setOrder).catch(() => setOrder(null));
    provider.listOrders().then(setAll).catch(() => {});
  }, [id, provider]);
  const conflicts = useMemo(() => (order ? conflictsFor(order, all).map((o) => o.ref) : []), [order, all]);

  if (order === undefined) return <Spinner />;
  if (!order) return <Notice tone="danger">الطلب مو موجود.</Notice>;
  const markers: MapMarker[] = [];
  if (order.pickup.lat != null) markers.push({ id: 'p', kind: 'pickup', lat: order.pickup.lat, lng: order.pickup.lng!, label: 'الاستلام' });
  if (order.dropoff.lat != null) markers.push({ id: 'd', kind: 'dropoff', lat: order.dropoff.lat, lng: order.dropoff.lng!, label: 'التسليم' });
  const km = markers.length === 2 ? straightLineKm(markers[0], markers[1]) : null;
  const d = order.details;

  return (
    <div className="space-y-4">
      <Link to="/dashboard/orders" className="flex items-center gap-1 text-[14px] font-semibold text-muted">
        <ChevronRight className="size-5" /> الطلبات
      </Link>
      <Card className="p-4">
        <div className="flex items-start justify-between">
          <div>
            <p className="ltr text-[20px] font-extrabold">{order.ref}</p>
            <p className="text-[13px] text-muted">
              {order.categoryName}
              {order.customRequest ? ` — ${order.customRequest}` : ''} · {formatDateTime(order.createdAt)}
            </p>
          </div>
          <Badge tone={STATUS_TONE[order.status]}>{STATUS_LABELS[order.status]}</Badge>
        </div>
        {conflicts.length > 0 && <Notice tone="warning" className="mt-3">موعد هالطلب متداخل مع: {conflicts.join('، ')}</Notice>}
        {order.whatsappOpenedAt && <p className="mt-2 text-[12px] text-muted">الزبون فتح واتساب {formatDateTime(order.whatsappOpenedAt)} (ما منعرف إذا بعت الرسالة).</p>}
        <div className="mt-4">
          <OrderActions order={order} onChange={setOrder} conflicts={order.status === 'pending' ? conflicts : []} />
        </div>
      </Card>

      {markers.length > 0 && (
        <Card className="p-2">
          <MapView center={markers[0]} markers={markers} fitMarkers height={220} showLocate={false} />
          {km != null && <p className="px-2 pt-2 text-[12px] text-muted">المسافة المباشرة (خط مستقيم): {km.toFixed(1)} كم — مسافة الطريق الفعلية أطول.</p>}
        </Card>
      )}

      <Card className="space-y-4 p-4">
        <StopBlock title="الاستلام" s={order.pickup} color="var(--color-brand)" />
        <hr className="border-line" />
        <StopBlock title="التسليم" s={order.dropoff} color="#17212B" />
      </Card>

      {order.items && order.items.length > 0 && (
        <Card className="space-y-2 p-4 text-[14px]">
          <div className="flex items-center justify-between">
            <p className="font-bold">المنتجات المطلوبة من {order.pickup.name}</p>
            {order.merchantState && (
              <span className="chip bg-brand-50 text-brand-dark">{{ new: 'المتجر لسا ما شافه', accepted: 'المتجر عم يجهّزه', ready: 'جاهز بالمتجر', rejected: 'المتجر قال مو متوفر' }[order.merchantState]}</span>
            )}
          </div>
          <ul className="space-y-1">
            {order.items.map((i, k) => (
              <li key={k} className="flex justify-between gap-2">
                <span>
                  {i.name} <b>× {i.qty}</b>
                </span>
                <span className="text-muted">{formatMoney(i.price * i.qty, settings.currency.label)}</span>
              </li>
            ))}
          </ul>
          <p className="flex justify-between border-t border-line pt-2 font-bold">
            <span>حق المنتجات (بتاخده من الزبون وبتعطيه للمتجر)</span>
            <span>{formatMoney(order.itemsTotal ?? 0, settings.currency.label)}</span>
          </p>
        </Card>
      )}

      <Card className="space-y-2 p-4 text-[14px]">
        <p className="font-bold">التفاصيل</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
          <dt className="text-muted">الوقت</dt>
          <dd>{order.schedule.mode === 'asap' ? 'بأقرب وقت' : `${formatBusinessDate(order.schedule.date!)}، ${formatClock(order.schedule.earliest!)} - ${formatClock(order.schedule.latest!)}`}</dd>
          {order.schedule.deadline && (
            <>
              <dt className="text-muted">آخر موعد تسليم</dt>
              <dd>{formatClock(order.schedule.deadline)}</dd>
            </>
          )}
          <dt className="text-muted">الغرض</dt>
          <dd>{d.description}</dd>
          <dt className="text-muted">الحجم</dt>
          <dd>
            {SIZE[d.size]}
            {d.weightKg ? ` · ${d.weightKg} كغ` : ''}
            {d.fragile ? ' · قابل للكسر' : ''}
            {d.sealed ? ' · مغلف مختوم' : ''}
          </dd>
          {d.handling && (
            <>
              <dt className="text-muted">تعامل خاص</dt>
              <dd>{d.handling}</dd>
            </>
          )}
          {d.storeName && (
            <>
              <dt className="text-muted">المحل</dt>
              <dd>{d.storeName}</dd>
            </>
          )}
          {d.sheinCode && (
            <>
              <dt className="text-muted">كود شي إن</dt>
              <dd className="ltr">{d.sheinCode}</dd>
            </>
          )}
          {d.purchaseAmount ? (
            <>
              <dt className="text-muted">مشتريات</dt>
              <dd>{formatMoney(d.purchaseAmount, settings.currency.label)}</dd>
            </>
          ) : null}
          {d.collectAmount ? (
            <>
              <dt className="text-muted">تحصيل</dt>
              <dd>
                {formatMoney(d.collectAmount, settings.currency.label)} {order.collectedCash ? '✓ محصّل' : ''}
              </dd>
            </>
          ) : null}
          {order.categoryKind === 'medical' && (
            <>
              <dt className="text-muted">موافقة طبية</dt>
              <dd>{d.medicalConfirmed ? 'أكّد الزبون موافقة الجهة الطبية' : '—'}</dd>
            </>
          )}
          <dt className="text-muted">الأجرة</dt>
          <dd>
            {order.fee != null ? formatMoney(order.fee, order.currency) : 'لسا ما تحددت'} · يدفعها {PAYER[d.feePayer]} {order.feePaid ? '✓ مقبوضة' : ''}
          </dd>
          {d.notes && (
            <>
              <dt className="text-muted">ملاحظات</dt>
              <dd>{d.notes}</dd>
            </>
          )}
          <dt className="text-muted">الزبون</dt>
          <dd>
            {order.customer.name} ·{' '}
            <a className="ltr font-semibold text-brand-dark" href={telLink(order.customer.phone)}>
              {formatPhone(order.customer.phone)}
            </a>
          </dd>
        </dl>
        <button
          className="mt-2 flex items-center gap-1 text-[13px] font-semibold text-brand-dark"
          onClick={async () => {
            await copyText(buildOrderMessage(order));
            toast('انسخت تفاصيل الطلب');
          }}
        >
          <Copy className="size-3.5" /> نسخ تفاصيل الطلب
        </button>
      </Card>

      <Card className="p-4">
        <p className="mb-3 font-bold">سجل الحالة</p>
        <ol className="space-y-3 border-r-2 border-line pr-4">
          {order.history.map((h, i) => (
            <li key={i} className="relative text-[13px]">
              <span className="absolute -right-[23px] top-1 size-3 rounded-full border-2 border-white bg-brand" />
              <p className="font-semibold">{STATUS_LABELS[h.status]}</p>
              <p className="text-muted">
                {formatDateTime(h.at)}
                {h.note ? ` — ${h.note}` : ''}
              </p>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
