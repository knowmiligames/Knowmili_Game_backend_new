import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateCourseDto {
  @ApiProperty({ example: 'JP' })
  @IsString()
  @MinLength(2)
  countryCode!: string;

  @ApiProperty({ example: 'JLPT_N5' })
  @IsString()
  @MinLength(2)
  code!: string;

  @ApiProperty({ example: 'jlpt-n5' })
  @IsString()
  @MinLength(2)
  slug!: string;

  @ApiProperty({ example: 'JLPT N5 Foundation' })
  @IsString()
  @MinLength(2)
  englishName!: string;

  @ApiPropertyOptional({ example: '日本語能力試験 N5' })
  @IsOptional()
  @IsString()
  japaneseName?: string;

  @ApiPropertyOptional({ example: 'Hiragana, Katakana, 100+ Kanji & core daily grammar' })
  @IsOptional()
  @IsString()
  shortDescription?: string;

  @ApiProperty({ example: 'JLPT' })
  @IsString()
  category!: string;

  @ApiProperty({ example: 'N5' })
  @IsString()
  level!: string;

  @ApiPropertyOptional({ example: 'ja' })
  @IsOptional()
  @IsString()
  targetLanguage?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(0)
  displayOrder?: number;

  @ApiPropertyOptional({ example: 'DRAFT' })
  @IsOptional()
  @IsString()
  status?: string;
}

export class UpdateCourseDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  countryCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  slug?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  englishName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  japaneseName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  shortDescription?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  level?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  targetLanguage?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  displayOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;
}

export class CreateCourseCategoryDto {
  @ApiProperty({ example: 'JLPT N3' })
  @IsString()
  @MinLength(1)
  title!: string;

  @ApiProperty({ example: 'Intermediate' })
  @IsString()
  @MinLength(1)
  badgeLabel!: string;

  @ApiProperty({ example: '650+ Kanji, everyday reading & natural listening' })
  @IsString()
  @MinLength(1)
  description!: string;

  @ApiProperty({ example: 'Start JLPT N3' })
  @IsString()
  @MinLength(1)
  ctaText!: string;

  @ApiPropertyOptional({ example: '/jlpt-n3' })
  @IsOptional()
  @IsString()
  ctaLink?: string;

  @ApiProperty({ example: '#63BF47' })
  @IsString()
  accentColor!: string;

  @ApiPropertyOptional({ example: 'JP' })
  @IsOptional()
  @IsString()
  countryCode?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(0)
  displayOrder?: number;

  @ApiPropertyOptional({ example: 'PUBLISHED' })
  @IsOptional()
  @IsString()
  status?: string;
}

export class UpdateCourseCategoryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  badgeLabel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ctaText?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ctaLink?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  accentColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  countryCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  displayOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;
}

export class SaveCategoryPageDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  categoryId?: string;

  @ApiProperty({ example: '/jlpt-n3' })
  @IsString()
  @MinLength(1)
  targetRoute!: string;

  @ApiProperty({ example: 'Welcome to JLPT N3' })
  @IsString()
  welcomeMessage!: string;

  @ApiProperty({ example: 'Master JLPT N3 Step by Step' })
  @IsString()
  heading!: string;

  @ApiPropertyOptional({ example: 'Select a sub-category below to start practicing.' })
  @IsOptional()
  @IsString()
  subheading?: string;

  @ApiProperty()
  @IsArray()
  subCategories!: Array<Record<string, unknown>>;

  @ApiPropertyOptional({ example: 'PUBLISHED' })
  @IsOptional()
  @IsString()
  status?: string;
}

export class CreateQuestionDto {
  @ApiProperty({ example: 'Q-N5-001' })
  @IsString()
  @MinLength(2)
  code!: string;

  @ApiProperty({ example: 'MULTIPLE_CHOICE' })
  @IsString()
  questionType!: string;

  @ApiProperty({ example: 'JLPT_N5' })
  @IsString()
  courseCode!: string;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  difficulty!: number;

  @ApiProperty({ example: 'Select the topic particle.' })
  @IsString()
  instruction!: string;

  @ApiProperty()
  @IsObject()
  promptJson!: Record<string, unknown>;

  @ApiProperty()
  @IsObject()
  answerKeyJson!: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  explanationJson?: Record<string, unknown>;

  @ApiPropertyOptional({ example: 'DRAFT' })
  @IsOptional()
  @IsString()
  status?: string;
}

export class CreateTheoryDto {
  @ApiProperty({ example: 'TH-WA-001' })
  @IsString()
  @MinLength(2)
  code!: string;

  @ApiProperty({ example: 'Topic Particle は (wa)' })
  @IsString()
  @MinLength(2)
  title!: string;

  @ApiProperty({ example: 'GRAMMAR' })
  @IsString()
  category!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  blocks?: Array<Record<string, unknown>>;

  @ApiPropertyOptional({ example: 'DRAFT' })
  @IsOptional()
  @IsString()
  status?: string;
}

export class SaveGameSequenceDto {
  @ApiProperty({ example: 'GAME-N5-L1' })
  @IsString()
  @MinLength(2)
  code!: string;

  @ApiProperty({ example: 'JLPT N5 Lesson 1 — Greetings' })
  @IsString()
  @MinLength(2)
  title!: string;

  @ApiProperty({ example: 'JLPT_N5' })
  @IsString()
  courseCode!: string;

  @ApiProperty()
  @IsArray()
  steps!: Array<Record<string, unknown>>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  wrongAnswerBehavior?: Record<string, unknown>;

  @ApiPropertyOptional({ example: 'DRAFT' })
  @IsOptional()
  @IsString()
  status?: string;
}

export class SaveExamLevelDto {
  @ApiProperty({ example: 'sub-1796340000000' })
  @IsString()
  @MinLength(1)
  subCategoryId!: string;

  @ApiPropertyOptional({ example: 'Grammar & Particles' })
  @IsOptional()
  @IsString()
  subCategoryTitle?: string;

  @ApiPropertyOptional({ example: '/jlpt-n3' })
  @IsOptional()
  @IsString()
  categoryPageRoute?: string;

  @ApiPropertyOptional({ example: '/exam/sub-1796340000000' })
  @IsOptional()
  @IsString()
  examPath?: string;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  levelNumber!: number;

  @ApiProperty({ example: 'Level 1 — Core Particles' })
  @IsString()
  @MinLength(1)
  levelTitle!: string;

  @ApiPropertyOptional({ example: 15 })
  @IsOptional()
  @IsInt()
  @Min(1)
  xpReward?: number;

  @ApiProperty()
  @IsArray()
  questions!: Array<Record<string, unknown>>;

  @ApiPropertyOptional({ example: 'PUBLISHED' })
  @IsOptional()
  @IsString()
  status?: string;
}

export class SaveQuestionTheoryDto {
  @ApiProperty({ example: '6b121cbc324ecabcb5cdd3d1' })
  @IsString()
  @MinLength(1)
  examLevelId!: string;

  @ApiProperty({ example: 'q-1796349115891' })
  @IsString()
  @MinLength(1)
  questionId!: string;

  @ApiProperty()
  @IsObject()
  theory!: Record<string, unknown>;
}

export class SaveLearningPathDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  id?: string;

  @ApiProperty({ example: 'JLPT N5 Complete Gamified Path' })
  @IsString()
  @MinLength(1)
  title!: string;

  @ApiPropertyOptional({ example: 'Step-by-step path for JLPT N5 learners.' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  categoryTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  subCategoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  subCategoryTitle?: string;

  @ApiPropertyOptional({ example: '#7956CF' })
  @IsOptional()
  @IsString()
  themeColor?: string;

  @ApiPropertyOptional({ example: '#58CC02' })
  @IsOptional()
  @IsString()
  accentColor?: string;

  @ApiProperty()
  @IsArray()
  nodes!: Array<Record<string, unknown>>;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  isTemplate?: boolean;

  @ApiPropertyOptional({ example: 'PUBLISHED' })
  @IsOptional()
  @IsString()
  status?: string;
}

export class CreateAdminUserDto {
  @ApiProperty({ example: 'teacher@knowmili.com' })
  @IsString()
  @MinLength(3)
  email!: string;

  @ApiProperty({ example: 'Kenji Sensei' })
  @IsString()
  @MinLength(2)
  displayName!: string;

  @ApiProperty({ example: 'StrongPass123!' })
  @IsString()
  @MinLength(8)
  password!: string;

  @ApiProperty({ example: 'TEACHER' })
  @IsString()
  role!: string;

  @ApiPropertyOptional({ example: 'JLPT_N5' })
  @IsOptional()
  @IsString()
  targetTrack?: string;

  @ApiPropertyOptional({ example: 'en' })
  @IsOptional()
  @IsString()
  locale?: string;
}

export class UpdateAdminUserDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  role?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  targetTrack?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  locale?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateStaffInvitationDto {
  @ApiProperty({ example: 'new.teacher@knowmili.com' })
  @IsString()
  @MinLength(3)
  email!: string;

  @ApiProperty({ example: 'TEACHER' })
  @IsString()
  role!: string;

  @ApiPropertyOptional({ example: 'JLPT N5 & N4 content reviewer' })
  @IsOptional()
  @IsString()
  note?: string;
}

export class SaveRolePolicyDto {
  @ApiProperty({ example: 'TEACHER' })
  @IsString()
  @MinLength(2)
  role!: string;

  @ApiProperty({ example: 'Teacher' })
  @IsString()
  @MinLength(2)
  label!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsArray()
  permissions!: string[];
}

export class CreateCountryDto {
  @ApiProperty({ example: 'JP' })
  @IsString()
  @MinLength(2)
  @MaxLength(10)
  code!: string;

  @ApiProperty({ example: 'Japan' })
  @IsString()
  @MinLength(1)
  name!: string;

  @ApiPropertyOptional({ example: '日本' })
  @IsOptional()
  @IsString()
  nativeName?: string;

  @ApiPropertyOptional({ example: 'JLPT, JFT-Basic & SSW Skill Tests' })
  @IsOptional()
  @IsString()
  tagline?: string;

  @ApiPropertyOptional({ example: '🇯🇵' })
  @IsOptional()
  @IsString()
  flagEmoji?: string;

  @ApiPropertyOptional({ example: '#7956CF' })
  @IsOptional()
  @IsString()
  accentColor?: string;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  isLocked?: boolean;

  @ApiPropertyOptional({ example: 'PUBLISHED' })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsNumber()
  displayOrder?: number;
}

export class UpdateCountryDto {
  @ApiPropertyOptional({ example: 'JP' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(10)
  code?: string;

  @ApiPropertyOptional({ example: 'Japan' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @ApiPropertyOptional({ example: '日本' })
  @IsOptional()
  @IsString()
  nativeName?: string;

  @ApiPropertyOptional({ example: 'JLPT, JFT-Basic & SSW Skill Tests' })
  @IsOptional()
  @IsString()
  tagline?: string;

  @ApiPropertyOptional({ example: '🇯🇵' })
  @IsOptional()
  @IsString()
  flagEmoji?: string;

  @ApiPropertyOptional({ example: '#7956CF' })
  @IsOptional()
  @IsString()
  accentColor?: string;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  isLocked?: boolean;

  @ApiPropertyOptional({ example: 'PUBLISHED' })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsNumber()
  displayOrder?: number;
}
