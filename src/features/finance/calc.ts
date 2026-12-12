import type { LedgerEntry, LedgerType, Order } from '@/types/domain';
import { businessDateOf, businessToday, startOfBusinessWeek } from '@/utils/time';

export const LEDGER_LABELS: Record<LedgerType, string> = {
  delivery_fee: 'أجرة توصيل',
  other_income: 'دخل آخر',
  cod_collected: 'مبلغ محصّل لصالح محل',
  cod_settled: 'تسليم مبلغ لمحل',
  customer_purchase: 'مشتريات عن زبون',
  purchase_reimbursed: 'استرداد مشتريات',
  fuel: 'بنزين',
  expense: 'مصروف تشغيل',
};

export const REVENUE_TYPES: LedgerType[] = ['delivery_fee', 'other_income'];
export const EXPENSE_TYPES: LedgerType[] = ['fuel', 'expense'];

export interface FinanceSummary {
  revenue: number;
  expenses: number;
  net: number;
  deliveryFees: number;
  fuel: number;
  count: number;
}

/** Revenue = delivery fees + other income. Cash held for merchants is NOT revenue. */
export function summarize(entries: LedgerEntry[]): FinanceSummary {
  let revenue = 0,
    expenses = 0,
    deliveryFees = 0,
    fuel = 0;
  for (const e of entries) {
    if (REVENUE_TYPES.includes(e.type)) revenue += e.amount;
    if (EXPENSE_TYPES.includes(e.type)) expenses += e.amount;
    if (e.type === 'delivery_fee') deliveryFees += e.amount;
    if (e.type === 'fuel') fuel += e.amount;
  }
  return { revenue, expenses, net: revenue - expenses, deliveryFees, fuel, count: entries.length };
}

export type Period = 'today' | 'week' | 'month';

export function filterPeriod(entries: LedgerEntry[], period: Period, now = new Date()): LedgerEntry[] {
  const today = businessToday(now);
  const from = period === 'today' ? today : period === 'week' ? startOfBusinessWeek(today) : today.slice(0, 8) + '01';
  return entries.filter((e) => {
    const d = businessDateOf(e.date);
    return d >= from && d <= today;
  });
}

/** Balance owed to each merchant (collected on their behalf minus already settled). */
export function merchantBalances(entries: LedgerEntry[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of entries) {
    if (!e.merchantId) continue;
    if (e.type === 'cod_collected') out[e.merchantId] = (out[e.merchantId] || 0) + e.amount;
    if (e.type === 'cod_settled') out[e.merchantId] = (out[e.merchantId] || 0) - e.amount;
  }
  return out;
}

/** Purchases paid by the courier that customers still owe. */
export function outstandingPurchases(entries: LedgerEntry[]): number {
  let v = 0;
  for (const e of entries) {
    if (e.type === 'customer_purchase') v += e.amount;
    if (e.type === 'purchase_reimbursed') v -= e.amount;
  }
  return v;
}

/** Delivered orders whose fee is set but not marked as paid. */
export function unpaidOrders(orders: Order[]): Order[] {
  return orders.filter((o) => o.status === 'delivered' && o.fee != null && o.fee > 0 && !o.feePaid);
}

function csvCell(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  // Protect against CSV/formula injection when opened in Excel
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function ledgerToCsv(entries: LedgerEntry[], merchantNames: Record<string, string> = {}): string {
  const header = ['التاريخ', 'النوع', 'المبلغ', 'رقم الطلب', 'المحل', 'ملاحظة'];
  const rows = entries.map((e) => [
    businessDateOf(e.date),
    LEDGER_LABELS[e.type],
    e.amount,
    e.orderRef || '',
    e.merchantId ? merchantNames[e.merchantId] || e.merchantId : '',
    e.note || '',
  ]);
  // BOM so Excel opens Arabic correctly
  return '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
}
