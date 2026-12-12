import { MessageCircle, Phone, Clock, MapPin, Info } from 'lucide-react';
import { useApp } from '@/app/AppContext';
import { Button, Card, Notice } from '@/components/ui';
import { waLink } from '@/integrations/whatsapp';
import { formatPhone, telLink } from '@/utils/phone';
import { openExternal } from '@/native/platform';
import { formatClock } from '@/utils/time';
import { AvailabilityBadge } from '@/components/layout/AvailabilityBadge';

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

export default function Contact() {
  const { settings } = useApp();
  const wa = waLink(settings.whatsappNumber, `مرحبا ${settings.brandName}، عندي استفسار:`);
  return (
    <div className="space-y-4 px-4 pt-4">
      <h1 className="text-[22px] font-extrabold">تواصل معنا</h1>
      <Card className="space-y-3 p-4">
        <AvailabilityBadge />
        {wa ? (
          <Button variant="whatsapp" size="lg" block icon={<MessageCircle className="size-6" />} onClick={() => openExternal(wa)}>
            راسلنا عالواتساب
          </Button>
        ) : null}
        {settings.contactPhone ? (
          <a href={telLink(settings.contactPhone)} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-line bg-white font-bold">
            <Phone className="size-5" /> اتصل: <span className="ltr">{formatPhone(settings.contactPhone)}</span>
          </a>
        ) : null}
        {!wa && !settings.contactPhone && <Notice tone="warning">أرقام التواصل لسا ما انضافت. صاحب الخدمة بيضيفها من لوحة الإدارة.</Notice>}
      </Card>
      <Card className="p-4">
        <p className="mb-2 flex items-center gap-2 font-bold">
          <Clock className="size-5 text-brand" /> أوقات الدوام
        </p>
        <ul className="divide-y divide-line text-[14px]">
          {DAYS.map((d, i) => {
            const h = settings.hours[i];
            return (
              <li key={i} className="flex justify-between py-2">
                <span>{d}</span>
                <span className={h ? '' : 'text-muted'}>{h ? `${formatClock(h.open)} - ${formatClock(h.close)}` : 'عطلة'}</span>
              </li>
            );
          })}
        </ul>
      </Card>
      <Card className="space-y-2 p-4 text-[14px]">
        <p className="flex items-center gap-2 font-bold">
          <MapPin className="size-5 text-brand" /> منطقة الخدمة
        </p>
        <p className="text-muted">{settings.cityName}، ضمن حوالي {settings.serviceArea.radiusKm} كم من المركز. برّا هالمنطقة اسألنا قبل.</p>
        <p className="flex items-center gap-2 pt-2 font-bold">
          <Info className="size-5 text-brand" /> عنّا
        </p>
        <p className="text-muted">{settings.content.aboutText}</p>
      </Card>
    </div>
  );
}
