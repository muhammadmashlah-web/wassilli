import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp, useProvider } from '@/app/AppContext';
import type { CategoryKind, ServiceCategory } from '@/types/domain';
import { Badge, Button, Card, ConfirmDialog, Input, Select, Sheet, Spinner, Toggle } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import { CategoryIcon, ICONS } from '@/components/icons';
import { cn } from '@/utils/format';

const KINDS: Record<CategoryKind, string> = { parcel: 'طرد عادي', shop: 'طلب من محل', shein: 'شي إن', documents: 'أوراق', medical: 'طبي', purchases: 'مشتريات', scheduled: 'مجدول', custom: 'طلب خاص' };

export default function Categories() {
  const provider = useProvider();
  const { refreshSettings } = useApp();
  const toast = useToast();
  const [list, setList] = useState<ServiceCategory[] | null>(null);
  const [edit, setEdit] = useState<ServiceCategory | null>(null);
  const [del, setDel] = useState<ServiceCategory | null>(null);
  const load = () => provider.listCategories(true).then(setList);
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const after = async () => {
    await load();
    await refreshSettings();
  };
  async function move(i: number, dir: -1 | 1) {
    if (!list) return;
    const a = list[i],
      b = list[i + dir];
    if (!b) return;
    await provider.saveCategory({ ...a, sortOrder: b.sortOrder });
    await provider.saveCategory({ ...b, sortOrder: a.sortOrder });
    after();
  }
  if (!list) return <Spinner />;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-[20px] font-extrabold">أنواع الخدمات</h2>
        <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setEdit({ id: '', name: '', description: '', icon: 'package', kind: 'parcel', active: true, sortOrder: (list.at(-1)?.sortOrder ?? 0) + 1 })}>
          إضافة
        </Button>
      </div>
      <Card className="divide-y divide-line">
        {list.map((c, i) => (
          <div key={c.id} className={cn('flex items-center gap-3 p-3', !c.active && 'opacity-50')}>
            <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand">
              <CategoryIcon name={c.icon} className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{c.name}</p>
              <p className="text-[12px] text-muted">
                {KINDS[c.kind]} {!c.active && <Badge>موقّفة</Badge>}
              </p>
            </div>
            <button aria-label="لفوق" disabled={i === 0} onClick={() => move(i, -1)} className="grid size-9 place-items-center rounded-lg disabled:opacity-30">
              <ArrowUp className="size-4" />
            </button>
            <button aria-label="لتحت" disabled={i === list.length - 1} onClick={() => move(i, 1)} className="grid size-9 place-items-center rounded-lg disabled:opacity-30">
              <ArrowDown className="size-4" />
            </button>
            <button aria-label="تعديل" onClick={() => setEdit(c)} className="grid size-9 place-items-center rounded-lg">
              <Pencil className="size-4" />
            </button>
          </div>
        ))}
      </Card>
      {edit && (
        <Sheet
          open
          onClose={() => setEdit(null)}
          title={edit.id ? 'تعديل الخدمة' : 'خدمة جديدة'}
          footer={
            <div className="flex gap-2">
              <Button
                block
                disabled={edit.name.trim().length < 2}
                onClick={async () => {
                  await provider.saveCategory(edit);
                  toast('انحفظت');
                  setEdit(null);
                  after();
                }}
              >
                حفظ
              </Button>
              {edit.id && (
                <Button variant="ghost" className="text-danger" icon={<Trash2 className="size-4" />} onClick={() => (setDel(edit), setEdit(null))}>
                  حذف
                </Button>
              )}
            </div>
          }
        >
          <div className="space-y-3">
            <Input label="الاسم" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            <Input label="وصف قصير" optional value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
            <Select label="النوع (بيحدد الحقول الخاصة)" value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value as CategoryKind })}>
              {Object.entries(KINDS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
            <div>
              <p className="label">الأيقونة</p>
              <div className="grid grid-cols-5 gap-2">
                {Object.keys(ICONS).map((k) => (
                  <button key={k} aria-label={k} aria-pressed={edit.icon === k} onClick={() => setEdit({ ...edit, icon: k })} className={cn('grid h-12 place-items-center rounded-xl border-2', edit.icon === k ? 'border-brand bg-brand-50 text-brand' : 'border-line')}>
                    <CategoryIcon name={k} className="size-5" />
                  </button>
                ))}
              </div>
            </div>
            <Toggle label="مفعّلة" checked={edit.active} onChange={(v) => setEdit({ ...edit, active: v })} />
          </div>
        </Sheet>
      )}
      <ConfirmDialog
        open={!!del}
        title="حذف الخدمة؟"
        message="الأفضل توقّفها بدل ما تحذفها. الطلبات القديمة بتضل محفوظة."
        confirmLabel="حذف"
        onCancel={() => setDel(null)}
        onConfirm={async () => {
          await provider.deleteCategory(del!.id);
          setDel(null);
          after();
        }}
      />
    </div>
  );
}
