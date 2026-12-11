export type SubscriptionPlanId = 'FREE' | 'PRO' | 'MAX' | 'SUPREME';

export interface SubscriptionPlanDefinition {
  planId: SubscriptionPlanId;
  name: string;
  tagline: string;
  badge: string;
  priceMonthlyUsd: number;
  priceAnnualUsd: number;
  billingIntervalLabel: string;
  accentColor: string;
  popular: boolean;
  isActive: boolean;
  welcomeDiamonds: number;
  dailyDiamonds: number;
  diamondCostPerQuestion: number;
  welcomeFreeQuestions: number;
  unlimitedQuestions: boolean;
  unlimitedHearts: boolean;
  displayOrder: number;
  features: string[];
}

export interface GlobalSubscriptionConfig {
  enforceDiamondQuestionCost: boolean;
  chargeDiamondsOnMistakeReplay: boolean;
  allowInstantStudentPlanSwitch: boolean;
  plans: SubscriptionPlanDefinition[];
  updatedAt?: string;
}

export const PLAN_ORDER: ReadonlyArray<SubscriptionPlanId> = ['FREE', 'PRO', 'MAX', 'SUPREME'];

export const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionPlanDefinition[] = [
  {
    planId: 'FREE',
    name: 'Knowmili Free',
    tagline: 'Start learning any subject free with welcome access & daily Diamonds.',
    badge: 'Starter Tier',
    priceMonthlyUsd: 0,
    priceAnnualUsd: 0,
    billingIntervalLabel: '/ month',
    accentColor: '#171717',
    popular: false,
    isActive: true,
    welcomeDiamonds: 100,
    dailyDiamonds: 10,
    diamondCostPerQuestion: 5,
    welcomeFreeQuestions: 20,
    unlimitedQuestions: false,
    unlimitedHearts: false,
    displayOrder: 0,
    features: [
      '20 Welcome Questions completely FREE (0 Diamonds)',
      '100 Starter Diamonds free upon registration',
      '+10 Daily Diamonds credited every day',
      '5 Diamonds per lesson / exam question',
      'Access to Foundation Paths, Theory & Weekly Leagues',
    ],
  },
  {
    planId: 'PRO',
    name: 'Knowmili Pro',
    tagline: 'More daily Diamonds, lower question cost, and faster daily progress.',
    badge: 'Smart Learner',
    priceMonthlyUsd: 4.99,
    priceAnnualUsd: 49.9,
    billingIntervalLabel: '/ month',
    accentColor: '#0284C7',
    popular: false,
    isActive: true,
    welcomeDiamonds: 600,
    dailyDiamonds: 40,
    diamondCostPerQuestion: 3,
    welcomeFreeQuestions: 50,
    unlimitedQuestions: false,
    unlimitedHearts: false,
    displayOrder: 1,
    features: [
      '600 Monthly Bonus Diamonds on activation',
      '50 Zero-Diamond Bonus Questions included',
      '+40 Daily Diamonds credited every day',
      'Reduced cost: only 3 Diamonds per question',
      'Full Spaced Repetition & Mistakes Review Hub',
    ],
  },
  {
    planId: 'MAX',
    name: 'Knowmili Max',
    tagline: 'High-volume Diamonds + Unlimited Hearts for serious exam & skill mastery.',
    badge: 'Most Popular',
    priceMonthlyUsd: 9.99,
    priceAnnualUsd: 99.9,
    billingIntervalLabel: '/ month',
    accentColor: '#16A34A',
    popular: true,
    isActive: true,
    welcomeDiamonds: 1500,
    dailyDiamonds: 100,
    diamondCostPerQuestion: 2,
    welcomeFreeQuestions: 150,
    unlimitedQuestions: false,
    unlimitedHearts: true,
    displayOrder: 2,
    features: [
      '1,500 Monthly Bonus Diamonds on activation',
      '150 Zero-Diamond Bonus Questions included',
      '+100 Daily Diamonds credited every day',
      'Ultra-low cost: only 2 Diamonds per question',
      'Unlimited Hearts Shield (never run out of lives)',
    ],
  },
  {
    planId: 'SUPREME',
    name: 'Knowmili Supreme',
    tagline: 'Unlimited zero-cost questions, Unlimited Hearts, and VIP Diamond rewards.',
    badge: 'Ultimate All-Access',
    priceMonthlyUsd: 19.99,
    priceAnnualUsd: 199.9,
    billingIntervalLabel: '/ month',
    accentColor: '#7C3AED',
    popular: false,
    isActive: true,
    welcomeDiamonds: 4000,
    dailyDiamonds: 250,
    diamondCostPerQuestion: 0,
    welcomeFreeQuestions: 500,
    unlimitedQuestions: true,
    unlimitedHearts: true,
    displayOrder: 3,
    features: [
      'Unlimited Lesson & Exam Questions (0 Diamond cost)',
      'Unlimited Hearts Shield 24/7 across all tracks',
      '4,000 VIP Diamonds + 250 Daily Diamonds',
      'All Country Hubs, Mock Exams, Theory & Voice Labs',
      'Priority Weekly League & Exam Readiness Analytics',
    ],
  },
];

export function normalizePlanId(raw: unknown, fallback: SubscriptionPlanId = 'FREE'): SubscriptionPlanId {
  const clean = String(raw ?? '').trim().toUpperCase() as SubscriptionPlanId;
  return PLAN_ORDER.includes(clean) ? clean : fallback;
}

export function normalizeGlobalSubscriptionConfig(
  doc?: Record<string, unknown> | null,
): GlobalSubscriptionConfig {
  const savedPlansRaw = Array.isArray(doc?.plans)
    ? (doc.plans as Array<Record<string, unknown>>)
    : [];
  const savedByPlanId = new Map<SubscriptionPlanId, Record<string, unknown>>();
  for (const item of savedPlansRaw) {
    const pid = normalizePlanId(item?.planId, 'FREE');
    if (String(item?.planId ?? '').trim()) {
      savedByPlanId.set(pid, item);
    }
  }

  const plans: SubscriptionPlanDefinition[] = DEFAULT_SUBSCRIPTION_PLANS.map((def) => {
    const saved = savedByPlanId.get(def.planId);
    if (!saved) return { ...def, features: [...def.features], displayOrder: PLAN_ORDER.indexOf(def.planId) };
    const features = Array.isArray(saved.features)
      ? (saved.features as unknown[]).map((f) => String(f ?? '').trim()).filter(Boolean)
      : [...def.features];
    const fallbackOrder = PLAN_ORDER.indexOf(def.planId);
    const displayOrder = Number.isFinite(Number(saved.displayOrder))
      ? Math.round(Number(saved.displayOrder))
      : fallbackOrder;

    return {
      planId: def.planId,
      name: String(saved.name ?? def.name).trim() || def.name,
      tagline: String(saved.tagline ?? def.tagline).trim() || def.tagline,
      badge: String(saved.badge ?? def.badge).trim() || def.badge,
      priceMonthlyUsd: Math.max(0, Number(saved.priceMonthlyUsd ?? def.priceMonthlyUsd)),
      priceAnnualUsd: Math.max(0, Number(saved.priceAnnualUsd ?? def.priceAnnualUsd)),
      billingIntervalLabel:
        String(saved.billingIntervalLabel ?? def.billingIntervalLabel).trim() ||
        def.billingIntervalLabel,
      accentColor: String(saved.accentColor ?? def.accentColor).trim() || def.accentColor,
      popular: typeof saved.popular === 'boolean' ? saved.popular : def.popular,
      isActive: typeof saved.isActive === 'boolean' ? saved.isActive : def.isActive,
      welcomeDiamonds: Math.max(0, Math.round(Number(saved.welcomeDiamonds ?? def.welcomeDiamonds))),
      dailyDiamonds: Math.max(0, Math.round(Number(saved.dailyDiamonds ?? def.dailyDiamonds))),
      diamondCostPerQuestion: Math.max(
        0,
        Math.round(Number(saved.diamondCostPerQuestion ?? def.diamondCostPerQuestion)),
      ),
      welcomeFreeQuestions: Math.max(
        0,
        Math.round(Number(saved.welcomeFreeQuestions ?? def.welcomeFreeQuestions)),
      ),
      unlimitedQuestions:
        typeof saved.unlimitedQuestions === 'boolean'
          ? saved.unlimitedQuestions
          : def.unlimitedQuestions,
      unlimitedHearts:
        typeof saved.unlimitedHearts === 'boolean' ? saved.unlimitedHearts : def.unlimitedHearts,
      displayOrder,
      features,
    };
  });
  plans.sort(
    (a, b) => a.displayOrder - b.displayOrder || PLAN_ORDER.indexOf(a.planId) - PLAN_ORDER.indexOf(b.planId),
  );

  const updatedAtRaw = doc?.updatedAt;
  const updatedAt =
    updatedAtRaw instanceof Date
      ? updatedAtRaw.toISOString()
      : typeof updatedAtRaw === 'string'
        ? updatedAtRaw
        : undefined;

  return {
    enforceDiamondQuestionCost:
      typeof doc?.enforceDiamondQuestionCost === 'boolean' ? doc.enforceDiamondQuestionCost : true,
    chargeDiamondsOnMistakeReplay:
      typeof doc?.chargeDiamondsOnMistakeReplay === 'boolean'
        ? doc.chargeDiamondsOnMistakeReplay
        : false,
    allowInstantStudentPlanSwitch:
      typeof doc?.allowInstantStudentPlanSwitch === 'boolean'
        ? doc.allowInstantStudentPlanSwitch
        : true,
    plans,
    ...(updatedAt ? { updatedAt } : {}),
  };
}

