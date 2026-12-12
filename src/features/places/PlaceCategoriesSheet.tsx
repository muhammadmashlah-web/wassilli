import { useState } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { useProvider } from '@/app/AppContext';
import type { PlaceCategoryDef } from '@/types/domain';
import { Badge, Button, Input, Sheet, Toggle } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import { CategoryIcon, ICONS } from '@/components/icons';
import { cn } from '@/utils/format';

/** Admin: add / rename / hide / reorder the place categories. */
export function PlaceCategoriesSheet({ list, onClose, onChanged }: { list: PlaceCategoryDef[]; onClose: () => void; onChanged: () => void }) {
  const provider = useProvider();
  const toast = useToast();
  const [edit, setEdit] = useState<PlaceCategoryDef | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<unknown>, ok?: string) {
    setBusy(true);
    try {
      await fn();
      if (ok) toast(ok);
      onChanged();
      return true;
    } catch (e) {
      toast((e as Error).message, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  }
  const move = (i: number, dir: -1 | 1) => {
    const a = list[i],
      b = list[i + dir];
    if (!b) return;
    run(async () => {
      await provider.savePlaceCategory({ ...a, sortOrder: b.sortOrder });
      await provider.savePlaceCategory({ ...b, sortOrder: a.sortOrder === b.sortOrder ? a.sortOrder + dir : a.sortOrder });
    });
  };

  if (edit)
    return (
      <Sheet
        open
        onClose={() => setEdit(null)}
        title={edit.id ? 'تعديل التصنيف' : 'تصنيف جديد'}
        footer={
          <div className="flex gap-2">
            <Button block loading={busy} disabled={edit.name.trim().length < 2} onClick={async () => (await run(() => provider.savePlaceCategory({ ...edit, name: edit.name.trim() }), 'انحفظ التصنيف')) && setEdit(null)}>
              حفظ
            </Button>
            {edit.id && (
              <Button variant="ghost" className="text-danger" icon={<Trash2 className="size-4" />} onClick={async () => (await run(() => provider.deletePlaceCategory(edit.id), 'انحذف التصنيف')) && setEdit(null)}>
                حذف
              </Button>
            )}
          </div>
        }
      >
        <div className="space-y-3">
          <Input label="اسم التصنيف" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="مثلاً: مخابر، مشافي، محلات موبايلات" />
          <div>
            <p className="label">الأيقونة</p>
            <div className="grid grid-cols-5 gap-2">
              {Object.keys(ICONS).map((k) => (
                <button type="button" key={k} aria-label={k} aria-pressed={edit.icon === k} onClick={() => setEdit({ ...edit, icon: k })} className={cn('grid h-12 place-items-center rounded-xl border-2', edit.icon === k ? 'border-brand bg-brand-50 text-brand' : 'border-line')}>
                  <CategoryIcon name={k} className="size-5" />
                </button>
              ))}
            </div>
          </div>
          <Toggle label="ظاهر للزبائن" checked={edit.active} onChange={(v) => setEdit({ ...edit, active: v })} />
        </div>
      </Sheet>
    );

  return (
    <Sheet
      open
      onClose={onClose}
      title="تصنيفات الأماكن"
      footer={
        <Button block icon={<Plus className="size-4" />} onClick={() => setEdit({ id: '', name: '', icon: 'store', active: true, sortOrder: (list.at(-1)?.sortOrder ?? 0) + 1 })}>
          تصنيف جديد
        </Button>
      }
    >
      <div className="divide-y divide-line">
        {list.map((c, i) => (
          <div key={c.id} className={cn('flex items-center gap-2 py-2', !c.active && 'opacity-50')}>
            <span className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand">
              <CategoryIcon name={c.icon} className="size-5" />
            </span>
            <p className="min-w-0 flex-1 truncate font-semibold">
              {c.name} {!c.active && <Badge>مخفي</Badge>}
            </p>
            <button type="button" aria-label="لفوق" disabled={i === 0 || busy} onClick={() => move(i, -1)} className="grid size-9 place-items-center rounded-lg disabled:opacity-30">
              <ArrowUp className="size-4" />
            </button>
            <button type="button" aria-label="لتحت" disabled={i === list.length - 1 || busy} onClick={() => move(i, 1)} className="grid size-9 place-items-center rounded-lg disabled:opacity-30">
              <ArrowDown className="size-4" />
            </button>
            <button type="button" aria-label="تعديل" onClick={() => setEdit(c)} className="grid size-9 place-items-center rounded-lg">
              <Pencil className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </Sheet>
  );
}
