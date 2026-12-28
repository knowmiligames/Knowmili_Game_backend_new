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

export interface TimeFreezePlan {
  id: string;
  label: string;
  months: number;
  days: number;
  priceUsd: number;
  active: boolean;
}

export const GUIDER_ITEM_KINDS = [
  'LEVEL',
  'QUESTIONS',
  'THEORY_READ',
  'FREE_DAY',
  'REMINDER_EXAM',
  'FULL_EXAM',
  'THEORY_DOCUMENT',
  'ALPHABET',
  'READING',
  'GAME',
  'LEARNING_PATH',
  'CUSTOM',
] as const;

export type GuiderItemKind = (typeof GUIDER_ITEM_KINDS)[number];

export interface GuiderScheduleItem {
  id: string;
  day: number;
  kind: GuiderItemKind;
  title: string;
  levelNumber?: number;
  questionId?: string;
  questionIds?: string[];
  refId?: string;
  notes?: string;
}

export interface GuiderSchedule {
  planId: string;
  items: GuiderScheduleItem[];
}

const GUIDER_KIND_SET = new Set<string>(GUIDER_ITEM_KINDS);

export function normalizeTimeFreezePlan(raw: unknown, index: number): TimeFreezePlan | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const months = Math.max(0, Math.round(Number(row.months) || 0));
  const days = Math.max(0, Math.round(Number(row.days) || 0));
  const priceUsd = Math.max(0, Math.round(Number(row.priceUsd) * 100) / 100);
  if (!Number.isFinite(priceUsd)) return null;
  if (months < 1 && days < 1) return null;
  const totalDays = days > 0 ? days : months * 30;
  return {
    id: String(row.id ?? `freeze-${index + 1}`).trim() || `freeze-${index + 1}`,
    label: String(row.label ?? `${totalDays} days`).trim() || `${totalDays} days`,
    months: months > 0 ? months : Math.max(1, Math.ceil(totalDays / 30)),
    days: totalDays,
    priceUsd,
    active: row.active !== false,
  };
}

export function normalizeTimeFreezePlans(raw: unknown): TimeFreezePlan[] {
  const list = Array.isArray(raw) ? raw : [];
  return list
    .map((item, index) => normalizeTimeFreezePlan(item, index))
    .filter((item): item is TimeFreezePlan => Boolean(item));
}

export function normalizeGuiderScheduleItem(raw: unknown, index: number): GuiderScheduleItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const kindRaw = String(row.kind ?? 'CUSTOM').toUpperCase();
  const kind = (GUIDER_KIND_SET.has(kindRaw) ? kindRaw : 'CUSTOM') as GuiderItemKind;
  const day = Math.max(1, Math.round(Number(row.day) || index + 1));
  const title = String(row.title ?? '').trim() || kind.replace(/_/g, ' ');
  const levelNumber = Number(row.levelNumber);
  const questionIds = Array.isArray(row.questionIds)
    ? row.questionIds.map((id) => String(id ?? '').trim()).filter(Boolean)
    : [];
  const questionId = String(row.questionId ?? '').trim() || questionIds[0] || undefined;
  if (questionId && !questionIds.includes(questionId)) questionIds.unshift(questionId);
  return {
    id: String(row.id ?? `guide-${index + 1}`).trim() || `guide-${index + 1}`,
    day,
    kind,
    title,
    levelNumber: Number.isFinite(levelNumber) && levelNumber > 0 ? Math.round(levelNumber) : undefined,
    questionId,
    questionIds: questionIds.length > 0 ? questionIds : undefined,
    refId: String(row.refId ?? '').trim() || undefined,
    notes: String(row.notes ?? '').trim() || undefined,
  };
}

export function normalizeGuiderSchedules(raw: unknown): GuiderSchedule[] {
  const list = Array.isArray(raw) ? raw : [];
  return list
    .map((item, index) => {
      if (!item || typeof item !== 'object') return null;
      const row = item as Record<string, unknown>;
      const planId = String(row.planId ?? '').trim();
      if (!planId) return null;
      const items = (Array.isArray(row.items) ? row.items : [])
        .map((entry, itemIndex) => normalizeGuiderScheduleItem(entry, itemIndex))
        .filter((entry): entry is GuiderScheduleItem => Boolean(entry))
        .sort((a, b) => a.day - b.day || a.id.localeCompare(b.id));
      return { planId: planId || `plan-${index + 1}`, items };
    })
    .filter((item): item is GuiderSchedule => Boolean(item));
}
