import type { ObjectId } from 'mongodb';

export const ECOSYSTEM_COLLECTIONS = {
  USER_SESSIONS: 'userSessions',
  TEACHER_PROFILES: 'teacherProfiles',
  TEACHER_VERIFICATIONS: 'teacherVerifications',
  TEACHER_SERVICES: 'teacherServices',
  TEACHER_SUBJECT_REQUESTS: 'teacherSubjectRequests',
  TEACHER_PACKAGES: 'teacherPackages',
  TEACHER_AVAILABILITY: 'teacherAvailability',
  TEACHER_AVAILABILITY_SCHEDULES: 'teacherAvailabilitySchedules',
  COURSE_ENROLLMENTS: 'courseEnrollments',
  TEACHER_FAVORITES: 'teacherFavorites',
  HIRE_REQUESTS: 'hireRequests',
  TEACHING_CONTRACTS: 'teachingContracts',
  LEARNING_PLANS: 'learningPlans',
  LEARNING_TASKS: 'learningTasks',
  LIVE_CLASSES: 'liveClasses',
  CLASS_ATTENDANCE: 'classAttendance',
  ASSIGNMENTS: 'assignments',
  ASSIGNMENT_SUBMISSIONS: 'assignmentSubmissions',
  STUDY_MATERIALS: 'studyMaterials',
  QUESTIONS: 'questions',
  EXAMS: 'exams',
  EXAM_ATTEMPTS: 'examAttempts',
  CONVERSATIONS: 'conversations',
  MESSAGES: 'messages',
  NOTIFICATIONS: 'notifications',
  TEACHER_ANNOUNCEMENTS: 'teacherAnnouncements',
  PAYMENTS: 'payments',
  FINANCIAL_LEDGER: 'financialLedger',
  TEACHER_PAYOUTS: 'teacherPayouts',
  REFUND_REQUESTS: 'refundRequests',
  TEACHER_REVIEWS: 'teacherReviews',
  AUDIT_LOGS: 'auditLogs',
  PLATFORM_CONFIG: 'platformMarketplaceConfig',
  USER_REPORTS: 'userReports',
  DISPUTES: 'disputes',
} as const;

export interface ReleaseCourseItem {
  courseId: string;
  code: string;
  title: string;
  japaneseTitle: string;
  category: string;
  level: string;
  description: string;
  enabled: boolean;
  linkedSubCategoryId?: string;
  countryCode?: string;
  language?: string;
  categoryId?: string;
  categoryTitle?: string;
}

export interface TeacherCatalogSubCategory {
  id: string;
  title: string;
  description: string;
  badgeLabel: string;
  level: string;
}

export interface TeacherCatalogCategory {
  id: string;
  title: string;
  description: string;
  countryCode: string;
  language: string;
  subCategories: TeacherCatalogSubCategory[];
}

export const COUNTRY_RATE_CURRENCY: Record<string, string> = {
  LK: 'LKR',
  JP: 'JPY',
  DE: 'EUR',
  AU: 'AUD',
  UK: 'GBP',
  CA: 'CAD',
  KR: 'KRW',
  US: 'USD',
};

export const TEACHER_PAYOUT_CURRENCIES = [
  'LKR',
  'JPY',
  'EUR',
  'AUD',
  'GBP',
  'CAD',
  'KRW',
  'USD',
] as const;

export type TeacherPayoutCurrency = (typeof TEACHER_PAYOUT_CURRENCIES)[number];

export function isTeacherPayoutCurrency(value: unknown): value is TeacherPayoutCurrency {
  return TEACHER_PAYOUT_CURRENCIES.includes(
    String(value ?? '').toUpperCase() as TeacherPayoutCurrency,
  );
}

export function countryRateCurrency(countryCode: string): string {
  return COUNTRY_RATE_CURRENCY[countryCode.trim().toUpperCase()] ?? '';
}

export interface TeacherTeachingCatalog {
  languages: Array<{ id: string; name: string }>;
  countries: Array<{
    code: string;
    name: string;
    nativeName: string;
    flagEmoji: string;
    currency: string;
  }>;
  categories: TeacherCatalogCategory[];
}

export const DEFAULT_RELEASE_COURSES: ReleaseCourseItem[] = [
  {
    courseId: 'JP_BASIC',
    code: 'JP_BASIC',
    title: 'Japanese Basic',
    japaneseTitle: '基礎日本語',
    category: 'JAPANESE_LANGUAGE',
    level: 'Beginner',
    description: 'Hiragana, Katakana, essential survival phrases, and foundational pronunciation.',
    enabled: true,
  },
  {
    courseId: 'JLPT_N5',
    code: 'JLPT_N5',
    title: 'JLPT N5',
    japaneseTitle: '日本語能力試験 N5',
    category: 'JLPT',
    level: 'N5',
    description: 'Basic Japanese grammar, ~800 vocabulary words, ~100 kanji, and listening.',
    enabled: true,
  },
  {
    courseId: 'JLPT_N4',
    code: 'JLPT_N4',
    title: 'JLPT N4',
    japaneseTitle: '日本語能力試験 N4',
    category: 'JLPT',
    level: 'N4',
    description: 'Elementary Japanese conversation, ~1,500 vocabulary words, and ~300 kanji.',
    enabled: true,
  },
  {
    courseId: 'JLPT_N3',
    code: 'JLPT_N3',
    title: 'JLPT N3',
    japaneseTitle: '日本語能力試験 N3',
    category: 'JLPT',
    level: 'N3',
    description: 'Everyday intermediate Japanese reading, listening, grammar, and ~650 kanji.',
    enabled: true,
  },
  {
    courseId: 'JLPT_N2',
    code: 'JLPT_N2',
    title: 'JLPT N2',
    japaneseTitle: '日本語能力試験 N2',
    category: 'JLPT',
    level: 'N2',
    description: 'Business and academic pre-advanced Japanese comprehension and ~1,000 kanji.',
    enabled: true,
  },
  {
    courseId: 'JLPT_N1',
    code: 'JLPT_N1',
    title: 'JLPT N1',
    japaneseTitle: '日本語能力試験 N1',
    category: 'JLPT',
    level: 'N1',
    description:
      'Advanced Japanese fluency across complex texts, abstract topics, and ~2,000 kanji.',
    enabled: true,
  },
  {
    courseId: 'JFT_BASIC',
    code: 'JFT_BASIC',
    title: 'JFT-Basic',
    japaneseTitle: '国際交流基金日本語基礎テスト',
    category: 'JFT',
    level: 'A2',
    description: 'Japan Foundation Test for Basic Japanese (CEFR A2) required for SSW visa.',
    enabled: true,
  },
  {
    courseId: 'SSW_KAIGO',
    code: 'SSW_KAIGO',
    title: 'SSW Kaigo (Nursing Care)',
    japaneseTitle: '特定技能 介護',
    category: 'SSW',
    level: 'SSW-1',
    description: 'Specified Skilled Worker Nursing Care technical exam & Japanese nursing terms.',
    enabled: true,
  },
  {
    courseId: 'SSW_LOGISTICS',
    code: 'SSW_LOGISTICS',
    title: 'SSW Logistics Warehouse',
    japaneseTitle: '特定技能 物流倉庫',
    category: 'SSW',
    level: 'SSW-1',
    description:
      'Specified Skilled Worker Logistics & Warehouse operations, safety, and terminology.',
    enabled: true,
  },
  {
    courseId: 'SSW_CLEANING',
    code: 'SSW_CLEANING',
    title: 'SSW Building Cleaning',
    japaneseTitle: '特定技能 ビルクリーニング',
    category: 'SSW',
    level: 'SSW-1',
    description: 'Specified Skilled Worker Building Cleaning hygiene, equipment, and exam prep.',
    enabled: true,
  },
  {
    courseId: 'SSW_FOOD_SERVICE',
    code: 'SSW_FOOD_SERVICE',
    title: 'SSW Food Service',
    japaneseTitle: '特定技能 外食業',
    category: 'SSW',
    level: 'SSW-1',
    description: 'Configurable SSW Food Service hygiene management, customer service, and prep.',
    enabled: true,
  },
  {
    courseId: 'SSW_AGRICULTURE',
    code: 'SSW_AGRICULTURE',
    title: 'SSW Agriculture',
    japaneseTitle: '特定技能 農業',
    category: 'SSW',
    level: 'SSW-1',
    description: 'Configurable SSW Crop & Livestock Agriculture skills and safety preparation.',
    enabled: true,
  },
];

export type VerificationStatus =
  'NOT_SUBMITTED' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'RESUBMISSION_REQUIRED';

export type HireRequestStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'AWAITING_PAYMENT'
  | 'PAYMENT_FAILED'
  | 'ACTIVE'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'COMPLETED';

export type ContractStudentStatus =
  'ACTIVE' | 'PENDING' | 'ON_HOLD' | 'NEEDS_ATTENTION' | 'COMPLETED' | 'EXPIRED' | 'CANCELLED';

export type TeachingPackageType =
  | 'ONE_TIME_CONSULTATION'
  | 'TRIAL_LESSON'
  | 'PAY_PER_CLASS'
  | 'WEEKLY_GUIDANCE'
  | 'MONTHLY_GUIDANCE'
  | 'PRIVATE_SUBSCRIPTION'
  | 'GROUP_PACKAGE'
  | 'FULL_EXAM_PREP'
  | 'HOUR_HIRE'
  | 'DAY_HIRE'
  | 'LEVEL_HIRE'
  | 'MONTH_HIRE'
  | 'FULL_COURSE_HIRE';

export type DailyTaskType =
  | 'VOCABULARY_PRACTICE'
  | 'GRAMMAR_PRACTICE'
  | 'KANJI_PRACTICE'
  | 'READING_EXERCISE'
  | 'LISTENING_EXERCISE'
  | 'WATCH_LESSON'
  | 'READ_MATERIAL'
  | 'HOMEWORK'
  | 'PRACTICE_EXAM'
  | 'LIVE_CLASS'
  | 'REVISION_ACTIVITY';

export type LiveClassType =
  | 'PRIVATE_ONE_TO_ONE'
  | 'GROUP_CLASS'
  | 'SPECIAL_SESSION'
  | 'TRIAL_CLASS'
  | 'REVISION_CLASS'
  | 'MOCK_EXAM_DISCUSSION'
  | 'STUDENT_CONSULTATION';

export type AssignmentSubmissionStatus =
  'PENDING' | 'SUBMITTED' | 'UNDER_REVIEW' | 'GRADED' | 'OVERDUE' | 'RETURNED' | 'COMPLETED';

export type StudyMaterialType =
  | 'PDF'
  | 'IMAGE'
  | 'VIDEO'
  | 'AUDIO'
  | 'EXTERNAL_LINK'
  | 'TEXT_NOTE'
  | 'VOCABULARY_SHEET'
  | 'KANJI_WORKSHEET'
  | 'GRAMMAR_EXPLANATION'
  | 'PRESENTATION';

export type EcosystemQuestionType =
  | 'MULTIPLE_CHOICE'
  | 'MULTIPLE_SELECTION'
  | 'TRUE_OR_FALSE'
  | 'FILL_IN_BLANKS'
  | 'MATCHING'
  | 'SENTENCE_ORDERING'
  | 'READING_COMPREHENSION'
  | 'LISTENING_COMPREHENSION'
  | 'SHORT_ANSWER'
  | 'IMAGE_BASED';

export interface PlatformMarketplaceConfigDoc {
  _id?: ObjectId;
  key: 'GLOBAL';
  defaultCommissionPercent: number;
  payoutHoldDays: number;
  minWithdrawalJpy: number;
  minWithdrawalUsd: number;
  defaultCurrency: 'JPY' | 'USD';
  extraSswCategories: ReleaseCourseItem[];
  paymentSandboxMode: boolean;
  updatedAt: Date;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
