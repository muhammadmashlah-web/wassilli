import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Check, CheckCircle2, Clock, Copy, MessageCircle, Phone, ClipboardList, Hourglass } from 'lucide-react';
import { useApp, useProvider } from '@/app/AppContext';
import { Button, Card, Notice } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import { getNotificationAdapter } from '@/services/notifications';
import { copyText, openExternal } from '@/native/platform';
import { telLink } from '@/utils/phone';
import { tokenFor } from '@/services/guestOrders';
import type { GuestOrderView, Order } from '@/types/domain';
import { STATUS_LABELS } from '@/features/orders/status';
import { LAST_ORDER_KEY } from './Book';
import { cn } from '@/utils/format';

export default function OrderSent() {
  const { id } = useParams();
  const { settings } = useApp();
  const provider = useProvider();
  const toast = useToast();
  const stored = useMemo(() => {
    try {
      const v = JSON.parse(sessionStorage.getItem(LAST_ORDER_KEY) || 'null') as { order: Order; duplicate?: boolean } | null;
      return v && v.order.id === id ? v : null;
    } catch {
      return null;
    }
  }, [id]);
  const order = stored?.order ?? null;
  const [server, setServer] = useState<GuestOrderView | null>(null);
  const [waOpened, setWaOpened] = useState(false);
  const token = id ? tokenFor(id) : null;

  useEffect(() => {
    if (!token) return;
    const load = () => provider.getGuestOrders([token]).then((r) => setServer(r[0] ?? null)).catch(() => {});
    load();
    const t = setInterval(load, 20_000);
    return () => clearInterval(t);
  }, [provider, token]);

  const handoff = order ? getNotificationAdapter().prepareOrderHandoff(order, settings.whatsappNumber) : null;
  const ref = order?.ref || server?.ref || '';
  const confirmed = server && !['pending', 'rejected', 'cancelled'].includes(server.status);

  async function openWhatsApp() {
    if (!handoff?.url) return;
    openExternal(handoff.url);
    setWaOpened(true);
    if (token && id) provider.markWhatsAppOpened(id, token).catch(() => {});
  }

  async function copy() {
    if (!handoff) return;
    const ok = await copyText(handoff.text);
    toast(ok ? 'انسخت الرسالة' : 'ما قدرنا ننسخ', ok ? 'success' : 'error');
  }

  const steps = [
    { done: true, title: 'انسجل طلبك عنا', desc: `رقم الطلب: ${ref}` },
    {
      done: waOpened,
      title: waOpened ? 'انفتح واتساب' : 'ابعتلنا الطلب عالواتساب',
      desc: waOpened ? 'تأكد إنك ضغطت زر الإرسال جوّا واتساب. نحنا ما منقدر نتأكد إذا انبعتت الرسالة.' : 'الرسالة جاهزة، بس لازم تضغط "إرسال" بواتساب.',
    },
    {
      done: !!confirmed,
      title: confirmed ? 'تأكد الطلب من المندوب' : 'بانتظار تأكيد المندوب',
      desc: server ? `الحالة الحالية: ${STATUS_LABELS[server.status]}` : 'المندوب بيتواصل معك ليأكد الموعد والأجرة.',
    },
  ];

  return (
    <div className="space-y-4 px-4 pt-5">
      <div className="flex flex-col items-center text-center">
        <div className="mb-3 grid size-20 place-items-center rounded-full bg-green-50">
          <CheckCircle2 className="size-11 text-success" aria-hidden />
        </div>
        <h1 className="text-[22px] font-extrabold">{stored?.duplicate ? 'طلبك مسجّل من قبل' : 'تمام! انسجل طلبك'}</h1>
        <p className="mt-1 text-[14px] text-muted">احفظ رقم الطلب للمتابعة</p>
        {ref && <p className="ltr mt-2 rounded-xl bg-white px-4 py-2 text-[22px] font-extrabold tracking-wider shadow-[var(--shadow-soft)]">{ref}</p>}
      </div>

      <Card className="p-4">
        <ol className="space-y-4">
          {steps.map((s, i) => (
            <li key={i} className="flex gap-3">
              <span className={cn('grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold', s.done ? 'bg-success text-white' : 'bg-gray-100 text-muted')}>{s.done ? <Check className="size-4" /> : i === 2 ? <Hourglass className="size-4" /> : i + 1}</span>
              <div>
                <p className="text-[15px] font-bold">{s.title}</p>
                <p className="text-[13px] text-muted">{s.desc}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card>

      {order ? (
        <div className="space-y-2">
          {handoff?.url ? (
            <Button variant="whatsapp" size="lg" block onClick={openWhatsApp} icon={<MessageCircle className="size-6" />}>
              {waOpened ? 'افتح واتساب مرة تانية' : 'افتح واتساب وابعت الطلب'}
            </Button>
          ) : (
            <Notice tone="warning" title="رقم الواتساب تبع الخدمة لسا ما انضاف">
              طلبك انسجل بالنظام والمندوب بيشوفه. فيك تنسخ تفاصيل الطلب وتبعتها بأي طريقة.
            </Notice>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={copy} icon={<Copy className="size-4" />}>
              نسخ الرسالة
            </Button>
            {settings.contactPhone ? (
              <a href={telLink(settings.contactPhone)} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-white px-4 font-semibold">
                <Phone className="size-4" /> اتصل فينا
              </a>
            ) : (
              <Link to="/contact" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-white px-4 font-semibold">
                تواصل معنا
              </Link>
            )}
          </div>
          {waOpened && <p className="text-center text-[12px] text-muted">إذا ما انفتح واتساب، انسخ الرسالة وابعتها يدوياً، أو اتصل فينا وأعطينا رقم الطلب.</p>}
        </div>
      ) : (
        <Notice tone="info">تفاصيل الرسالة ما عادت متاحة على هالصفحة. تابع طلبك من "طلباتي" أو تواصل معنا وأعطينا رقم الطلب.</Notice>
      )}

      <Link to="/my-orders" className="flex items-center justify-center gap-2 py-3 text-[15px] font-semibold text-brand-dark">
        <ClipboardList className="size-5" /> تابع طلباتي
      </Link>
      <p className="flex items-center justify-center gap-1 text-center text-[12px] text-muted">
        <Clock className="size-3.5" /> وقت التوصيل والأجرة بيتأكدوا من المندوب. ما في شي مضمون قبل التأكيد.
      </p>
    </div>
  );
}
