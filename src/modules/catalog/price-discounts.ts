export type PriceKind = 'plan-month' | 'plan-year' | 'course' | 'shop';
export type DiscountMode = 'none' | 'percent' | 'amount';

export interface PriceRule {
  id: string;
  mode: DiscountMode;
  value: number;
  label: string;
  active: boolean;
}

export interface PriceQuote {
  listPrice: number;
  salePrice: number;
  label: string;
}

export function money(value: number) {
  return Math.max(0, Math.round((Number(value) || 0) * 100) / 100);
}

export function quotePrice(list: number, rule?: Pick<PriceRule, 'mode' | 'value' | 'label' | 'active'> | null): PriceQuote {
  const listPrice = money(list);
  if (!rule || !rule.active || rule.mode === 'none' || rule.value <= 0) {
    return { listPrice, salePrice: listPrice, label: '' };
  }
  const sale =
    rule.mode === 'percent'
      ? listPrice * (1 - Math.min(100, rule.value) / 100)
      : listPrice - rule.value;
  return { listPrice, salePrice: money(sale), label: rule.label };
}

export function normalizePriceRules(input: unknown): PriceRule[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const rules: PriceRule[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue;
    const row = raw as Record<string, unknown>;
    const id = String(row.id || '').trim().slice(0, 120);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const mode: DiscountMode = row.mode === 'percent' || row.mode === 'amount' ? row.mode : 'none';
    rules.push({
      id,
      mode,
      value: money(Number(row.value ?? 0)),
      label: String(row.label || '').trim().slice(0, 40),
      active: row.active !== false,
    });
  }
  return rules;
}
