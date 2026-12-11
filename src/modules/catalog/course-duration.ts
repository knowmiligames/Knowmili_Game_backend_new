export type DurationPace = 'STANDARD' | 'SEMI_SPEED' | 'SPEED' | 'CUSTOM';

export interface DurationPlan {
  id: string;
  label: string;
  pace: DurationPace;
  months: number;
  priceUsd: number;
  active: boolean;
}

export function defaultDurationPlans(): DurationPlan[] {
  return [
    { id: 'standard-12', label: '1 year', pace: 'STANDARD', months: 12, priceUsd: 59.9, active: true },
    { id: 'semi-6', label: '6 months semi-speed', pace: 'SEMI_SPEED', months: 6, priceUsd: 79.9, active: true },
    { id: 'speed-3', label: '3 months speed', pace: 'SPEED', months: 3, priceUsd: 99.9, active: true },
  ];
}

export function suggestedMonths(
  questionCount: number,
  minutesPerQuestion: number,
  minutesPerStudyDay: number,
  studyDaysPerWeek: number,
): number {
  const totalMinutes = Math.max(0, questionCount) * Math.max(1, minutesPerQuestion);
  const weeklyMinutes = Math.max(1, minutesPerStudyDay) * Math.max(1, studyDaysPerWeek);
  const weeks = totalMinutes / weeklyMinutes;
  return Math.max(1, Math.round(weeks / 4.345));
}

export function paceForPlan(questionCount: number, totalMinutes: number, months: number) {
  const weeks = Math.max(1, months * 4.345);
  return {
    questionsPerWeek: Math.round((questionCount / weeks) * 10) / 10,
    minutesPerWeek: Math.round(totalMinutes / weeks),
  };
}

const PACES = new Set<DurationPace>(['STANDARD', 'SEMI_SPEED', 'SPEED', 'CUSTOM']);

export function normalizeDurationPlan(raw: unknown, index: number): DurationPlan | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const months = Math.max(1, Math.round(Number(row.months) || 0));
  const priceUsd = Math.max(0, Math.round(Number(row.priceUsd) * 100) / 100);
  if (!Number.isFinite(months) || !Number.isFinite(priceUsd)) return null;
  const paceRaw = String(row.pace ?? 'CUSTOM').toUpperCase() as DurationPace;
  return {
    id: String(row.id ?? `plan-${index + 1}`).trim() || `plan-${index + 1}`,
    label: String(row.label ?? `${months} months`).trim() || `${months} months`,
    pace: PACES.has(paceRaw) ? paceRaw : 'CUSTOM',
    months,
    priceUsd,
    active: row.active !== false,
  };
}

export function normalizeDurationPlans(raw: unknown): DurationPlan[] {
  const list = Array.isArray(raw) ? raw : [];
  const plans = list
    .map((item, index) => normalizeDurationPlan(item, index))
    .filter((item): item is DurationPlan => Boolean(item));
  return plans.length > 0 ? plans : defaultDurationPlans();
}
