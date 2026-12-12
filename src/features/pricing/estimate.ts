import type { GeoPoint, PricingRules } from '@/types/domain';
import { straightLineKm } from '@/integrations/geo';

export interface PriceEstimate {
  amount: number;
  straightKm: number;
  basis: string;
}

/**
 * Optional automated estimate. Only returns a value when the owner has
 * enabled pricing AND entered real prices – we never invent market prices.
 * Always presented as approximate; the courier confirms the final fee.
 */
export function estimatePrice(rules: PricingRules, from?: GeoPoint | null, to?: GeoPoint | null, urgent = false): PriceEstimate | null {
  if (!rules.enabled || rules.baseFee == null || !from || !to) return null;
  const km = straightLineKm(from, to);
  let amount = rules.baseFee;
  if (rules.perKm != null) amount += Math.max(0, km - (rules.includedKm ?? 0)) * rules.perKm;
  if (urgent && rules.urgencySurcharge != null) amount += rules.urgencySurcharge;
  return { amount: Math.round(amount / 100) * 100 || Math.round(amount), straightKm: km, basis: 'مسافة مباشرة (خط مستقيم)، مو مسافة الطريق الفعلية' };
}
