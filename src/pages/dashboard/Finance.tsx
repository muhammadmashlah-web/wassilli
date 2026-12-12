import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Download, Plus, Trash2, Wallet } from 'lucide-react';
import { useApp, useProvider } from '@/app/AppContext';
import type { LedgerEntry, LedgerType, Merchant, Order } from '@/types/domain';
import { Button, Card, ConfirmDialog, EmptyState, Input, Notice, Segmented, Select, Sheet, Spinner } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import { LEDGER_LABELS, filterPeriod, ledgerToCsv, merchantBalances, outstandingPurchases, summarize, unpaidOrders, type Period, REVENUE_TYPES, EXPENSE_TYPES } from '@/features/finance/calc';
import { formatMoney, cn } from '@/utils/format';
import { businessToday, formatShortDate, zonedToUtc } from '@/utils/time';

const ENTRY_TYPES: LedgerType[] = ['fuel', 'expense', 'other_income', 'delivery_fee', 'customer_purchase', 'purchase_reimbursed', 'cod_collected', 'cod_settled'];

export default function Finance() {
  const provider = useProvider();
  const { settings } = useApp();
  const toast = useToast();
  const cur = settings.currency.label;
  const [ledger, setLedger] = useState<LedgerEntry[] | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [period, setPeriod] = useState<Period>('today');
  const [adding, setAdding] = useState(false);
  const [del, setDel] = useState<LedgerEntry | null>(null);
  const [error, setError] = useState<string>();

  const load = () =>
    Promise.all([provider.listLedger(), provider.listOrders(), provider.listMerchants()])
      .then(([l, o, m]) => {
        setLedger(l);
        setOrders(o);
        setMerchants(m);
      })
      .catch(() => setError('ما قدرنا نحمّل الحسابات'));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const periodEntries = useMemo(() => (ledger ? filterPeriod(ledger, period) : []), [ledger, period]);
  const sum = summarize(periodEntries);
  const balances = useMemo(() => merchantBalances(ledger || []), [ledger]);
  const unpaid = unpaidOrders(orders);
  const purchases = outstandingPurchases(ledger || []);
  const mName = Object.fromEntries(merchants.map((m) => [m.id, m.name]));

  function exportCsv() {
    const csv = ledgerToCsv(periodEntries, mName);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `wassilli-${period}-${businessToday()}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  if (!ledger && !error) return <Spinner />;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-[20px] font-extrabold">المالية</h2>
        <Button size="sm" onClick={() => setAdding(true)} icon={<Plus className="size-4" />}>
          قيد جديد
        </Button>
      </div>
      {error && <Notice tone="warning">{error}</Notice>}
      <Segmented ariaLabel="الفترة" value={period} onChange={setPeriod} options={[{ value: 'today', label: 'اليوم' }, { value: 'week', label: 'الأسبوع' }, { value: 'month', label: 'الشهر' }]} />
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-3.5">
          <p className="text-[12px] font-semibold text-muted">الإيرادات</p>
          <p className="mt-1 text-[20px] font-extrabold text-success">{formatMoney(sum.revenue, cur)}</p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[12px] font-semibold text-muted">المصاريف</p>
          <p className="mt-1 text-[20px] font-extrabold text-danger">{formatMoney(sum.expenses, cur)}</p>
        </Card>
        <Card className="col-span-2 bg-ink p-4 text-white">
          <p className="text-[12px] font-semibold text-white/70">صافي الربح التشغيلي</p>
          <p className="mt-1 text-[24px] font-extrabold">{formatMoney(sum.net, cur)}</p>
          <p className="mt-1 text-[11px] text-white/60">الإيرادات = أجور التوصيل + دخل آخر. المبالغ المحصّلة للمحلات مو داخلة بالإيرادات.</p>
        </Card>
      </div>

      <Card className="divide-y divide-line px-4">
        <div className="flex items-center justify-between py-3">
          <span className="text-[14px]">طلبات مسلّمة وأجرتها مو مقبوضة</span>
          <span className="font-bold">{unpaid.length}</span>
        </div>
        {unpaid.slice(0, 5).map((o) => (
          <Link key={o.id} to={`/dashboard/orders/${o.id}`} className="flex items-center justify-between py-2.5 text-[13px]">
            <span className="ltr font-semibold">{o.ref}</span>
            <span>{formatMoney(o.fee, cur)}</span>
          </Link>
        ))}
        <div className="flex items-center justify-between py-3">
          <span className="text-[14px]">مشتريات دفعتها عن زبائن ولسا ما رجعت</span>
          <span className="font-bold">{formatMoney(purchases, cur)}</span>
        </div>
      </Card>

      <Card className="p-4">
        <p className="mb-2 font-bold">أرصدة المحلات (مصاري إلهم عندك)</p>
        {Object.keys(balances).filter((k) => balances[k] !== 0).length === 0 ? (
          <p className="text-[13px] text-muted">ما في مبالغ معلّقة لمحلات.</p>
        ) : (
          <ul className="divide-y divide-line text-[14px]">
            {Object.entries(balances)
              .filter(([, v]) => v !== 0)
              .map(([id, v]) => (
                <li key={id} className="flex justify-between py-2">
                  <span>{mName[id] || 'محل محذوف'}</span>
                  <span className={cn('font-bold', v > 0 ? 'text-danger' : 'text-success')}>{formatMoney(v, cur)}</span>
                </li>
              ))}
          </ul>
        )}
      </Card>

      <div className="flex items-center justify-between">
        <p className="font-bold">القيود ({periodEntries.length})</p>
        <Button variant="outline" size="sm" onClick={exportCsv} disabled={!periodEntries.length} icon={<Download className="size-4" />}>
          تصدير CSV
        </Button>
      </div>
      {periodEntries.length === 0 ? (
        <Card>
          <EmptyState icon={<Wallet className="size-8" />} title="ما في قيود بهالفترة">
            لما تكبس "قبضت الأجرة" بالطلب، أو تضيف مصروف، بيطلع هون.
          </EmptyState>
        </Card>
      ) : (
        <Card className="divide-y divide-line px-4">
          {periodEntries.map((e) => (
            <div key={e.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold">{LEDGER_LABELS[e.type]}</p>
                <p className="truncate text-[12px] text-muted">
                  {formatShortDate(e.date)}
                  {e.orderRef ? ` · ${e.orderRef}` : ''}
                  {e.merchantId ? ` · ${mName[e.merchantId] || ''}` : ''}
                  {e.note ? ` · ${e.note}` : ''}
                </p>
              </div>
              <span className={cn('text-[14px] font-bold', REVENUE_TYPES.includes(e.type) ? 'text-success' : EXPENSE_TYPES.includes(e.type) ? 'text-danger' : 'text-ink')}>
                {formatMoney(e.amount, cur)}
              </span>
              <button aria-label="حذف القيد" onClick={() => setDel(e)} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-gray-100">
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
        </Card>
      )}

      <AddEntrySheet
        open={adding}
        onClose={() => setAdding(false)}
        merchants={merchants}
        onSave={async (e) => {
          try {
            await provider.addLedger(e);
            toast('انحفظ القيد');
            setAdding(false);
            load();
          } catch (err) {
            toast((err as Error).message || 'ما انحفظ', 'error');
          }
        }}
      />
      <ConfirmDialog
        open={!!del}
        title="حذف القيد؟"
        message="القيد رح ينحذف من الحسابات."
        confirmLabel="حذف"
        onCancel={() => setDel(null)}
        onConfirm={async () => {
          try {
            await provider.deleteLedger(del!.id);
            setDel(null);
            load();
          } catch (e) {
            toast((e as Error).message, 'error');
          }
        }}
      />
    </div>
  );
}

function AddEntrySheet({ open, onClose, onSave, merchants }: { open: boolean; onClose: () => void; onSave: (e: Omit<LedgerEntry, 'id' | 'createdAt'>) => Promise<void>; merchants: Merchant[] }) {
  const [type, setType] = useState<LedgerType>('fuel');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(businessToday());
  const [note, setNote] = useState('');
  const [merchantId, setMerchantId] = useState('');
  const [saving, setSaving] = useState(false);
  const needsMerchant = type === 'cod_settled' || type === 'cod_collected';
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="قيد جديد"
      footer={
        <Button
          block
          loading={saving}
          disabled={!(Number(amount) > 0) || (type === 'cod_settled' && !merchantId)}
          onClick={async () => {
            setSaving(true);
            await onSave({ type, amount: Number(amount), date: zonedToUtc(date, '12:00').toISOString(), note, merchantId: merchantId || null, orderId: null, orderRef: null });
            setSaving(false);
            setAmount('');
            setNote('');
          }}
        >
          حفظ
        </Button>
      }
    >
      <div className="space-y-3">
        <Select label="النوع" value={type} onChange={(e) => setType(e.target.value as LedgerType)}>
          {ENTRY_TYPES.map((t) => (
            <option key={t} value={t}>
              {LEDGER_LABELS[t]}
            </option>
          ))}
        </Select>
        <Input label="المبلغ" type="number" inputMode="numeric" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} />
        <Input label="التاريخ" type="date" value={date} max={businessToday()} onChange={(e) => setDate(e.target.value)} />
        {needsMerchant && (
          <Select label="المحل" value={merchantId} onChange={(e) => setMerchantId(e.target.value)} optional={type === 'cod_collected'}>
            <option value="">— اختار —</option>
            {merchants.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        )}
        <Input label="ملاحظة" optional value={note} onChange={(e) => setNote(e.target.value)} />
        {type === 'cod_collected' && <Notice tone="info">هالمبلغ أمانة للمحل، مو دخل إلك.</Notice>}
      </div>
    </Sheet>
  );
}
