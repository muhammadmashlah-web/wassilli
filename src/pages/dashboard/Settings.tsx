import { useEffect, useState } from 'react';
import { Save, RotateCcw, Send } from 'lucide-react';
import { buildOrderMessage, waLink } from '@/integrations/whatsapp';
import { openExternal } from '@/native/platform';
import type { Order } from '@/types/domain';
import { useApp, useProvider } from '@/app/AppContext';
import type { BusinessSettings } from '@/types/domain';
import { Button, Card, ConfirmDialog, Input, Notice, Textarea, Toggle } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import { MapView } from '@/components/map/MapView';
import { normalizePhone, formatPhone } from '@/utils/phone';
import { isDemoMode } from '@/config/env';
import { resetDemoData } from '@/services/data/demo';

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const num = (v: string) => (v === '' ? null : Number(v));

export default function Settings() {
  const { settings, refreshSettings, refreshStatus } = useApp();
  const provider = useProvider();
  const toast = useToast();
  const [s, setS] = useState<BusinessSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [reset, setReset] = useState(false);
  useEffect(() => setS(settings), [settings]);
  const up = (patch: Partial<BusinessSettings>) => setS((x) => ({ ...x, ...patch }));

  async function save() {
    const wa = s.whatsappNumber ? normalizePhone(s.whatsappNumber) : '';
    const ph = s.contactPhone ? normalizePhone(s.contactPhone) : '';
    if (s.whatsappNumber && !wa) return toast('رقم الواتساب مو صحيح', 'error');
    if (s.contactPhone && !ph) return toast('رقم الهاتف مو صحيح', 'error');
    setSaving(true);
    try {
      await provider.saveSettings({ ...s, whatsappNumber: wa, contactPhone: ph });
      await refreshSettings();
      await refreshStatus();
      toast('انحفظت الإعدادات');
    } catch (e) {
      toast((e as Error).message || 'ما انحفظت', 'error');
    } finally {
      setSaving(false);
    }
  }

  const p = s.pricing;
  return (
    <div className="space-y-4">
      <h2 className="text-[20px] font-extrabold">إعدادات الشغل</h2>

      <Card className="space-y-3 p-4">
        <p className="font-bold">الاسم والهوية</p>
        <div className="grid grid-cols-2 gap-3">
          <Input label="اسم الخدمة" value={s.brandName} onChange={(e) => up({ brandName: e.target.value })} />
          <Input label="الاسم باللاتيني" value={s.brandNameLatin} onChange={(e) => up({ brandNameLatin: e.target.value })} dir="ltr" />
        </div>
        <Input label="رابط الشعار (صورة)" optional dir="ltr" value={s.logoUrl} onChange={(e) => up({ logoUrl: e.target.value })} placeholder="https://… أو اتركه فاضي" />
        <div className="grid grid-cols-2 gap-3">
          <label className="label">
            اللون الأساسي
            <input type="color" className="mt-1 h-12 w-full rounded-xl border border-line" value={s.colors.primary} onChange={(e) => up({ colors: { ...s.colors, primary: e.target.value } })} />
          </label>
          <label className="label">
            اللون الغامق
            <input type="color" className="mt-1 h-12 w-full rounded-xl border border-line" value={s.colors.primaryDark} onChange={(e) => up({ colors: { ...s.colors, primaryDark: e.target.value } })} />
          </label>
        </div>
      </Card>

      <Card className="space-y-3 p-4">
        <p className="font-bold">التواصل</p>
        <Input label="رقم واتساب الشغل" optional type="tel" dir="ltr" className="text-right" value={s.whatsappNumber} onChange={(e) => up({ whatsappNumber: e.target.value })} hint={s.whatsappNumber && normalizePhone(s.whatsappNumber) ? `رح يتسجل: ${formatPhone(s.whatsappNumber)}` : 'مثال: 0933123456 أو +963933123456. إذا فاضي، ما منفتح واتساب لأي رقم.'} />
        <Button
          variant="secondary"
          block
          icon={<Send className="size-5" />}
          disabled={!normalizePhone(s.whatsappNumber || '')}
          onClick={() => {
            const url = waLink(s.whatsappNumber, `[رسالة تجربة]\n${buildOrderMessage(SAMPLE_ORDER)}`);
            if (url) openExternal(url);
          }}
        >
          جرّب رسالة طلب على هالرقم
        </Button>
        <p className="text-[12px] text-muted">بيفتح واتساب برسالة طلب تجريبية بنفس الصيغة اللي بتوصلك من الزبائن. الرسالة ما بتنبعت إلا إذا ضغطت «إرسال».</p>
        <Input label="رقم الهاتف للاتصال" optional type="tel" dir="ltr" className="text-right" value={s.contactPhone} onChange={(e) => up({ contactPhone: e.target.value })} />
      </Card>

      <Card className="space-y-3 p-4">
        <p className="font-bold">أوقات الدوام (بتوقيت دمشق)</p>
        {DAYS.map((d, i) => {
          const h = s.hours[i];
          return (
            <div key={i} className="flex items-center gap-2">
              <label className="flex w-28 shrink-0 items-center gap-2 text-[14px]">
                <input type="checkbox" className="size-5 accent-[var(--color-brand)]" checked={!!h} onChange={(e) => up({ hours: { ...s.hours, [i]: e.target.checked ? { open: '09:00', close: '21:00' } : null } })} />
                {d}
              </label>
              {h ? (
                <>
                  <input type="time" className="input min-h-10 py-2" value={h.open} onChange={(e) => up({ hours: { ...s.hours, [i]: { ...h, open: e.target.value } } })} aria-label={`فتح ${d}`} />
                  <input type="time" className="input min-h-10 py-2" value={h.close} onChange={(e) => up({ hours: { ...s.hours, [i]: { ...h, close: e.target.value } } })} aria-label={`سكر ${d}`} />
                </>
              ) : (
                <span className="text-[13px] text-muted">عطلة</span>
              )}
            </div>
          );
        })}
      </Card>

      <Card className="space-y-3 p-4">
        <p className="font-bold">منطقة الخدمة</p>
        <p className="text-[13px] text-muted">اضغط عالخريطة لتغيير المركز.</p>
        <MapView center={s.serviceArea.center} zoom={13} serviceArea={s.serviceArea} markers={[{ id: 'c', kind: 'pickup', ...s.serviceArea.center, label: 'المركز' }]} onMapClick={(c) => up({ serviceArea: { ...s.serviceArea, center: { lat: +c.lat.toFixed(6), lng: +c.lng.toFixed(6) } } })} height={220} showLocate={false} key={`${s.serviceArea.radiusKm}`} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="نصف القطر (كم)" type="number" min={1} max={50} value={s.serviceArea.radiusKm} onChange={(e) => up({ serviceArea: { ...s.serviceArea, radiusKm: Number(e.target.value) || 1 } })} />
          <Input label="اسم المدينة" value={s.cityName} onChange={(e) => up({ cityName: e.target.value })} />
        </div>
      </Card>

      <Card className="space-y-3 p-4">
        <p className="font-bold">التسعير</p>
        <Notice tone="info">بالمرحلة الأولى المندوب بيحدد الأجرة يدوياً. إذا فعّلت التقدير، بيشوف الزبون رقم تقريبي حسب المسافة المباشرة بس، وما في أسعار افتراضية.</Notice>
        <Toggle label="عرض تقدير تقريبي للأجرة" checked={p.enabled} onChange={(v) => up({ pricing: { ...p, enabled: v } })} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="الأجرة الأساسية" type="number" value={p.baseFee ?? ''} onChange={(e) => up({ pricing: { ...p, baseFee: num(e.target.value) } })} />
          <Input label="لكل كم إضافي" type="number" value={p.perKm ?? ''} onChange={(e) => up({ pricing: { ...p, perKm: num(e.target.value) } })} />
          <Input label="كم مشمولين بالأساسية" type="number" value={p.includedKm ?? ''} onChange={(e) => up({ pricing: { ...p, includedKm: num(e.target.value) } })} />
          <Input label="إضافة الاستعجال" type="number" value={p.urgencySurcharge ?? ''} onChange={(e) => up({ pricing: { ...p, urgencySurcharge: num(e.target.value) } })} />
          <Input label="الانتظار لكل دقيقة" type="number" value={p.waitingPerMinute ?? ''} onChange={(e) => up({ pricing: { ...p, waitingPerMinute: num(e.target.value) } })} />
          <Input label="رحلة الرجعة (%)" type="number" value={p.returnTripPercent ?? ''} onChange={(e) => up({ pricing: { ...p, returnTripPercent: num(e.target.value) } })} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label="رمز العملة" dir="ltr" value={s.currency.code} onChange={(e) => up({ currency: { ...s.currency, code: e.target.value } })} />
          <Input label="اسم العملة المعروض" value={s.currency.label} onChange={(e) => up({ currency: { ...s.currency, label: e.target.value } })} />
        </div>
      </Card>

      <Card className="space-y-3 p-4">
        <p className="font-bold">التشغيل</p>
        <Toggle label="استقبال طلبات مجدولة وأنا مشغول" checked={s.allowScheduledWhileBusy} onChange={(v) => up({ allowScheduledWhileBusy: v })} />
        <Toggle label="نقل العينات المخبرية" description="فعّلها بس بعد التأكد من إجراءات السلامة والتغليف مع المخابر" checked={s.medicalSpecimensEnabled} onChange={(v) => up({ medicalSpecimensEnabled: v })} />
        <Toggle label="WhatsApp Business API" description="غير متاح بهالنسخة — بيحتاج حساب أعمال موثّق وسيرفر" checked={false} disabled onChange={() => {}} />
      </Card>

      <Card className="space-y-3 p-4">
        <p className="font-bold">نصوص الواجهة</p>
        <Input label="التحية" value={s.content.welcomeTitle} onChange={(e) => up({ content: { ...s.content, welcomeTitle: e.target.value } })} />
        <Input label="السؤال الرئيسي" value={s.content.welcomeQuestion} onChange={(e) => up({ content: { ...s.content, welcomeQuestion: e.target.value } })} />
        <Input label="الوصف" value={s.content.welcomeSubtitle} onChange={(e) => up({ content: { ...s.content, welcomeSubtitle: e.target.value } })} />
        <Textarea label="نبذة عنّا" value={s.content.aboutText} onChange={(e) => up({ content: { ...s.content, aboutText: e.target.value } })} />
      </Card>

      {isDemoMode && (
        <Card className="space-y-2 p-4">
          <p className="font-bold">البيانات التجريبية</p>
          <Button variant="outline" icon={<RotateCcw className="size-4" />} onClick={() => setReset(true)}>
            إرجاع البيانات التجريبية للبداية
          </Button>
        </Card>
      )}

      <div className="sticky bottom-[calc(var(--nav-h)+var(--safe-bottom)+8px)]">
        <Button block size="lg" onClick={save} loading={saving} icon={<Save className="size-5" />}>
          حفظ الإعدادات
        </Button>
      </div>
      <ConfirmDialog
        open={reset}
        title="إرجاع البيانات التجريبية؟"
        message="كل الطلبات والإعدادات التجريبية على هالجهاز رح تنمسح وترجع للبداية."
        confirmLabel="إيه، رجّعها"
        onCancel={() => setReset(false)}
        onConfirm={() => {
          resetDemoData();
          window.location.reload();
        }}
      />
    </div>
  );
}

/** Clearly-labelled sample used only by the "try a message" button. */
const SAMPLE_ORDER = {
  ref: 'W-TEST-0001',
  categoryName: 'توصيل طرد أو غرض',
  categoryKind: 'parcel',
  customer: { name: 'زبون تجريبي', phone: '963900000000' },
  pickup: { name: 'محل تجريبي', phone: '', neighborhood: 'مكان الاستلام', street: 'أقرب معلم', details: '' },
  dropoff: { name: 'مستلم تجريبي', phone: '', neighborhood: 'مكان التسليم', street: 'أقرب معلم', details: '' },
  schedule: { mode: 'asap' },
  details: { description: 'كرتونة صغيرة (تجربة)', size: 'small', fragile: false, feePayer: 'sender' },
  currency: 'ل.س',
} as unknown as Order;
