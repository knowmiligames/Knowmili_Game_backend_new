import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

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
}

export class SwitchUserSubscriptionPlanDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  userId!: string;

  @ApiProperty({ example: 'PRO' })
  @IsString()
  planId!: string;
}
