import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link } from 'react-router';
import { CalendarClock, Pencil, Zap } from 'lucide-react';
import { useApp } from '@/app/AppContext';
import { CategoryIcon } from '@/components/icons';
import { Button, Input, Notice, Select, Textarea, Toggle } from '@/components/ui';
import type { CategoryKind, NewOrderInput, OrderDetails, OrderSchedule, ServiceCategory } from '@/types/domain';
import { addDays, businessToday, formatBusinessDate, formatClock } from '@/utils/time';
import { customerSchema, detailsSchema, validateScheduleWindow } from './schema';
import { cn, formatMoney, stopSummary } from '@/utils/format';
import { formatPhone } from '@/utils/phone';
import { estimatePrice } from '@/features/pricing/estimate';

export function StickyActions({ children }: { children: React.ReactNode }) {
  return <div className="sticky bottom-[calc(var(--nav-h)+var(--safe-bottom))] z-20 -mx-4 flex gap-2 border-t border-line bg-white/95 px-4 py-3 backdrop-blur">{children}</div>;
}

/* ---------------- Step 1: service ---------------- */
export function ServiceStep({ categoryId, customRequest, onNext }: { categoryId: string | null | undefined; customRequest?: string; onNext: (id: string | null, custom?: string) => void }) {
  const { categories } = useApp();
  const [sel, setSel] = useState<string | null | undefined>(categoryId);
  const [custom, setCustom] = useState(customRequest || '');
  const [err, setErr] = useState('');
  const selected = categories.find((c) => c.id === sel);
  const needsCustom = sel === null || selected?.kind === 'custom';
  return (
    <div className="space-y-4">
      <h2 className="text-[22px] font-extrabold">شو بدك نوصّل؟</h2>
      <ul className="grid grid-cols-2 gap-3 min-[400px]:grid-cols-3" role="radiogroup" aria-label="نوع الخدمة">
        {categories.map((c: ServiceCategory) => {
          return (
            <li key={c.id}>
              <button
                role="radio"
                aria-checked={sel === c.id}
                onClick={() => {
                  setSel(c.id);
                  setErr('');
                }}
                className={cn('flex h-full min-h-[96px] w-full flex-col items-start gap-2 rounded-2xl border-2 bg-white p-3 text-right transition', sel === c.id ? 'border-brand bg-brand-50' : 'border-transparent shadow-[var(--shadow-soft)]')}
              >
                <CategoryIcon name={c.icon} className="size-6 text-brand" />
                <span className="text-[14px] font-bold leading-snug">{c.name}</span>
                {c.description && <span className="text-[11px] leading-snug text-muted">{c.description}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {needsCustom && <Textarea label="احكيلنا شو بدك بالضبط" value={custom} onChange={(e) => setCustom(e.target.value)} rows={3} error={err} placeholder="مثلاً: بدي حدا يجيبلي مفتاح من عند أخي" />}
      <StickyActions>
        <Button
          block
          disabled={sel === undefined}
          onClick={() => {
            if (needsCustom && custom.trim().length < 3) return setErr('اكتب شو الطلب باختصار');
            onNext(sel ?? null, needsCustom ? custom.trim() : undefined);
          }}
        >
          التالي
        </Button>
      </StickyActions>
    </div>
  );
}

/* ---------------- Step 4: schedule ---------------- */
export function ScheduleStep({ value, onNext, onBack, onChange }: { value: OrderSchedule; onNext: (s: OrderSchedule) => void; onBack: () => void; onChange: (s: OrderSchedule) => void }) {
  const { status } = useApp();
  const [s, setS] = useState<OrderSchedule>(value);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const today = businessToday();
  const update = (patch: Partial<OrderSchedule>) => {
    const v = { ...s, ...patch };
    setS(v);
    onChange(v);
    setErrors({});
  };
  const next = () => {
    if (s.mode === 'scheduled') {
      const issues = validateScheduleWindow(s);
      if (issues.length) return setErrors(Object.fromEntries(issues.map(([k, m]) => [k, m])));
    }
    onNext(s);
  };
  const busy = status && status.availability !== 'available';
  return (
    <div className="space-y-4">
      <h2 className="text-[22px] font-extrabold">إيمتى بدك ياه؟</h2>
      <div className="grid gap-3" role="radiogroup" aria-label="وقت التوصيل">
        {[
          { mode: 'asap' as const, icon: Zap, t: 'بأقرب وقت ممكن', d: 'منتحرك أول ما يتأكد الطلب' },
          { mode: 'scheduled' as const, icon: CalendarClock, t: 'تحديد موعد مسبق', d: 'اختار يوم ووقت الاستلام' },
        ].map((o) => (
          <button key={o.mode} role="radio" aria-checked={s.mode === o.mode} onClick={() => update({ mode: o.mode })} className={cn('flex min-h-[72px] items-center gap-3 rounded-2xl border-2 bg-white p-4 text-right transition', s.mode === o.mode ? 'border-brand bg-brand-50' : 'border-line')}>
            <span className={cn('grid size-11 place-items-center rounded-xl', s.mode === o.mode ? 'bg-brand text-white' : 'bg-gray-100 text-ink')}>
              <o.icon className="size-6" aria-hidden />
            </span>
            <span>
              <span className="block text-[16px] font-bold">{o.t}</span>
              <span className="block text-[13px] text-muted">{o.d}</span>
            </span>
          </button>
        ))}
      </div>
      {s.mode === 'asap' && busy && (
        <Notice tone="warning">
          {status?.availability === 'closed' ? 'نحنا خارج الدوام هلق، رح نرد عليك أول ما نفتح.' : 'المندوب مشغول هلق، ممكن يتأخر الاستلام شوي. فيك كمان تحدد موعد.'}
        </Notice>
      )}
      {s.mode === 'scheduled' && (
        <div className="card space-y-3 p-4">
          <Input label="تاريخ الاستلام" type="date" min={today} max={addDays(today, 30)} value={s.date || ''} onChange={(e) => update({ date: e.target.value })} error={errors.date} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="أبكر وقت للاستلام" type="time" value={s.earliest || ''} onChange={(e) => update({ earliest: e.target.value })} error={errors.earliest} />
            <Input label="آخر وقت للاستلام" type="time" value={s.latest || ''} onChange={(e) => update({ latest: e.target.value })} error={errors.latest} />
          </div>
          <Input label="آخر موعد للتسليم" optional type="time" value={s.deadline || ''} onChange={(e) => update({ deadline: e.target.value })} error={errors.deadline} />
          <p className="text-[12px] text-muted">كل الأوقات بتوقيت سوريا (دمشق).</p>
          <Notice tone="info">الموعد طلب مبدئي. المندوب بيأكدلك إذا الوقت متاح قبل ما يتثبت.</Notice>
        </div>
      )}
      <StickyActions>
        <Button variant="outline" onClick={onBack} className="w-28">
          رجوع
        </Button>
        <Button block onClick={next}>
          التالي
        </Button>
      </StickyActions>
    </div>
  );
}

/* ---------------- Step 5: details ---------------- */
const detailsFormSchema = detailsSchema.extend({ customerName: customerSchema.shape.name, customerPhone: customerSchema.shape.phone });
type DetailsFormValues = z.input<typeof detailsFormSchema>;

export function DetailsStep({ kind, details, customer, onNext, onBack, onChange }: { kind: CategoryKind; details: Partial<OrderDetails>; customer: { name: string; phone: string }; onNext: (d: OrderDetails, c: { name: string; phone: string }) => void; onBack: () => void; onChange: (d: Partial<OrderDetails>, c: { name: string; phone: string }) => void }) {
  const { settings } = useApp();
  const { register, handleSubmit, watch, setValue, formState, setError } = useForm<DetailsFormValues>({
    resolver: zodResolver(detailsFormSchema) as never,
    defaultValues: {
      description: '',
      size: 'small',
      fragile: false,
      feePayer: 'sender',
      handling: '',
      notes: '',
      ...details,
      customerName: customer.name,
      customerPhone: customer.phone,
    } as DetailsFormValues,
    mode: 'onTouched',
  });
  const e = formState.errors;
  const fragile = watch('fragile');
  const sealed = watch('sealed');
  const medicalConfirmed = watch('medicalConfirmed');
  const medical = kind === 'medical';

  const watchAll = watch();
  // keep draft in sync
  const json = JSON.stringify(watchAll);
  useMemoSync(json, () => {
    const { customerName, customerPhone, ...d } = watchAll as DetailsFormValues & Record<string, unknown>;
    onChange(d as Partial<OrderDetails>, { name: (customerName as string) || '', phone: (customerPhone as string) || '' });
  });

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit((v) => {
        const parsed = detailsFormSchema.parse(v);
        if (medical && !parsed.medicalConfirmed) {
          setError('medicalConfirmed', { message: 'لازم تأكد هالنقطة لنقدر ننقل الطلب الطبي' });
          return;
        }
        const { customerName, customerPhone, ...d } = parsed;
        onNext(d as OrderDetails, { name: customerName, phone: customerPhone });
      })}
    >
      <h2 className="text-[22px] font-extrabold">تفاصيل الطلب</h2>

      {medical && (
        <Notice tone="warning" title="توصيل طبي">
          منوصّل أوراق ومغلفات طبية مختومة {settings.medicalSpecimensEnabled ? 'وعينات مخبرية مغلّفة حسب تعليمات المخبر' : 'بس. نقل العينات المخبرية موقّف حالياً'}. لا تكتب نتائج تحاليل أو تشخيص أو اسم مريض.
        </Notice>
      )}

      <Textarea label={medical ? 'وصف مختصر (بدون معلومات طبية)' : 'شو الغرض؟'} rows={2} {...register('description')} error={e.description?.message} placeholder={medical ? 'مثلاً: مغلف مختوم من المخبر للعيادة' : 'مثلاً: كيس فيه أواعي، علبة صغيرة…'} />

      {(kind === 'shop' || kind === 'purchases') && (
        <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
          <Input label="اسم المحل" optional {...register('storeName')} />
          <Input label="مبلغ المشتريات التقريبي" optional type="number" inputMode="numeric" min={0} {...register('purchaseAmount', { valueAsNumber: true })} error={e.purchaseAmount?.message} hint={`المبلغ اللي بيدفعه المندوب عنك (${settings.currency.label})`} />
        </div>
      )}
      {kind === 'shein' && <Input label="رقم الطلبية أو الكود" optional {...register('sheinCode')} placeholder="إذا موجود" />}
      {kind === 'documents' && <Toggle label="مغلف مختوم" description="الأوراق بمغلف مسكّر" checked={!!sealed} onChange={(v) => setValue('sealed', v)} />}

      <fieldset>
        <legend className="label">حجم الغرض التقريبي</legend>
        <div className="grid grid-cols-3 gap-2" role="radiogroup">
          {([
            ['small', 'صغير', 'بينحط بالجيبة أو كيس'],
            ['medium', 'وسط', 'علبة أو شنتاية'],
            ['large', 'كبير', 'بس بيوسع عالموتور'],
          ] as const).map(([v, l, d]) => (
            <label key={v} className={cn('flex cursor-pointer flex-col rounded-xl border-2 p-2.5 text-center', watch('size') === v ? 'border-brand bg-brand-50' : 'border-line bg-white')}>
              <input type="radio" value={v} className="sr-only" {...register('size')} />
              <span className="text-[14px] font-bold">{l}</span>
              <span className="text-[11px] leading-tight text-muted">{d}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <Input label="الوزن (كغ)" optional type="number" inputMode="decimal" step="0.1" min={0} {...register('weightKg', { valueAsNumber: true })} error={e.weightKg?.message} />
        {kind !== 'medical' && <Input label="مبلغ للتحصيل" optional type="number" inputMode="numeric" min={0} {...register('collectAmount', { valueAsNumber: true })} error={e.collectAmount?.message} hint="إذا بدك المندوب يقبض من المستلم" />}
      </div>

      <Toggle label="قابل للكسر" description="منتعامل معه بحذر زيادة" checked={!!fragile} onChange={(v) => setValue('fragile', v)} />
      <Textarea label="طريقة تعامل خاصة" optional rows={2} {...register('handling')} placeholder="مثلاً: لازم يضل واقف، ما ينحط تحت الشمس" />

      {medical && (
        <label className={cn('flex cursor-pointer gap-3 rounded-xl border-2 p-3', e.medicalConfirmed ? 'border-danger' : medicalConfirmed ? 'border-success bg-green-50' : 'border-line bg-white')}>
          <input type="checkbox" className="mt-1 size-5 accent-[var(--color-brand)]" {...register('medicalConfirmed')} />
          <span className="text-[13px] leading-relaxed">
            بأكّد إنو المخبر أو الجهة الطبية وافقت على التغليف وطريقة النقل ودرجة الحرارة، وإنو الطلب ما بيحتاج تجهيزات خاصة ما عند المندوب.
            {e.medicalConfirmed && <span className="mt-1 block font-bold text-danger">{e.medicalConfirmed.message}</span>}
          </span>
        </label>
      )}

      <Select label="مين بيدفع أجرة التوصيل؟" {...register('feePayer')}>
        <option value="sender">المرسل (عند الاستلام)</option>
        <option value="recipient">المستلم (عند التسليم)</option>
        <option value="customer">أنا (صاحب الطلب)</option>
      </Select>

      <Textarea label="ملاحظات إضافية" optional rows={2} {...register('notes')} />

      <div className="card space-y-3 p-4">
        <p className="text-[15px] font-bold">معلوماتك</p>
        <Input label="اسمك" {...register('customerName')} error={e.customerName?.message} autoComplete="name" />
        <Input label="رقم هاتفك" type="tel" inputMode="tel" dir="ltr" className="text-right" placeholder="09xx xxx xxx" {...register('customerPhone')} error={e.customerPhone?.message} autoComplete="tel" hint="منتواصل معك عليه لتأكيد الطلب" />
      </div>

      <StickyActions>
        <Button variant="outline" onClick={onBack} className="w-28">
          رجوع
        </Button>
        <Button type="submit" block>
          راجع الطلب
        </Button>
      </StickyActions>
    </form>
  );
}

// tiny helper: run effect when a serialized value changes
function useMemoSync(key: string, fn: () => void) {
  useEffect(() => {
    fn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/* ---------------- Step 6: review ---------------- */
export function ReviewStep({ data, categoryName, merchantName, onEdit, onBack, onSubmit, submitting, error, offlinePending }: { data: NewOrderInput; categoryName: string; merchantName?: string; onEdit: (step: number) => void; onBack: () => void; onSubmit: (website: string) => void; submitting: boolean; error?: string; offlinePending?: boolean }) {
  const { settings } = useApp();
  const [agree, setAgree] = useState(false);
  const [hp, setHp] = useState('');
  const s = data.schedule;
  const est = estimatePrice(
    settings.pricing,
    data.pickup.lat != null && data.pickup.lng != null ? { lat: data.pickup.lat, lng: data.pickup.lng } : null,
    data.dropoff.lat != null && data.dropoff.lng != null ? { lat: data.dropoff.lat, lng: data.dropoff.lng } : null,
  );
  const Row = ({ title, step, children }: { title: string; step: number; children: React.ReactNode }) => (
    <div className="flex items-start gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-semibold text-muted">{title}</p>
        <div className="mt-0.5 text-[14px] leading-relaxed">{children}</div>
      </div>
      {step > 0 && (
        <button onClick={() => onEdit(step)} className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-[13px] font-semibold text-brand-dark hover:bg-brand-50" aria-label={`تعديل ${title}`}>
          <Pencil className="size-3.5" /> تعديل
        </button>
      )}
    </div>
  );
  return (
    <div className="space-y-4">
      <h2 className="text-[22px] font-extrabold">راجع طلبك</h2>
      <div className="card divide-y divide-line px-4">
        <Row title="نوع الخدمة" step={1}>
          {categoryName}
          {data.customRequest ? ` — ${data.customRequest}` : ''}
        </Row>
        <Row title="مكان الاستلام" step={merchantName ? 0 : 2}>
          {merchantName ? <b>{merchantName}</b> : data.pickup.name && <b>{data.pickup.name} · </b>}
          {merchantName ? '' : stopSummary(data.pickup)}
          {data.pickup.lat != null && !merchantName && <span className="text-[12px] text-success"> · محدد عالخريطة</span>}
        </Row>
        <Row title="مكان التسليم" step={3}>
          <b>{data.dropoff.name}</b> · <span className="ltr">{formatPhone(data.dropoff.phone)}</span>
          <br />
          {stopSummary(data.dropoff)}
          {data.dropoff.lat != null && <span className="text-[12px] text-success"> · محدد عالخريطة</span>}
        </Row>
        <Row title="الوقت المطلوب" step={4}>
          {s.mode === 'asap' ? 'بأقرب وقت ممكن' : `${formatBusinessDate(s.date!)}، بين ${formatClock(s.earliest!)} و ${formatClock(s.latest!)}`}
        </Row>
        {s.mode === 'scheduled' && s.deadline && (
          <Row title="آخر موعد للتسليم" step={4}>
            {formatClock(s.deadline)}
          </Row>
        )}
        <Row title="تفاصيل الطلب" step={5}>
          {data.details.description}
          {data.details.fragile && ' · قابل للكسر'}
          {data.details.collectAmount ? ` · تحصيل ${formatMoney(data.details.collectAmount, settings.currency.label)}` : ''}
        </Row>
        <Row title="معلوماتك" step={5}>
          {data.customer.name} · <span className="ltr">{formatPhone(data.customer.phone)}</span>
        </Row>
        <Row title="أجرة التوصيل" step={0}>
          {est ? (
            <>
              حوالي <b>{formatMoney(est.amount, settings.currency.label)}</b>
              <span className="block text-[12px] text-muted">تقدير حسب {est.basis} ({est.straightKm.toFixed(1)} كم). الأجرة النهائية بيأكدها المندوب.</span>
            </>
          ) : (
            <span className="text-muted">المندوب بيحددها ويأكدها معك قبل التوصيل.</span>
          )}
        </Row>
      </div>

      {/* honeypot field for bots – hidden from people and screen readers */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} name="website" />
        </label>
      </div>

      <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-white p-3">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 size-5 accent-[var(--color-brand)]" />
        <span className="text-[13px] leading-relaxed">
          فهمت إنو الطلب ما بيتثبت إلا بعد ما يأكده المندوب ويتفق معي عالأجرة، ووافقت على{' '}
          <Link to="/terms" className="font-semibold text-brand-dark underline">
            شروط الخدمة
          </Link>{' '}
          و{' '}
          <Link to="/privacy" className="font-semibold text-brand-dark underline">
            الخصوصية
          </Link>
          .
        </span>
      </label>

      {error && <Notice tone="danger">{error}</Notice>}
      {offlinePending && (
        <Notice tone="warning" title="الطلب ما انبعت لسا">
          ما في اتصال. طلبك محفوظ على هالجهاز، ورح نجرّب نبعته تلقائياً أول ما يرجع النت. أو اضغط إرسال مرة تانية.
        </Notice>
      )}

      <StickyActions>
        <Button variant="outline" onClick={onBack} className="w-28" disabled={submitting}>
          رجوع
        </Button>
        <Button block size="lg" disabled={!agree} loading={submitting} onClick={() => onSubmit(hp)}>
          إرسال طلب التوصيل
        </Button>
      </StickyActions>
    </div>
  );
}
