import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Allow,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class SaveOnboardingStepDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  @Max(7)
  step!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  completeOnboarding?: boolean;

  @ApiProperty({ type: Object })
  @IsObject()
  payload!: Record<string, unknown>;
}

export class UpdateTeacherProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  fullName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  avatarUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  coverImageUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  country?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  languages?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  teachingLanguages?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contactEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  professionalTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(400)
  shortIntroduction?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  bio?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  teachingPhilosophy?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  teachingStyle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(60)
  yearsOfExperience?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  qualifications?: Array<Record<string, unknown>>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  certificates?: Array<Record<string, unknown>>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  introVideoUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  teachingMethods?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  teachingSubjects?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  specializations?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  supportedExamTypes?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  teachingLevels?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  studentLevels?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  offersIndividualClasses?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  offersGroupClasses?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  offersOnlineClasses?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  offersPhysicalClasses?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  professionalCertifications?: Array<Record<string, unknown>>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  japaneseLanguageQualifications?: Array<Record<string, unknown>>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  workExperience?: Array<Record<string, unknown>>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  hourlyRate?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyPackagePrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  coursePackagePrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['LKR', 'JPY', 'EUR', 'AUD', 'GBP', 'CAD', 'KRW', 'USD'])
  pricingCurrency?: 'LKR' | 'JPY' | 'EUR' | 'AUD' | 'GBP' | 'CAD' | 'KRW' | 'USD';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  freeTrialLesson?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(180)
  trialLessonDuration?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  legalFullName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  faqs?: Array<Record<string, unknown>>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  supportedCourses?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  maxActiveStudents?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(240)
  defaultSessionMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  acceptingNewStudents?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['ONLINE', 'AWAY', 'OFFLINE'])
  onlineStatus?: 'ONLINE' | 'AWAY' | 'OFFLINE';

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  notificationPreferences?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  privacySettings?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  payoutMethod?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['LKR', 'JPY', 'EUR', 'AUD', 'GBP', 'CAD', 'KRW', 'USD'])
  payoutCurrency?: 'LKR' | 'JPY' | 'EUR' | 'AUD' | 'GBP' | 'CAD' | 'KRW' | 'USD';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  accountHolderName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bankName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  maskedAccountLast4?: string;
}

export class UpdateTeacherAvailabilityDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(240)
  sessionDurationMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(120)
  bufferMinutes?: number;

  @ApiProperty()
  @IsArray()
  weekdays!: Array<Record<string, unknown>>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  unavailableDates?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  holidays?: Array<Record<string, unknown>>;
}

export class UpsertTeacherAvailabilityScheduleDto {
  @ApiPropertyOptional({ example: 'Available for Live Classes' })
  @IsOptional()
  @IsString()
  @MaxLength(140)
  title?: string;

  @ApiProperty({
    enum: ['SPECIFIC_DATES', 'THIS_WEEK', 'FULL_MONTH', 'FULL_YEAR', 'CUSTOM_RANGE'],
    example: 'FULL_MONTH',
  })
  @IsIn(['SPECIFIC_DATES', 'THIS_WEEK', 'FULL_MONTH', 'FULL_YEAR', 'CUSTOM_RANGE'])
  scopeType!: 'SPECIFIC_DATES' | 'THIS_WEEK' | 'FULL_MONTH' | 'FULL_YEAR' | 'CUSTOM_RANGE';

  @ApiProperty({ example: '2026-12-01' })
  @IsString()
  startDate!: string;

  @ApiProperty({ example: '2026-12-31' })
  @IsString()
  endDate!: string;

  @ApiPropertyOptional({ type: [String], example: ['2026-12-28', '2026-12-30'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  specificDates?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  weekdays?: Array<Record<string, unknown>>;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  excludedDates?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  dateOverrides?: Record<string, unknown>;

  @ApiPropertyOptional({ example: 60 })
  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(240)
  sessionDurationMinutes?: number;

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(120)
  bufferMinutes?: number;

  @ApiPropertyOptional({ example: 'Asia/Colombo' })
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  courseIds?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  classTypes?: string[];

  @ApiPropertyOptional({ example: '#16A34A' })
  @IsOptional()
  @IsString()
  @MaxLength(24)
  color?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  replaceOverlapping?: boolean;
}

export class PatchAvailabilityScheduleDateDto {
  @ApiProperty({ example: '2026-12-30' })
  @IsString()
  date!: string;

  @ApiProperty({ enum: ['EXCLUDE_DATE', 'RESTORE_DATE', 'OVERRIDE_WINDOWS'] })
  @IsIn(['EXCLUDE_DATE', 'RESTORE_DATE', 'OVERRIDE_WINDOWS'])
  action!: 'EXCLUDE_DATE' | 'RESTORE_DATE' | 'OVERRIDE_WINDOWS';

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  windows?: Array<Record<string, unknown>>;
}

export class SubmitVerificationDto {
  @ApiProperty()
  @IsArray()
  identityDocuments!: Array<Record<string, unknown>>;

  @ApiProperty()
  @IsArray()
  qualificationDocuments!: Array<Record<string, unknown>>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class SaveTeacherSubjectsDto {
  @ApiProperty({ type: [String], example: ['JLPT_N5', 'JLPT_N4'] })
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  courseIds!: string[];
}

export class SaveTeacherTeachingScopeDto {
  @ApiProperty({ type: [String], example: ['Japanese'] })
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  languages!: string[];

  @ApiPropertyOptional({ type: [String], example: ['JP', 'LK'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  countryCodes?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allCountries?: boolean;
}

export class SubmitTeacherSubjectRequestDto {
  @ApiProperty({ example: 'Business Japanese' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  subjectName!: string;

  @ApiProperty({ example: 'JLPT N1, 6 years teaching Business Japanese in Tokyo.' })
  @IsString()
  @MinLength(10)
  @MaxLength(4000)
  qualifications!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requestAddToPlatform?: boolean;
}

export class AdminSubjectRequestDecisionDto {
  @ApiProperty()
  @IsIn(['REVIEWED', 'ADDED', 'REJECTED'])
  status!: 'REVIEWED' | 'ADDED' | 'REJECTED';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  adminNote?: string;
}

export class UpsertTeacherServiceDto {
  @ApiProperty()
  @IsString()
  courseId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  supportsPrivate?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  supportsGroup?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  teachingMethodology?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpsertTeachingPackageDto {
  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(140)
  name!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(2000)
  description!: string;

  @ApiProperty()
  @IsIn([
    'ONE_TIME_CONSULTATION',
    'TRIAL_LESSON',
    'PAY_PER_CLASS',
    'WEEKLY_GUIDANCE',
    'MONTHLY_GUIDANCE',
    'PRIVATE_SUBSCRIPTION',
    'GROUP_PACKAGE',
    'FULL_EXAM_PREP',
    'HOUR_HIRE',
    'DAY_HIRE',
    'LEVEL_HIRE',
    'MONTH_HIRE',
    'FULL_COURSE_HIRE',
  ])
  packageType!: string;

  @ApiProperty()
  @IsString()
  courseId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  levelNumber?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  levelTitle?: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  price!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  discountEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['PERCENT', 'AMOUNT'])
  discountType?: 'PERCENT' | 'AMOUNT';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  discountValue?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['LKR', 'JPY', 'EUR', 'AUD', 'GBP', 'CAD', 'KRW', 'USD'])
  currency?: 'LKR' | 'JPY' | 'EUR' | 'AUD' | 'GBP' | 'CAD' | 'KRW' | 'USD';

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(365)
  durationDays!: number;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(365)
  liveClassesCount!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(1440)
  classDurationMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  hourlyRate?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0.25)
  @Max(24)
  hoursPerDay?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(7)
  daysPerWeek?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(6)
  weeksPerMonth?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  teachingDaysCount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0.25)
  @Max(2000)
  totalHours?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(500)
  assignmentsCount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  messagingSupport?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY', 'NONE'])
  progressReviewFrequency?: 'DAILY' | 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'NONE';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  mockExamAccess?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  maxStudents?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  cancellationPolicy?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoRenewEligible?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  features?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['DRAFT', 'PUBLISHED', 'UNPUBLISHED'])
  status?: 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED';
}

export class SelectEnrollmentModeDto {
  @ApiProperty()
  @IsString()
  courseId!: string;

  @ApiProperty()
  @IsIn(['SELF_LEARNING', 'TEACHER_GUIDED'])
  learningMode!: 'SELF_LEARNING' | 'TEACHER_GUIDED';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  targetExamDate?: string;
}

export class CreateHireRequestDto {
  @ApiProperty()
  @IsString()
  teacherId!: string;

  @ApiProperty()
  @IsString()
  courseId!: string;

  @ApiProperty()
  @IsString()
  packageId!: string;

  @ApiProperty()
  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  learningGoals!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  currentLevel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  preferredExamDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  preferredScheduleNotes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  replacementForContractId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  idempotencyKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  payNow?: boolean;

  @ApiPropertyOptional({ enum: ['INDIVIDUAL', 'GROUP', 'SPECIAL'] })
  @IsOptional()
  @IsIn(['INDIVIDUAL', 'GROUP', 'SPECIAL'])
  bookingMode?: 'INDIVIDUAL' | 'GROUP' | 'SPECIAL';

  @ApiPropertyOptional({ example: '2026-12-30' })
  @IsOptional()
  @IsString()
  bookedDate?: string;

  @ApiPropertyOptional({ example: '18:00' })
  @IsOptional()
  @IsString()
  bookedStartTime?: string;

  @ApiPropertyOptional({ example: '19:00' })
  @IsOptional()
  @IsString()
  bookedEndTime?: string;

  @ApiPropertyOptional({ example: 'Asia/Colombo' })
  @IsOptional()
  @IsString()
  bookedTimezone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bookedStartTimeUtc?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bookedEndTimeUtc?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  availabilityScheduleId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  targetLiveClassId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  sessionTitle?: string;

  @ApiPropertyOptional({
    description: 'Multiple selected slots (same day or across multiple days) booked in one hire',
  })
  @IsOptional()
  @IsArray()
  bookingSlots?: Array<Record<string, unknown>>;
}

export class RespondHireRequestDto {
  @ApiProperty()
  @IsIn(['ACCEPT', 'REJECT'])
  decision!: 'ACCEPT' | 'REJECT';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class MarketplaceCheckoutDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  hireRequestId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contractId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  upgradePackageId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['INITIAL_HIRE', 'RENEWAL', 'UPGRADE'])
  paymentKind?: 'INITIAL_HIRE' | 'RENEWAL' | 'UPGRADE';

  @ApiProperty()
  @IsString()
  idempotencyKey!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['CARD', 'APPLE_PAY', 'GOOGLE_PAY'])
  paymentMethod?: 'CARD' | 'APPLE_PAY' | 'GOOGLE_PAY';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cardBrand?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cardLast4?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  simulateFailure?: boolean;
}

export class PaymentWebhookDto {
  @ApiProperty()
  @IsString()
  eventId!: string;

  @ApiProperty()
  @IsIn(['payment.succeeded', 'payment.failed'])
  eventType!: 'payment.succeeded' | 'payment.failed';

  @ApiProperty()
  @IsString()
  paymentId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  failureReason?: string;
}

export class UpdateContractStatusDto {
  @ApiProperty()
  @IsIn(['ACTIVE', 'PENDING', 'ON_HOLD', 'NEEDS_ATTENTION', 'COMPLETED', 'CANCELLED'])
  status!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

export class AddWorkspaceNoteDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(4000)
  content!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  visibleToStudent?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tag?: string;
}

export class CreateProgressReportDto {
  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title!: string;

  @ApiProperty()
  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  summary!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  strengths?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  areasToImprove?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  nextSteps?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  estimatedReadinessPercent?: number;
}

export class UpsertLearningPlanDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contractId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isTemplate?: boolean;

  @ApiProperty()
  @IsString()
  courseId!: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(3000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  objectives?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  startDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  endDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  targetExamDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  milestones?: Array<Record<string, unknown>>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  weeklyGoals?: Array<Record<string, unknown>>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  revisionPeriods?: Array<Record<string, unknown>>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['DRAFT', 'ACTIVE', 'COMPLETED', 'ARCHIVED'])
  status?: 'DRAFT' | 'ACTIVE' | 'COMPLETED' | 'ARCHIVED';
}

export class UpsertLearningTaskDto {
  @ApiProperty()
  @IsString()
  planId!: string;

  @ApiProperty()
  @IsString()
  contractId!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty()
  @IsIn([
    'VOCABULARY_PRACTICE',
    'GRAMMAR_PRACTICE',
    'KANJI_PRACTICE',
    'READING_EXERCISE',
    'LISTENING_EXERCISE',
    'WATCH_LESSON',
    'READ_MATERIAL',
    'HOMEWORK',
    'PRACTICE_EXAM',
    'LIVE_CLASS',
    'REVISION_ACTIVITY',
  ])
  taskType!: string;

  @ApiProperty({ example: '2026-12-25' })
  @IsString()
  scheduledDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(480)
  estimatedMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['NONE', 'DAILY', 'WEEKDAYS', 'WEEKLY'])
  recurrence?: 'NONE' | 'DAILY' | 'WEEKDAYS' | 'WEEKLY';

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  recurrenceOccurrences?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  linkedMaterialId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  linkedAssignmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  linkedExamId?: string;
}

export class UpdateTaskStatusDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'SKIPPED', 'RESCHEDULED'])
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  scheduledDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class CreateLiveClassDto {
  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title!: string;

  @ApiProperty()
  @IsString()
  courseId!: string;

  @ApiProperty()
  @IsIn([
    'PRIVATE_ONE_TO_ONE',
    'GROUP_CLASS',
    'SPECIAL_SESSION',
    'TRIAL_CLASS',
    'REVISION_CLASS',
    'MOCK_EXAM_DISCUSSION',
    'STUDENT_CONSULTATION',
  ])
  classType!: string;

  @ApiProperty()
  @IsArray()
  contractIds!: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty({ description: 'ISO 8601 UTC start timestamp' })
  @IsString()
  startTimeUtc!: string;

  @ApiProperty({ description: 'ISO 8601 UTC end timestamp' })
  @IsString()
  endTimeUtc!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiProperty()
  @IsIn(['ZOOM', 'GOOGLE_MEET', 'EXTERNAL_LINK', 'WEBRTC_READY'])
  meetingProvider!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  meetingLink?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  maxParticipants?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['NONE', 'WEEKLY'])
  recurrence?: 'NONE' | 'WEEKLY';

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  recurrenceWeeks?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  attachedMaterialIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  instructions?: string;
}

export class UpdateLiveClassDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  startTimeUtc?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  endTimeUtc?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  meetingLink?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['SCHEDULED', 'LIVE', 'COMPLETED', 'RESCHEDULED', 'CANCELLED'])
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  classNotes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  recordingUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  postClassSummary?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  presentationDriveUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  presentationTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  instructions?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  tuteLinks?: Array<Record<string, unknown>>;
}

export class MarkAttendanceDto {
  @ApiProperty()
  @IsArray()
  records!: Array<{
    studentId: string;
    status: 'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED';
    durationMinutes?: number;
    teacherRemark?: string;
  }>;
}

export class UpsertStudyMaterialDto {
  @ApiProperty()
  @IsString()
  courseId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  folderName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lessonTag?: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty()
  @IsIn([
    'PDF',
    'IMAGE',
    'VIDEO',
    'AUDIO',
    'EXTERNAL_LINK',
    'TEXT_NOTE',
    'VOCABULARY_SHEET',
    'KANJI_WORKSHEET',
    'GRAMMAR_EXPLANATION',
    'PRESENTATION',
  ])
  materialType!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fileUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mimeType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(104_857_600)
  fileSizeBytes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  externalUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20000)
  textContent?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['PRIVATE', 'ASSIGNED_STUDENTS', 'ALL_MY_STUDENTS'])
  visibility?: 'PRIVATE' | 'ASSIGNED_STUDENTS' | 'ALL_MY_STUDENTS';

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  assignedStudentIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  tags?: string[];
}

export class UpsertAssignmentDto {
  @ApiProperty()
  @IsString()
  courseId!: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(180)
  title!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(5000)
  instructions!: string;

  @ApiProperty()
  @IsArray()
  contractIds!: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  attachments?: Array<Record<string, unknown>>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  questionIds?: string[];

  @ApiProperty()
  @IsString()
  deadlineUtc!: string;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(1000)
  maxMarks!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowResubmission?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['DRAFT', 'PUBLISHED'])
  status?: 'DRAFT' | 'PUBLISHED';
}

export class SubmitAssignmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(15000)
  textAnswer?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  questionAnswers?: Array<Record<string, unknown>>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  attachments?: Array<Record<string, unknown>>;
}

export class GradeAssignmentDto {
  @ApiProperty()
  @IsIn(['GRADED', 'RETURNED', 'UNDER_REVIEW', 'COMPLETED'])
  action!: 'GRADED' | 'RETURNED' | 'UNDER_REVIEW' | 'COMPLETED';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  marksAwarded?: number;

  @ApiProperty()
  @IsString()
  @MaxLength(4000)
  teacherFeedback!: string;
}

export class UpsertQuestionBankItemDto {
  @ApiProperty()
  @IsString()
  courseId!: string;

  @ApiProperty()
  @IsIn(['VOCABULARY', 'GRAMMAR', 'KANJI', 'READING', 'LISTENING', 'TECHNICAL_SSW', 'CONVERSATION'])
  subject!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(120)
  topic!: string;

  @ApiProperty()
  @IsIn(['EASY', 'MEDIUM', 'HARD'])
  difficulty!: 'EASY' | 'MEDIUM' | 'HARD';

  @ApiProperty()
  @IsIn([
    'MULTIPLE_CHOICE',
    'MULTIPLE_SELECTION',
    'TRUE_OR_FALSE',
    'FILL_IN_BLANKS',
    'MATCHING',
    'SENTENCE_ORDERING',
    'READING_COMPREHENSION',
    'LISTENING_COMPREHENSION',
    'SHORT_ANSWER',
    'IMAGE_BASED',
  ])
  questionType!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(3000)
  prompt!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(8000)
  readingPassage?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  options?: Array<Record<string, unknown>>;

  @ApiProperty({ description: 'Normalized answer key value (string, string[], boolean, or pairs)' })
  @Allow()
  correctAnswer!: unknown;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(3000)
  explanation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  translation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  audioUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  marks?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  tags?: string[];
}

export class UpsertTeacherExamDto {
  @ApiProperty()
  @IsString()
  courseId!: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(180)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['MOCK_EXAM', 'PRACTICE_TEST', 'PLACEMENT_TEST', 'REVISION_QUIZ'])
  examType?: string;

  @ApiProperty()
  @IsArray()
  sections!: Array<Record<string, unknown>>;

  @ApiProperty()
  @IsInt()
  @Min(5)
  @Max(300)
  durationMinutes!: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(100)
  passingScorePercent!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  randomizeQuestions?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  randomizeOptions?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  contractIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  scheduledStartUtc?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  scheduledEndUtc?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['DRAFT', 'PUBLISHED', 'SCHEDULED'])
  status?: 'DRAFT' | 'PUBLISHED' | 'SCHEDULED';
}

export class SubmitExamAttemptDto {
  @ApiProperty()
  @IsArray()
  answers!: Array<{
    questionId: string;
    answer: unknown;
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  timeSpentSeconds?: number;
}

export class ReviewExamAttemptDto {
  @ApiProperty()
  @IsString()
  @MaxLength(4000)
  teacherFeedback!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  adjustedScore?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  publishResult?: boolean;
}

export class AiAssistantRequestDto {
  @ApiProperty()
  @IsIn([
    'STUDENT_SUMMARY',
    'DRAFT_LEARNING_PLAN',
    'DRAFT_PRACTICE_QUESTIONS',
    'DRAFT_PROGRESS_REPORT',
    'SUMMARIZE_ASSIGNMENT_FEEDBACK',
  ])
  task!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contractId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  courseId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  topic?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  teacherContext?: string;
}

export class SendMessageDto {
  @ApiProperty()
  @IsString()
  conversationId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['TEXT', 'IMAGE', 'PDF', 'AUDIO'])
  messageType?: 'TEXT' | 'IMAGE' | 'PDF' | 'AUDIO';

  @ApiProperty()
  @IsString()
  @MaxLength(5000)
  content!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  attachments?: Array<Record<string, unknown>>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  replyToMessageId?: string;
}

export class CreateAnnouncementDto {
  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title!: string;

  @ApiProperty()
  @IsString()
  @MinLength(5)
  @MaxLength(4000)
  body!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  courseId?: string;
}

export class RequestPayoutDto {
  @ApiProperty()
  @IsNumber()
  @Min(1)
  amount!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['JPY', 'USD'])
  currency?: 'JPY' | 'USD';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class RequestRefundDto {
  @ApiProperty()
  @IsString()
  paymentId!: string;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  requestedAmount!: number;

  @ApiProperty()
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  reason!: string;
}

export class SubmitTeacherReviewDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contractId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  teacherId?: string;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(5)
  overallRating!: number;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(5)
  teachingQualityRating!: number;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(5)
  communicationRating!: number;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(5)
  organizationRating!: number;

  @ApiProperty()
  @IsString()
  @MinLength(10)
  @MaxLength(3000)
  comment!: string;
}

export class RespondTeacherReviewDto {
  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  response!: string;
}

export class ReportEntityDto {
  @ApiProperty()
  @IsIn(['USER', 'CONVERSATION', 'MESSAGE', 'REVIEW', 'CONTRACT_DISPUTE'])
  targetType!: string;

  @ApiProperty()
  @IsString()
  targetId!: string;

  @ApiProperty()
  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  reason!: string;
}

export class AdminVerificationDecisionDto {
  @ApiProperty()
  @IsIn(['APPROVED', 'REJECTED', 'RESUBMISSION_REQUIRED'])
  status!: 'APPROVED' | 'REJECTED' | 'RESUBMISSION_REQUIRED';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1500)
  rejectionReason?: string;
}

export class AdminCommissionConfigDto {
  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(80)
  defaultCommissionPercent!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  payoutHoldDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  minWithdrawalJpy?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  minWithdrawalUsd?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  extraSswCategories?: Array<Record<string, unknown>>;
}

export class AdminProcessPayoutDto {
  @ApiProperty()
  @IsIn(['PROCESSING', 'COMPLETED', 'REJECTED'])
  status!: 'PROCESSING' | 'COMPLETED' | 'REJECTED';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  adminNote?: string;
}

export class AdminResolveRefundDto {
  @ApiProperty()
  @IsIn(['APPROVED', 'REJECTED'])
  status!: 'APPROVED' | 'REJECTED';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  approvedAmount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  adminResolutionNote?: string;
}

export class SaveTeacherClassManagementDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  googleMeetConnected?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  googleAccountEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  personalMeetUrl?: string;
}

export class SaveTeacherClassDocumentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  id?: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  title!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(1000)
  driveUrl!: string;

  @ApiProperty({ example: 'PRESENTATION' })
  @IsIn(['PRESENTATION', 'NOTE'])
  kind!: 'PRESENTATION' | 'NOTE';

  @ApiProperty({ example: 'PAID' })
  @IsIn(['PAID', 'FREE', 'BOTH'])
  audience!: 'PAID' | 'FREE' | 'BOTH';

  @ApiPropertyOptional({ example: '2026-12-28' })
  @IsOptional()
  @IsString()
  classDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  sectionTitle?: string;
}

export class BookTeacherClassDto {
  @ApiProperty()
  @IsString()
  contractId!: string;

  @ApiProperty({ example: '2026-12-28' })
  @IsString()
  classDate!: string;

  @ApiProperty({ example: '18:00' })
  @IsString()
  startTime!: string;

  @ApiProperty({ example: '19:00' })
  @IsString()
  endTime!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  sectionTitle?: string;
}

export class SaveTeacherTheoryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  id?: string;

  @ApiProperty({ example: 'は particle explanation' })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  summary?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  documentHtml?: string;

  @ApiPropertyOptional({ example: 'LK' })
  @IsOptional()
  @IsString()
  @MaxLength(8)
  countryCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  categoryTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  subCategoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  subCategoryTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  questionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  paperTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  paperType?: string;

  @ApiPropertyOptional({ example: 'PUBLISHED' })
  @IsOptional()
  @IsIn(['PUBLISHED', 'DRAFT'])
  status?: 'PUBLISHED' | 'DRAFT';
}

export class AdminModerateItemDto {
  @ApiProperty()
  @IsString()
  status!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
