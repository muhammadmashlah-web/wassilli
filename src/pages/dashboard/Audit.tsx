import { ScrollText } from 'lucide-react';
import { useProvider } from '@/app/AppContext';
import { useAsync } from '@/hooks/useAsync';
import { Card, EmptyState, Notice, Spinner } from '@/components/ui';
import { formatDateTime } from '@/utils/time';

const ENT: Record<string, string> = { order: 'طلب', business_settings: 'الإعدادات', service_category: 'خدمة', service_categories: 'خدمة', merchant: 'محل', merchants: 'محل', place: 'مكان', places: 'مكان', driver: 'مندوب', ledger: 'قيد مالي', payments: 'دفعة', expenses: 'مصروف', user_roles: 'صلاحيات' };

export default function Audit() {
  const provider = useProvider();
  const { data, loading, error } = useAsync(() => provider.listAudit(), []);
  if (loading) return <Spinner />;
  return (
    <div className="space-y-4">
      <h2 className="text-[20px] font-extrabold">سجل العمليات</h2>
      <p className="text-[13px] text-muted">كل تغيير مهم (حالة طلب، أجرة، إعدادات، حسابات) بينسجل هون مع الوقت ومين عمله.</p>
      {error && <Notice tone="warning">ما عندك صلاحية أو في مشكلة اتصال.</Notice>}
      {data && data.length === 0 && (
        <Card>
          <EmptyState icon={<ScrollText className="size-8" />} title="ما في عمليات مسجلة لسا" />
        </Card>
      )}
      {data && data.length > 0 && (
        <Card className="divide-y divide-line">
          {data.map((a) => (
            <div key={a.id} className="p-3 text-[13px]">
              <p className="font-semibold">
                {ENT[a.entity] || a.entity}: <span className="ltr">{a.action}</span>
              </p>
              <p className="text-muted">
                {formatDateTime(a.at)} · {a.actor}
              </p>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
