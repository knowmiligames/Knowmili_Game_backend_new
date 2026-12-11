export type NotificationTone = 'lime' | 'orange' | 'rose' | 'sky' | 'purple' | 'neutral';
export type NotificationPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

export interface NotificationChannels {
  navbarDropdown: boolean;
  dashboardCard: boolean;
  topBanner: boolean;
}

export interface AutomatedNotificationRule {
  ruleKey: string;
  label: string;
  triggerDescription: string;
  enabled: boolean;
  titleTemplate: string;
  messageTemplate: string;
  badgeTemplate: string;
  tone: NotificationTone;
  priority: NotificationPriority;
  actionLabel: string;
  actionTarget: string;
  channels: NotificationChannels;
  dismissible: boolean;
  isRoutineReminder: boolean;
}

export interface NotificationSystemConfig {
  masterNotificationsEnabled: boolean;
  enableNavbarBellDropdown: boolean;
  enableDashboardFeedCard: boolean;
  enableTopStickyBanner: boolean;
  enableBrowserPushAlerts: boolean;
  maxDropdownItems: number;
  respectStudentDailyReminderOptOut: boolean;
  automatedRules: AutomatedNotificationRule[];
  updatedAt?: string;
}

export interface BuiltNotificationItem {
  id: string;
  source: 'CAMPAIGN' | 'AUTOMATED';
  category: string;
  title: string;
  description: string;
  badge: string;
  tone: NotificationTone;
  priority: NotificationPriority;
  channels: NotificationChannels;
  actionLabel: string;
  actionTarget: string;
  pinned: boolean;
  dismissible: boolean;
  isRead: boolean;
  isDismissed: boolean;
  createdAt: string;
}

export const DEFAULT_AUTOMATED_NOTIFICATION_RULES: AutomatedNotificationRule[] = [
  {
    ruleKey: 'DAILY_STREAK_REMINDER',
    label: 'Daily Streak Reminder (Pending Today)',
    triggerDescription: 'Fires when a student has not yet completed a study activity today.',
    enabled: true,
    titleTemplate: 'Keep Your Daily Streak Alive',
    messageTemplate:
      'Complete 1 lesson today ({todayXp}/{dailyGoalXp} XP) to protect your {streak}-day flame streak!',
    badgeTemplate: '{streak}d Streak',
    tone: 'orange',
    priority: 'HIGH',
    actionLabel: 'View Streak Calendar',
    actionTarget: 'STREAK_MODAL',
    channels: { navbarDropdown: true, dashboardCard: true, topBanner: false },
    dismissible: true,
    isRoutineReminder: true,
  },
  {
    ruleKey: 'DAILY_STREAK_COMPLETED',
    label: 'Daily Streak Extended (Completed Today)',
    triggerDescription: 'Fires once a student completes a lesson and extends today’s streak.',
    enabled: true,
    titleTemplate: 'Daily Streak Extended!',
    messageTemplate:
      'Awesome work {name}! You earned {todayXp}/{dailyGoalXp} XP today ({streak}-day streak active).',
    badgeTemplate: '{streak}d Streak',
    tone: 'lime',
    priority: 'NORMAL',
    actionLabel: 'Open Streak Calendar',
    actionTarget: 'STREAK_MODAL',
    channels: { navbarDropdown: true, dashboardCard: true, topBanner: false },
    dismissible: true,
    isRoutineReminder: false,
  },
  {
    ruleKey: 'STREAK_FREEZE_USED',
    label: 'Streak Freeze Shield Rescue Alert',
    triggerDescription: 'Fires when an equipped Streak Freeze rescues a missed study day.',
    enabled: true,
    titleTemplate: 'Streak Freeze Protected You!',
    messageTemplate:
      'A Streak Freeze saved your streak yesterday ({freezes}/{maxFreezes} shields equipped).',
    badgeTemplate: 'Shield Used',
    tone: 'sky',
    priority: 'HIGH',
    actionLabel: 'Manage Freezes',
    actionTarget: 'STREAK_MODAL',
    channels: { navbarDropdown: true, dashboardCard: true, topBanner: false },
    dismissible: true,
    isRoutineReminder: false,
  },
  {
    ruleKey: 'OUT_OF_HEARTS',
    label: 'Out of Hearts (0 Hearts Alert)',
    triggerDescription: 'Fires when a student reaches 0 Hearts without Unlimited Shield.',
    enabled: true,
    titleTemplate: 'Out of Hearts (0/{maxHearts})',
    messageTemplate:
      'Practice missed questions to earn +1 Heart for free or refill instantly using Gems.',
    badgeTemplate: '0/{maxHearts} Hearts',
    tone: 'rose',
    priority: 'URGENT',
    actionLabel: 'Refill Hearts',
    actionTarget: 'HEARTS_MODAL',
    channels: { navbarDropdown: true, dashboardCard: true, topBanner: false },
    dismissible: true,
    isRoutineReminder: false,
  },
  {
    ruleKey: 'HEARTS_REFILLING',
    label: 'Hearts Auto-Refilling Status',
    triggerDescription: 'Fires while Hearts are below maximum and auto-refilling on timer.',
    enabled: true,
    titleTemplate: 'Hearts Refilling ({hearts}/{maxHearts})',
    messageTemplate:
      'Your next Heart refills automatically, or practice missed questions now to earn +1 Heart.',
    badgeTemplate: '{hearts}/{maxHearts} Hearts',
    tone: 'rose',
    priority: 'NORMAL',
    actionLabel: 'Open Hearts Shop',
    actionTarget: 'HEARTS_MODAL',
    channels: { navbarDropdown: true, dashboardCard: false, topBanner: false },
    dismissible: true,
    isRoutineReminder: false,
  },
  {
    ruleKey: 'MISTAKES_DUE_REVIEW',
    label: 'Mistakes Inbox & Spaced Repetition Due',
    triggerDescription: 'Fires when the student has missed questions waiting for Spaced Repetition.',
    enabled: true,
    titleTemplate: '{mistakesCount} Mistake(s) Ready for Review',
    messageTemplate:
      'Fix your missed questions in Spaced Repetition to master weak areas and earn XP.',
    badgeTemplate: 'Practice',
    tone: 'orange',
    priority: 'HIGH',
    actionLabel: 'Review Mistakes',
    actionTarget: 'PRACTICE',
    channels: { navbarDropdown: true, dashboardCard: true, topBanner: false },
    dismissible: true,
    isRoutineReminder: true,
  },
  {
    ruleKey: 'COURSE_CONTINUE',
    label: 'Continue Active Course Progress',
    triggerDescription: 'Fires when the student has at least one active started course.',
    enabled: true,
    titleTemplate: 'Continue: {courseTitle}',
    messageTemplate:
      'You are at {progressPercent}% completion. Jump back into your guided learning path!',
    badgeTemplate: '{progressPercent}%',
    tone: 'lime',
    priority: 'NORMAL',
    actionLabel: 'Continue Path',
    actionTarget: 'GUIDE',
    channels: { navbarDropdown: true, dashboardCard: false, topBanner: false },
    dismissible: true,
    isRoutineReminder: true,
  },
  {
    ruleKey: 'WELCOME_START_COURSE',
    label: 'Welcome / Start First Course',
    triggerDescription: 'Fires for students who have not yet started any course.',
    enabled: true,
    titleTemplate: 'Start Your {track} Learning Path',
    messageTemplate:
      'Welcome {name}! Explore courses, foundation lessons, and interactive quizzes to begin.',
    badgeTemplate: 'Courses',
    tone: 'lime',
    priority: 'HIGH',
    actionLabel: 'Browse Courses',
    actionTarget: 'COURSES',
    channels: { navbarDropdown: true, dashboardCard: true, topBanner: false },
    dismissible: true,
    isRoutineReminder: false,
  },
  {
    ruleKey: 'WEEKLY_LEAGUE_UPDATE',
    label: 'Weekly League Live Standings',
    triggerDescription: 'Shows the student’s current Weekly League tier and promotion prompt.',
    enabled: true,
    titleTemplate: '{leagueTier} League Standings',
    messageTemplate:
      'Check your live weekly XP rank and reach Top 10 Promotion Zone in Weekly Leagues.',
    badgeTemplate: '{leagueTier}',
    tone: 'sky',
    priority: 'LOW',
    actionLabel: 'View Leaderboard',
    actionTarget: 'LEADERBOARDS',
    channels: { navbarDropdown: true, dashboardCard: false, topBanner: false },
    dismissible: true,
    isRoutineReminder: true,
  },
  {
    ruleKey: 'NEW_MOCK_AVAILABLE',
    label: 'Mock Exam Readiness Prompt',
    triggerDescription: 'Encourages students to practice timed mock exams for their target track.',
    enabled: true,
    titleTemplate: 'New {track} Mock Available',
    messageTemplate:
      'Test your listening, reading, and vocabulary speed with instant answer feedback.',
    badgeTemplate: 'Mock Exam',
    tone: 'purple',
    priority: 'LOW',
    actionLabel: 'Open Mock Exams',
    actionTarget: 'MOCKS',
    channels: { navbarDropdown: false, dashboardCard: true, topBanner: false },
    dismissible: true,
    isRoutineReminder: true,
  },
];

const VALID_TONES: ReadonlyArray<NotificationTone> = [
  'lime',
  'orange',
  'rose',
  'sky',
  'purple',
  'neutral',
];
const VALID_PRIORITIES: ReadonlyArray<NotificationPriority> = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];

export function normalizeNotificationTone(raw: unknown, fallback: NotificationTone = 'neutral'): NotificationTone {
  const clean = String(raw ?? '').trim().toLowerCase() as NotificationTone;
  return VALID_TONES.includes(clean) ? clean : fallback;
}

export function normalizeNotificationPriority(
  raw: unknown,
  fallback: NotificationPriority = 'NORMAL',
): NotificationPriority {
  const clean = String(raw ?? '').trim().toUpperCase() as NotificationPriority;
  return VALID_PRIORITIES.includes(clean) ? clean : fallback;
}

export function normalizeNotificationChannels(
  raw: unknown,
  fallback: NotificationChannels = { navbarDropdown: true, dashboardCard: true, topBanner: false },
): NotificationChannels {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const obj = raw as Record<string, unknown>;
  return {
    navbarDropdown:
      typeof obj.navbarDropdown === 'boolean' ? obj.navbarDropdown : fallback.navbarDropdown,
    dashboardCard:
      typeof obj.dashboardCard === 'boolean' ? obj.dashboardCard : fallback.dashboardCard,
    topBanner: typeof obj.topBanner === 'boolean' ? obj.topBanner : fallback.topBanner,
  };
}

export function normalizeNotificationSystemConfig(
  doc?: Record<string, unknown> | null,
): NotificationSystemConfig {
  const savedRulesRaw = Array.isArray(doc?.automatedRules)
    ? (doc.automatedRules as Array<Record<string, unknown>>)
    : [];
  const savedByKey = new Map<string, Record<string, unknown>>();
  for (const r of savedRulesRaw) {
    const key = String(r?.ruleKey ?? '').trim();
    if (key) savedByKey.set(key, r);
  }

  const automatedRules: AutomatedNotificationRule[] = DEFAULT_AUTOMATED_NOTIFICATION_RULES.map(
    (def) => {
      const saved = savedByKey.get(def.ruleKey);
      if (!saved) return { ...def, channels: { ...def.channels } };
      return {
        ruleKey: def.ruleKey,
        label: String(saved.label ?? def.label).trim() || def.label,
        triggerDescription: def.triggerDescription,
        enabled: typeof saved.enabled === 'boolean' ? saved.enabled : def.enabled,
        titleTemplate: String(saved.titleTemplate ?? def.titleTemplate).trim() || def.titleTemplate,
        messageTemplate:
          String(saved.messageTemplate ?? def.messageTemplate).trim() || def.messageTemplate,
        badgeTemplate: String(saved.badgeTemplate ?? def.badgeTemplate).trim() || def.badgeTemplate,
        tone: normalizeNotificationTone(saved.tone, def.tone),
        priority: normalizeNotificationPriority(saved.priority, def.priority),
        actionLabel: String(saved.actionLabel ?? def.actionLabel).trim() || def.actionLabel,
        actionTarget: String(saved.actionTarget ?? def.actionTarget).trim() || def.actionTarget,
        channels: normalizeNotificationChannels(saved.channels, def.channels),
        dismissible: typeof saved.dismissible === 'boolean' ? saved.dismissible : def.dismissible,
        isRoutineReminder:
          typeof saved.isRoutineReminder === 'boolean'
            ? saved.isRoutineReminder
            : def.isRoutineReminder,
      };
    },
  );

  const updatedAtRaw = doc?.updatedAt;
  const updatedAt =
    updatedAtRaw instanceof Date
      ? updatedAtRaw.toISOString()
      : typeof updatedAtRaw === 'string'
        ? updatedAtRaw
        : undefined;

  return {
    masterNotificationsEnabled:
      typeof doc?.masterNotificationsEnabled === 'boolean' ? doc.masterNotificationsEnabled : true,
    enableNavbarBellDropdown:
      typeof doc?.enableNavbarBellDropdown === 'boolean' ? doc.enableNavbarBellDropdown : true,
    enableDashboardFeedCard:
      typeof doc?.enableDashboardFeedCard === 'boolean' ? doc.enableDashboardFeedCard : true,
    enableTopStickyBanner:
      typeof doc?.enableTopStickyBanner === 'boolean' ? doc.enableTopStickyBanner : true,
    enableBrowserPushAlerts:
      typeof doc?.enableBrowserPushAlerts === 'boolean' ? doc.enableBrowserPushAlerts : false,
    maxDropdownItems: Math.min(30, Math.max(1, Number(doc?.maxDropdownItems ?? 10))),
    respectStudentDailyReminderOptOut:
      typeof doc?.respectStudentDailyReminderOptOut === 'boolean'
        ? doc.respectStudentDailyReminderOptOut
        : true,
    automatedRules,
    ...(updatedAt ? { updatedAt } : {}),
  };
}

export function interpolateNotificationTemplate(
  template: string,
  vars: Record<string, string | number>,
): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (full, key: string) => {
    const val = vars[key];
    return val !== undefined && val !== null ? String(val) : full;
  });
}

export function priorityRank(priority: NotificationPriority): number {
  switch (priority) {
    case 'URGENT':
      return 4;
    case 'HIGH':
      return 3;
    case 'NORMAL':
      return 2;
    case 'LOW':
    default:
      return 1;
  }
}
