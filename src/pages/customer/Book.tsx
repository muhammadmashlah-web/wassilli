import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { ChevronRight, Store } from 'lucide-react';
import { useApp, useProvider } from '@/app/AppContext';
import { LocationStep } from '@/features/booking/LocationStep';
import { DetailsStep, ReviewStep, ScheduleStep, ServiceStep } from '@/features/booking/steps';
import { clearDraft, loadDraft, rememberLocation, saveDraft } from '@/services/drafts';
import { addGuestRef } from '@/services/guestOrders';
import { NetworkError, RateLimitError, ValidationError } from '@/services/data';
import type { NewOrderInput, OrderDetails, OrderSchedule, PublicMerchant, Stop } from '@/types/domain';
import { uuid } from '@/utils/format';
import { Notice, Spinner } from '@/components/ui';
import { useOnline } from '@/hooks/useOnline';

const emptyStop = (): Stop => ({ name: '', phone: '', neighborhood: '', street: '', details: '', lat: null, lng: null });
const STEP_TITLES = ['الخدمة', 'الاستلام', 'التسليم', 'الوقت', 'التفاصيل', 'المراجعة'];

export const LAST_ORDER_KEY = 'wassilli.lastOrder';

export default function Book() {
  const { categories, customer } = useApp();
  const provider = useProvider();
  const navigate = useNavigate();
  const online = useOnline();
  const [params] = useSearchParams();
  const merchantId = params.get('merchant');
  const [merchant, setMerchant] = useState<PublicMerchant | null | undefined>(merchantId ? undefined : null);

  const initial = useMemo(() => {
    const d = loadDraft();
    const base: NewOrderInput = {
      idempotencyKey: uuid(),
      categoryId: undefined as unknown as null,
      pickup: emptyStop(),
      dropoff: emptyStop(),
      schedule: { mode: params.get('schedule') ? 'scheduled' : 'asap' },
      details: { description: '', size: 'small', fragile: false, feePayer: 'sender' },
      customer: { name: '', phone: '' },
    };
    const merged = { ...base, ...(d?.data || {}) } as NewOrderInput;
    merged.pickup = { ...emptyStop(), ...(d?.data?.pickup || {}) };
    merged.dropoff = { ...emptyStop(), ...(d?.data?.dropoff || {}) };
    if (params.get('schedule')) merged.schedule = { ...merged.schedule, mode: 'scheduled' };
    if (customer && !merged.customer?.phone) merged.customer = { name: merged.customer?.name || customer.name, phone: '0' + customer.phone.slice(3) };
    return { data: merged, step: d?.step || 1, pending: !!d?.pendingSubmit };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [data, setData] = useState<NewOrderInput>(initial.data);
  const [step, setStep] = useState<number>(initial.step);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(initial.pending);
  const submitted = useRef(false);
  const dataRef = useRef(data);
  dataRef.current = data;

  useEffect(() => {
    if (!merchantId) return;
    provider.getPublicMerchant(merchantId).then((m) => {
      setMerchant(m);
      if (m) setData((d) => ({ ...d, merchantPublicId: m.publicId }));
    }).catch(() => setMerchant(null));
  }, [merchantId, provider]);

  // persist minimal draft on every change
  useEffect(() => {
    if (submitted.current) return; // never resurrect a draft after the server confirmed it
    saveDraft({ step, data, pendingSubmit: pending });
  }, [data, step, pending]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [step]);

  const cat = categories.find((c) => c.id === data.categoryId);
  const kind = cat?.kind ?? 'custom';
  const skipPickup = !!merchant;

  useEffect(() => {
    if (skipPickup && step === 2) setStep(3);
  }, [skipPickup, step]);

  const go = (n: number) => {
    if (skipPickup && n === 2) n = step > 2 ? 1 : 3;
    setStep(n);
  };

  const submit = useCallback(
    async (website = '') => {
      setSubmitting(true);
      setError(undefined);
      const input = { ...dataRef.current, website };
      try {
        const res = await provider.createOrder(input);
        if (res.accessToken) addGuestRef({ id: res.id, ref: res.ref, token: res.accessToken, createdAt: new Date().toISOString() });
        if (!merchant) rememberLocation(input.pickup);
        rememberLocation(input.dropoff);
        const order = { ...res.order, categoryName: res.order.categoryName || cat?.name || 'طلب خاص', categoryKind: res.order.categoryKind || kind };
        sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify({ order, token: res.accessToken, duplicate: res.duplicate }));
        submitted.current = true;
        clearDraft();
        navigate(`/order-sent/${res.id}`, { replace: true });
      } catch (e) {
        if (e instanceof NetworkError) {
          setPending(true); // same idempotency key on retry => no duplicate order
        } else if (e instanceof RateLimitError) {
          setError('بعتت طلبات كتير بوقت قصير. استنى شوي أو تواصل معنا مباشرة.');
        } else if (e instanceof ValidationError) {
          setError(e.message === 'spam' ? 'ما قدرنا نقبل الطلب.' : e.message);
        } else {
          setPending(true);
          setError('صار خطأ بالاتصال بالسيرفر. طلبك محفوظ، جرّب كمان مرة.');
        }
      } finally {
        setSubmitting(false);
      }
    },
    [provider, navigate, merchant, cat, kind],
  );

  // automatic retry when the connection comes back
  useEffect(() => {
    if (online && pending && step === 6 && !submitting) submit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  if (merchant === undefined) return <Spinner />;

  const visibleSteps = skipPickup ? STEP_TITLES.filter((_, i) => i !== 1) : STEP_TITLES;
  const visibleIndex = skipPickup && step > 2 ? step - 2 : step - 1;

  return (
    <div className="px-4 pt-3">
      <div className="mb-4">
        <div className="mb-2 flex items-center justify-between text-[13px]">
          <button onClick={() => (step > 1 ? go(step - 1) : navigate('/'))} className="flex items-center gap-1 font-semibold text-muted" aria-label="رجوع">
            <ChevronRight className="size-5" /> {step > 1 ? 'رجوع' : 'الرئيسية'}
          </button>
          <span className="font-semibold text-muted">
            خطوة {visibleIndex + 1} من {visibleSteps.length}: {visibleSteps[visibleIndex]}
          </span>
        </div>
        <div className="flex gap-1" aria-hidden>
          {visibleSteps.map((_, i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= visibleIndex ? 'bg-brand' : 'bg-gray-200'}`} />
          ))}
        </div>
      </div>

      {merchantId && merchant === null && <Notice tone="warning" className="mb-3">رابط المحل مو صالح أو انوقف. فيك تكمّل الطلب عادي.</Notice>}
      {merchant && (
        <div className="card mb-4 flex items-center gap-3 p-3">
          <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand">
            <Store className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[12px] text-muted">الاستلام من</p>
            <p className="truncate text-[15px] font-bold">{merchant.name}</p>
            <p className="truncate text-[12px] text-muted">{merchant.pickupSummary}</p>
          </div>
        </div>
      )}

      {step === 1 && (
        <ServiceStep
          categoryId={data.categoryId}
          customRequest={data.customRequest}
          onNext={(id, custom) => {
            const c = categories.find((x) => x.id === id);
            setData((d) => ({ ...d, categoryId: id, customRequest: custom, schedule: c?.kind === 'scheduled' ? { ...d.schedule, mode: 'scheduled' } : d.schedule }));
            go(2);
          }}
        />
      )}
      {step === 2 && !skipPickup && (
        <LocationStep kind="pickup" value={data.pickup} other={data.dropoff} onBack={() => go(1)} onChange={(s) => setData((d) => ({ ...d, pickup: s }))} onNext={(s) => (setData((d) => ({ ...d, pickup: s })), go(3))} />
      )}
      {step === 3 && (
        <LocationStep kind="dropoff" value={data.dropoff} other={skipPickup ? undefined : data.pickup} onBack={() => go(2)} onChange={(s) => setData((d) => ({ ...d, dropoff: s }))} onNext={(s) => (setData((d) => ({ ...d, dropoff: s })), go(4))} />
      )}
      {step === 4 && (
        <ScheduleStep value={data.schedule} onBack={() => go(3)} onChange={(s: OrderSchedule) => setData((d) => ({ ...d, schedule: s }))} onNext={(s) => (setData((d) => ({ ...d, schedule: s })), go(5))} />
      )}
      {step === 5 && (
        <DetailsStep
          kind={kind}
          details={data.details}
          customer={data.customer}
          onBack={() => go(4)}
          onChange={(det, c) => setData((d) => ({ ...d, details: { ...d.details, ...det } as OrderDetails, customer: c }))}
          onNext={(det, c) => (setData((d) => ({ ...d, details: det, customer: c })), go(6))}
        />
      )}
      {step === 6 && <ReviewStep data={data} categoryName={cat?.name || 'طلب خاص'} merchantName={merchant?.name} onEdit={go} onBack={() => go(5)} onSubmit={submit} submitting={submitting} error={error} offlinePending={pending} />}
    </div>
  );
}
