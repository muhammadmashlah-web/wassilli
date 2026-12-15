import { useEffect, useState } from 'react';
import { BellRing, Send, Trash2, Users, UserRound } from 'lucide-react';
import { useProvider } from '@/app/AppContext';
import type { AppNotification } from '@/types/domain';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Input, Notice, Segmented, Spinner, Textarea } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import { formatDateTime } from '@/utils/time';
import { formatPhone } from '@/utils/phone';

type Sent = AppNotification & { phone?: string };

export default function SendNotifications() {
  const provider = useProvider();
  const toast = useToast();
  const [list, setList] = useState<Sent[] | null>(null);
  const [target, setTarget] = useState<'all' | 'one'>('all');
  const [form, setForm] = useState({ title: '', body: '', link: '', phone: '' });
  const [sending, setSending] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [del, setDel] = useState<Sent | null>(null);

  const load = () =>
    provider
      .listSentNotifications()
      .then(setList)
      .catch(() => setList([]));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function send() {
    setSending(true);
    try {
      await provider.sendNotification({ title: form.title, body: form.body, link: form.link || undefined, phone: target === 'one' ? form.phone : undefined });
      toast('انبعت الإشعار ✅');
      setForm({ title: '', body: '', link: '', phone: '' });
      setConfirm(false);
      load();
    } catch (e) {
      toast((e as Error).message, 'error');
      setConfirm(false);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-4">
      <h2 className="text-[20px] font-extrabold">إرسال إشعارات</h2>
      <Card className="space-y-3 p-4">
        <Segmented<'all' | 'one'>
          ariaLabel="لمين"
          value={target}
          onChange={setTarget}
          options={[
            { value: 'all', label: 'لكل الزبائن' },
            { value: 'one', label: 'لزبون واحد' },
          ]}
        />
        {target === 'one' && <Input label="رقم موبايل الزبون (لازم يكون مسجّل)" type="tel" dir="ltr" className="text-right" placeholder="09XXXXXXXX" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />}
        <Input label="العنوان" placeholder="مثلاً: عرض اليوم 🔥" maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <Textarea label="النص" optional rows={3} maxLength={1000} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
        <Input label="رابط عند الضغط" optional dir="ltr" placeholder="/offers أو https://…" value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value.trim() })} />
        <Button block icon={<Send className="size-4 -scale-x-100" />} disabled={form.title.trim().length < 2 || (target === 'one' && form.phone.trim().length < 9)} onClick={() => setConfirm(true)}>
          إرسال
        </Button>
        <Notice tone="info">الإشعار بيظهر بصفحة الإشعارات عند الزبائن مع رقم على الجرس، وبيطلع إشعار عالجهاز للي مفعّلين الإشعارات والتطبيق مفتوح. إشعارات حالة الطلب بتنبعت لحالها للزبائن المسجّلين.</Notice>
      </Card>

      <h3 className="text-[16px] font-bold">المُرسلة</h3>
      {!list ? (
        <Spinner />
      ) : list.length === 0 ? (
        <Card>
          <EmptyState icon={<BellRing className="size-8" />} title="ما انبعت شي لسا" />
        </Card>
      ) : (
        <Card className="divide-y divide-line">
          {list.map((n) => (
            <div key={n.id} className="flex items-start gap-3 p-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gray-100">{n.kind === 'broadcast' ? <Users className="size-4" /> : <UserRound className="size-4" />}</span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{n.title}</p>
                {n.body && <p className="line-clamp-2 text-[12px] text-muted">{n.body}</p>}
                <div className="mt-1 flex flex-wrap items-center gap-1 text-[11px] text-muted">
                  <Badge tone={n.kind === 'broadcast' ? 'brand' : n.kind === 'order' ? 'info' : 'neutral'}>{n.kind === 'broadcast' ? 'للكل' : n.kind === 'order' ? 'حالة طلب' : 'مباشر'}</Badge>
                  {n.phone && <span className="ltr">{formatPhone(n.phone)}</span>}
                  <span>{formatDateTime(n.createdAt)}</span>
                </div>
              </div>
              <Button variant="ghost" size="sm" aria-label="حذف" icon={<Trash2 className="size-4 text-danger" />} onClick={() => setDel(n)} />
            </div>
          ))}
        </Card>
      )}

      <ConfirmDialog open={confirm} tone="primary" title="إرسال الإشعار؟" message={target === 'all' ? 'رح يوصل لكل الزبائن.' : `رح يوصل للزبون ${form.phone}.`} confirmLabel="إيه، ابعت" loading={sending} onConfirm={send} onCancel={() => setConfirm(false)} />
      <ConfirmDialog
        open={!!del}
        title="حذف الإشعار؟"
        message="رح يختفي من عند الزبائن."
        confirmLabel="احذف"
        onCancel={() => setDel(null)}
        onConfirm={async () => {
          if (!del) return;
          await provider.deleteNotification(del.id).catch((e) => toast((e as Error).message, 'error'));
          setDel(null);
          load();
        }}
      />
    </div>
  );
}
