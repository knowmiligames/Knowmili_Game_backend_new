import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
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
  ValidateNested,
} from 'class-validator';

export class LevelProgressItemDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  levelNumber!: number;

  @ApiProperty({ example: 5 })
  @IsInt()
  @Min(0)
  questionCount!: number;

  @ApiProperty({ example: 5 })
  @IsInt()
  @Min(0)
  questionsDone!: number;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(0)
  repracticeCount!: number;
}

export class UpsertUserCourseDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  userId!: string;

  @ApiProperty({ example: 'sub-1796355936699' })
  @IsString()
  subCategoryId!: string;

  @ApiPropertyOptional({ example: 'Japanese Language N5' })
  @IsOptional()
  @IsString()
  subCategoryTitle?: string;

  @ApiPropertyOptional({ example: '/japanese-language' })
  @IsOptional()
  @IsString()
  categoryPageRoute?: string;

  @ApiPropertyOptional({ example: '/exam/sub-1796355936699' })
  @IsOptional()
  @IsString()
  examPath?: string;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsInt()
  @Min(1)
  totalLevels?: number;

  @ApiPropertyOptional({ example: [1] })
  @IsOptional()
  @IsArray()
  completedLevelNumbers?: number[];

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  lastLevelNumber?: number;

  @ApiPropertyOptional({ example: 15 })
  @IsOptional()
  @IsInt()
  @Min(0)
  xpEarned?: number;

  @ApiPropertyOptional({
    example: [{ levelNumber: 1, questionCount: 5, questionsDone: 5, repracticeCount: 1 }],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LevelProgressItemDto)
  levelProgress?: LevelProgressItemDto[];
}

export class ShopProductItemDto {
  @ApiProperty({ example: 'shop-diamonds-50' })
  @IsString()
  id!: string;

  @ApiProperty({ example: '50 Diamonds' })
  @IsString()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 'DIAMONDS' })
  @IsIn(['DIAMONDS', 'HEARTS', 'GEMS', 'XP', 'LESSON_FREE_TIME'])
  productType!: 'DIAMONDS' | 'HEARTS' | 'GEMS' | 'XP' | 'LESSON_FREE_TIME';

  @ApiProperty({ example: 50 })
  @IsInt()
  @Min(1)
  amount!: number;

  @ApiProperty({ example: 1.99 })
  @IsNumber()
  @Min(0)
  priceUsd!: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class SaveShopProductsDto {
  @ApiProperty({ type: [ShopProductItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ShopProductItemDto)
  products!: ShopProductItemDto[];
}

export class PurchaseShopProductDto {
  @ApiProperty()
  @IsString()
  userId!: string;

  @ApiProperty()
  @IsString()
  productId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lessonId?: string;

  @ApiProperty()
  @IsString()
  cardholderName!: string;

  @ApiProperty()
  @IsString()
  cardNumber!: string;

  @ApiProperty()
  @IsString()
  expiry!: string;

  @ApiProperty()
  @IsString()
  cvc!: string;
}

export class SaveCourseBookmarkDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  userId!: string;

  @ApiProperty({ example: 'sub-1796355936699' })
  @IsString()
  courseId!: string;

  @ApiProperty({ example: 'subcategory' })
  @IsIn(['category', 'subcategory', 'course', 'alphabet', 'theory'])
  kind!: 'category' | 'subcategory' | 'course' | 'alphabet' | 'theory';

  @ApiProperty({ example: 'Japanese Language N5' })
  @IsString()
  title!: string;

  @ApiPropertyOptional({ example: 'JLPT N5 practice' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: '/6b1122f7727cebbf81b6d80a/exam/sub-1796355936699' })
  @IsString()
  path!: string;
}

export class RemoveCourseBookmarkDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  userId!: string;

  @ApiProperty({ example: 'sub-1796355936699' })
  @IsString()
  courseId!: string;

  @ApiProperty({ example: 'subcategory' })
  @IsIn(['category', 'subcategory', 'course', 'alphabet', 'theory'])
  kind!: 'category' | 'subcategory' | 'course' | 'alphabet' | 'theory';
}

export class ClaimDailyGemGiftDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  userId!: string;

  @ApiProperty({ example: 'sub-1796355936699' })
  @IsString()
  subCategoryId!: string;
}

export class SiteActivityQuestionDto {
  @ApiProperty({ example: 'q-1' })
  @IsString()
  questionId!: string;

  @ApiPropertyOptional({ example: 'Which character is あ?' })
  @IsOptional()
  @IsString()
  @MaxLength(400)
  prompt?: string;

  @ApiPropertyOptional({ example: 'sub-1' })
  @IsOptional()
  @IsString()
  subCategoryId?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  levelNumber?: number;

  @ApiProperty({ example: 12000 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  timeMs!: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  correct?: boolean;

  @ApiPropertyOptional({ example: 'course-exam' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  source?: string;
}

export class SiteActivityEventDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  userId!: string;

  @ApiProperty({ example: 'heartbeat' })
  @IsString()
  @IsIn(['enter', 'heartbeat', 'leave', 'page', 'question', 'login'])
  action!: 'enter' | 'heartbeat' | 'leave' | 'page' | 'question' | 'login';

  @ApiPropertyOptional({ example: '2026-12-27' })
  @IsOptional()
  @IsString()
  dayKey?: string;

  @ApiPropertyOptional({ example: '/courses' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  path?: string;

  @ApiPropertyOptional({ example: 'Courses' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  title?: string;

  @ApiPropertyOptional({ example: 'Courses' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  section?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  login?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SiteActivityQuestionDto)
  question?: SiteActivityQuestionDto;
}

export class CourseTimeEventDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  userId!: string;

  @ApiProperty({ example: 'sub-1' })
  @IsString()
  subCategoryId!: string;

  @ApiProperty({ example: 'enter' })
  @IsString()
  @IsIn(['enter', 'leave', 'heartbeat'])
  action!: 'enter' | 'leave' | 'heartbeat';

  @ApiPropertyOptional({ example: '2026-12-11' })
  @IsOptional()
  @IsString()
  dayKey?: string;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  finished?: boolean;
}

export class UpsertAlphabetProgressDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  userId!: string;

  @ApiProperty({ example: '6b1906b32a2efcda16907386' })
  @IsString()
  practiceId!: string;

  @ApiPropertyOptional({ example: ['char-1', 'char-2'] })
  @IsOptional()
  @IsArray()
  completedCharacterIds?: string[];

  @ApiPropertyOptional({ example: 15 })
  @IsOptional()
  @IsInt()
  @Min(0)
  xpEarned?: number;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  reset?: boolean;
}

export class UpsertReadingProgressDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  userId!: string;

  @ApiProperty({ example: '6b1906b32a2efcda16907399' })
  @IsString()
  readingPracticeId!: string;

  @ApiPropertyOptional({ example: 'sub-1796355936699' })
  @IsOptional()
  @IsString()
  subCategoryId?: string;

  @ApiPropertyOptional({ example: 'node-1796355999999' })
  @IsOptional()
  @IsString()
  nodeId?: string;

  @ApiPropertyOptional({ example: 94 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  accuracyScore?: number;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  @IsInt()
  @Min(0)
  xpEarned?: number;
}

export class DeductHeartDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  userId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  mistake?: Record<string, unknown>;
}

export class BuyHeartsWithGemsDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  userId!: string;

  @ApiProperty({ example: 'ONE_HEART' })
  @IsString()
  item!: 'ONE_HEART' | 'FULL_REFILL' | 'UNLIMITED_24H' | 'STREAK_FREEZE';
}

export class RewardGemsDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  userId!: string;

  @ApiProperty({ example: 'LESSON_COMPLETE' })
  @IsString()
  reason!:
    | 'LESSON_COMPLETE'
    | 'PERFECT_LESSON'
    | 'CHEST_CLAIM'
    | 'ALPHABET_COMPLETE'
    | 'READING_COMPLETE';

  @ApiPropertyOptional({ example: 'chest-sub-1-node-3' })
  @IsOptional()
  @IsString()
  claimKey?: string;

  @ApiPropertyOptional({ example: 15 })
  @IsOptional()
  @IsInt()
  @Min(0)
  xpEarned?: number;
}

export class CompleteHeartPracticeDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  userId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  resolvedMistakeIds?: string[];
}

export class ReviewMistakeSrsDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  userId!: string;

  @ApiProperty({ example: '6b1906b32a2efcda16907386' })
  @IsString()
  mistakeId!: string;

  @ApiProperty({ example: true })
  @IsBoolean()
  isCorrect!: boolean;
}

export class UpdateDailyGoalDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  userId!: string;

  @ApiProperty({ example: 'REGULAR' })
  @IsString()
  dailyGoalTier!: 'CASUAL' | 'REGULAR' | 'SERIOUS' | 'INTENSE';

  @ApiProperty({ example: 20 })
  @IsInt()
  @Min(5)
  dailyGoalXp!: number;
}

export class RecordDailyActivityDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  userId!: string;

  @ApiProperty({ example: 15 })
  @IsInt()
  @Min(1)
  xpEarned!: number;
}

export class UpdateLeaderboardOptInDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  userId!: string;

  @ApiProperty({ example: true })
  @IsBoolean()
  optIn!: boolean;
}

export class UpdateUserNotificationStateDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  userId!: string;

  @ApiProperty({ example: 'MARK_READ' })
  @IsString()
  action!: string;

  @ApiPropertyOptional({ example: 'camp-123' })
  @IsOptional()
  @IsString()
  notificationId?: string;

  @ApiPropertyOptional({ example: ['camp-123'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  notificationIds?: string[];
}

export class ConsumeQuestionDiamondsDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  userId!: string;

  @ApiPropertyOptional({ example: 'q-101' })
  @IsOptional()
  @IsString()
  questionKey?: string;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  isReplayPhase?: boolean;

  @ApiPropertyOptional({ example: 'sub-1' })
  @IsOptional()
  @IsString()
  subCategoryId?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  levelNumber?: number;
}

export class SwitchUserSubscriptionPlanDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  userId!: string;

  @ApiProperty({ example: 'PRO' })
  @IsString()
  planId!: string;
}

export class CheckoutCardPaymentDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  userId!: string;

  @ApiPropertyOptional({ example: 'knowmili' })
  @IsOptional()
  @IsString()
  kind?: string;

  @ApiPropertyOptional({ example: 'PRO' })
  @IsOptional()
  @IsString()
  planId?: string;

  @ApiProperty({ example: 'month' })
  @IsString()
  billing!: string;

  @ApiPropertyOptional({ example: 'sub-1' })
  @IsOptional()
  @IsString()
  subCategoryId?: string;

  @ApiPropertyOptional({ example: 'standard-12' })
  @IsOptional()
  @IsString()
  durationPlanId?: string;

  @ApiProperty({ example: 'Avery Lee' })
  @IsString()
  cardholderName!: string;

  @ApiProperty({ example: '4242424242424242' })
  @IsString()
  cardNumber!: string;

  @ApiProperty({ example: '12/30' })
  @IsString()
  expiry!: string;

  @ApiProperty({ example: '123' })
  @IsString()
  cvc!: string;
}

export class MarketingAdItemDto {
  @ApiProperty()
  @IsString()
  id!: string;

  @ApiProperty()
  @IsString()
  name!: string;

  @ApiProperty({ enum: ['image', 'video'] })
  @IsIn(['image', 'video'])
  mediaType!: 'image' | 'video';

  @ApiProperty()
  @IsString()
  mediaUrl!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  clickUrl?: string;

  @ApiProperty({ enum: ['exam', 'home', 'courses', 'dashboard', 'learning-guide'] })
  @IsIn(['exam', 'home', 'courses', 'dashboard', 'learning-guide'])
  placement!: 'exam' | 'home' | 'courses' | 'dashboard' | 'learning-guide';

  @ApiProperty({ enum: ['free', 'all'] })
  @IsIn(['free', 'all'])
  audience!: 'free' | 'all';

  @ApiProperty()
  @IsBoolean()
  active!: boolean;

  @ApiProperty()
  @IsInt()
  @Min(3)
  @Max(90)
  durationSeconds!: number;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(30)
  everyNQuestions!: number;

  @ApiProperty()
  @IsInt()
  @Min(0)
  sortOrder!: number;
}

export class SaveMarketingAdsDto {
  @ApiProperty({ type: [MarketingAdItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MarketingAdItemDto)
  ads!: MarketingAdItemDto[];
}

export class SaveLearningPathSkipDto {
  @ApiProperty()
  @IsString()
  userId!: string;

  @ApiProperty()
  @IsString()
  subCategoryId!: string;

  @ApiProperty()
  @IsString()
  nodeId!: string;

  @ApiProperty()
  @IsString()
  paperId!: string;

  @ApiProperty({ example: 80 })
  @IsNumber()
  @Min(0)
  @Max(100)
  scorePercent!: number;
}

export class TheoryReaderHighlightDto {
  @ApiProperty()
  @IsString()
  @MaxLength(80)
  id!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(2000)
  quote!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  prefix?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  suffix?: string;

  @ApiProperty({ example: 'yellow' })
  @IsString()
  @IsIn(['yellow', 'green', 'pink', 'blue'])
  color!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  createdAt?: string;
}

export class TheoryReaderNoteDto {
  @ApiProperty()
  @IsString()
  @MaxLength(80)
  id!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(4000)
  text!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  quote?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  createdAt?: string;
}

export class TheoryReaderRememberDto {
  @ApiProperty()
  @IsString()
  @MaxLength(80)
  id!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(2000)
  text!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  createdAt?: string;
}

export class SaveTheoryReaderDto {
  @ApiProperty()
  @IsString()
  userId!: string;

  @ApiProperty()
  @IsString()
  theoryId!: string;

  @ApiPropertyOptional({ type: [TheoryReaderHighlightDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TheoryReaderHighlightDto)
  highlights?: TheoryReaderHighlightDto[];

  @ApiPropertyOptional({ type: [TheoryReaderNoteDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TheoryReaderNoteDto)
  notes?: TheoryReaderNoteDto[];

  @ApiPropertyOptional({ type: [TheoryReaderRememberDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TheoryReaderRememberDto)
  rememberItems?: TheoryReaderRememberDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  bookmarked?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  markedRead?: boolean;

  @ApiPropertyOptional({ example: 16 })
  @IsOptional()
  @IsInt()
  @Min(13)
  @Max(24)
  fontSize?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  scrollTop?: number;
}
