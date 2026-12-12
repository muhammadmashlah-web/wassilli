import { useEffect, useState } from 'react';
import { Bike, Plus } from 'lucide-react';
import { useApp, useProvider } from '@/app/AppContext';
import type { Driver, DriverAvailability } from '@/types/domain';
import { Badge, Button, Card, Input, Notice, Select, Sheet, Spinner, Toggle } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import { AVAILABILITY_LABELS } from '@/layouts/DashboardLayout';

export default function Drivers() {
  const provider = useProvider();
  const { refreshStatus } = useApp();
  const toast = useToast();
  const [list, setList] = useState<Driver[] | null>(null);
  const [edit, setEdit] = useState<Driver | null>(null);
  const load = () => provider.listDrivers().then(setList);
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!list) return <Spinner />;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-[20px] font-extrabold">المندوبين</h2>
        <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setEdit({ id: '', name: '', phone: '', availability: 'offline', active: true, vehicle: 'موتور' })}>
          إضافة
        </Button>
      </div>
      <Notice tone="info">هلق في مندوب واحد، وكل الطلبات بتروحله. لما تضيف مندوبين، المرحلة الجاية بتضيف توزيع الطلبات عليهم.</Notice>
      <Card className="divide-y divide-line">
        {list.map((d) => (
          <button key={d.id} onClick={() => setEdit(d)} className="flex w-full items-center gap-3 p-3 text-right">
            <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand">
              <Bike className="size-5" />
            </span>
            <span className="flex-1">
              <span className="block font-semibold">{d.name}</span>
              <span className="block text-[12px] text-muted">{d.vehicle}</span>
            </span>
            {!d.active && <Badge>موقّف</Badge>}
            <Badge tone={d.availability === 'available' ? 'success' : d.availability === 'busy' ? 'warning' : 'neutral'}>{AVAILABILITY_LABELS[d.availability]}</Badge>
          </button>
        ))}
      </Card>
      {edit && (
        <Sheet
          open
          onClose={() => setEdit(null)}
          title={edit.id ? 'تعديل المندوب' : 'مندوب جديد'}
          footer={
            <Button
              block
              disabled={edit.name.trim().length < 2}
              onClick={async () => {
                try {
                  await provider.saveDriver(edit);
                  await refreshStatus();
                  toast('انحفظ');
                  setEdit(null);
                  load();
                } catch (e) {
                  toast((e as Error).message, 'error');
                }
              }}
            >
              حفظ
            </Button>
          }
        >
          <div className="space-y-3">
            <Input label="الاسم" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            <Input label="الهاتف" optional type="tel" dir="ltr" className="text-right" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} />
            <Input label="المركبة" value={edit.vehicle} onChange={(e) => setEdit({ ...edit, vehicle: e.target.value })} />
            <Select label="الحالة" value={edit.availability} onChange={(e) => setEdit({ ...edit, availability: e.target.value as DriverAvailability })}>
              {Object.entries(AVAILABILITY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
            <Toggle label="فعّال" checked={edit.active} onChange={(v) => setEdit({ ...edit, active: v })} />
          </div>
        </Sheet>
      )}
    </div>
  );
}
