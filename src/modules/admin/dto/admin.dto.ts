import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
  MinLength,
  ValidateNested,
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
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  id?: string;

  @ApiPropertyOptional({ example: 'TH-WA-001' })
  @IsOptional()
  @IsString()
  code?: string;

  @ApiProperty({ example: 'Topic Particle は (wa)' })
  @IsString()
  @MinLength(1)
  title!: string;

  @ApiPropertyOptional({ example: 'Core topic marker usage, affirmative & negative patterns.' })
  @IsOptional()
  @IsString()
  summary?: string;

  @ApiPropertyOptional({ example: 'GRAMMAR' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({ example: 'JP' })
  @IsOptional()
  @IsString()
  countryCode?: string;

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

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  levelNumber?: number;

  @ApiPropertyOptional({ example: 'Level 1' })
  @IsOptional()
  @IsString()
  levelTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  documentHtml?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  blocks?: Array<Record<string, unknown>>;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsNumber()
  displayOrder?: number;

  @ApiPropertyOptional({ example: 'PUBLISHED' })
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

export class SavePublicExamPaperDto {
  @ApiProperty({ example: 'LEVEL', enum: ['LEVEL', 'MOCK', 'FULL'] })
  @IsIn(['LEVEL', 'MOCK', 'FULL'])
  examKind!: 'LEVEL' | 'MOCK' | 'FULL';

  @ApiProperty({
    example: 'VOCABULARY',
    enum: ['VOCABULARY', 'GRAMMAR', 'READING', 'LISTENING', 'SPOKEN', 'MCQ', 'WRITING'],
  })
  @IsIn(['VOCABULARY', 'GRAMMAR', 'READING', 'LISTENING', 'SPOKEN', 'MCQ', 'WRITING'])
  paperType!: 'VOCABULARY' | 'GRAMMAR' | 'READING' | 'LISTENING' | 'SPOKEN' | 'MCQ' | 'WRITING';

  @ApiProperty({ example: 'JP' })
  @IsString()
  @MinLength(2)
  @MaxLength(8)
  countryCode!: string;

  @ApiProperty({ example: '6b2af10367b739be53e57de8' })
  @IsString()
  @MinLength(1)
  categoryId!: string;

  @ApiPropertyOptional({ example: 'SSW (Specified Skilled Worker / 特定技能)' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  categoryTitle?: string;

  @ApiProperty({ example: 'sub-1797976543148' })
  @IsString()
  @MinLength(1)
  subCategoryId!: string;

  @ApiPropertyOptional({ example: 'Logistics Warehouse' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  subCategoryTitle?: string;

  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  paperNumber!: number;

  @ApiPropertyOptional({ example: 'Paper 1' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  title?: string;

  @ApiPropertyOptional({ example: 'Answer every question. Choose one answer for each MCQ.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  instructions?: string;

  @ApiPropertyOptional({ example: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(300)
  durationMinutes?: number;

  @ApiPropertyOptional({ example: 60 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  passingScore?: number;

  @ApiPropertyOptional({ example: 15 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  xpReward?: number;

  @ApiPropertyOptional({ example: 'PUBLISHED', enum: ['DRAFT', 'PUBLISHED'] })
  @IsOptional()
  @IsIn(['DRAFT', 'PUBLISHED'])
  status?: 'DRAFT' | 'PUBLISHED';

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  shuffleQuestions?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  showAnswersAfterSubmit?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  questions?: Array<Record<string, unknown>>;
}

export class SaveCourseContentDto {
  @ApiProperty({ example: 'JP' })
  @IsString()
  @MinLength(2)
  @MaxLength(8)
  countryCode!: string;

  @ApiProperty({ example: '6b2af10367b739be53e57de8' })
  @IsString()
  @MinLength(1)
  categoryId!: string;

  @ApiPropertyOptional({ example: 'SSW (Specified Skilled Worker / 特定技能)' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  categoryTitle?: string;

  @ApiProperty({ example: 'sub-1797976543148' })
  @IsString()
  @MinLength(1)
  subCategoryId!: string;

  @ApiPropertyOptional({ example: 'Logistics Warehouse' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  subCategoryTitle?: string;

  @ApiPropertyOptional({ example: 'Logistics Warehouse Course Content' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional({ example: 'This course teaches warehouse safety, picking, and packing.' })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  introduction?: string;

  @ApiPropertyOptional({ example: 'PUBLISHED', enum: ['DRAFT', 'PUBLISHED'] })
  @IsOptional()
  @IsIn(['DRAFT', 'PUBLISHED'])
  status?: 'DRAFT' | 'PUBLISHED';

  @ApiProperty()
  @IsArray()
  sections!: Array<Record<string, unknown>>;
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

export class SaveLearningPathOrganizerDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  id?: string;

  @ApiProperty({ example: '6b11e7be5dfebd1331af69cc' })
  @IsString()
  @MinLength(1)
  categoryId!: string;

  @ApiPropertyOptional({ example: 'Japanese Language Learn & Practice' })
  @IsOptional()
  @IsString()
  categoryTitle?: string;

  @ApiPropertyOptional({ example: 'Japanese Language Complete Connected Path' })
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional({
    example: 'Complete step-by-step progression connecting all sub-category paths.',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: '#000000' })
  @IsOptional()
  @IsString()
  themeColor?: string;

  @ApiProperty({ example: ['sub-1', 'sub-2'] })
  @IsArray()
  @IsString({ each: true })
  connectedSubCategoryIds!: string[];

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  enforceSequentialLock?: boolean;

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

export class SaveAlphabetPracticeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  id?: string;

  @ApiProperty({ example: 'JP' })
  @IsString()
  @MinLength(2)
  countryCode!: string;

  @ApiPropertyOptional({ example: '6b11e7be5dfebd1331af69cc' })
  @IsOptional()
  @IsString()
  categoryId?: string;

  @ApiPropertyOptional({ example: 'Japanese Language Learn & Practice' })
  @IsOptional()
  @IsString()
  categoryTitle?: string;

  @ApiPropertyOptional({ example: '/japanese-language' })
  @IsOptional()
  @IsString()
  categoryRoute?: string;

  @ApiPropertyOptional({ example: 'sub-1796355936699' })
  @IsOptional()
  @IsString()
  courseId?: string;

  @ApiPropertyOptional({ example: 'Japanese Language N5' })
  @IsOptional()
  @IsString()
  courseTitle?: string;

  @ApiProperty({ example: 'Hiragana' })
  @IsString()
  @MinLength(1)
  scriptName!: string;

  @ApiProperty({ example: 'Hiragana Vowels (あ・い・う・え・お)' })
  @IsString()
  @MinLength(1)
  title!: string;

  @ApiPropertyOptional({ example: 'Master the 5 core Japanese vowel sounds and stroke shapes.' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: 'Hiragana Master Practice' })
  @IsOptional()
  @IsString()
  cardTitle?: string;

  @ApiPropertyOptional({ example: 'Foundation • Alphabet' })
  @IsOptional()
  @IsString()
  cardBadge?: string;

  @ApiPropertyOptional({
    example: 'Learn & practice Hiragana characters with native audio and example words.',
  })
  @IsOptional()
  @IsString()
  cardDescription?: string;

  @ApiPropertyOptional({ example: 'Start Hiragana Practice' })
  @IsOptional()
  @IsString()
  cardCtaText?: string;

  @ApiPropertyOptional({ example: '/foundation/alphabet' })
  @IsOptional()
  @IsString()
  cardCtaLink?: string;

  @ApiPropertyOptional({ example: 'あ' })
  @IsOptional()
  @IsString()
  scriptBadge?: string;

  @ApiPropertyOptional({ example: 'ja-JP' })
  @IsOptional()
  @IsString()
  ttsLocale?: string;

  @ApiPropertyOptional({ example: '#58CC02' })
  @IsOptional()
  @IsString()
  accentColor?: string;

  @ApiPropertyOptional({ example: 15 })
  @IsOptional()
  @IsNumber()
  xpReward?: number;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsNumber()
  displayOrder?: number;

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @IsNumber()
  tilesPerRow?: number;

  @ApiPropertyOptional({ example: 'PUBLISHED' })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  subTopics?: Array<Record<string, unknown>>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  lessonArrangements?: Record<string, unknown>;

  @ApiProperty()
  @IsArray()
  characters!: Array<Record<string, unknown>>;
}

export class SaveAlphabetLessonArrangementDto {
  @ApiProperty({ example: '6b1906b32a2efcda16907386' })
  @IsString()
  @MinLength(1)
  practiceId!: string;

  @ApiProperty()
  @IsObject()
  lessonArrangements!: Record<string, unknown>;
}

export class ReorderAlphabetPracticesDto {
  @ApiProperty({ example: ['6b1906b32a2efcda16907386', '6b1906b32a2efcda16907387'] })
  @IsArray()
  @IsString({ each: true })
  orderedIds!: string[];
}

export class SaveReadingPracticeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  id?: string;

  @ApiProperty({ example: 'JP' })
  @IsString()
  @MinLength(2)
  countryCode!: string;

  @ApiPropertyOptional({ example: 'Foundation Level 1' })
  @IsOptional()
  @IsString()
  levelLabel?: string;

  @ApiProperty({ example: 'Self-Introduction (じこしょうかい)' })
  @IsString()
  @MinLength(1)
  title!: string;

  @ApiProperty({ example: 'はじめまして。わたしは さくらです。にほんごを べんきょうしています。' })
  @IsString()
  @MinLength(1)
  passageText!: string;

  @ApiPropertyOptional({
    example: 'Hajimemashite. Watashi wa Sakura desu. Nihongo o benkyou shiteimasu.',
  })
  @IsOptional()
  @IsString()
  phoneticGuide?: string;

  @ApiPropertyOptional({
    example: 'Nice to meet you. I am Sakura. I am studying Japanese.',
  })
  @IsOptional()
  @IsString()
  translationText?: string;

  @ApiPropertyOptional({ example: 'ja-JP' })
  @IsOptional()
  @IsString()
  ttsLocale?: string;

  @ApiPropertyOptional({ example: '#0B5FFF' })
  @IsOptional()
  @IsString()
  accentColor?: string;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  @IsNumber()
  xpReward?: number;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsNumber()
  displayOrder?: number;

  @ApiPropertyOptional({ example: 'PUBLISHED' })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ example: 80 })
  @IsOptional()
  @IsNumber()
  passThreshold?: number;

  @ApiPropertyOptional({ example: ['初めまして。私はさくらです。'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  acceptedVariants?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  vocabulary?: Array<Record<string, unknown>>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  questions?: Array<Record<string, unknown>>;
}

export class SaveVocabularyBankDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  id?: string;

  @ApiProperty({ example: '6b11e7be5dfebd1331af69cc' })
  @IsString()
  @MinLength(1)
  categoryId!: string;

  @ApiPropertyOptional({ example: 'Japanese Language Learn & Practice' })
  @IsOptional()
  @IsString()
  categoryTitle?: string;

  @ApiPropertyOptional({ example: 'sub-1796355936699' })
  @IsOptional()
  @IsString()
  subCategoryId?: string;

  @ApiPropertyOptional({ example: 'Japanese Language N5' })
  @IsOptional()
  @IsString()
  subCategoryTitle?: string;

  @ApiProperty({ example: 'JLPT N5 Complete Vocabulary Bank' })
  @IsString()
  @MinLength(1)
  title!: string;

  @ApiPropertyOptional({
    example: 'Structured Nouns, Verbs, Adjectives & Workplace terms grouped by topic and sub-topic.',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: 'ja-JP' })
  @IsOptional()
  @IsString()
  ttsLocale?: string;

  @ApiPropertyOptional({ example: '#0B5FFF' })
  @IsOptional()
  @IsString()
  accentColor?: string;

  @ApiProperty()
  @IsArray()
  topics!: Array<Record<string, unknown>>;

  @ApiPropertyOptional({ example: 'PUBLISHED' })
  @IsOptional()
  @IsString()
  status?: string;
}

export class SaveKanjiBankDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  id?: string;

  @ApiProperty({ example: '6b11e7be5dfebd1331af69cc' })
  @IsString()
  @MinLength(1)
  categoryId!: string;

  @ApiPropertyOptional({ example: 'Japanese Language Learn & Practice' })
  @IsOptional()
  @IsString()
  categoryTitle?: string;

  @ApiPropertyOptional({ example: 'sub-1796355936699' })
  @IsOptional()
  @IsString()
  subCategoryId?: string;

  @ApiPropertyOptional({ example: 'Japanese Language N5' })
  @IsOptional()
  @IsString()
  subCategoryTitle?: string;

  @ApiProperty({ example: 'JLPT N5 Complete Kanji Bank' })
  @IsString()
  @MinLength(1)
  title!: string;

  @ApiPropertyOptional({
    example:
      'Essential Kanji grouped by thematic chapters with Onyomi, Kunyomi, radicals, stroke counts, mnemonics, and compound words.',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: 'ja-JP' })
  @IsOptional()
  @IsString()
  ttsLocale?: string;

  @ApiPropertyOptional({ example: '#7C3AED' })
  @IsOptional()
  @IsString()
  accentColor?: string;

  @ApiProperty()
  @IsArray()
  chapters!: Array<Record<string, unknown>>;

  @ApiPropertyOptional({ example: 'PUBLISHED' })
  @IsOptional()
  @IsString()
  status?: string;
}

export class SaveEconomyConfigDto {
  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @IsInt()
  @Min(1)
  maxHearts?: number;

  @ApiPropertyOptional({ example: 30 })
  @IsOptional()
  @IsInt()
  @Min(1)
  refillMinutesPerHeart?: number;

  @ApiPropertyOptional({ example: 250 })
  @IsOptional()
  @IsInt()
  @Min(0)
  welcomeGems?: number;

  @ApiPropertyOptional({ example: 100 })
  @IsOptional()
  @IsInt()
  @Min(1)
  gemCostOneHeart?: number;

  @ApiPropertyOptional({ example: 350 })
  @IsOptional()
  @IsInt()
  @Min(1)
  gemCostFullRefill?: number;

  @ApiPropertyOptional({ example: 600 })
  @IsOptional()
  @IsInt()
  @Min(1)
  gemCostUnlimited24h?: number;

  @ApiPropertyOptional({ example: 15 })
  @IsOptional()
  @IsInt()
  @Min(0)
  gemRewardLessonComplete?: number;

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsInt()
  @Min(0)
  gemRewardPerfectBonus?: number;

  @ApiPropertyOptional({ example: 50 })
  @IsOptional()
  @IsInt()
  @Min(0)
  gemRewardChest?: number;

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @IsInt()
  @Min(1)
  practiceQuestionsPerHeart?: number;

  @ApiPropertyOptional({ example: 200 })
  @IsOptional()
  @IsInt()
  @Min(1)
  gemCostStreakFreeze?: number;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsInt()
  @Min(1)
  maxStreakFreezes?: number;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  @IsInt()
  @Min(0)
  gemRewardDailyGoalMet?: number;

  @ApiPropertyOptional({ example: 50 })
  @IsOptional()
  @IsInt()
  @Min(0)
  gemRewardStreakMilestone7?: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  dailyGemGiftEnabled?: boolean;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  @IsInt()
  @Min(0)
  dailyGemGiftAmount?: number;

  @ApiPropertyOptional({ example: 4 })
  @IsOptional()
  @IsInt()
  @Min(0)
  heartsOnLevelComplete?: number;

  @ApiPropertyOptional({
    description: '10-day monthly practice reward schedule (Day 1 to Day 10)',
  })
  @IsOptional()
  @IsArray()
  dailyPracticeRewards?: Array<{
    day: number;
    rewardType: 'GEMS' | 'DIAMONDS' | 'XP' | 'HEARTS';
    amount: number;
  }>;
}

export class SaveWrongAnswerConfigDto {
  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  enableEndLessonMistakeReplay?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  deductHeartDuringReplay?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  autoSaveToMistakesInbox?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  scheduleSpacedRepetition?: boolean;

  @ApiPropertyOptional({ example: 4 })
  @IsOptional()
  @IsInt()
  @Min(1)
  srsBox1Hours?: number;

  @ApiPropertyOptional({ example: 24 })
  @IsOptional()
  @IsInt()
  @Min(1)
  srsBox2Hours?: number;

  @ApiPropertyOptional({ example: 72 })
  @IsOptional()
  @IsInt()
  @Min(1)
  srsBox3Hours?: number;

  @ApiPropertyOptional({ example: 3 })
  @IsOptional()
  @IsInt()
  @Min(1)
  masteryStreakTarget?: number;
}

export class SaveLeaderboardConfigDto {
  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsInt()
  @Min(1)
  promotionZoneCount?: number;

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @IsInt()
  @Min(0)
  demotionZoneCount?: number;

  @ApiPropertyOptional({ example: 150 })
  @IsOptional()
  @IsInt()
  @Min(0)
  gemPrizeRank1?: number;

  @ApiPropertyOptional({ example: 100 })
  @IsOptional()
  @IsInt()
  @Min(0)
  gemPrizeRank2?: number;

  @ApiPropertyOptional({ example: 60 })
  @IsOptional()
  @IsInt()
  @Min(0)
  gemPrizeRank3?: number;

  @ApiPropertyOptional({ example: 25 })
  @IsOptional()
  @IsInt()
  @Min(0)
  gemPrizePromotion?: number;
}

export class UpdateUserLeagueTierDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  @MinLength(1)
  userId!: string;

  @ApiProperty({ example: 'GOLD' })
  @IsString()
  leagueTier!: 'BRONZE' | 'SILVER' | 'GOLD' | 'SAPPHIRE' | 'DIAMOND';
}

export class SaveNotificationSystemConfigDto {
  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  masterNotificationsEnabled?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  enableNavbarBellDropdown?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  enableDashboardFeedCard?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  enableTopStickyBanner?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  enableBrowserPushAlerts?: boolean;

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsInt()
  @Min(1)
  maxDropdownItems?: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  respectStudentDailyReminderOptOut?: boolean;

  @ApiPropertyOptional({ type: [Object] })
  @IsOptional()
  @IsArray()
  automatedRules?: Array<Record<string, unknown>>;
}

export class SaveNotificationCampaignDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  id?: string;

  @ApiProperty({ example: 'JLPT N5 Live Mock Weekend!' })
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  title!: string;

  @ApiProperty({
    example: 'Hi {name}, complete our new timed mock exam this weekend to earn bonus XP & Gems!',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(600)
  message!: string;

  @ApiPropertyOptional({ example: 'Exam Alert' })
  @IsOptional()
  @IsString()
  badge?: string;

  @ApiPropertyOptional({ example: 'lime' })
  @IsOptional()
  @IsString()
  tone?: string;

  @ApiPropertyOptional({ example: 'ANNOUNCEMENT' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({ example: 'HIGH' })
  @IsOptional()
  @IsString()
  priority?: string;

  @ApiPropertyOptional({
    example: { navbarDropdown: true, dashboardCard: true, topBanner: false },
  })
  @IsOptional()
  @IsObject()
  channels?: Record<string, unknown>;

  @ApiPropertyOptional({ example: 'ALL_STUDENTS' })
  @IsOptional()
  @IsString()
  audienceType?: string;

  @ApiPropertyOptional({ example: 'JLPT_N5' })
  @IsOptional()
  @IsString()
  audienceValue?: string;

  @ApiPropertyOptional({ example: [] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  audienceUserIds?: string[];

  @ApiPropertyOptional({ example: 'Start Practice' })
  @IsOptional()
  @IsString()
  actionLabel?: string;

  @ApiPropertyOptional({ example: 'MOCKS' })
  @IsOptional()
  @IsString()
  actionTarget?: string;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  pinned?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  dismissible?: boolean;

  @ApiPropertyOptional({ example: 'ACTIVE' })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ example: null })
  @IsOptional()
  @IsString()
  startsAt?: string | null;

  @ApiPropertyOptional({ example: null })
  @IsOptional()
  @IsString()
  expiresAt?: string | null;
}

export class UpdateNotificationCampaignStatusDto {
  @ApiPropertyOptional({ example: 'ACTIVE' })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  retrigger?: boolean;
}

export class SaveGlobalSubscriptionConfigDto {
  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  enforceDiamondQuestionCost?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  chargeDiamondsOnMistakeReplay?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  allowInstantStudentPlanSwitch?: boolean;

  @ApiPropertyOptional({ type: [Object] })
  @IsOptional()
  @IsArray()
  plans?: Array<Record<string, unknown>>;
}

export class ApplySubscriptionBenefitsDto {
  @ApiProperty({ example: 'PRO' })
  @IsString()
  @MinLength(1)
  planId!: string;
}

export class AdminManualUserSubscriptionDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  @MinLength(1)
  userId!: string;

  @ApiPropertyOptional({ example: 'PRO' })
  @IsOptional()
  @IsString()
  planId?: string;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  grantPlanBundle?: boolean;

  @ApiPropertyOptional({ example: 100 })
  @IsOptional()
  @IsInt()
  @Min(0)
  setDiamonds?: number;

  @ApiPropertyOptional({ example: 50 })
  @IsOptional()
  @IsInt()
  deltaDiamonds?: number;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  @IsInt()
  @Min(0)
  setFreeQuestions?: number;

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsInt()
  deltaFreeQuestions?: number;

  @ApiPropertyOptional({ example: 'Manual admin adjustment' })
  @IsOptional()
  @IsString()
  note?: string;
}

export class ResolveSubscriptionRequestDto {
  @ApiProperty({ example: 'APPROVED' })
  @IsString()
  decision!: 'APPROVED' | 'REJECTED';
}

export class CourseDurationPlanDto {
  @ApiProperty({ example: 'standard-12' })
  @IsString()
  id!: string;

  @ApiProperty({ example: '1 year' })
  @IsString()
  label!: string;

  @ApiProperty({ example: 'STANDARD' })
  @IsString()
  @IsIn(['STANDARD', 'SEMI_SPEED', 'SPEED', 'CUSTOM'])
  pace!: 'STANDARD' | 'SEMI_SPEED' | 'SPEED' | 'CUSTOM';

  @ApiProperty({ example: 12 })
  @IsInt()
  @Min(1)
  months!: number;

  @ApiProperty({ example: 59.9 })
  @IsNumber()
  @Min(0)
  priceUsd!: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class TimeFreezePlanDto {
  @ApiProperty({ example: 'freeze-30' })
  @IsString()
  id!: string;

  @ApiProperty({ example: '30 days Time Freeze' })
  @IsString()
  label!: string;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(0)
  months!: number;

  @ApiProperty({ example: 30 })
  @IsInt()
  @Min(0)
  days!: number;

  @ApiProperty({ example: 29.9 })
  @IsNumber()
  @Min(0)
  priceUsd!: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class GuiderScheduleItemDto {
  @ApiProperty({ example: 'guide-1' })
  @IsString()
  id!: string;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  day!: number;

  @ApiProperty({ example: 'LEVEL' })
  @IsString()
  @IsIn([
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
  ])
  kind!: string;

  @ApiProperty({ example: 'Level 1' })
  @IsString()
  title!: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  levelNumber?: number;

  @ApiPropertyOptional({ example: 'q-1' })
  @IsOptional()
  @IsString()
  questionId?: string;

  @ApiPropertyOptional({ example: ['q-1', 'q-2'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  questionIds?: string[];

  @ApiPropertyOptional({ example: 'theory-1' })
  @IsOptional()
  @IsString()
  refId?: string;

  @ApiPropertyOptional({ example: 'Read the theory before the questions.' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class GuiderScheduleDto {
  @ApiProperty({ example: 'standard-12' })
  @IsString()
  planId!: string;

  @ApiProperty({ type: [GuiderScheduleItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GuiderScheduleItemDto)
  items!: GuiderScheduleItemDto[];
}

export class SaveCourseDurationDto {
  @ApiProperty({ example: 'sub-1' })
  @IsString()
  subCategoryId!: string;

  @ApiProperty({ example: 3 })
  @IsInt()
  @Min(1)
  minutesPerQuestion!: number;

  @ApiProperty({ example: 25 })
  @IsInt()
  @Min(1)
  minutesPerStudyDay!: number;

  @ApiProperty({ example: 5 })
  @IsInt()
  @Min(1)
  studyDaysPerWeek!: number;

  @ApiProperty({ type: [CourseDurationPlanDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CourseDurationPlanDto)
  plans!: CourseDurationPlanDto[];

  @ApiPropertyOptional({ type: [TimeFreezePlanDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TimeFreezePlanDto)
  timeFreezePlans?: TimeFreezePlanDto[];

  @ApiPropertyOptional({ type: [GuiderScheduleDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GuiderScheduleDto)
  guiderSchedules?: GuiderScheduleDto[];
}

export class SaveSystemSettingsDto {
  @ApiPropertyOptional({ example: 'Knowmili' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  platformName?: string;

  @ApiPropertyOptional({ example: 'admin@knowmili.local' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  supportEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  maintenanceMode?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowRegistration?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requireEmailVerification?: boolean;

  @ApiPropertyOptional({ example: 'en' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(12)
  defaultLocale?: string;

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @IsInt()
  @Min(1)
  maxOtpAttempts?: number;
}

export class SaveEmailCampaignDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  id?: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  subject!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(4000)
  body!: string;

  @ApiProperty({ enum: ['all', 'students', 'free', 'teachers'] })
  @IsIn(['all', 'students', 'free', 'teachers'])
  audience!: 'all' | 'students' | 'free' | 'teachers';
}

export class SendEmailCampaignDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  testTo?: string;
}

export class SocialProfileItemDto {
  @ApiProperty()
  @IsString()
  id!: string;

  @ApiProperty()
  @IsString()
  platform!: string;

  @ApiProperty()
  @IsString()
  name!: string;

  @ApiProperty()
  @IsString()
  url!: string;

  @ApiProperty()
  @IsBoolean()
  active!: boolean;
}

export class SocialPostItemDto {
  @ApiProperty()
  @IsString()
  id!: string;

  @ApiProperty()
  @IsString()
  caption!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mediaUrl?: string;

  @ApiProperty({ enum: ['draft', 'published'] })
  @IsIn(['draft', 'published'])
  status!: 'draft' | 'published';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  createdAt?: string;
}

export class SaveSocialConfigDto {
  @ApiProperty({ type: [SocialProfileItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SocialProfileItemDto)
  profiles!: SocialProfileItemDto[];

  @ApiProperty({ type: [SocialPostItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SocialPostItemDto)
  posts!: SocialPostItemDto[];
}

export class SaveExamJsonDrivePathDto {
  @ApiProperty({ example: 'C:\\Users\\sahan\\Google Drive\\Knowmili Exams' })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  drivePath!: string;
}

export class SaveExamJsonFileDto {
  @ApiPropertyOptional({ example: 'C:\\Users\\sahan\\Google Drive\\Knowmili Exams' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  drivePath?: string;

  @ApiProperty({ example: 'SSW_Logistics_Warehouse_Unit01_Level01.json' })
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  fileName!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  jsonText!: string;
}

export class SaveExploreMenuItemDto {
  @ApiPropertyOptional({ example: 'explore-japanese' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  id?: string;

  @ApiPropertyOptional({ example: 'explore-languages' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  parentId?: string | null;

  @ApiProperty({ example: 'Japanese' })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  label!: string;

  @ApiProperty({ example: '/explore/exam-practice/languages/japanese' })
  @IsString()
  @MinLength(1)
  @MaxLength(240)
  path!: string;

  @ApiPropertyOptional({ example: 'KEYWORD' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  filterType?: string;

  @ApiPropertyOptional({ example: 'Japanese' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  filterValue?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  displayOrder?: number;

  @ApiPropertyOptional({ example: 'PUBLISHED' })
  @IsOptional()
  @IsIn(['PUBLISHED', 'DRAFT'])
  status?: 'PUBLISHED' | 'DRAFT';

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  showOnHome?: boolean;
}

export class RemoveSystemUserDto {
  @ApiProperty()
  @IsString()
  @MinLength(8)
  userId!: string;

  @ApiProperty({ example: 'student@knowmili.local' })
  @IsString()
  @MinLength(3)
  confirmEmail!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  actorUserId?: string;
}
