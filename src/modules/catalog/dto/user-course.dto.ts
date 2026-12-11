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
  @IsIn(['category', 'subcategory', 'course', 'alphabet'])
  kind!: 'category' | 'subcategory' | 'course' | 'alphabet';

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
  @IsIn(['category', 'subcategory', 'course', 'alphabet'])
  kind!: 'category' | 'subcategory' | 'course' | 'alphabet';
}

export class ClaimDailyGemGiftDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  userId!: string;

  @ApiProperty({ example: 'sub-1796355936699' })
  @IsString()
  subCategoryId!: string;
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
