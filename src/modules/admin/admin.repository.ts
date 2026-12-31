import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes, scryptSync } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { MongoService } from '@/infrastructure/mongo/mongo.service';
import { saveExamJsonToDrivePath } from './exam-json-drive';
import { EmailService } from '@/modules/auth/email.service';
import { normalizeSocialPosts, normalizeSocialProfiles } from '@/modules/catalog/marketing';
import {
  normalizeNotificationChannels,
  normalizeNotificationPriority,
  normalizeNotificationSystemConfig,
  normalizeNotificationTone,
} from '@/common/notifications/notification-defaults';
import {
  normalizeGlobalSubscriptionConfig,
  normalizePlanId,
  type SubscriptionPlanId,
} from '@/common/subscriptions/subscription-defaults';
import { DEFAULT_COUNTRIES } from '@/modules/catalog/default-countries';
import {
  defaultDurationPlans,
  normalizeDurationPlans,
  normalizeGuiderSchedules,
  normalizeTimeFreezePlans,
  paceForPlan,
  suggestedMonths,
  type DurationPlan,
} from '@/modules/catalog/course-duration';
import { courseTimeView, type CourseTimeDoc } from '@/modules/catalog/course-time';
import { siteActivityView, type SiteActivityDoc } from '@/modules/catalog/site-activity';
import type {
  AdminManualUserSubscriptionDto,
  CreateAdminUserDto,
  CreateCountryDto,
  CreateCourseCategoryDto,
  CreateCourseDto,
  CreateQuestionDto,
  CreateStaffInvitationDto,
  CreateTheoryDto,
  ReorderAlphabetPracticesDto,
  ResolveSubscriptionRequestDto,
  SaveAlphabetLessonArrangementDto,
  SaveAlphabetPracticeDto,
  SaveCategoryPageDto,
  SaveEconomyConfigDto,
  SaveExamJsonDrivePathDto,
  SaveExamJsonFileDto,
  SaveExamLevelDto,
  SavePublicExamPaperDto,
  SaveCourseContentDto,
  SaveGameSequenceDto,
  SaveGlobalSubscriptionConfigDto,
  SaveKanjiBankDto,
  SaveLeaderboardConfigDto,
  SaveLearningPathDto,
  SaveLearningPathOrganizerDto,
  SaveNotificationCampaignDto,
  SaveNotificationSystemConfigDto,
  SaveQuestionTheoryDto,
  SaveReadingPracticeDto,
  SaveRolePolicyDto,
  SaveVocabularyBankDto,
  SaveCourseDurationDto,
  SaveWrongAnswerConfigDto,
  UpdateAdminUserDto,
  UpdateCountryDto,
  UpdateCourseCategoryDto,
  UpdateCourseDto,
  UpdateNotificationCampaignStatusDto,
  UpdateUserLeagueTierDto,
} from './dto/admin.dto';

export interface AdminOverviewStats {
  totalStudents: number;
  activeStudents: number;
  publishedCourses: number;
  totalCourses: number;
  totalQuestions: number;
  publishedQuestions: number;
  draftQuestions: number;
  pendingReviewQuestions: number;
  totalTheoryLessons: number;
  totalGameSequences: number;
  recentActivities: Array<{
    id: string;
    action: string;
    entityType: string;
    label: string;
    createdAt: string;
  }>;
}

const DEFAULT_DAILY_PRACTICE_REWARDS: Array<{
  day: number;
  rewardType: 'GEMS' | 'DIAMONDS' | 'XP' | 'HEARTS';
  amount: number;
}> = [
  { day: 1, rewardType: 'GEMS', amount: 20 },
  { day: 2, rewardType: 'GEMS', amount: 25 },
  { day: 3, rewardType: 'XP', amount: 30 },
  { day: 4, rewardType: 'GEMS', amount: 35 },
  { day: 5, rewardType: 'DIAMONDS', amount: 1 },
  { day: 6, rewardType: 'HEARTS', amount: 2 },
  { day: 7, rewardType: 'GEMS', amount: 50 },
  { day: 8, rewardType: 'XP', amount: 60 },
  { day: 9, rewardType: 'GEMS', amount: 75 },
  { day: 10, rewardType: 'DIAMONDS', amount: 5 },
];

function normalizeDailyPracticeRewards(raw: unknown) {
  const arr = Array.isArray(raw) ? raw : [];
  const byDay = new Map<
    number,
    { day: number; rewardType: 'GEMS' | 'DIAMONDS' | 'XP' | 'HEARTS'; amount: number }
  >();
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const day = Math.round(Number(rec.day ?? 0));
    if (day < 1 || day > 10) continue;
    const rawType = String(rec.rewardType ?? 'GEMS').toUpperCase();
    const rewardType: 'GEMS' | 'DIAMONDS' | 'XP' | 'HEARTS' =
      rawType === 'DIAMONDS' || rawType === 'XP' || rawType === 'HEARTS' ? rawType : 'GEMS';
    const amount = Math.max(0, Math.round(Number(rec.amount ?? 0)));
    byDay.set(day, { day, rewardType, amount });
  }
  return DEFAULT_DAILY_PRACTICE_REWARDS.map((def) => byDay.get(def.day) ?? def);
}

@Injectable()
export class AdminRepository {
  constructor(
    private readonly mongo: MongoService,
    private readonly emailService: EmailService,
  ) {}

  async getOverviewStats(): Promise<AdminOverviewStats> {
    const db = await this.mongo.getDb();

    const [
      totalStudents,
      activeStudents,
      totalCourses,
      publishedCourses,
      totalQuestions,
      publishedQuestions,
      draftQuestions,
      pendingReviewQuestions,
      totalTheoryLessons,
      totalGameSequences,
      recentDocs,
      categoryPages,
      examLevels,
      learningPaths,
    ] = await Promise.all([
      db.collection('users').countDocuments({ role: 'STUDENT' }),
      db.collection('users').countDocuments({ role: 'STUDENT', isActive: true }),
      db.collection('admin_courses').countDocuments({}),
      db.collection('admin_courses').countDocuments({ status: 'PUBLISHED' }),
      db.collection('admin_questions').countDocuments({}),
      db.collection('admin_questions').countDocuments({ status: 'PUBLISHED' }),
      db.collection('admin_questions').countDocuments({ status: 'DRAFT' }),
      db.collection('admin_questions').countDocuments({ status: 'IN_REVIEW' }),
      db.collection('admin_theory').countDocuments({}),
      db.collection('admin_game_sequences').countDocuments({}),
      db.collection('admin_audit_logs').find({}).sort({ createdAt: -1 }).limit(8).toArray(),
      db.collection('admin_category_pages').find({}).toArray(),
      db.collection('admin_exam_levels').find({}).toArray(),
      db.collection('admin_learning_paths').find({}).toArray(),
    ]);

    const tracks = categoryPages.flatMap((page) =>
      Array.isArray(page.subCategories) ? page.subCategories : [],
    );
    const publishedTracks = categoryPages
      .filter((page) => String(page.status ?? 'PUBLISHED') === 'PUBLISHED')
      .flatMap((page) => (Array.isArray(page.subCategories) ? page.subCategories : []));
    const embeddedQuestions = examLevels.reduce(
      (sum, level) => sum + (Array.isArray(level.questions) ? level.questions.length : 0),
      0,
    );
    const publishedEmbeddedQuestions = examLevels
      .filter((level) => String(level.status ?? '') === 'PUBLISHED')
      .reduce((sum, level) => sum + (Array.isArray(level.questions) ? level.questions.length : 0), 0);
    const liveSequences = learningPaths.filter((path) => path.isTemplate !== true).length;

    return {
      totalStudents,
      activeStudents,
      publishedCourses: publishedCourses + publishedTracks.length,
      totalCourses: totalCourses + tracks.length,
      totalQuestions: totalQuestions + embeddedQuestions,
      publishedQuestions: publishedQuestions + publishedEmbeddedQuestions,
      draftQuestions,
      pendingReviewQuestions,
      totalTheoryLessons,
      totalGameSequences: totalGameSequences + liveSequences,
      recentActivities: recentDocs.map((doc) => ({
        id: doc._id.toHexString(),
        action: String(doc.action ?? 'UPDATE'),
        entityType: String(doc.entityType ?? 'SYSTEM'),
        label: String(doc.label ?? ''),
        createdAt:
          doc.createdAt instanceof Date ? doc.createdAt.toISOString() : new Date().toISOString(),
      })),
    };
  }

  async listCourses() {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('admin_courses')
      .find({})
      .sort({ displayOrder: 1, createdAt: -1 })
      .toArray();
    return docs.map((d) => ({ ...d, id: d._id.toHexString() }));
  }

  async createCourse(dto: CreateCourseDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const doc = {
      ...dto,
      countryCode: dto.countryCode.toUpperCase(),
      targetLanguage: dto.targetLanguage ?? 'ja',
      displayOrder: dto.displayOrder ?? 0,
      status: dto.status ?? 'DRAFT',
      createdAt: now,
      updatedAt: now,
    };
    const res = await db.collection('admin_courses').insertOne(doc);
    await this.recordAudit('CREATE_COURSE', 'COURSE', dto.englishName);
    return { ...doc, id: res.insertedId.toHexString() };
  }

  async updateCourse(id: string, dto: UpdateCourseDto) {
    const db = await this.mongo.getDb();
    const objectId = new ObjectId(id);
    const updatePayload: Record<string, unknown> = {
      ...dto,
      updatedAt: new Date(),
    };
    if (dto.countryCode) {
      updatePayload.countryCode = dto.countryCode.toUpperCase();
    }
    const updated = await db
      .collection('admin_courses')
      .findOneAndUpdate({ _id: objectId }, { $set: updatePayload }, { returnDocument: 'after' });
    if (!updated) {
      throw new NotFoundException(`Course "${id}" not found`);
    }
    await this.recordAudit('UPDATE_COURSE', 'COURSE', String(updated.englishName ?? id));
    return { ...updated, id: updated._id.toHexString() };
  }

  async duplicateCourse(id: string) {
    const db = await this.mongo.getDb();
    const existing = await db.collection('admin_courses').findOne({ _id: new ObjectId(id) });
    if (!existing) {
      throw new NotFoundException(`Course "${id}" not found`);
    }
    const now = new Date();
    const suffix = Date.now().toString().slice(-4);
    const copy = {
      countryCode: String(existing.countryCode ?? 'JP'),
      code: `${String(existing.code)}_COPY_${suffix}`,
      slug: `${String(existing.slug)}-copy-${suffix}`,
      englishName: `${String(existing.englishName)} (Copy)`,
      japaneseName: existing.japaneseName ? String(existing.japaneseName) : '',
      shortDescription: existing.shortDescription ? String(existing.shortDescription) : '',
      category: String(existing.category ?? 'JLPT'),
      level: String(existing.level ?? 'N5'),
      targetLanguage: String(existing.targetLanguage ?? 'ja'),
      displayOrder: Number(existing.displayOrder ?? 0) + 1,
      status: 'DRAFT',
      createdAt: now,
      updatedAt: now,
    };
    const res = await db.collection('admin_courses').insertOne(copy);
    await this.recordAudit('DUPLICATE_COURSE', 'COURSE', copy.englishName);
    return { ...copy, id: res.insertedId.toHexString() };
  }

  async deleteCourse(id: string) {
    const db = await this.mongo.getDb();
    const res = await db.collection('admin_courses').deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Course "${id}" not found`);
    }
    await this.recordAudit('DELETE_COURSE', 'COURSE', id);
    return { deleted: true, id };
  }

  async listCourseCategories() {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('admin_course_categories')
      .find({})
      .sort({ displayOrder: 1, createdAt: 1 })
      .toArray();
    return docs.map((d) => ({ ...d, id: d._id.toHexString() }));
  }

  async createCourseCategory(dto: CreateCourseCategoryDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const doc = {
      ...dto,
      countryCode: (dto.countryCode ?? 'JP').toUpperCase(),
      ctaLink: dto.ctaLink ?? '/courses',
      displayOrder: dto.displayOrder ?? 0,
      status: dto.status ?? 'PUBLISHED',
      createdAt: now,
      updatedAt: now,
    };
    const res = await db.collection('admin_course_categories').insertOne(doc);
    await this.recordAudit('CREATE_COURSE_CATEGORY', 'COURSE_CATEGORY', dto.title);
    return { ...doc, id: res.insertedId.toHexString() };
  }

  async updateCourseCategory(id: string, dto: UpdateCourseCategoryDto) {
    const db = await this.mongo.getDb();
    const updated = await db
      .collection('admin_course_categories')
      .findOneAndUpdate(
        { _id: new ObjectId(id) },
        { $set: { ...dto, updatedAt: new Date() } },
        { returnDocument: 'after' },
      );
    if (!updated) {
      throw new NotFoundException(`Course category "${id}" not found`);
    }
    await this.recordAudit(
      'UPDATE_COURSE_CATEGORY',
      'COURSE_CATEGORY',
      String(updated.title ?? id),
    );
    return { ...updated, id: updated._id.toHexString() };
  }

  async deleteCourseCategory(id: string) {
    const db = await this.mongo.getDb();
    const res = await db.collection('admin_course_categories').deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Course category "${id}" not found`);
    }
    await this.recordAudit('DELETE_COURSE_CATEGORY', 'COURSE_CATEGORY', id);
    return { deleted: true, id };
  }

  async listCategoryPages() {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('admin_category_pages')
      .find({})
      .sort({ updatedAt: -1 })
      .toArray();
    return docs.map((d) => ({ ...d, id: d._id.toHexString() }));
  }

  async saveCategoryPage(dto: SaveCategoryPageDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const raw = dto.targetRoute.trim();
    const pathname =
      raw.startsWith('http://') || raw.startsWith('https://') ? new URL(raw).pathname : raw;
    const withSlash = pathname.startsWith('/') ? pathname : `/${pathname}`;
    const normalizedRoute =
      withSlash.length > 1 ? withSlash.replace(/\/+$/, '').toLowerCase() : withSlash;

    const doc = {
      categoryId: dto.categoryId ?? '',
      targetRoute: normalizedRoute,
      welcomeMessage: dto.welcomeMessage,
      heading: dto.heading,
      subheading: dto.subheading ?? '',
      subCategories: dto.subCategories ?? [],
      status: dto.status ?? 'PUBLISHED',
      updatedAt: now,
    };

    await db
      .collection('admin_category_pages')
      .updateOne(
        { targetRoute: normalizedRoute },
        { $set: doc, $setOnInsert: { createdAt: now } },
        { upsert: true },
      );

    await this.recordAudit('SAVE_CATEGORY_PAGE', 'CATEGORY_PAGE', normalizedRoute);
    return doc;
  }

  async deleteCategoryPage(id: string) {
    const db = await this.mongo.getDb();
    const res = await db.collection('admin_category_pages').deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Category page "${id}" not found`);
    }
    await this.recordAudit('DELETE_CATEGORY_PAGE', 'CATEGORY_PAGE', id);
    return { deleted: true, id };
  }

  async listQuestions() {
    const db = await this.mongo.getDb();
    const docs = await db.collection('admin_questions').find({}).sort({ createdAt: -1 }).toArray();
    return docs.map((d) => ({ ...d, id: d._id.toHexString() }));
  }

  async createQuestion(dto: CreateQuestionDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const doc = {
      ...dto,
      status: dto.status ?? 'DRAFT',
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    const res = await db.collection('admin_questions').insertOne(doc);
    await this.recordAudit('CREATE_QUESTION', 'QUESTION', dto.code);
    return { ...doc, id: res.insertedId.toHexString() };
  }

  async listTheory() {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('admin_theory')
      .find({})
      .sort({ displayOrder: 1, createdAt: 1 })
      .toArray();
    return docs.map((d, idx) => ({
      ...d,
      id: d._id.toHexString(),
      code: String(d.code ?? `TH-${idx + 1}`),
      title: String(d.title ?? ''),
      summary: String(d.summary ?? ''),
      category: String(d.category ?? d.subCategoryTitle ?? d.categoryTitle ?? 'THEORY'),
      countryCode: String(d.countryCode ?? '').toUpperCase(),
      categoryId: String(d.categoryId ?? ''),
      categoryTitle: String(d.categoryTitle ?? ''),
      subCategoryId: String(d.subCategoryId ?? ''),
      subCategoryTitle: String(d.subCategoryTitle ?? ''),
      levelNumber: Math.max(0, Math.round(Number(d.levelNumber) || 0)),
      levelTitle: String(d.levelTitle ?? ''),
      documentHtml: String(d.documentHtml ?? ''),
      blocks: Array.isArray(d.blocks) ? d.blocks : [],
      displayOrder: Number(d.displayOrder ?? idx + 1),
      status: String(d.status ?? 'PUBLISHED'),
      version: Number(d.version ?? 1),
    }));
  }

  async createTheory(dto: CreateTheoryDto) {
    return this.saveTheory(dto);
  }

  async saveTheory(dto: CreateTheoryDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const categoryId = (dto.categoryId ?? '').trim();
    const subCategoryId = (dto.subCategoryId ?? '').trim();
    const levelNumber = Math.max(0, Math.round(Number(dto.levelNumber) || 0));
    const levelTitle =
      (dto.levelTitle ?? '').trim() || (levelNumber > 0 ? `Level ${levelNumber}` : '');
    let categoryTitle = (dto.categoryTitle ?? '').trim();
    let subCategoryTitle = (dto.subCategoryTitle ?? '').trim();
    let countryCode = (dto.countryCode ?? '').trim().toUpperCase();

    if (categoryId && ObjectId.isValid(categoryId)) {
      const catDoc = await db
        .collection('admin_course_categories')
        .findOne({ _id: new ObjectId(categoryId) });
      if (!categoryTitle && catDoc?.title) {
        categoryTitle = String(catDoc.title).trim();
      }
      if (!countryCode && catDoc?.countryCode) {
        countryCode = String(catDoc.countryCode).trim().toUpperCase();
      }
    }

    if (subCategoryId && (!subCategoryTitle || !categoryTitle)) {
      const pageDoc = await db
        .collection('admin_category_pages')
        .findOne({ 'subCategories.id': subCategoryId });
      if (pageDoc) {
        const subs = Array.isArray(pageDoc.subCategories)
          ? (pageDoc.subCategories as Array<Record<string, unknown>>)
          : [];
        const matchedSub = subs.find((s) => String(s.id ?? '') === subCategoryId);
        if (!subCategoryTitle && matchedSub?.title) {
          subCategoryTitle = String(matchedSub.title).trim();
        }
        if (!categoryTitle && pageDoc.heading) {
          categoryTitle = String(pageDoc.heading).trim();
        }
      }
    }

    const col = db.collection('admin_theory');
    const count = await col.countDocuments({});
    const cleanCode = (dto.code ?? '').trim() || `TH-${String(count + 1).padStart(3, '0')}`;
    const baseDoc = {
      code: cleanCode,
      title: dto.title.trim(),
      summary: (dto.summary ?? '').trim(),
      category: (dto.category ?? '').trim() || subCategoryTitle || categoryTitle || 'THEORY',
      countryCode,
      categoryId,
      categoryTitle,
      subCategoryId,
      subCategoryTitle,
      levelNumber,
      levelTitle,
      documentHtml: dto.documentHtml ?? '',
      blocks: Array.isArray(dto.blocks) ? dto.blocks : [],
      displayOrder: Math.max(1, Number(dto.displayOrder) || count + 1),
      status: dto.status ?? 'PUBLISHED',
      updatedAt: now,
    };

    if (dto.id && ObjectId.isValid(dto.id)) {
      const existing = await col.findOne({ _id: new ObjectId(dto.id) });
      if (existing) {
        const nextVersion = Number(existing.version ?? 1) + 1;
        await col.updateOne(
          { _id: existing._id },
          { $set: { ...baseDoc, version: nextVersion } },
        );
        await this.recordAudit('UPDATE_THEORY', 'THEORY', baseDoc.title);
        return {
          ...baseDoc,
          version: nextVersion,
          id: existing._id.toHexString(),
        };
      }
    }

    const res = await col.insertOne({
      ...baseDoc,
      version: 1,
      createdAt: now,
    });
    await this.recordAudit('CREATE_THEORY', 'THEORY', baseDoc.title);
    return { ...baseDoc, version: 1, id: res.insertedId.toHexString() };
  }

  async deleteTheory(id: string) {
    const db = await this.mongo.getDb();
    if (!ObjectId.isValid(id)) {
      throw new NotFoundException(`Theory document "${id}" not found`);
    }
    const res = await db.collection('admin_theory').deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Theory document "${id}" not found`);
    }
    await this.recordAudit('DELETE_THEORY', 'THEORY', id);
    return { deleted: true, id };
  }

  async listGameSequences() {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('admin_game_sequences')
      .find({})
      .sort({ updatedAt: -1 })
      .toArray();
    return docs.map((d) => ({ ...d, id: d._id.toHexString() }));
  }

  async saveGameSequence(dto: SaveGameSequenceDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const doc = {
      ...dto,
      status: dto.status ?? 'DRAFT',
      version: 1,
      updatedAt: now,
    };
    await db
      .collection('admin_game_sequences')
      .updateOne(
        { code: dto.code },
        { $set: doc, $setOnInsert: { createdAt: now } },
        { upsert: true },
      );
    await this.recordAudit('SAVE_GAME_SEQUENCE', 'GAME_SEQUENCE', dto.title);
    return doc;
  }

  async listExamLevels(subCategoryId?: string) {
    const db = await this.mongo.getDb();
    const filter = subCategoryId ? { subCategoryId } : {};
    const docs = await db
      .collection('admin_exam_levels')
      .find(filter)
      .sort({ subCategoryId: 1, levelNumber: 1, updatedAt: -1 })
      .toArray();
    return docs.map((d) => ({ ...d, id: d._id.toHexString() }));
  }

  async saveExamLevel(dto: SaveExamLevelDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const doc = {
      subCategoryId: dto.subCategoryId,
      subCategoryTitle: dto.subCategoryTitle ?? '',
      categoryPageRoute: dto.categoryPageRoute ?? '',
      examPath: dto.examPath ?? `/exam/${dto.subCategoryId}`,
      levelNumber: dto.levelNumber,
      levelTitle: dto.levelTitle,
      xpReward: dto.xpReward ?? 15,
      questions: dto.questions ?? [],
      status: dto.status ?? 'PUBLISHED',
      updatedAt: now,
    };
    const updated = await db
      .collection('admin_exam_levels')
      .findOneAndUpdate(
        { subCategoryId: dto.subCategoryId, levelNumber: dto.levelNumber },
        { $set: doc, $setOnInsert: { createdAt: now } },
        { upsert: true, returnDocument: 'after' },
      );
    await this.recordAudit(
      'SAVE_EXAM_LEVEL',
      'EXAM_LEVEL',
      `${dto.subCategoryTitle || dto.subCategoryId} L${dto.levelNumber}`,
    );
    return updated ? { ...updated, id: updated._id.toHexString() } : doc;
  }

  async listPublicExamPapers(
    examKind?: string,
    paperType?: string,
    countryCode?: string,
    categoryId?: string,
    subCategoryId?: string,
  ) {
    const db = await this.mongo.getDb();
    const filter: Record<string, string> = {};
    if (examKind) filter.examKind = examKind;
    if (paperType) filter.paperType = paperType;
    if (countryCode) filter.countryCode = countryCode.trim().toUpperCase();
    if (categoryId) filter.categoryId = categoryId.trim();
    if (subCategoryId) filter.subCategoryId = subCategoryId.trim();
    const docs = await db
      .collection('admin_public_exam_papers')
      .find(filter)
      .sort({ paperNumber: 1, updatedAt: -1 })
      .toArray();
    return docs.map((doc) => this.mapPublicExamPaper(doc as Record<string, unknown> & { _id?: { toHexString: () => string } }));
  }

  async savePublicExamPaper(dto: SavePublicExamPaperDto) {
    const countryCode = dto.countryCode.trim().toUpperCase();
    const categoryId = dto.categoryId.trim();
    const subCategoryId = dto.subCategoryId.trim();
    const paperNumber = Math.max(1, Number(dto.paperNumber) || 1);
    if (!countryCode) throw new BadRequestException('Country is required.');
    if (!categoryId) throw new BadRequestException('Course is required.');
    if (!subCategoryId) throw new BadRequestException('Course sub-category is required.');
    const title = (dto.title ?? '').trim() || `Paper ${paperNumber}`;
    const questions = Array.isArray(dto.questions) ? dto.questions : [];
    if (questions.length === 0) {
      throw new BadRequestException('Add at least one question before saving this paper.');
    }
    for (const [index, question] of questions.entries()) {
      const prompt = String(question.prompt ?? '').trim();
      if (!prompt) {
        throw new BadRequestException(`Question ${index + 1} is required.`);
      }
    }
    const db = await this.mongo.getDb();
    const now = new Date();
    const filter = {
      examKind: dto.examKind,
      paperType: dto.paperType,
      countryCode,
      categoryId,
      subCategoryId,
      paperNumber,
    };
    const doc = {
      ...filter,
      categoryTitle: (dto.categoryTitle ?? '').trim(),
      subCategoryTitle: (dto.subCategoryTitle ?? '').trim(),
      title,
      instructions: (dto.instructions ?? '').trim(),
      durationMinutes: Math.min(300, Math.max(1, Number(dto.durationMinutes) || 30)),
      passingScore: Math.min(100, Math.max(1, Number(dto.passingScore) || 60)),
      xpReward: Math.max(1, Number(dto.xpReward) || 15),
      status: dto.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
      shuffleQuestions: Boolean(dto.shuffleQuestions),
      showAnswersAfterSubmit: dto.showAnswersAfterSubmit !== false,
      questions,
      updatedAt: now,
    };
    const updated = await db
      .collection('admin_public_exam_papers')
      .findOneAndUpdate(
        filter,
        { $set: doc, $setOnInsert: { createdAt: now } },
        { upsert: true, returnDocument: 'after' },
      );
    await this.recordAudit(
      'SAVE_PUBLIC_EXAM_PAPER',
      'PUBLIC_EXAM_PAPER',
      `${dto.examKind} ${dto.paperType} ${title}`,
    );
    return updated
      ? this.mapPublicExamPaper(updated as Record<string, unknown> & { _id?: { toHexString: () => string } })
      : { ...doc, id: '', createdAt: now.toISOString() };
  }

  private mapPublicExamPaper(doc: Record<string, unknown> & { _id?: { toHexString: () => string } }) {
    const paperNumber = Math.max(1, Number(doc.paperNumber) || 1);
    return {
      id: doc._id ? doc._id.toHexString() : '',
      examKind: String(doc.examKind ?? ''),
      paperType: String(doc.paperType ?? ''),
      countryCode: String(doc.countryCode ?? ''),
      categoryId: String(doc.categoryId ?? ''),
      categoryTitle: String(doc.categoryTitle ?? ''),
      subCategoryId: String(doc.subCategoryId ?? ''),
      subCategoryTitle: String(doc.subCategoryTitle ?? ''),
      paperNumber,
      title: String(doc.title ?? `Paper ${paperNumber}`),
      instructions: String(doc.instructions ?? ''),
      durationMinutes: Math.min(300, Math.max(1, Number(doc.durationMinutes) || 30)),
      passingScore: Math.min(100, Math.max(1, Number(doc.passingScore) || 60)),
      xpReward: Math.max(1, Number(doc.xpReward) || 15),
      status: String(doc.status ?? 'PUBLISHED') === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
      shuffleQuestions: Boolean(doc.shuffleQuestions),
      showAnswersAfterSubmit: doc.showAnswersAfterSubmit !== false,
      questions: Array.isArray(doc.questions) ? doc.questions : [],
      createdAt: doc.createdAt ? new Date(doc.createdAt as string | Date).toISOString() : '',
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt as string | Date).toISOString() : '',
    };
  }

  async getCourseContent(countryCode?: string, categoryId?: string, subCategoryId?: string) {
    const db = await this.mongo.getDb();
    const filter: Record<string, string> = {};
    if (countryCode) filter.countryCode = countryCode.trim().toUpperCase();
    if (categoryId) filter.categoryId = categoryId.trim();
    if (subCategoryId) filter.subCategoryId = subCategoryId.trim();
    if (!filter.countryCode || !filter.categoryId || !filter.subCategoryId) {
      const docs = await db.collection('admin_course_contents').find(filter).sort({ updatedAt: -1 }).toArray();
      return docs.map((doc) => this.mapCourseContent(doc as Record<string, unknown> & { _id?: { toHexString: () => string } }));
    }
    const doc = await db.collection('admin_course_contents').findOne(filter);
    return doc
      ? this.mapCourseContent(doc as Record<string, unknown> & { _id?: { toHexString: () => string } })
      : {
          id: '',
          countryCode: filter.countryCode,
          categoryId: filter.categoryId,
          categoryTitle: '',
          subCategoryId: filter.subCategoryId,
          subCategoryTitle: '',
          title: '',
          introduction: '',
          status: 'PUBLISHED',
          sections: [],
          createdAt: '',
          updatedAt: '',
        };
  }

  async saveCourseContent(dto: SaveCourseContentDto) {
    const countryCode = dto.countryCode.trim().toUpperCase();
    const categoryId = dto.categoryId.trim();
    const subCategoryId = dto.subCategoryId.trim();
    if (!countryCode) throw new BadRequestException('Country is required.');
    if (!categoryId) throw new BadRequestException('Course is required.');
    if (!subCategoryId) throw new BadRequestException('Course sub-category is required.');
    const sections = Array.isArray(dto.sections) ? dto.sections : [];
    if (sections.length === 0) {
      throw new BadRequestException('Add at least one course content section.');
    }
    for (const [index, section] of sections.entries()) {
      const title = String(section.title ?? '').trim();
      const content = String(section.content ?? '').trim();
      if (!title) throw new BadRequestException(`Section ${index + 1} needs a title.`);
      if (!content) throw new BadRequestException(`Section ${index + 1} needs content.`);
    }
    const db = await this.mongo.getDb();
    const now = new Date();
    const filter = { countryCode, categoryId, subCategoryId };
    const doc = {
      ...filter,
      categoryTitle: (dto.categoryTitle ?? '').trim(),
      subCategoryTitle: (dto.subCategoryTitle ?? '').trim(),
      title: (dto.title ?? '').trim() || (dto.subCategoryTitle ?? '').trim() || 'Course Content',
      introduction: (dto.introduction ?? '').trim(),
      status: dto.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
      sections,
      updatedAt: now,
    };
    const updated = await db.collection('admin_course_contents').findOneAndUpdate(
      filter,
      { $set: doc, $setOnInsert: { createdAt: now } },
      { upsert: true, returnDocument: 'after' },
    );
    await this.recordAudit(
      'SAVE_COURSE_CONTENT',
      'COURSE_CONTENT',
      `${doc.subCategoryTitle || subCategoryId}`,
    );
    return updated
      ? this.mapCourseContent(updated as Record<string, unknown> & { _id?: { toHexString: () => string } })
      : { ...doc, id: '', createdAt: now.toISOString() };
  }

  async deleteCourseContent(id: string) {
    if (!ObjectId.isValid(id)) throw new NotFoundException(`Course content "${id}" not found`);
    const db = await this.mongo.getDb();
    const res = await db.collection('admin_course_contents').deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Course content "${id}" not found`);
    }
    await this.recordAudit('DELETE_COURSE_CONTENT', 'COURSE_CONTENT', id);
    return { deleted: true, id };
  }

  private mapCourseContent(doc: Record<string, unknown> & { _id?: { toHexString: () => string } }) {
    return {
      id: doc._id ? doc._id.toHexString() : '',
      countryCode: String(doc.countryCode ?? ''),
      categoryId: String(doc.categoryId ?? ''),
      categoryTitle: String(doc.categoryTitle ?? ''),
      subCategoryId: String(doc.subCategoryId ?? ''),
      subCategoryTitle: String(doc.subCategoryTitle ?? ''),
      title: String(doc.title ?? ''),
      introduction: String(doc.introduction ?? ''),
      status: String(doc.status ?? 'PUBLISHED') === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
      sections: Array.isArray(doc.sections) ? doc.sections : [],
      createdAt: doc.createdAt ? new Date(doc.createdAt as string | Date).toISOString() : '',
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt as string | Date).toISOString() : '',
    };
  }

  async getCourseContentJsonDrivePath() {
    const db = await this.mongo.getDb();
    const doc = await db.collection('admin_course_content_import_settings').findOne({ key: 'JSON_DRIVE' });
    return {
      drivePath: String(doc?.drivePath ?? '').trim(),
      updatedAt: doc?.updatedAt ? new Date(doc.updatedAt as string | Date).toISOString() : '',
    };
  }

  async saveCourseContentJsonDrivePath(dto: SaveExamJsonDrivePathDto) {
    const drivePath = dto.drivePath.trim();
    if (drivePath.length < 3) {
      throw new BadRequestException('Google Drive path is required.');
    }
    const db = await this.mongo.getDb();
    const updatedAt = new Date();
    await db.collection('admin_course_content_import_settings').updateOne(
      { key: 'JSON_DRIVE' },
      { $set: { key: 'JSON_DRIVE', drivePath, updatedAt } },
      { upsert: true },
    );
    await this.recordAudit('SAVE_COURSE_CONTENT_JSON_DRIVE_PATH', 'COURSE_CONTENT_JSON', drivePath);
    return { drivePath, updatedAt: updatedAt.toISOString() };
  }

  async saveCourseContentJsonFile(dto: SaveExamJsonFileDto) {
    const current = await this.getCourseContentJsonDrivePath();
    const drivePath = String(dto.drivePath ?? current.drivePath).trim();
    if (drivePath.length < 3) {
      throw new BadRequestException('Google Drive path is required.');
    }
    if (dto.drivePath?.trim() && dto.drivePath.trim() !== current.drivePath) {
      await this.saveCourseContentJsonDrivePath({ drivePath });
    } else if (!current.drivePath) {
      await this.saveCourseContentJsonDrivePath({ drivePath });
    }
    const saved = await saveExamJsonToDrivePath(drivePath, dto.fileName, dto.jsonText);
    await this.recordAudit(
      'SAVE_COURSE_CONTENT_JSON_FILE',
      'COURSE_CONTENT_JSON',
      `${saved.fileName} -> ${saved.savedTo}`,
    );
    return saved;
  }

  async deletePublicExamPaper(id: string) {
    if (!ObjectId.isValid(id)) throw new NotFoundException(`Public exam paper "${id}" not found`);
    const db = await this.mongo.getDb();
    const res = await db.collection('admin_public_exam_papers').deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Public exam paper "${id}" not found`);
    }
    await this.recordAudit('DELETE_PUBLIC_EXAM_PAPER', 'PUBLIC_EXAM_PAPER', id);
    return { deleted: true, id };
  }

  async listPublicExamMerges() {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('admin_public_exam_merges')
      .find({})
      .sort({ updatedAt: -1 })
      .toArray();
    return docs.map((doc) => ({
      id: doc._id.toHexString(),
      title: String(doc.title ?? ''),
      description: String(doc.description ?? ''),
      examKind: String(doc.examKind ?? 'FULL'),
      countryCode: String(doc.countryCode ?? ''),
      categoryId: String(doc.categoryId ?? ''),
      categoryTitle: String(doc.categoryTitle ?? ''),
      subCategoryId: String(doc.subCategoryId ?? ''),
      subCategoryTitle: String(doc.subCategoryTitle ?? ''),
      paperIds: Array.isArray(doc.paperIds) ? doc.paperIds.map(String) : [],
      status: String(doc.status ?? 'PUBLISHED'),
      totalQuestions: Number(doc.totalQuestions ?? 0),
      totalMinutes: Number(doc.totalMinutes ?? 0),
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt as string | Date).toISOString() : '',
    }));
  }

  async savePublicExamMerge(dto: Record<string, unknown>) {
    const title = String(dto.title ?? '').trim();
    if (!title) {
      throw new BadRequestException('Merged exam title is required.');
    }
    const rawPaperIds = Array.isArray(dto.paperIds) ? dto.paperIds.map(String).filter(Boolean) : [];
    const paperIds = Array.from(new Set(rawPaperIds));
    if (paperIds.length === 0) {
      throw new BadRequestException('Connect at least one exam paper to merge.');
    }

    const db = await this.mongo.getDb();
    const validObjIds = paperIds.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));
    const papers =
      validObjIds.length > 0
        ? await db
            .collection('admin_public_exam_papers')
            .find({ _id: { $in: validObjIds } })
            .toArray()
        : [];
    const paperMap = new Map(papers.map((p) => [p._id.toHexString(), p]));
    let totalQuestions = 0;
    let totalMinutes = 0;
    for (const pid of paperIds) {
      const p = paperMap.get(pid);
      if (!p) continue;
      totalQuestions += Array.isArray(p.questions) ? p.questions.length : 0;
      totalMinutes += Number(p.timeLimitMinutes ?? 0);
    }

    const now = new Date();
    const payload = {
      title,
      description: String(dto.description ?? '').trim(),
      examKind: String(dto.examKind ?? 'FULL'),
      countryCode: String(dto.countryCode ?? ''),
      categoryId: String(dto.categoryId ?? ''),
      categoryTitle: String(dto.categoryTitle ?? ''),
      subCategoryId: String(dto.subCategoryId ?? ''),
      subCategoryTitle: String(dto.subCategoryTitle ?? ''),
      paperIds,
      status: String(dto.status ?? 'PUBLISHED'),
      totalQuestions,
      totalMinutes,
      updatedAt: now,
    };

    const id = typeof dto.id === 'string' ? dto.id.trim() : '';
    if (id && ObjectId.isValid(id)) {
      await db
        .collection('admin_public_exam_merges')
        .updateOne({ _id: new ObjectId(id) }, { $set: payload });
      await this.recordAudit('UPDATE_PUBLIC_EXAM_MERGE', 'PUBLIC_EXAM_MERGE', title);
      return { id, ...payload, updatedAt: now.toISOString() };
    }

    const res = await db
      .collection('admin_public_exam_merges')
      .insertOne({ ...payload, createdAt: now });
    await this.recordAudit('CREATE_PUBLIC_EXAM_MERGE', 'PUBLIC_EXAM_MERGE', title);
    return { id: res.insertedId.toHexString(), ...payload, updatedAt: now.toISOString() };
  }

  async deletePublicExamMerge(id: string) {
    if (!ObjectId.isValid(id)) throw new NotFoundException(`Merged exam "${id}" not found`);
    const db = await this.mongo.getDb();
    const res = await db.collection('admin_public_exam_merges').deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Merged exam "${id}" not found`);
    }
    await this.recordAudit('DELETE_PUBLIC_EXAM_MERGE', 'PUBLIC_EXAM_MERGE', id);
    return { deleted: true, id };
  }

  async getPracticeConfig() {
    const db = await this.mongo.getDb();
    const doc = await db.collection('admin_practice_config').findOne({ key: 'GLOBAL' });
    return {
      enabled: doc?.enabled !== false,
      title: String(doc?.title ?? 'Interactive Practice & Heart Refill'),
      subtitle: String(
        doc?.subtitle ??
          'Practice mistakes, review spaced-repetition cards, and earn hearts & gems.',
      ),
      enableHeartPractice: doc?.enableHeartPractice !== false,
      enableMistakesInbox: doc?.enableMistakesInbox !== false,
      enableSrsReview: doc?.enableSrsReview !== false,
      questionsPerHeart: Math.max(1, Number(doc?.questionsPerHeart ?? 5)),
      gemsPerPractice: Math.max(0, Number(doc?.gemsPerPractice ?? 10)),
      heartCard: {
        visible: (doc?.heartCard as Record<string, unknown> | undefined)?.visible !== false,
        badge: String((doc?.heartCard as Record<string, unknown> | undefined)?.badge ?? 'FREE +1 HEART'),
        title: String((doc?.heartCard as Record<string, unknown> | undefined)?.title ?? 'Practice to Earn +1 Heart'),
        description: String(
          (doc?.heartCard as Record<string, unknown> | undefined)?.description ??
            'Fix questions from your Mistakes Inbox to restore +1 Heart!',
        ),
        ctaLabel: String((doc?.heartCard as Record<string, unknown> | undefined)?.ctaLabel ?? 'Start Heart Practice'),
      },
      srsCard: {
        visible: (doc?.srsCard as Record<string, unknown> | undefined)?.visible !== false,
        badge: String((doc?.srsCard as Record<string, unknown> | undefined)?.badge ?? 'DUE FOR SRS REVIEW'),
        title: String((doc?.srsCard as Record<string, unknown> | undefined)?.title ?? 'Spaced Repetition (SRS) Session'),
        description: String(
          (doc?.srsCard as Record<string, unknown> | undefined)?.description ??
            'Advance missed questions across Box 1 → Box 2 → Box 3 until permanently Mastered. Includes Sentence Builder, Matching Pairs & Audio!',
        ),
        ctaLabel: String((doc?.srsCard as Record<string, unknown> | undefined)?.ctaLabel ?? 'Launch SRS Review'),
      },
      gemShopCard: {
        visible: (doc?.gemShopCard as Record<string, unknown> | undefined)?.visible !== false,
        badge: String((doc?.gemShopCard as Record<string, unknown> | undefined)?.badge ?? 'GEMS AVAILABLE'),
        title: String((doc?.gemShopCard as Record<string, unknown> | undefined)?.title ?? 'Refill Hearts with Gems'),
        description: String(
          (doc?.gemShopCard as Record<string, unknown> | undefined)?.description ??
            'Instant +1 Heart (100 Gems), Full Refill (350 Gems), or 24-Hour Unlimited Hearts Shield.',
        ),
        ctaLabel: String((doc?.gemShopCard as Record<string, unknown> | undefined)?.ctaLabel ?? 'Open Gem Refill Shop'),
      },
      customDrills: Array.isArray(doc?.customDrills) ? doc.customDrills : [],
      practiceQuestions: Array.isArray(doc?.practiceQuestions) ? doc.practiceQuestions : [],
      updatedAt: doc?.updatedAt ? new Date(doc.updatedAt as string | Date).toISOString() : '',
    };
  }

  async savePracticeConfig(dto: Record<string, unknown>) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const customDrills = Array.isArray(dto.customDrills)
      ? (dto.customDrills as Array<Record<string, unknown>>).map((d, idx) => ({
          id: String(d.id ?? `drill-${idx + 1}`),
          title: String(d.title ?? '').trim(),
          description: String(d.description ?? '').trim(),
          tag: String(d.tag ?? 'Practice').trim(),
          targetRoute: String(d.targetRoute ?? '/courses').trim(),
          xpReward: Math.max(0, Number(d.xpReward ?? 15)),
          active: d.active !== false,
        }))
      : [];
    const payload = {
      key: 'GLOBAL',
      enabled: dto.enabled !== false,
      title: String(dto.title ?? 'Interactive Practice & Heart Refill').trim(),
      subtitle: String(
        dto.subtitle ??
          'Practice mistakes, review spaced-repetition cards, and earn hearts & gems.',
      ).trim(),
      enableHeartPractice: dto.enableHeartPractice !== false,
      enableMistakesInbox: dto.enableMistakesInbox !== false,
      enableSrsReview: dto.enableSrsReview !== false,
      questionsPerHeart: Math.max(1, Number(dto.questionsPerHeart ?? 5)),
      gemsPerPractice: Math.max(0, Number(dto.gemsPerPractice ?? 10)),
      heartCard: dto.heartCard ?? undefined,
      srsCard: dto.srsCard ?? undefined,
      gemShopCard: dto.gemShopCard ?? undefined,
      customDrills,
      practiceQuestions: Array.isArray(dto.practiceQuestions) ? dto.practiceQuestions : [],
      updatedAt: now,
    };
    await db
      .collection('admin_practice_config')
      .updateOne({ key: 'GLOBAL' }, { $set: payload }, { upsert: true });
    await this.recordAudit('UPDATE_PRACTICE_CONFIG', 'PRACTICE_CONFIG', 'User Practice Section');
    return { ...payload, updatedAt: now.toISOString() };
  }

  async deleteExamLevel(id: string) {
    const db = await this.mongo.getDb();
    const existing = ObjectId.isValid(id)
      ? await db.collection('admin_exam_levels').findOne({ _id: new ObjectId(id) })
      : null;
    const res = await db.collection('admin_exam_levels').deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Exam level "${id}" not found`);
    }
    if (existing) {
      await db.collection('admin_recycle_bin').insertOne({
        kind: 'EXAM_LEVEL',
        title: String(existing.levelTitle || `Level ${existing.levelNumber || ''}`),
        collectionName: 'admin_exam_levels',
        originalId: id,
        data: existing,
        deletedAt: new Date().toISOString(),
        deletedDateKey: new Date().toISOString().slice(0, 10),
      });
    }
    await this.recordAudit('DELETE_EXAM_LEVEL', 'EXAM_LEVEL', id);
    return { deleted: true, id };
  }

  async getExamJsonDrivePath() {
    const db = await this.mongo.getDb();
    const doc = await db.collection('admin_exam_import_settings').findOne({ key: 'JSON_DRIVE' });
    return {
      drivePath: String(doc?.drivePath ?? '').trim(),
      updatedAt: doc?.updatedAt ? new Date(doc.updatedAt as string | Date).toISOString() : '',
    };
  }

  async saveExamJsonDrivePath(dto: SaveExamJsonDrivePathDto) {
    const drivePath = dto.drivePath.trim();
    if (drivePath.length < 3) {
      throw new BadRequestException('Google Drive path is required.');
    }
    const db = await this.mongo.getDb();
    const updatedAt = new Date();
    await db.collection('admin_exam_import_settings').updateOne(
      { key: 'JSON_DRIVE' },
      { $set: { key: 'JSON_DRIVE', drivePath, updatedAt } },
      { upsert: true },
    );
    await this.recordAudit('SAVE_EXAM_JSON_DRIVE_PATH', 'EXAM_JSON', drivePath);
    return { drivePath, updatedAt: updatedAt.toISOString() };
  }

  async saveExamJsonFile(dto: SaveExamJsonFileDto) {
    const current = await this.getExamJsonDrivePath();
    const drivePath = String(dto.drivePath ?? current.drivePath).trim();
    if (drivePath.length < 3) {
      throw new BadRequestException('Google Drive path is required.');
    }
    if (dto.drivePath?.trim() && dto.drivePath.trim() !== current.drivePath) {
      await this.saveExamJsonDrivePath({ drivePath });
    } else if (!current.drivePath) {
      await this.saveExamJsonDrivePath({ drivePath });
    }
    const saved = await saveExamJsonToDrivePath(drivePath, dto.fileName, dto.jsonText);
    await this.recordAudit('SAVE_EXAM_JSON_FILE', 'EXAM_JSON', `${saved.fileName} -> ${saved.savedTo}`);
    return saved;
  }

  async saveQuestionTheory(dto: SaveQuestionTheoryDto) {
    const db = await this.mongo.getDb();
    const doc = await db
      .collection('admin_exam_levels')
      .findOne({ _id: new ObjectId(dto.examLevelId) });
    if (!doc) {
      throw new NotFoundException(`Exam level "${dto.examLevelId}" not found`);
    }
    const questions = Array.isArray(doc.questions) ? doc.questions : [];
    const updatedQuestions = questions.map((q: Record<string, unknown>) =>
      q.id === dto.questionId ? { ...q, theory: dto.theory } : q,
    );
    const updated = await db
      .collection('admin_exam_levels')
      .findOneAndUpdate(
        { _id: new ObjectId(dto.examLevelId) },
        { $set: { questions: updatedQuestions, updatedAt: new Date() } },
        { returnDocument: 'after' },
      );
    await this.recordAudit('SAVE_QUESTION_THEORY', 'EXAM_LEVEL', dto.questionId);
    return updated ? { ...updated, id: updated._id.toHexString() } : doc;
  }

  private normalizePathNodes(rawNodes: unknown, fallbackColor: string) {
    if (!Array.isArray(rawNodes)) return [];
    const allowedTypes = new Set([
      'lesson',
      'alphabet',
      'reading',
      'theory',
      'listening',
      'kanji',
      'practice',
      'checkpoint',
    ]);
    const allowedContentTypes = new Set([
      'exam_level',
      'alphabet',
      'reading',
      'theory',
      'merged_exam',
      'game',
    ]);
    return rawNodes.map((item, idx) => {
      const n = (item ?? {}) as Record<string, unknown>;
      const rawType = String(n.nodeType ?? 'lesson');
      const nodeType = allowedTypes.has(rawType) ? rawType : 'lesson';
      const rawContentType = String(n.contentType ?? '');
      const inferredContentType = allowedContentTypes.has(rawContentType)
        ? rawContentType
        : n.readingPracticeId || nodeType === 'reading'
          ? 'reading'
          : n.alphabetPracticeId || nodeType === 'alphabet'
            ? 'alphabet'
            : n.theoryId
              ? 'theory'
              : n.mergedExamId
                ? 'merged_exam'
                : n.gameId
                  ? 'game'
                  : 'exam_level';
      return {
        id: String(n.id ?? `node-${idx + 1}`),
        levelNumber: Math.max(1, Number(n.levelNumber) || idx + 1),
        title: String(n.title ?? `Step ${idx + 1}`),
        contentType: inferredContentType,
        nodeType,
        nodeIcon: n.nodeIcon ? String(n.nodeIcon) : undefined,
        examSubCategoryId: n.examSubCategoryId ? String(n.examSubCategoryId) : undefined,
        examSubCategoryTitle: n.examSubCategoryTitle ? String(n.examSubCategoryTitle) : undefined,
        examLevelId: n.examLevelId ? String(n.examLevelId) : undefined,
        alphabetPracticeId: n.alphabetPracticeId ? String(n.alphabetPracticeId) : undefined,
        alphabetPracticeTitle: n.alphabetPracticeTitle
          ? String(n.alphabetPracticeTitle)
          : undefined,
        alphabetSubTopicId: n.alphabetSubTopicId ? String(n.alphabetSubTopicId) : undefined,
        alphabetSubTopicTitle: n.alphabetSubTopicTitle
          ? String(n.alphabetSubTopicTitle)
          : undefined,
        readingPracticeId: n.readingPracticeId ? String(n.readingPracticeId) : undefined,
        readingPracticeTitle: n.readingPracticeTitle ? String(n.readingPracticeTitle) : undefined,
        theoryId: n.theoryId ? String(n.theoryId) : undefined,
        theoryTitle: n.theoryTitle ? String(n.theoryTitle) : undefined,
        mergedExamId: n.mergedExamId ? String(n.mergedExamId) : undefined,
        mergedExamTitle: n.mergedExamTitle ? String(n.mergedExamTitle) : undefined,
        gameId: n.gameId ? String(n.gameId) : undefined,
        gameTitle: n.gameTitle ? String(n.gameTitle) : undefined,
        xp: Math.max(5, Number(n.xp) || 15),
        nodeColor: String(n.nodeColor || fallbackColor || '#58CC02'),
        offsetPx: Number.isFinite(Number(n.offsetPx)) ? Number(n.offsetPx) : 0,
        skipNode: this.normalizeSkipNode(n.skipNode, fallbackColor),
      };
    });
  }

  private normalizeSkipNode(raw: unknown, fallbackColor: string) {
    if (!raw || typeof raw !== 'object') return undefined;
    const skip = raw as Record<string, unknown>;
    const paperId = String(skip.paperId ?? '').trim();
    if (!paperId) return undefined;
    return {
      id: String(skip.id ?? `skip-${paperId}`),
      title: String(skip.title ?? 'Skip exam').trim() || 'Skip exam',
      paperId,
      paperTitle: String(skip.paperTitle ?? '').trim(),
      examKind: skip.examKind ? String(skip.examKind) : undefined,
      paperType: skip.paperType ? String(skip.paperType) : undefined,
      passingScore: Math.min(100, Math.max(1, Number(skip.passingScore) || 60)),
      durationMinutes: Math.min(300, Math.max(1, Number(skip.durationMinutes) || 30)),
      xp: Math.max(5, Number(skip.xp) || 15),
      nodeColor: String(skip.nodeColor || fallbackColor || '#F59E0B'),
      nodeIcon: skip.nodeIcon ? String(skip.nodeIcon) : 'target',
      offsetPx: Number.isFinite(Number(skip.offsetPx)) ? Number(skip.offsetPx) : 72,
    };
  }

  async listGameIcons() {
    const db = await this.mongo.getDb();
    const docs = await db.collection('admin_game_icons').find({}).toArray();
    const icons: Record<string, string> = {};
    for (const d of docs) {
      if (d.gameId && d.iconDataUrl) {
        icons[String(d.gameId)] = String(d.iconDataUrl);
      }
    }
    return { icons };
  }

  async saveGameIcon(gameId: string, iconDataUrl: string) {
    const db = await this.mongo.getDb();
    const cleanId = String(gameId ?? '').trim();
    if (!cleanId || !iconDataUrl.startsWith('data:image/')) {
      return { ok: false };
    }
    await db.collection('admin_game_icons').updateOne(
      { gameId: cleanId },
      { $set: { gameId: cleanId, iconDataUrl, updatedAt: new Date() } },
      { upsert: true },
    );
    return { ok: true, gameId: cleanId, iconDataUrl };
  }

  async deleteGameIcon(gameId: string) {
    const db = await this.mongo.getDb();
    await db.collection('admin_game_icons').deleteOne({ gameId: String(gameId ?? '').trim() });
    return { ok: true };
  }

  async listGameComingSoon() {
    const db = await this.mongo.getDb();
    const docs = await db.collection('admin_game_coming_soon').find({}).toArray();
    const comingSoon: Record<string, boolean> = {};
    for (const d of docs) {
      if (d.gameId) {
        comingSoon[String(d.gameId)] = Boolean(d.locked);
      }
    }
    return { comingSoon };
  }

  async setGameComingSoon(gameId: string, locked: boolean) {
    const db = await this.mongo.getDb();
    const cleanId = String(gameId ?? '').trim();
    if (!cleanId) return { ok: false };
    await db.collection('admin_game_coming_soon').updateOne(
      { gameId: cleanId },
      { $set: { gameId: cleanId, locked, updatedAt: new Date() } },
      { upsert: true },
    );
    return { ok: true, gameId: cleanId, locked };
  }

  async listDirectMarketing() {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('admin_direct_marketing')
      .find({})
      .sort({ updatedAt: -1 })
      .toArray();
    return docs.map((d) => ({
      ...d,
      id: d._id.toHexString(),
    }));
  }

  async saveDirectMarketing(body: Record<string, unknown>) {
    const db = await this.mongo.getDb();
    const id = String(body.id ?? '').trim();
    const payload = {
      companyName: String(body.companyName ?? '').trim(),
      companyLogoUrl: String(body.companyLogoUrl ?? '').trim(),
      propertiesPageUrl: String(body.propertiesPageUrl ?? '').trim(),
      tagline: String(body.tagline ?? '').trim(),
      properties: Array.isArray(body.properties) ? body.properties : [],
      targetPages: Array.isArray(body.targetPages) ? body.targetPages : [],
      position: String(body.position ?? 'top'),
      active: body.active !== false,
      updatedAt: new Date(),
    };
    if (id && ObjectId.isValid(id)) {
      await db
        .collection('admin_direct_marketing')
        .updateOne({ _id: new ObjectId(id) }, { $set: payload });
      return { ...payload, id };
    }
    const res = await db.collection('admin_direct_marketing').insertOne(payload);
    return { ...payload, id: res.insertedId.toHexString() };
  }

  async deleteDirectMarketing(id: string) {
    const db = await this.mongo.getDb();
    if (ObjectId.isValid(id)) {
      await db.collection('admin_direct_marketing').deleteOne({ _id: new ObjectId(id) });
    }
    return { ok: true };
  }

  async fetchDirectMarketingProperties(rawUrl: string) {
    const clean = String(rawUrl ?? '').trim();
    if (!clean) return { properties: [] };
    try {
      const targetUrl = clean.startsWith('http') ? clean : `https://${clean}`;
      const res = await fetch(targetUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 KnowmiliBot/1.0' },
      });
      if (!res.ok) return { properties: [] };
      const html = await res.text();
      const base = new URL(targetUrl);
      const properties: Array<{
        id: string;
        title: string;
        price: string;
        location: string;
        imageUrl: string;
        linkUrl: string;
      }> = [];

      // Parse anchor blocks containing images or titles
      const anchorRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
      let match: RegExpExecArray | null;
      const seen = new Set<string>();
      while ((match = anchorRegex.exec(html)) !== null && properties.length < 30) {
        const href = match[1] ?? '';
        const inner = match[2] ?? '';
        const imgMatch = /<img\b[^>]*src=["']([^"']+)["'][^>]*>/i.exec(inner);
        const text = inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (!imgMatch && text.length < 6) continue;
        let absLink = targetUrl;
        try {
          absLink = new URL(href, base).toString();
        } catch {
          continue;
        }
        if (seen.has(absLink)) continue;
        seen.add(absLink);
        let absImg = '';
        if (imgMatch?.[1]) {
          try {
            absImg = new URL(imgMatch[1], base).toString();
          } catch {
            absImg = '';
          }
        }
        const priceMatch = /(¥|￥|\$|USD|JPY)\s?[\d,]+/i.exec(text);
        properties.push({
          id: `ext-${properties.length + 1}`,
          title: (text || 'Property Listing').slice(0, 80),
          price: priceMatch ? priceMatch[0] : '',
          location: base.hostname,
          imageUrl: absImg,
          linkUrl: absLink,
        });
      }
      return { properties };
    } catch {
      return { properties: [] };
    }
  }

  async listEmailMarketingSubscribers() {
    const db = await this.mongo.getDb();
    const users = await db
      .collection('users')
      .find({}, { projection: { email: 1, fullName: 1, name: 1, username: 1, role: 1, createdAt: 1 } })
      .sort({ createdAt: -1 })
      .toArray();
    return users
      .filter((u) => u.email)
      .map((u) => ({
        id: u._id.toHexString(),
        email: String(u.email),
        name: String(u.fullName || u.name || u.username || 'User'),
        role: String(u.role || 'STUDENT'),
        createdAt: u.createdAt ? new Date(u.createdAt as string | Date).toISOString() : '',
      }));
  }

  async listEmailMarketingCampaigns() {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('admin_email_campaigns')
      .find({})
      .sort({ updatedAt: -1 })
      .toArray();
    return docs.map((d) => ({ ...d, id: d._id.toHexString() }));
  }

  async saveEmailMarketingCampaign(body: Record<string, unknown>) {
    const db = await this.mongo.getDb();
    const sendNow = Boolean(body.sendNow);
    const recipients = Array.isArray(body.recipients) ? body.recipients : [];
    const payload = {
      subject: String(body.subject ?? '').trim(),
      body: String(body.body ?? '').trim(),
      senderEmail: String(body.senderEmail ?? '').trim(),
      status: sendNow ? 'SENT' : 'DRAFT',
      sentCount: sendNow ? recipients.length : 0,
      sentAt: sendNow ? new Date().toISOString() : null,
      updatedAt: new Date(),
    };
    const res = await db.collection('admin_email_campaigns').insertOne(payload);
    return { ...payload, id: res.insertedId.toHexString() };
  }

  async deleteEmailMarketingCampaign(id: string) {
    const db = await this.mongo.getDb();
    if (ObjectId.isValid(id)) {
      await db.collection('admin_email_campaigns').deleteOne({ _id: new ObjectId(id) });
    }
    return { ok: true };
  }

  async getEmailMarketingApiKey() {
    const db = await this.mongo.getDb();
    const doc = await db.collection('admin_email_marketing_config').findOne({ key: 'api_key' });
    if (doc?.apiKey) return { apiKey: String(doc.apiKey) };
    const generated = `km_live_${Math.random().toString(36).slice(2, 14)}${Date.now().toString(36)}`;
    await db
      .collection('admin_email_marketing_config')
      .updateOne(
        { key: 'api_key' },
        { $set: { key: 'api_key', apiKey: generated, updatedAt: new Date() } },
        { upsert: true },
      );
    return { apiKey: generated };
  }

  async regenerateEmailMarketingApiKey() {
    const db = await this.mongo.getDb();
    const generated = `km_live_${Math.random().toString(36).slice(2, 14)}${Date.now().toString(36)}`;
    await db
      .collection('admin_email_marketing_config')
      .updateOne(
        { key: 'api_key' },
        { $set: { key: 'api_key', apiKey: generated, updatedAt: new Date() } },
        { upsert: true },
      );
    return { apiKey: generated };
  }

  async exportEmailMarketingSubscribers(apiKey: string) {
    const { apiKey: validKey } = await this.getEmailMarketingApiKey();
    if (!apiKey || apiKey.trim() !== validKey) {
      return { ok: false, error: 'Invalid API key', users: [] };
    }
    const users = await this.listEmailMarketingSubscribers();
    return { ok: true, count: users.length, users };
  }

  async getGlobalSpacePlans() {
    const db = await this.mongo.getDb();
    const doc = await db.collection('admin_global_space_plans').findOne({ key: 'default' });
    return { plans: Array.isArray(doc?.plans) ? doc.plans : null };
  }

  async saveGlobalSpacePlans(plans: unknown[]) {
    const db = await this.mongo.getDb();
    await db.collection('admin_global_space_plans').updateOne(
      { key: 'default' },
      { $set: { key: 'default', plans: Array.isArray(plans) ? plans : [], updatedAt: new Date() } },
      { upsert: true },
    );
    return { ok: true, plans };
  }

  async listCustomGames() {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('admin_custom_games')
      .find({})
      .sort({ updatedAt: -1 })
      .toArray();
    return docs.map((d) => ({ ...d, id: d._id.toHexString() }));
  }

  async createCustomGame(body: Record<string, unknown>) {
    const db = await this.mongo.getDb();
    const doc = {
      title: String(body.title ?? '').trim() || 'Custom Game',
      category: String(body.category ?? '').trim() || 'Arcade · Custom',
      badgeChar: String(body.badgeChar ?? '🎮').trim() || '🎮',
      countryId: String(body.countryId ?? '').trim(),
      courseId: String(body.courseId ?? '').trim(),
      subCategoryId: String(body.subCategoryId ?? '').trim(),
      code: String(body.code ?? ''),
      updatedAt: new Date(),
    };
    const res = await db.collection('admin_custom_games').insertOne(doc);
    return { ...doc, id: res.insertedId.toHexString() };
  }

  async deleteCustomGame(id: string) {
    const db = await this.mongo.getDb();
    if (ObjectId.isValid(id)) {
      const existing = await db.collection('admin_custom_games').findOne({ _id: new ObjectId(id) });
      if (existing) {
        await db.collection('admin_recycle_bin').insertOne({
          kind: 'CUSTOM_GAME',
          title: String(existing.title || 'Custom Game'),
          collectionName: 'admin_custom_games',
          originalId: id,
          data: existing,
          deletedAt: new Date().toISOString(),
          deletedDateKey: new Date().toISOString().slice(0, 10),
        });
      }
      await db.collection('admin_custom_games').deleteOne({ _id: new ObjectId(id) });
    }
    return { ok: true };
  }

  async listRecycleBin() {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('admin_recycle_bin')
      .find({})
      .sort({ deletedAt: -1 })
      .toArray();
    return docs.map((d) => ({ ...d, id: d._id.toHexString() }));
  }

  async restoreFromRecycleBin(id: string) {
    const db = await this.mongo.getDb();
    if (!ObjectId.isValid(id)) return { ok: false };
    const binDoc = await db.collection('admin_recycle_bin').findOne({ _id: new ObjectId(id) });
    if (!binDoc || !binDoc.collectionName || !binDoc.data) return { ok: false };
    await db
      .collection(String(binDoc.collectionName))
      .updateOne(
        { _id: binDoc.data._id },
        { $set: binDoc.data },
        { upsert: true },
      );
    await db.collection('admin_recycle_bin').deleteOne({ _id: new ObjectId(id) });
    return { ok: true };
  }

  async permanentlyDeleteFromRecycleBin(id: string) {
    const db = await this.mongo.getDb();
    if (ObjectId.isValid(id)) {
      await db.collection('admin_recycle_bin').deleteOne({ _id: new ObjectId(id) });
    }
    return { ok: true };
  }

  async listLearningPaths() {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('admin_learning_paths')
      .find({})
      .sort({ updatedAt: -1 })
      .toArray();
    const seenSubCategories = new Set<string>();
    const results: Array<Record<string, unknown>> = [];
    for (const d of docs) {
      const isTemplate = Boolean(d.isTemplate);
      const subCategoryId = String(d.subCategoryId ?? '').trim();
      if (!isTemplate && subCategoryId) {
        if (seenSubCategories.has(subCategoryId)) continue;
        seenSubCategories.add(subCategoryId);
      }
      const accentColor = String(d.accentColor ?? '#58CC02');
      results.push({
        ...d,
        id: d._id.toHexString(),
        subCategoryId,
        accentColor,
        nodes: this.normalizePathNodes(d.nodes, accentColor),
      });
    }
    return results;
  }

  async saveLearningPath(dto: SaveLearningPathDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const isTemplate = Boolean(dto.isTemplate);
    const subCategoryId = isTemplate ? '' : (dto.subCategoryId ?? '').trim();

    if (!isTemplate && !subCategoryId) {
      throw new BadRequestException(
        'Please select a Sub-Category Course before saving a Learning Path.',
      );
    }

    let categoryId = (dto.categoryId ?? '').trim();
    let categoryTitle = (dto.categoryTitle ?? '').trim();
    let subCategoryTitle = isTemplate ? '' : (dto.subCategoryTitle ?? '').trim();

    if (!isTemplate && subCategoryId && (!subCategoryTitle || !categoryTitle)) {
      const page = await db.collection('admin_category_pages').findOne({
        'subCategories.id': subCategoryId,
      });
      if (page) {
        const subs = Array.isArray(page.subCategories)
          ? (page.subCategories as Array<Record<string, unknown>>)
          : [];
        const matchedSub = subs.find((s) => String(s.id ?? '') === subCategoryId);
        if (!subCategoryTitle && matchedSub?.title) {
          subCategoryTitle = String(matchedSub.title);
        }
        if (!categoryId && page.categoryId) {
          categoryId = String(page.categoryId);
        }
        if (!categoryTitle) {
          if (categoryId && ObjectId.isValid(categoryId)) {
            const cat = await db
              .collection('admin_course_categories')
              .findOne({ _id: new ObjectId(categoryId) });
            if (cat?.title) categoryTitle = String(cat.title);
          }
          if (!categoryTitle && page.heading) {
            categoryTitle = String(page.heading);
          }
        }
      }
    }

    const accentColor = dto.accentColor ?? '#58CC02';
    const doc = {
      title: dto.title.trim(),
      description: dto.description ?? '',
      categoryId,
      categoryTitle,
      subCategoryId,
      subCategoryTitle,
      themeColor: dto.themeColor ?? '#000000',
      accentColor,
      nodes: this.normalizePathNodes(dto.nodes ?? [], accentColor),
      isTemplate,
      status: dto.status ?? 'PUBLISHED',
      updatedAt: now,
    };

    const col = db.collection('admin_learning_paths');

    if (dto.id && ObjectId.isValid(dto.id)) {
      const updated = await col.findOneAndUpdate(
        { _id: new ObjectId(dto.id) },
        { $set: doc },
        { returnDocument: 'after' },
      );
      if (updated) {
        if (!isTemplate && subCategoryId) {
          await col.deleteMany({
            subCategoryId,
            isTemplate: { $ne: true },
            _id: { $ne: updated._id },
          });
        }
        await this.recordAudit('UPDATE_LEARNING_PATH', 'LEARNING_PATH', dto.title);
        return { ...updated, id: updated._id.toHexString() };
      }
    }

    if (!isTemplate && subCategoryId) {
      const existing = await col.findOne(
        { subCategoryId, isTemplate: { $ne: true } },
        { sort: { updatedAt: -1 } },
      );
      if (existing) {
        const updated = await col.findOneAndUpdate(
          { _id: existing._id },
          { $set: doc },
          { returnDocument: 'after' },
        );
        await col.deleteMany({
          subCategoryId,
          isTemplate: { $ne: true },
          _id: { $ne: existing._id },
        });
        await this.recordAudit('UPDATE_LEARNING_PATH', 'LEARNING_PATH', dto.title);
        return updated
          ? { ...updated, id: updated._id.toHexString() }
          : { ...doc, id: existing._id.toHexString() };
      }
    }

    const res = await col.insertOne({ ...doc, createdAt: now });
    await this.recordAudit('CREATE_LEARNING_PATH', 'LEARNING_PATH', dto.title);
    return { ...doc, id: res.insertedId.toHexString() };
  }

  async deleteLearningPath(id: string) {
    const db = await this.mongo.getDb();
    const res = await db.collection('admin_learning_paths').deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Learning path "${id}" not found`);
    }
    await this.recordAudit('DELETE_LEARNING_PATH', 'LEARNING_PATH', id);
    return { deleted: true, id };
  }

  async listLearningPathOrganizers() {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('admin_learning_path_organizers')
      .find({})
      .sort({ updatedAt: -1 })
      .toArray();
    const seenCategories = new Set<string>();
    const results: Array<Record<string, unknown>> = [];
    for (const d of docs) {
      const catId = String(d.categoryId ?? '').trim();
      if (!catId || seenCategories.has(catId)) continue;
      seenCategories.add(catId);
      results.push({
        id: d._id.toHexString(),
        categoryId: catId,
        categoryTitle: String(d.categoryTitle ?? ''),
        title: String(d.title ?? ''),
        description: String(d.description ?? ''),
        themeColor: String(d.themeColor ?? '#000000'),
        connectedSubCategoryIds: Array.isArray(d.connectedSubCategoryIds)
          ? Array.from(
              new Set(
                d.connectedSubCategoryIds.map((s) => String(s).trim()).filter(Boolean),
              ),
            )
          : [],
        enforceSequentialLock: d.enforceSequentialLock !== false,
        status: String(d.status ?? 'PUBLISHED'),
        updatedAt: d.updatedAt ? new Date(d.updatedAt as string | Date).toISOString() : '',
      });
    }
    return results;
  }

  async saveLearningPathOrganizer(dto: SaveLearningPathOrganizerDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const categoryId = dto.categoryId.trim();
    if (!categoryId) {
      throw new BadRequestException('Please select a Course Category first.');
    }

    let categoryTitle = (dto.categoryTitle ?? '').trim();
    if (!categoryTitle && ObjectId.isValid(categoryId)) {
      const catDoc = await db
        .collection('admin_course_categories')
        .findOne({ _id: new ObjectId(categoryId) });
      if (catDoc?.title) {
        categoryTitle = String(catDoc.title).trim();
      }
    }

    const uniqueSubIds = Array.from(
      new Set((dto.connectedSubCategoryIds ?? []).map((s) => String(s).trim()).filter(Boolean)),
    );

    const doc = {
      categoryId,
      categoryTitle,
      title:
        (dto.title ?? '').trim() ||
        (categoryTitle ? `${categoryTitle} — Connected Learning Path` : 'Connected Learning Path'),
      description: (dto.description ?? '').trim(),
      themeColor: (dto.themeColor ?? '#000000').trim() || '#000000',
      connectedSubCategoryIds: uniqueSubIds,
      enforceSequentialLock: dto.enforceSequentialLock !== false,
      status: dto.status ?? 'PUBLISHED',
      updatedAt: now,
    };

    const col = db.collection('admin_learning_path_organizers');
    const existing = await col.findOne({ categoryId }, { sort: { updatedAt: -1 } });
    if (existing) {
      const updated = await col.findOneAndUpdate(
        { _id: existing._id },
        { $set: doc },
        { returnDocument: 'after' },
      );
      await col.deleteMany({ categoryId, _id: { $ne: existing._id } });
      await this.recordAudit(
        'UPDATE_LEARNING_PATH_ORGANIZER',
        'LEARNING_PATH_ORGANIZER',
        doc.title,
      );
      return {
        ...doc,
        id: (updated?._id ?? existing._id).toHexString(),
        updatedAt: now.toISOString(),
      };
    }

    const res = await col.insertOne({ ...doc, createdAt: now });
    await this.recordAudit('CREATE_LEARNING_PATH_ORGANIZER', 'LEARNING_PATH_ORGANIZER', doc.title);
    return {
      ...doc,
      id: res.insertedId.toHexString(),
      updatedAt: now.toISOString(),
    };
  }

  async deleteLearningPathOrganizer(id: string) {
    const db = await this.mongo.getDb();
    if (!ObjectId.isValid(id)) {
      throw new NotFoundException(`Learning path organizer "${id}" not found`);
    }
    const res = await db
      .collection('admin_learning_path_organizers')
      .deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Learning path organizer "${id}" not found`);
    }
    await this.recordAudit('DELETE_LEARNING_PATH_ORGANIZER', 'LEARNING_PATH_ORGANIZER', id);
    return { deleted: true, id };
  }

  async listUsers(group?: 'students' | 'staff') {
    const db = await this.mongo.getDb();
    const filter =
      group === 'students'
        ? { role: 'STUDENT' }
        : group === 'staff'
          ? { role: { $ne: 'STUDENT' } }
          : {};
    const [docs, startedCourses] = await Promise.all([
      db.collection('users').find(filter).sort({ createdAt: -1 }).toArray(),
      db.collection('user_started_courses').find({}).toArray(),
    ]);

    const statsByUser = new Map<string, { coursesCount: number; totalXp: number }>();
    for (const c of startedCourses) {
      const uid = String(c.userId ?? '');
      const prev = statsByUser.get(uid) ?? { coursesCount: 0, totalXp: 0 };
      statsByUser.set(uid, {
        coursesCount: prev.coursesCount + 1,
        totalXp: prev.totalXp + Number(c.xpEarned ?? 0),
      });
    }

    return docs.map((u) => {
      const id = u._id.toHexString();
      const stats = statsByUser.get(id) ?? { coursesCount: 0, totalXp: 0 };
      return {
        id,
        email: String(u.email ?? ''),
        displayName: String(u.displayName ?? ''),
        role: String(u.role ?? 'STUDENT'),
        targetTrack: String(u.targetTrack ?? 'JLPT_N5'),
        locale: String(u.locale ?? 'en'),
        isActive: u.isActive !== false,
        coursesCount: stats.coursesCount,
        totalXp: stats.totalXp,
        createdAt: u.createdAt ? new Date(u.createdAt as string | Date).toISOString() : '',
      };
    });
  }

  async listUserManagement() {
    const db = await this.mongo.getDb();
    const now = new Date();
    const [users, courses, wallets] = await Promise.all([
      db.collection('users').find({}).sort({ createdAt: -1 }).toArray(),
      db.collection('user_started_courses').find({}).toArray(),
      db.collection('user_economy_wallets').find({}).toArray(),
    ]);
    const courseStats = new Map<string, { courses: number; xp: number; levels: number }>();
    for (const course of courses) {
      const id = String(course.userId ?? '');
      const prev = courseStats.get(id) ?? { courses: 0, xp: 0, levels: 0 };
      const done = Array.isArray(course.completedLevelNumbers) ? course.completedLevelNumbers.length : 0;
      courseStats.set(id, {
        courses: prev.courses + 1,
        xp: prev.xp + Number(course.xpEarned ?? 0),
        levels: prev.levels + done,
      });
    }
    const walletByUser = new Map(wallets.map((wallet) => [String(wallet.userId ?? ''), wallet]));
    return {
      users: users.map((user) => {
        const id = user._id.toHexString();
        const progress = courseStats.get(id) ?? { courses: 0, xp: 0, levels: 0 };
        const wallet = walletByUser.get(id);
        const expires = user.verificationCodeExpiresAt
          ? new Date(user.verificationCodeExpiresAt as string | Date)
          : null;
        const emailVerified = user.emailVerified !== false;
        const hasCode = Boolean(user.verificationCode);
        const otpStatus = emailVerified
          ? 'verified'
          : hasCode && expires && expires.getTime() > now.getTime()
            ? 'pending'
            : hasCode
              ? 'expired'
              : 'none';
        return {
          id,
          email: String(user.email ?? ''),
          displayName: String(user.displayName ?? ''),
          role: String(user.role ?? 'STUDENT'),
          targetTrack: String(user.targetTrack ?? ''),
          locale: String(user.locale ?? 'en'),
          isActive: user.isActive !== false,
          emailVerified,
          pendingApproval: !emailVerified,
          authProvider: String(user.authProvider ?? 'LOCAL'),
          googleLinked: Boolean(user.googleId),
          otpStatus,
          lastOtpSentAt: user.lastOtpSentAt ? new Date(user.lastOtpSentAt as string | Date).toISOString() : null,
          otpExpiresAt: expires ? expires.toISOString() : null,
          otpAttempts: Number(user.otpAttempts ?? 0),
          planId: String(wallet?.planId ?? 'FREE'),
          hearts: Number(wallet?.hearts ?? 0),
          gems: Number(wallet?.gems ?? 0),
          diamonds: Number(wallet?.diamonds ?? 0),
          streak: Number(wallet?.currentStreak ?? 0),
          courses: progress.courses,
          xp: progress.xp,
          levelsCompleted: progress.levels,
          createdAt: user.createdAt ? new Date(user.createdAt as string | Date).toISOString() : '',
          updatedAt: user.updatedAt ? new Date(user.updatedAt as string | Date).toISOString() : '',
        };
      }),
    };
  }

  async approveUser(userId: string) {
    if (!ObjectId.isValid(userId)) throw new NotFoundException('User not found.');
    const db = await this.mongo.getDb();
    const updated = await db.collection('users').findOneAndUpdate(
      { _id: new ObjectId(userId) },
      {
        $set: {
          emailVerified: true,
          isActive: true,
          verificationCode: null,
          verificationCodeExpiresAt: null,
          otpAttempts: 0,
          updatedAt: new Date(),
        },
      },
      { returnDocument: 'after' },
    );
    if (!updated) throw new NotFoundException('User not found.');
    await this.recordAudit('APPROVE_USER', 'USER', String(updated.email ?? userId));
    return { id: userId, email: String(updated.email ?? ''), emailVerified: true, isActive: true };
  }

  async createUser(dto: CreateAdminUserDto) {
    const db = await this.mongo.getDb();
    const email = dto.email.toLowerCase().trim();
    const existing = await db.collection('users').findOne({ email });
    if (existing) {
      throw new ConflictException(`User with email "${email}" already exists`);
    }
    const salt = randomBytes(16).toString('hex');
    const derived = scryptSync(dto.password, salt, 64).toString('hex');
    const now = new Date();
    const doc = {
      email,
      passwordHash: `${salt}:${derived}`,
      displayName: dto.displayName.trim(),
      role: dto.role || 'STUDENT',
      targetTrack: dto.targetTrack ?? 'JLPT_N5',
      locale: dto.locale ?? 'en',
      isActive: true,
      emailVerified: true,
      authProvider: 'LOCAL',
      verificationCode: null,
      verificationCodeExpiresAt: null,
      otpAttempts: 0,
      createdAt: now,
      updatedAt: now,
    };
    const res = await db.collection('users').insertOne(doc);
    await this.initializeVerifiedUserWallet(res.insertedId.toHexString(), now);
    await this.recordAudit('CREATE_USER', 'USER', `${doc.displayName} (${doc.role})`);
    return {
      id: res.insertedId.toHexString(),
      email: doc.email,
      displayName: doc.displayName,
      role: doc.role,
      targetTrack: doc.targetTrack,
      locale: doc.locale,
      isActive: doc.isActive,
      emailVerified: true,
      createdAt: now.toISOString(),
    };
  }

  private async initializeVerifiedUserWallet(userId: string, now: Date) {
    const db = await this.mongo.getDb();
    const [subCfgDoc, ecoCfgDoc] = await Promise.all([
      db.collection('admin_subscription_config').findOne({ key: 'GLOBAL' }),
      db.collection('admin_economy_config').findOne({ key: 'GLOBAL' }),
    ]);
    const subCfg = normalizeGlobalSubscriptionConfig(subCfgDoc as Record<string, unknown> | null);
    const freePlan = subCfg.plans.find((plan) => plan.planId === 'FREE') ?? subCfg.plans[0];
    const maxHearts = Math.max(1, Number(ecoCfgDoc?.maxHearts ?? 5));
    const welcomeGems = Math.max(0, Number(ecoCfgDoc?.welcomeGems ?? 250));
    const todayKey = now.toISOString().slice(0, 10);
    await db.collection('user_economy_wallets').updateOne(
      { userId },
      {
        $setOnInsert: {
          userId,
          hearts: maxHearts,
          gems: welcomeGems,
          planId: 'FREE',
          diamonds: freePlan?.welcomeDiamonds ?? 100,
          freeQuestionsRemaining: freePlan?.welcomeFreeQuestions ?? 20,
          totalQuestionsAnswered: 0,
          lastDailyDiamondsDate: todayKey,
          subscriptionInitialized: true,
          subscriptionUpdatedAt: now,
          lastRefillAnchorAt: null,
          unlimitedHeartsUntil: null,
          claimedKeys: [],
          currentStreak: 0,
          longestStreak: 0,
          streakFreezes: 0,
          activeDates: [],
          frozenDates: [],
          dailyXpByDate: {},
          dailyGoalTier: 'REGULAR',
          dailyGoalXp: 20,
          dailyGoalRewardedDates: [],
          createdAt: now,
        },
      },
      { upsert: true },
    );
  }

  async updateUser(id: string, dto: UpdateAdminUserDto) {
    const db = await this.mongo.getDb();
    const updated = await db
      .collection('users')
      .findOneAndUpdate(
        { _id: new ObjectId(id) },
        { $set: { ...dto, updatedAt: new Date() } },
        { returnDocument: 'after' },
      );
    if (!updated) {
      throw new NotFoundException(`User "${id}" not found`);
    }
    await this.recordAudit('UPDATE_USER', 'USER', String(updated.email ?? id));
    return {
      id: updated._id.toHexString(),
      email: String(updated.email ?? ''),
      displayName: String(updated.displayName ?? ''),
      role: String(updated.role ?? 'STUDENT'),
      targetTrack: String(updated.targetTrack ?? 'JLPT_N5'),
      locale: String(updated.locale ?? 'en'),
      isActive: updated.isActive !== false,
    };
  }

  async getSystemSettings() {
    const db = await this.mongo.getDb();
    const doc = await db.collection('admin_system_settings').findOne({ key: 'GLOBAL' });
    return {
      platformName: String(doc?.platformName ?? 'Knowmili').trim() || 'Knowmili',
      supportEmail: String(doc?.supportEmail ?? 'admin@knowmili.local').trim() || 'admin@knowmili.local',
      maintenanceMode: doc?.maintenanceMode === true,
      allowRegistration: doc?.allowRegistration !== false,
      requireEmailVerification: doc?.requireEmailVerification !== false,
      defaultLocale: String(doc?.defaultLocale ?? 'en').trim() || 'en',
      maxOtpAttempts: Math.min(20, Math.max(1, Number(doc?.maxOtpAttempts ?? 5))),
      updatedAt: doc?.updatedAt ? new Date(doc.updatedAt as string | Date).toISOString() : '',
    };
  }

  async saveSystemSettings(dto: {
    platformName?: string;
    supportEmail?: string;
    maintenanceMode?: boolean;
    allowRegistration?: boolean;
    requireEmailVerification?: boolean;
    defaultLocale?: string;
    maxOtpAttempts?: number;
  }) {
    const current = await this.getSystemSettings();
    const next = {
      key: 'GLOBAL',
      platformName: String(dto.platformName ?? current.platformName).trim() || current.platformName,
      supportEmail: String(dto.supportEmail ?? current.supportEmail).trim() || current.supportEmail,
      maintenanceMode: dto.maintenanceMode ?? current.maintenanceMode,
      allowRegistration: dto.allowRegistration ?? current.allowRegistration,
      requireEmailVerification: dto.requireEmailVerification ?? current.requireEmailVerification,
      defaultLocale: String(dto.defaultLocale ?? current.defaultLocale).trim() || current.defaultLocale,
      maxOtpAttempts: Math.min(20, Math.max(1, Number(dto.maxOtpAttempts ?? current.maxOtpAttempts))),
      updatedAt: new Date(),
    };
    const db = await this.mongo.getDb();
    await db.collection('admin_system_settings').updateOne(
      { key: 'GLOBAL' },
      { $set: next },
      { upsert: true },
    );
    await this.recordAudit('SAVE_SYSTEM_SETTINGS', 'SYSTEM', next.platformName);
    return {
      ...next,
      updatedAt: next.updatedAt.toISOString(),
    };
  }

  async removeSystemUser(userId: string, confirmEmail: string, actorUserId?: string) {
    if (!ObjectId.isValid(userId)) {
      throw new BadRequestException('User id is not valid.');
    }
    const db = await this.mongo.getDb();
    const user = await db.collection('users').findOne({ _id: new ObjectId(userId) });
    if (!user) {
      throw new NotFoundException(`User "${userId}" not found`);
    }
    const email = String(user.email ?? '').toLowerCase().trim();
    if (email !== confirmEmail.toLowerCase().trim()) {
      throw new BadRequestException('Type the account email exactly to confirm removal.');
    }
    if (actorUserId && actorUserId === userId) {
      throw new BadRequestException('You cannot remove the account you are signed in with.');
    }
    await this.assertNotLastOperator(userId, String(user.role ?? ''));
    const removed = await this.purgeUserData(userId);
    await this.recordAudit('REMOVE_USER', 'USER', email);
    return { deleted: true, id: userId, email, removed };
  }

  async deleteUser(id: string) {
    if (!ObjectId.isValid(id)) {
      throw new BadRequestException('User id is not valid.');
    }
    const db = await this.mongo.getDb();
    const user = await db.collection('users').findOne({ _id: new ObjectId(id) });
    if (!user) {
      throw new NotFoundException(`User "${id}" not found`);
    }
    await this.assertNotLastOperator(id, String(user.role ?? ''));
    const removed = await this.purgeUserData(id);
    await this.recordAudit('DELETE_USER', 'USER', String(user.email ?? id));
    return { deleted: true, id, removed };
  }

  private async assertNotLastOperator(userId: string, role: string) {
    if (role !== 'ADMIN') return;
    const db = await this.mongo.getDb();
    const operators = await db
      .collection('users')
      .find({ role: 'ADMIN', isActive: { $ne: false } })
      .project({ _id: 1 })
      .toArray();
    const others = operators.filter((row) => row._id.toHexString() !== userId);
    if (others.length === 0) {
      throw new ConflictException('The last active admin account cannot be removed.');
    }
  }

  private async purgeUserData(userId: string) {
    const db = await this.mongo.getDb();
    const collections = [
      'user_economy_wallets',
      'user_started_courses',
      'user_course_time',
      'user_course_bookmarks',
      'user_lesson_free_passes',
      'user_course_subscriptions',
      'user_alphabet_progress',
      'user_reading_progress',
      'user_notification_states',
      'user_mistake_questions',
      'checkout_payments',
    ];
    const removed: Record<string, number> = {};
    for (const name of collections) {
      const result = await db.collection(name).deleteMany({ userId });
      removed[name] = result.deletedCount;
    }
    const userResult = await db.collection('users').deleteOne({ _id: new ObjectId(userId) });
    removed.users = userResult.deletedCount;
    return removed;
  }

  async listStudentEnrollments() {
    const db = await this.mongo.getDb();
    const [enrollments, users] = await Promise.all([
      db.collection('user_started_courses').find({}).sort({ updatedAt: -1 }).toArray(),
      db.collection('users').find({}).toArray(),
    ]);
    const userMap = new Map<string, { displayName: string; email: string }>();
    for (const u of users) {
      userMap.set(u._id.toHexString(), {
        displayName: String(u.displayName ?? 'Unknown'),
        email: String(u.email ?? ''),
      });
    }
    return enrollments.map((e) => {
      const uid = String(e.userId ?? '');
      const u = userMap.get(uid);
      return {
        id: e._id.toHexString(),
        userId: uid,
        studentName: u?.displayName ?? uid,
        studentEmail: u?.email ?? '',
        subCategoryId: String(e.subCategoryId ?? ''),
        subCategoryTitle: String(e.subCategoryTitle ?? ''),
        totalLevels: Number(e.totalLevels ?? 1),
        completedLevelNumbers: Array.isArray(e.completedLevelNumbers)
          ? e.completedLevelNumbers
          : [],
        lastLevelNumber: Number(e.lastLevelNumber ?? 1),
        xpEarned: Number(e.xpEarned ?? 0),
        updatedAt: e.updatedAt ? new Date(e.updatedAt as string | Date).toISOString() : '',
      };
    });
  }

  async resetStudentEnrollment(id: string) {
    const db = await this.mongo.getDb();
    const updated = await db.collection('user_started_courses').findOneAndUpdate(
      { _id: new ObjectId(id) },
      {
        $set: {
          completedLevelNumbers: [],
          lastLevelNumber: 1,
          xpEarned: 0,
          updatedAt: new Date(),
        },
      },
      { returnDocument: 'after' },
    );
    if (!updated) {
      throw new NotFoundException(`Enrollment "${id}" not found`);
    }
    await this.recordAudit('RESET_ENROLLMENT', 'ENROLLMENT', id);
    return { ...updated, id: updated._id.toHexString() };
  }

  async listStaffInvitations() {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('admin_staff_invitations')
      .find({})
      .sort({ createdAt: -1 })
      .toArray();
    return docs.map((d) => ({ ...d, id: d._id.toHexString() }));
  }

  async createStaffInvitation(dto: CreateStaffInvitationDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const token = randomBytes(16).toString('hex');
    const doc = {
      email: dto.email.toLowerCase().trim(),
      role: dto.role,
      note: dto.note ?? '',
      token,
      status: 'PENDING',
      expiresAt: expiresAt.toISOString(),
      createdAt: now.toISOString(),
    };
    const res = await db.collection('admin_staff_invitations').insertOne(doc);
    await this.recordAudit('CREATE_STAFF_INVITATION', 'STAFF_INVITATION', doc.email);
    return { ...doc, id: res.insertedId.toHexString() };
  }

  async revokeStaffInvitation(id: string) {
    const db = await this.mongo.getDb();
    const updated = await db
      .collection('admin_staff_invitations')
      .findOneAndUpdate(
        { _id: new ObjectId(id) },
        { $set: { status: 'REVOKED', updatedAt: new Date().toISOString() } },
        { returnDocument: 'after' },
      );
    if (!updated) {
      throw new NotFoundException(`Invitation "${id}" not found`);
    }
    await this.recordAudit('REVOKE_STAFF_INVITATION', 'STAFF_INVITATION', id);
    return { ...updated, id: updated._id.toHexString() };
  }

  async deleteStaffInvitation(id: string) {
    const db = await this.mongo.getDb();
    const res = await db.collection('admin_staff_invitations').deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Invitation "${id}" not found`);
    }
    return { deleted: true, id };
  }

  async listRolePolicies() {
    const db = await this.mongo.getDb();
    const col = db.collection('admin_role_policies');
    let docs = await col.find({}).toArray();
    if (docs.length === 0) {
      const now = new Date();
      const defaults = [
        {
          role: 'STUDENT',
          label: 'Student',
          description: 'Standard learner access to enrolled courses, exams, and personal progress.',
          permissions: ['courses.view', 'exams.play', 'theory.view', 'learning_paths.play'],
          updatedAt: now,
        },
        {
          role: 'TEACHER',
          label: 'Teacher',
          description:
            'Manage course levels, exams, theory documents, and inspect student progress.',
          permissions: [
            'courses.view',
            'courses.manage',
            'exams.manage',
            'theory.manage',
            'students.view',
          ],
          updatedAt: now,
        },
        {
          role: 'CONTENT_EDITOR',
          label: 'Content Creator',
          description: 'Author course categories, exams, theory guides, and learning paths.',
          permissions: [
            'courses.view',
            'courses.manage',
            'exams.manage',
            'theory.manage',
            'learning_paths.manage',
          ],
          updatedAt: now,
        },
        {
          role: 'REVIEWER',
          label: 'Reviewer',
          description: 'Review and approve published courses, exams, and translations.',
          permissions: ['courses.view', 'exams.review', 'theory.view', 'students.view'],
          updatedAt: now,
        },
        {
          role: 'ADMIN',
          label: 'Administrator',
          description: 'Full administrative control over courses, users, staff, and RBAC policies.',
          permissions: [
            'courses.view',
            'courses.manage',
            'exams.manage',
            'exams.review',
            'theory.manage',
            'learning_paths.manage',
            'students.view',
            'users.manage',
            'roles.manage',
          ],
          updatedAt: now,
        },
      ];
      await col.insertMany(defaults);
      docs = await col.find({}).toArray();
    }
    return docs.map((d) => ({ ...d, id: d._id.toHexString() }));
  }

  async saveRolePolicy(dto: SaveRolePolicyDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const roleKey = dto.role.toUpperCase().trim();
    const updated = await db.collection('admin_role_policies').findOneAndUpdate(
      { role: roleKey },
      {
        $set: {
          role: roleKey,
          label: dto.label,
          description: dto.description ?? '',
          permissions: dto.permissions ?? [],
          updatedAt: now,
        },
      },
      { upsert: true, returnDocument: 'after' },
    );
    await this.recordAudit('SAVE_ROLE_POLICY', 'ROLE_POLICY', roleKey);
    return updated ? { ...updated, id: updated._id.toHexString() } : dto;
  }

  async listCountries() {
    const db = await this.mongo.getDb();
    const col = db.collection('admin_countries');
    let docs = await col.find({}).sort({ displayOrder: 1, createdAt: 1 }).toArray();
    if (docs.length === 0) {
      const now = new Date();
      await col.insertMany(
        DEFAULT_COUNTRIES.map((c) => ({
          ...c,
          createdAt: now,
          updatedAt: now,
        })),
      );
      docs = await col.find({}).sort({ displayOrder: 1, createdAt: 1 }).toArray();
    }
    return docs.map((d) => ({
      id: d._id.toHexString(),
      code: String(d.code ?? '').toUpperCase(),
      name: String(d.name ?? ''),
      nativeName: String(d.nativeName ?? ''),
      tagline: String(d.tagline ?? ''),
      flagEmoji: String(d.flagEmoji ?? ''),
      accentColor: String(d.accentColor ?? '#7956CF'),
      isLocked: Boolean(d.isLocked),
      status: String(d.status ?? 'PUBLISHED'),
      displayOrder: Number(d.displayOrder ?? 0),
      createdAt: d.createdAt instanceof Date ? d.createdAt.toISOString() : new Date().toISOString(),
      updatedAt: d.updatedAt instanceof Date ? d.updatedAt.toISOString() : new Date().toISOString(),
    }));
  }

  async createCountry(dto: CreateCountryDto) {
    const db = await this.mongo.getDb();
    const col = db.collection('admin_countries');
    const code = dto.code.trim().toUpperCase();
    const existing = await col.findOne({ code });
    if (existing) {
      throw new ConflictException(`Country code "${code}" already exists.`);
    }
    const now = new Date();
    const count = await col.countDocuments({});
    const payload = {
      code,
      name: dto.name.trim(),
      nativeName: (dto.nativeName ?? '').trim(),
      tagline: (dto.tagline ?? '').trim(),
      flagEmoji: (dto.flagEmoji ?? '').trim(),
      accentColor: (dto.accentColor ?? '#7956CF').trim(),
      isLocked: dto.isLocked ?? false,
      status: (dto.status ?? 'PUBLISHED').toUpperCase(),
      displayOrder: dto.displayOrder ?? count + 1,
      createdAt: now,
      updatedAt: now,
    };
    const result = await col.insertOne(payload);
    await this.recordAudit('CREATE', 'COUNTRY', `${payload.name} (${code})`);
    return {
      ...payload,
      id: result.insertedId.toHexString(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
  }

  async updateCountry(id: string, dto: UpdateCountryDto) {
    const db = await this.mongo.getDb();
    const col = db.collection('admin_countries');
    let objectId: ObjectId;
    try {
      objectId = new ObjectId(id);
    } catch {
      throw new NotFoundException('Country not found.');
    }
    const existing = await col.findOne({ _id: objectId });
    if (!existing) {
      throw new NotFoundException('Country not found.');
    }

    const updatePayload: Record<string, unknown> = { updatedAt: new Date() };
    if (dto.code !== undefined) {
      const nextCode = dto.code.trim().toUpperCase();
      if (nextCode !== existing.code) {
        const duplicate = await col.findOne({ code: nextCode, _id: { $ne: objectId } });
        if (duplicate) {
          throw new ConflictException(`Country code "${nextCode}" already exists.`);
        }
      }
      updatePayload.code = nextCode;
    }
    if (dto.name !== undefined) updatePayload.name = dto.name.trim();
    if (dto.nativeName !== undefined) updatePayload.nativeName = dto.nativeName.trim();
    if (dto.tagline !== undefined) updatePayload.tagline = dto.tagline.trim();
    if (dto.flagEmoji !== undefined) updatePayload.flagEmoji = dto.flagEmoji.trim();
    if (dto.accentColor !== undefined) updatePayload.accentColor = dto.accentColor.trim();
    if (dto.isLocked !== undefined) updatePayload.isLocked = Boolean(dto.isLocked);
    if (dto.status !== undefined) updatePayload.status = dto.status.toUpperCase();
    if (dto.displayOrder !== undefined) updatePayload.displayOrder = Number(dto.displayOrder);

    const updated = await col.findOneAndUpdate(
      { _id: objectId },
      { $set: updatePayload },
      { returnDocument: 'after' },
    );
    if (!updated) {
      throw new NotFoundException('Country not found.');
    }
    await this.recordAudit('UPDATE', 'COUNTRY', `${updated.name} (${updated.code})`);
    return {
      id: updated._id.toHexString(),
      code: String(updated.code ?? '').toUpperCase(),
      name: String(updated.name ?? ''),
      nativeName: String(updated.nativeName ?? ''),
      tagline: String(updated.tagline ?? ''),
      flagEmoji: String(updated.flagEmoji ?? ''),
      accentColor: String(updated.accentColor ?? '#7956CF'),
      isLocked: Boolean(updated.isLocked),
      status: String(updated.status ?? 'PUBLISHED'),
      displayOrder: Number(updated.displayOrder ?? 0),
      createdAt:
        updated.createdAt instanceof Date
          ? updated.createdAt.toISOString()
          : new Date().toISOString(),
      updatedAt:
        updated.updatedAt instanceof Date
          ? updated.updatedAt.toISOString()
          : new Date().toISOString(),
    };
  }

  async deleteCountry(id: string) {
    const db = await this.mongo.getDb();
    let objectId: ObjectId;
    try {
      objectId = new ObjectId(id);
    } catch {
      throw new NotFoundException('Country not found.');
    }
    const existing = await db.collection('admin_countries').findOne({ _id: objectId });
    if (!existing) {
      throw new NotFoundException('Country not found.');
    }
    await db.collection('admin_countries').deleteOne({ _id: objectId });
    await this.recordAudit('DELETE', 'COUNTRY', `${existing.name} (${existing.code})`);
    return { deleted: true, id };
  }

  async listAlphabetPractices(countryCode?: string) {
    const db = await this.mongo.getDb();
    const filter: Record<string, unknown> = {};
    if (countryCode) {
      filter.countryCode = countryCode.trim().toUpperCase();
    }
    const docs = await db
      .collection('admin_foundation_alphabet')
      .find(filter)
      .sort({ displayOrder: 1, createdAt: 1, _id: 1 })
      .toArray();
    return docs.map((d) => ({
      ...d,
      id: d._id.toHexString(),
      tilesPerRow: Math.min(12, Math.max(1, Number(d.tilesPerRow) || 5)),
      subTopics: Array.isArray(d.subTopics) ? d.subTopics : [],
      lessonArrangements:
        d.lessonArrangements && typeof d.lessonArrangements === 'object'
          ? d.lessonArrangements
          : {},
      characters: Array.isArray(d.characters) ? d.characters : [],
    }));
  }

  async saveAlphabetPractice(dto: SaveAlphabetPracticeDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const categoryId = (dto.categoryId ?? '').trim();
    const courseId = (dto.courseId ?? '').trim();
    if (!categoryId && !courseId) {
      throw new BadRequestException(
        'Please select a Course Category or Course before creating an Alphabet Practice.',
      );
    }

    let resolvedCategoryTitle = (dto.categoryTitle ?? '').trim();
    let resolvedCategoryRoute = (dto.categoryRoute ?? '').trim();
    if (categoryId && ObjectId.isValid(categoryId)) {
      const catDoc = await db
        .collection('admin_course_categories')
        .findOne({ _id: new ObjectId(categoryId) });
      if (catDoc) {
        if (catDoc.title) resolvedCategoryTitle = String(catDoc.title).trim();
        if (catDoc.ctaLink) {
          const rawLink = String(catDoc.ctaLink).trim();
          const withSlash = rawLink.startsWith('/') ? rawLink : `/${rawLink}`;
          resolvedCategoryRoute =
            withSlash.length > 1 ? withSlash.replace(/\/+$/, '').toLowerCase() : withSlash;
        }
      }
    }

    const cleanTitle = dto.title.trim();
    const cleanDesc = (dto.description ?? '').trim();
    const doc = {
      countryCode: dto.countryCode.trim().toUpperCase(),
      categoryId,
      categoryTitle: resolvedCategoryTitle,
      categoryRoute: resolvedCategoryRoute,
      courseId,
      courseTitle: (dto.courseTitle ?? '').trim(),
      scriptName: dto.scriptName.trim(),
      scriptBadge: (dto.scriptBadge ?? '').trim(),
      title: cleanTitle,
      description: cleanDesc,
      cardTitle: (dto.cardTitle ?? '').trim() || cleanTitle,
      cardBadge: (dto.cardBadge ?? '').trim() || `Foundation • ${dto.scriptName.trim()}`,
      cardDescription: (dto.cardDescription ?? '').trim() || cleanDesc,
      cardCtaText: (dto.cardCtaText ?? '').trim() || `Start ${dto.scriptName.trim()} Practice`,
      cardCtaLink: (dto.cardCtaLink ?? '').trim(),
      ttsLocale: (dto.ttsLocale ?? 'ja-JP').trim(),
      accentColor: dto.accentColor ?? '#58CC02',
      xpReward: Math.max(5, Number(dto.xpReward) || 15),
      displayOrder: Math.max(1, Number(dto.displayOrder) || 1),
      tilesPerRow: Math.min(12, Math.max(1, Number(dto.tilesPerRow) || 5)),
      status: dto.status ?? 'PUBLISHED',
      subTopics: Array.isArray(dto.subTopics) ? dto.subTopics : [],
      ...(dto.lessonArrangements && typeof dto.lessonArrangements === 'object'
        ? { lessonArrangements: dto.lessonArrangements }
        : {}),
      characters: Array.isArray(dto.characters) ? dto.characters : [],
      updatedAt: now,
    };

    const desiredOrder = Math.max(1, Number(dto.displayOrder) || 1);
    const col = db.collection('admin_foundation_alphabet');
    let savedDoc: Record<string, unknown> & { id: string };

    if (dto.id && ObjectId.isValid(dto.id)) {
      const updated = await col.findOneAndUpdate(
        { _id: new ObjectId(dto.id) },
        { $set: doc },
        { returnDocument: 'after' },
      );
      if (updated) {
        await this.recordAudit('UPDATE_ALPHABET_PRACTICE', 'FOUNDATION_ALPHABET', doc.title);
        savedDoc = { ...updated, id: updated._id.toHexString() };
      } else {
        const res = await col.insertOne({
          lessonArrangements: {},
          ...doc,
          createdAt: now,
        });
        await this.recordAudit('CREATE_ALPHABET_PRACTICE', 'FOUNDATION_ALPHABET', doc.title);
        savedDoc = { ...doc, id: res.insertedId.toHexString() };
      }
    } else {
      const res = await col.insertOne({
        lessonArrangements: {},
        ...doc,
        createdAt: now,
      });
      await this.recordAudit('CREATE_ALPHABET_PRACTICE', 'FOUNDATION_ALPHABET', doc.title);
      savedDoc = { ...doc, id: res.insertedId.toHexString() };
    }

    // Normalize displayOrder across all alphabet cards so the saved card sits at desiredOrder without ties
    const allDocs = await col
      .find({}, { projection: { _id: 1, displayOrder: 1 } })
      .sort({ displayOrder: 1, createdAt: 1, _id: 1 })
      .toArray();
    const others = allDocs.filter((d) => d._id.toHexString() !== savedDoc.id);
    const targetIdx = Math.min(Math.max(0, desiredOrder - 1), others.length);
    const ordered = [
      ...others.slice(0, targetIdx),
      { _id: new ObjectId(savedDoc.id), displayOrder: desiredOrder },
      ...others.slice(targetIdx),
    ];
    const normalizeOps = ordered
      .map((d, idx) => ({ id: d._id, nextOrder: idx + 1, prevOrder: Number(d.displayOrder) }))
      .filter((entry) => entry.prevOrder !== entry.nextOrder)
      .map((entry) => ({
        updateOne: {
          filter: { _id: entry.id },
          update: { $set: { displayOrder: entry.nextOrder } },
        },
      }));
    if (normalizeOps.length > 0) {
      await col.bulkWrite(normalizeOps);
    }
    savedDoc.displayOrder = targetIdx + 1;
    return savedDoc;
  }

  async reorderAlphabetPractices(dto: ReorderAlphabetPracticesDto) {
    const db = await this.mongo.getDb();
    const col = db.collection('admin_foundation_alphabet');
    const validIds = (dto.orderedIds ?? []).filter((id) => ObjectId.isValid(id));
    if (validIds.length === 0) {
      return this.listAlphabetPractices();
    }

    const ops = validIds.map((id, idx) => ({
      updateOne: {
        filter: { _id: new ObjectId(id) },
        update: {
          $set: {
            displayOrder: idx + 1,
          },
        },
      },
    }));

    await col.bulkWrite(ops);
    await this.recordAudit(
      'REORDER_ALPHABET_PRACTICE',
      'FOUNDATION_ALPHABET',
      `Reordered ${validIds.length} alphabet cards`,
    );
    return this.listAlphabetPractices();
  }

  async deleteAlphabetPractice(id: string) {
    const db = await this.mongo.getDb();
    if (!ObjectId.isValid(id)) {
      throw new NotFoundException(`Alphabet practice "${id}" not found`);
    }
    const res = await db
      .collection('admin_foundation_alphabet')
      .deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Alphabet practice "${id}" not found`);
    }
    await this.recordAudit('DELETE_ALPHABET_PRACTICE', 'FOUNDATION_ALPHABET', id);
    return { deleted: true, id };
  }

  async saveAlphabetLessonArrangements(dto: SaveAlphabetLessonArrangementDto) {
    const db = await this.mongo.getDb();
    if (!ObjectId.isValid(dto.practiceId)) {
      throw new NotFoundException(`Alphabet practice "${dto.practiceId}" not found`);
    }
    const now = new Date();
    const updated = await db.collection('admin_foundation_alphabet').findOneAndUpdate(
      { _id: new ObjectId(dto.practiceId) },
      {
        $set: {
          lessonArrangements: dto.lessonArrangements ?? {},
          updatedAt: now,
        },
      },
      { returnDocument: 'after' },
    );
    if (!updated) {
      throw new NotFoundException(`Alphabet practice "${dto.practiceId}" not found`);
    }
    await this.recordAudit(
      'UPDATE_ALPHABET_LESSON_ARRANGER',
      'FOUNDATION_ALPHABET',
      String(updated.title ?? dto.practiceId),
    );
    return {
      ...updated,
      id: updated._id.toHexString(),
    };
  }

  async listReadingPractices(countryCode?: string) {
    const db = await this.mongo.getDb();
    const filter: Record<string, unknown> = {};
    if (countryCode) {
      filter.countryCode = countryCode.trim().toUpperCase();
    }
    const docs = await db
      .collection('admin_foundation_reading')
      .find(filter)
      .sort({ displayOrder: 1, updatedAt: -1 })
      .toArray();
    return docs.map((d) => ({
      ...d,
      id: d._id.toHexString(),
      passThreshold: Math.min(100, Math.max(50, Number(d.passThreshold) || 80)),
      acceptedVariants: Array.isArray(d.acceptedVariants)
        ? d.acceptedVariants.map((v) => String(v)).filter(Boolean)
        : [],
      vocabulary: Array.isArray(d.vocabulary) ? d.vocabulary : [],
      questions: Array.isArray(d.questions) ? d.questions : [],
    }));
  }

  async saveReadingPractice(dto: SaveReadingPracticeDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const doc = {
      countryCode: dto.countryCode.trim().toUpperCase(),
      levelLabel: (dto.levelLabel ?? 'Foundation Level 1').trim(),
      title: dto.title.trim(),
      passageText: dto.passageText.trim(),
      phoneticGuide: (dto.phoneticGuide ?? '').trim(),
      translationText: (dto.translationText ?? '').trim(),
      ttsLocale: (dto.ttsLocale ?? 'ja-JP').trim(),
      accentColor: dto.accentColor ?? '#0B5FFF',
      xpReward: Math.max(5, Number(dto.xpReward) || 20),
      displayOrder: Math.max(1, Number(dto.displayOrder) || 1),
      passThreshold: Math.min(100, Math.max(50, Number(dto.passThreshold) || 80)),
      acceptedVariants: Array.isArray(dto.acceptedVariants)
        ? dto.acceptedVariants.map((v) => String(v).trim()).filter(Boolean)
        : [],
      status: dto.status ?? 'PUBLISHED',
      vocabulary: Array.isArray(dto.vocabulary) ? dto.vocabulary : [],
      questions: Array.isArray(dto.questions) ? dto.questions : [],
      updatedAt: now,
    };

    const col = db.collection('admin_foundation_reading');
    if (dto.id && ObjectId.isValid(dto.id)) {
      const updated = await col.findOneAndUpdate(
        { _id: new ObjectId(dto.id) },
        { $set: doc },
        { returnDocument: 'after' },
      );
      if (updated) {
        await this.recordAudit('UPDATE_READING_PRACTICE', 'FOUNDATION_READING', doc.title);
        return { ...updated, id: updated._id.toHexString() };
      }
    }

    const res = await col.insertOne({ ...doc, createdAt: now });
    await this.recordAudit('CREATE_READING_PRACTICE', 'FOUNDATION_READING', doc.title);
    return { ...doc, id: res.insertedId.toHexString() };
  }

  async deleteReadingPractice(id: string) {
    const db = await this.mongo.getDb();
    if (!ObjectId.isValid(id)) {
      throw new NotFoundException(`Reading practice "${id}" not found`);
    }
    const res = await db
      .collection('admin_foundation_reading')
      .deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Reading practice "${id}" not found`);
    }
    await this.recordAudit('DELETE_READING_PRACTICE', 'FOUNDATION_READING', id);
    return { deleted: true, id };
  }

  async listVocabularyBanks() {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('admin_vocabulary_banks')
      .find({})
      .sort({ updatedAt: -1 })
      .toArray();
    return docs.map((d) => ({
      id: d._id.toHexString(),
      categoryId: String(d.categoryId ?? ''),
      categoryTitle: String(d.categoryTitle ?? ''),
      subCategoryId: String(d.subCategoryId ?? ''),
      subCategoryTitle: String(d.subCategoryTitle ?? ''),
      title: String(d.title ?? ''),
      description: String(d.description ?? ''),
      ttsLocale: String(d.ttsLocale ?? 'ja-JP'),
      accentColor: String(d.accentColor ?? '#0B5FFF'),
      topics: Array.isArray(d.topics) ? d.topics : [],
      status: String(d.status ?? 'PUBLISHED'),
      updatedAt: d.updatedAt ? new Date(d.updatedAt as string | Date).toISOString() : '',
    }));
  }

  async saveVocabularyBank(dto: SaveVocabularyBankDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const categoryId = dto.categoryId.trim();
    const subCategoryId = (dto.subCategoryId ?? '').trim();
    if (!categoryId) {
      throw new BadRequestException('Please select a Course Category first.');
    }

    let categoryTitle = (dto.categoryTitle ?? '').trim();
    let subCategoryTitle = (dto.subCategoryTitle ?? '').trim();

    if (ObjectId.isValid(categoryId) && !categoryTitle) {
      const catDoc = await db
        .collection('admin_course_categories')
        .findOne({ _id: new ObjectId(categoryId) });
      if (catDoc?.title) {
        categoryTitle = String(catDoc.title).trim();
      }
    }

    if (subCategoryId && !subCategoryTitle) {
      const pageDoc = await db
        .collection('admin_category_pages')
        .findOne({ 'subCategories.id': subCategoryId });
      if (pageDoc && Array.isArray(pageDoc.subCategories)) {
        const matched = (pageDoc.subCategories as Array<Record<string, unknown>>).find(
          (s) => String(s.id ?? '') === subCategoryId,
        );
        if (matched?.title) {
          subCategoryTitle = String(matched.title).trim();
        }
      }
    }

    const doc = {
      categoryId,
      categoryTitle,
      subCategoryId,
      subCategoryTitle,
      title: dto.title.trim(),
      description: (dto.description ?? '').trim(),
      ttsLocale: (dto.ttsLocale ?? 'ja-JP').trim() || 'ja-JP',
      accentColor: (dto.accentColor ?? '#0B5FFF').trim() || '#0B5FFF',
      topics: Array.isArray(dto.topics) ? dto.topics : [],
      status: dto.status ?? 'PUBLISHED',
      updatedAt: now,
    };

    const col = db.collection('admin_vocabulary_banks');

    if (dto.id && ObjectId.isValid(dto.id)) {
      const updated = await col.findOneAndUpdate(
        { _id: new ObjectId(dto.id) },
        { $set: doc },
        { returnDocument: 'after' },
      );
      if (updated) {
        await col.deleteMany({
          categoryId,
          subCategoryId,
          _id: { $ne: updated._id },
        });
        await this.recordAudit('UPDATE_VOCABULARY_BANK', 'VOCABULARY_BANK', doc.title);
        return {
          ...doc,
          id: updated._id.toHexString(),
          updatedAt: now.toISOString(),
        };
      }
    }

    const existing = await col.findOne({ categoryId, subCategoryId }, { sort: { updatedAt: -1 } });
    if (existing) {
      await col.updateOne({ _id: existing._id }, { $set: doc });
      await col.deleteMany({
        categoryId,
        subCategoryId,
        _id: { $ne: existing._id },
      });
      await this.recordAudit('UPDATE_VOCABULARY_BANK', 'VOCABULARY_BANK', doc.title);
      return {
        ...doc,
        id: existing._id.toHexString(),
        updatedAt: now.toISOString(),
      };
    }

    const res = await col.insertOne({ ...doc, createdAt: now });
    await this.recordAudit('CREATE_VOCABULARY_BANK', 'VOCABULARY_BANK', doc.title);
    return {
      ...doc,
      id: res.insertedId.toHexString(),
      updatedAt: now.toISOString(),
    };
  }

  async deleteVocabularyBank(id: string) {
    const db = await this.mongo.getDb();
    if (!ObjectId.isValid(id)) {
      throw new NotFoundException(`Vocabulary bank "${id}" not found`);
    }
    const res = await db
      .collection('admin_vocabulary_banks')
      .deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Vocabulary bank "${id}" not found`);
    }
    await this.recordAudit('DELETE_VOCABULARY_BANK', 'VOCABULARY_BANK', id);
    return { deleted: true, id };
  }

  async listKanjiBanks() {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('admin_kanji_banks')
      .find({})
      .sort({ updatedAt: -1 })
      .toArray();
    return docs.map((d) => ({
      id: d._id.toHexString(),
      categoryId: String(d.categoryId ?? ''),
      categoryTitle: String(d.categoryTitle ?? ''),
      subCategoryId: String(d.subCategoryId ?? ''),
      subCategoryTitle: String(d.subCategoryTitle ?? ''),
      title: String(d.title ?? ''),
      description: String(d.description ?? ''),
      ttsLocale: String(d.ttsLocale ?? 'ja-JP'),
      accentColor: String(d.accentColor ?? '#7C3AED'),
      chapters: Array.isArray(d.chapters) ? d.chapters : [],
      status: String(d.status ?? 'PUBLISHED'),
      updatedAt: d.updatedAt ? new Date(d.updatedAt as string | Date).toISOString() : '',
    }));
  }

  async saveKanjiBank(dto: SaveKanjiBankDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const categoryId = dto.categoryId.trim();
    const subCategoryId = (dto.subCategoryId ?? '').trim();
    if (!categoryId) {
      throw new BadRequestException('Please select a Course Category first.');
    }

    let categoryTitle = (dto.categoryTitle ?? '').trim();
    let subCategoryTitle = (dto.subCategoryTitle ?? '').trim();

    if (ObjectId.isValid(categoryId) && !categoryTitle) {
      const catDoc = await db
        .collection('admin_course_categories')
        .findOne({ _id: new ObjectId(categoryId) });
      if (catDoc?.title) {
        categoryTitle = String(catDoc.title).trim();
      }
    }

    if (subCategoryId && !subCategoryTitle) {
      const pageDoc = await db
        .collection('admin_category_pages')
        .findOne({ 'subCategories.id': subCategoryId });
      if (pageDoc && Array.isArray(pageDoc.subCategories)) {
        const matched = (pageDoc.subCategories as Array<Record<string, unknown>>).find(
          (s) => String(s.id ?? '') === subCategoryId,
        );
        if (matched?.title) {
          subCategoryTitle = String(matched.title).trim();
        }
      }
    }

    const doc = {
      categoryId,
      categoryTitle,
      subCategoryId,
      subCategoryTitle,
      title: dto.title.trim(),
      description: (dto.description ?? '').trim(),
      ttsLocale: (dto.ttsLocale ?? 'ja-JP').trim() || 'ja-JP',
      accentColor: (dto.accentColor ?? '#7C3AED').trim() || '#7C3AED',
      chapters: Array.isArray(dto.chapters) ? dto.chapters : [],
      status: dto.status ?? 'PUBLISHED',
      updatedAt: now,
    };

    const col = db.collection('admin_kanji_banks');

    if (dto.id && ObjectId.isValid(dto.id)) {
      const updated = await col.findOneAndUpdate(
        { _id: new ObjectId(dto.id) },
        { $set: doc },
        { returnDocument: 'after' },
      );
      if (updated) {
        await col.deleteMany({
          categoryId,
          subCategoryId,
          _id: { $ne: updated._id },
        });
        await this.recordAudit('UPDATE_KANJI_BANK', 'KANJI_BANK', doc.title);
        return {
          ...doc,
          id: updated._id.toHexString(),
          updatedAt: now.toISOString(),
        };
      }
    }

    const existing = await col.findOne({ categoryId, subCategoryId }, { sort: { updatedAt: -1 } });
    if (existing) {
      await col.updateOne({ _id: existing._id }, { $set: doc });
      await col.deleteMany({
        categoryId,
        subCategoryId,
        _id: { $ne: existing._id },
      });
      await this.recordAudit('UPDATE_KANJI_BANK', 'KANJI_BANK', doc.title);
      return {
        ...doc,
        id: existing._id.toHexString(),
        updatedAt: now.toISOString(),
      };
    }

    const res = await col.insertOne({ ...doc, createdAt: now });
    await this.recordAudit('CREATE_KANJI_BANK', 'KANJI_BANK', doc.title);
    return {
      ...doc,
      id: res.insertedId.toHexString(),
      updatedAt: now.toISOString(),
    };
  }

  async deleteKanjiBank(id: string) {
    const db = await this.mongo.getDb();
    if (!ObjectId.isValid(id)) {
      throw new NotFoundException(`Kanji bank "${id}" not found`);
    }
    const res = await db.collection('admin_kanji_banks').deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Kanji bank "${id}" not found`);
    }
    await this.recordAudit('DELETE_KANJI_BANK', 'KANJI_BANK', id);
    return { deleted: true, id };
  }

  async getEconomyConfig() {
    const db = await this.mongo.getDb();
    const doc = await db.collection('admin_economy_config').findOne({ key: 'GLOBAL' });
    return {
      maxHearts: Math.max(1, Number(doc?.maxHearts ?? 5)),
      refillMinutesPerHeart: Math.max(1, Number(doc?.refillMinutesPerHeart ?? 30)),
      welcomeGems: Math.max(0, Number(doc?.welcomeGems ?? 250)),
      gemCostOneHeart: Math.max(1, Number(doc?.gemCostOneHeart ?? 100)),
      gemCostFullRefill: Math.max(1, Number(doc?.gemCostFullRefill ?? 350)),
      gemCostUnlimited24h: Math.max(1, Number(doc?.gemCostUnlimited24h ?? 600)),
      gemRewardLessonComplete: Math.max(0, Number(doc?.gemRewardLessonComplete ?? 15)),
      gemRewardPerfectBonus: Math.max(0, Number(doc?.gemRewardPerfectBonus ?? 10)),
      gemRewardChest: Math.max(0, Number(doc?.gemRewardChest ?? 50)),
      practiceQuestionsPerHeart: Math.max(1, Number(doc?.practiceQuestionsPerHeart ?? 5)),
      gemCostStreakFreeze: Math.max(1, Number(doc?.gemCostStreakFreeze ?? 200)),
      maxStreakFreezes: Math.max(1, Number(doc?.maxStreakFreezes ?? 2)),
      gemRewardDailyGoalMet: Math.max(0, Number(doc?.gemRewardDailyGoalMet ?? 20)),
      gemRewardStreakMilestone7: Math.max(0, Number(doc?.gemRewardStreakMilestone7 ?? 50)),
      dailyGemGiftEnabled: doc?.dailyGemGiftEnabled !== false,
      dailyGemGiftAmount: Math.max(0, Number(doc?.dailyGemGiftAmount ?? 20)),
      heartsOnLevelComplete: Math.max(0, Number(doc?.heartsOnLevelComplete ?? 4)),
      dailyPracticeRewards: normalizeDailyPracticeRewards(doc?.dailyPracticeRewards),
      updatedAt: doc?.updatedAt ? new Date(doc.updatedAt as string | Date).toISOString() : '',
    };
  }

  async saveEconomyConfig(dto: SaveEconomyConfigDto) {
    const db = await this.mongo.getDb();
    const current = await this.getEconomyConfig();
    const now = new Date();
    const next = {
      key: 'GLOBAL',
      maxHearts: Math.max(1, Number(dto.maxHearts ?? current.maxHearts)),
      refillMinutesPerHeart: Math.max(
        1,
        Number(dto.refillMinutesPerHeart ?? current.refillMinutesPerHeart),
      ),
      welcomeGems: Math.max(0, Number(dto.welcomeGems ?? current.welcomeGems)),
      gemCostOneHeart: Math.max(1, Number(dto.gemCostOneHeart ?? current.gemCostOneHeart)),
      gemCostFullRefill: Math.max(1, Number(dto.gemCostFullRefill ?? current.gemCostFullRefill)),
      gemCostUnlimited24h: Math.max(
        1,
        Number(dto.gemCostUnlimited24h ?? current.gemCostUnlimited24h),
      ),
      gemRewardLessonComplete: Math.max(
        0,
        Number(dto.gemRewardLessonComplete ?? current.gemRewardLessonComplete),
      ),
      gemRewardPerfectBonus: Math.max(
        0,
        Number(dto.gemRewardPerfectBonus ?? current.gemRewardPerfectBonus),
      ),
      gemRewardChest: Math.max(0, Number(dto.gemRewardChest ?? current.gemRewardChest)),
      practiceQuestionsPerHeart: Math.max(
        1,
        Number(dto.practiceQuestionsPerHeart ?? current.practiceQuestionsPerHeart),
      ),
      gemCostStreakFreeze: Math.max(
        1,
        Number(dto.gemCostStreakFreeze ?? current.gemCostStreakFreeze),
      ),
      maxStreakFreezes: Math.max(
        1,
        Number(dto.maxStreakFreezes ?? current.maxStreakFreezes),
      ),
      gemRewardDailyGoalMet: Math.max(
        0,
        Number(dto.gemRewardDailyGoalMet ?? current.gemRewardDailyGoalMet),
      ),
      gemRewardStreakMilestone7: Math.max(
        0,
        Number(dto.gemRewardStreakMilestone7 ?? current.gemRewardStreakMilestone7),
      ),
      dailyGemGiftEnabled:
        dto.dailyGemGiftEnabled === undefined
          ? current.dailyGemGiftEnabled
          : Boolean(dto.dailyGemGiftEnabled),
      dailyGemGiftAmount: Math.max(0, Number(dto.dailyGemGiftAmount ?? current.dailyGemGiftAmount)),
      heartsOnLevelComplete: Math.max(
        0,
        Number(dto.heartsOnLevelComplete ?? current.heartsOnLevelComplete),
      ),
      dailyPracticeRewards:
        dto.dailyPracticeRewards !== undefined
          ? normalizeDailyPracticeRewards(dto.dailyPracticeRewards)
          : current.dailyPracticeRewards,
      updatedAt: now,
    };

    await db
      .collection('admin_economy_config')
      .updateOne({ key: 'GLOBAL' }, { $set: next }, { upsert: true });
    await this.recordAudit('UPDATE_ECONOMY_CONFIG', 'ECONOMY_CONFIG', 'Hearts & Gems Economy');
    return {
      ...next,
      updatedAt: now.toISOString(),
    };
  }

  private getLeaderboardWeekWindow(now = new Date()) {
    const dayOfWeek = now.getDay(); // 0=Sun..6=Sat
    const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + diffToMon,
      0,
      0,
      0,
      0,
    );
    const sundayEnd = new Date(
      monday.getFullYear(),
      monday.getMonth(),
      monday.getDate() + 6,
      23,
      59,
      59,
      999,
    );
    const fmt = (dt: Date) => {
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const d = String(dt.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    };
    const weekDateKeys: string[] = [];
    for (let i = 0; i < 7; i += 1) {
      weekDateKeys.push(
        fmt(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)),
      );
    }
    const weekKey = fmt(monday);
    const secondsRemaining = Math.max(
      0,
      Math.floor((sundayEnd.getTime() - now.getTime()) / 1000),
    );
    return {
      weekKey,
      weekDateKeys,
      weekStartsAt: monday.toISOString(),
      weekEndsAt: sundayEnd.toISOString(),
      secondsRemaining,
    };
  }

  async getLeaderboardConfig() {
    const db = await this.mongo.getDb();
    const doc = await db.collection('admin_leaderboard_config').findOne({ key: 'GLOBAL' });
    return {
      promotionZoneCount: Math.max(1, Number(doc?.promotionZoneCount ?? 10)),
      demotionZoneCount: Math.max(0, Number(doc?.demotionZoneCount ?? 5)),
      gemPrizeRank1: Math.max(0, Number(doc?.gemPrizeRank1 ?? 150)),
      gemPrizeRank2: Math.max(0, Number(doc?.gemPrizeRank2 ?? 100)),
      gemPrizeRank3: Math.max(0, Number(doc?.gemPrizeRank3 ?? 60)),
      gemPrizePromotion: Math.max(0, Number(doc?.gemPrizePromotion ?? 25)),
      lastSettledAt: doc?.lastSettledAt
        ? new Date(doc.lastSettledAt as string | Date).toISOString()
        : '',
      updatedAt: doc?.updatedAt ? new Date(doc.updatedAt as string | Date).toISOString() : '',
    };
  }

  async saveLeaderboardConfig(dto: SaveLeaderboardConfigDto) {
    const db = await this.mongo.getDb();
    const current = await this.getLeaderboardConfig();
    const now = new Date();
    const next = {
      key: 'GLOBAL',
      promotionZoneCount: Math.max(
        1,
        Number(dto.promotionZoneCount ?? current.promotionZoneCount),
      ),
      demotionZoneCount: Math.max(
        0,
        Number(dto.demotionZoneCount ?? current.demotionZoneCount),
      ),
      gemPrizeRank1: Math.max(0, Number(dto.gemPrizeRank1 ?? current.gemPrizeRank1)),
      gemPrizeRank2: Math.max(0, Number(dto.gemPrizeRank2 ?? current.gemPrizeRank2)),
      gemPrizeRank3: Math.max(0, Number(dto.gemPrizeRank3 ?? current.gemPrizeRank3)),
      gemPrizePromotion: Math.max(
        0,
        Number(dto.gemPrizePromotion ?? current.gemPrizePromotion),
      ),
      updatedAt: now,
    };
    await db
      .collection('admin_leaderboard_config')
      .updateOne({ key: 'GLOBAL' }, { $set: next }, { upsert: true });
    await this.recordAudit(
      'UPDATE_LEADERBOARD_CONFIG',
      'LEADERBOARD_CONFIG',
      'Weekly Leagues & Leaderboards',
    );
    return this.getLeaderboardConfig();
  }

  async getAdminLeaderboardsOverview() {
    const db = await this.mongo.getDb();
    const config = await this.getLeaderboardConfig();
    const weekWindow = this.getLeaderboardWeekWindow();
    const weekStartMs = new Date(weekWindow.weekStartsAt).getTime();
    const tiers = ['BRONZE', 'SILVER', 'GOLD', 'SAPPHIRE', 'DIAMOND'] as const;

    const [usersDocs, walletDocs, startedDocs, alphaDocs, readingDocs] = await Promise.all([
      db.collection('users').find({ role: 'STUDENT', isActive: { $ne: false } }).toArray(),
      db.collection('user_economy_wallets').find({}).toArray(),
      db.collection('user_started_courses').find({}).toArray(),
      db.collection('user_alphabet_progress').find({}).toArray(),
      db.collection('user_reading_progress').find({}).toArray(),
    ]);

    const walletByUid = new Map<string, Record<string, unknown>>();
    for (const w of walletDocs) {
      walletByUid.set(String(w.userId ?? ''), w as Record<string, unknown>);
    }

    // Aggregate real progress XP updated during this week per student
    const progressWeeklyXpByUid = new Map<string, number>();
    const addWeekProgress = (docsList: Array<Record<string, unknown>>) => {
      for (const item of docsList) {
        const uid = String(item.userId ?? '');
        const xpVal = Math.max(0, Number(item.xpEarned ?? 0));
        const updatedMs = item.updatedAt
          ? new Date(item.updatedAt as string | Date).getTime()
          : 0;
        if (uid && xpVal > 0 && updatedMs >= weekStartMs) {
          progressWeeklyXpByUid.set(uid, (progressWeeklyXpByUid.get(uid) ?? 0) + xpVal);
        }
      }
    };
    addWeekProgress(startedDocs as Array<Record<string, unknown>>);
    addWeekProgress(alphaDocs as Array<Record<string, unknown>>);
    addWeekProgress(readingDocs as Array<Record<string, unknown>>);

    const participants = usersDocs.map((u) => {
      const uid = u._id.toHexString();
      const w = walletByUid.get(uid);
      const rawTier = String(w?.leagueTier ?? 'BRONZE').toUpperCase();
      const leagueTier = (tiers as readonly string[]).includes(rawTier)
        ? (rawTier as (typeof tiers)[number])
        : 'BRONZE';
      const dailyMap =
        w?.dailyXpByDate && typeof w.dailyXpByDate === 'object'
          ? (w.dailyXpByDate as Record<string, unknown>)
          : {};
      let dailyWeekSum = 0;
      for (const dk of weekWindow.weekDateKeys) {
        dailyWeekSum += Math.max(0, Number(dailyMap[dk] ?? 0));
      }
      const weeklyXp = Math.max(dailyWeekSum, progressWeeklyXpByUid.get(uid) ?? 0);
      return {
        userId: uid,
        displayName: String(u.displayName || u.email || 'Student'),
        email: String(u.email ?? ''),
        targetTrack: String(u.targetTrack ?? 'JLPT_N5'),
        leagueTier,
        weeklyXp,
        currentStreak: Math.max(0, Number(w?.currentStreak ?? 0)),
        gems: Math.max(0, Number(w?.gems ?? 0)),
        optIn: w?.leaderboardOptIn !== false,
      };
    });

    const tierStats = tiers.map((tier) => {
      const inTier = participants
        .filter((p) => p.leagueTier === tier && p.optIn)
        .sort((a, b) => b.weeklyXp - a.weeklyXp);
      return {
        tier,
        realStudentCount: inTier.length,
        topStudents: inTier.slice(0, 15),
      };
    });

    return {
      config,
      weekWindow,
      tierStats,
      participants: participants.sort((a, b) => b.weeklyXp - a.weeklyXp),
    };
  }

  async updateUserLeagueTier(dto: UpdateUserLeagueTierDto) {
    const db = await this.mongo.getDb();
    const validTiers = ['BRONZE', 'SILVER', 'GOLD', 'SAPPHIRE', 'DIAMOND'] as const;
    const nextTier = validTiers.includes(dto.leagueTier) ? dto.leagueTier : 'BRONZE';
    const now = new Date();
    await db.collection('user_economy_wallets').updateOne(
      { userId: dto.userId.trim() },
      {
        $set: { leagueTier: nextTier, updatedAt: now },
        $setOnInsert: { createdAt: now, hearts: 5, gems: 250 },
      },
      { upsert: true },
    );
    await this.recordAudit('UPDATE_USER_LEAGUE', 'LEADERBOARD', `${dto.userId} -> ${nextTier}`);
    return { userId: dto.userId.trim(), leagueTier: nextTier };
  }

  async settleWeeklyLeaguesNow() {
    const db = await this.mongo.getDb();
    const config = await this.getLeaderboardConfig();
    const weekWindow = this.getLeaderboardWeekWindow();
    const tiers = ['BRONZE', 'SILVER', 'GOLD', 'SAPPHIRE', 'DIAMOND'] as const;
    const now = new Date();

    const [usersDocs, walletDocs] = await Promise.all([
      db.collection('users').find({ role: 'STUDENT' }).toArray(),
      db.collection('user_economy_wallets').find({}).toArray(),
    ]);

    const walletByUid = new Map<string, Record<string, unknown>>();
    for (const w of walletDocs) {
      walletByUid.set(String(w.userId ?? ''), w as Record<string, unknown>);
    }

    let promotedCount = 0;
    let demotedCount = 0;
    let gemsAwardedTotal = 0;

    for (let tIdx = 0; tIdx < tiers.length; tIdx += 1) {
      const tier = tiers[tIdx];
      if (!tier) continue;

      const realInTier = usersDocs
        .map((u) => {
          const uid = u._id.toHexString();
          const w = walletByUid.get(uid);
          const rawTier = String(w?.leagueTier ?? 'BRONZE').toUpperCase();
          const uTier = (tiers as readonly string[]).includes(rawTier) ? rawTier : 'BRONZE';
          if (uTier !== tier || w?.leaderboardOptIn === false) return null;
          const dailyMap =
            w?.dailyXpByDate && typeof w.dailyXpByDate === 'object'
              ? (w.dailyXpByDate as Record<string, unknown>)
              : {};
          let weeklyXp = 0;
          for (const dk of weekWindow.weekDateKeys) {
            weeklyXp += Math.max(0, Number(dailyMap[dk] ?? 0));
          }
          return { userId: uid, weeklyXp };
        })
        .filter((x): x is { userId: string; weeklyXp: number } => Boolean(x))
        .sort((a, b) => b.weeklyXp - a.weeklyXp);

      const cohortLen = realInTier.length;

      for (let idx = 0; idx < realInTier.length; idx += 1) {
        const entry = realInTier[idx];
        if (!entry) continue;
        const rank = idx + 1;

        let newTier = tier;
        let outcome: 'PROMOTED' | 'STAYED' | 'DEMOTED' = 'STAYED';
        let gemPrize = 0;

        if (rank === 1) gemPrize = config.gemPrizeRank1;
        else if (rank === 2) gemPrize = config.gemPrizeRank2;
        else if (rank === 3) gemPrize = config.gemPrizeRank3;
        else if (rank <= config.promotionZoneCount && tIdx < tiers.length - 1) {
          gemPrize = config.gemPrizePromotion;
        }

        if (
          entry.weeklyXp > 0 &&
          rank <= config.promotionZoneCount &&
          tIdx < tiers.length - 1
        ) {
          const upper = tiers[tIdx + 1];
          if (upper) {
            newTier = upper;
            outcome = 'PROMOTED';
            promotedCount += 1;
          }
        } else if (
          tIdx > 0 &&
          cohortLen > config.promotionZoneCount &&
          rank > cohortLen - config.demotionZoneCount
        ) {
          const lower = tiers[tIdx - 1];
          if (lower) {
            newTier = lower;
            outcome = 'DEMOTED';
            demotedCount += 1;
          }
        }

        if (entry.weeklyXp === 0) {
          gemPrize = 0;
        }
        gemsAwardedTotal += gemPrize;

        await db.collection('user_economy_wallets').updateOne(
          { userId: entry.userId },
          {
            $set: {
              leagueTier: newTier,
              lastWeekOutcome: {
                weekKey: weekWindow.weekKey,
                previousTier: tier,
                newTier,
                rank,
                outcome,
                gemPrize,
                settledAt: now.toISOString(),
              },
              updatedAt: now,
            },
            ...(gemPrize > 0 ? { $inc: { gems: gemPrize } } : {}),
            $setOnInsert: { createdAt: now, hearts: 5 },
          },
          { upsert: true },
        );
      }
    }

    await db
      .collection('admin_leaderboard_config')
      .updateOne({ key: 'GLOBAL' }, { $set: { lastSettledAt: now } }, { upsert: true });
    await this.recordAudit(
      'SETTLE_WEEKLY_LEAGUES',
      'LEADERBOARD',
      `Promoted ${promotedCount}, Demoted ${demotedCount}, Awarded ${gemsAwardedTotal} Gems`,
    );

    return {
      settledAt: now.toISOString(),
      promotedCount,
      demotedCount,
      gemsAwardedTotal,
    };
  }

  async getWrongAnswerConfig() {
    const db = await this.mongo.getDb();
    const doc = await db.collection('admin_wrong_answer_config').findOne({ key: 'GLOBAL' });
    return {
      enableEndLessonMistakeReplay: doc?.enableEndLessonMistakeReplay !== false,
      deductHeartDuringReplay: Boolean(doc?.deductHeartDuringReplay ?? false),
      autoSaveToMistakesInbox: doc?.autoSaveToMistakesInbox !== false,
      scheduleSpacedRepetition: doc?.scheduleSpacedRepetition !== false,
      srsBox1Hours: Math.max(1, Number(doc?.srsBox1Hours ?? 4)),
      srsBox2Hours: Math.max(1, Number(doc?.srsBox2Hours ?? 24)),
      srsBox3Hours: Math.max(1, Number(doc?.srsBox3Hours ?? 72)),
      masteryStreakTarget: Math.max(1, Number(doc?.masteryStreakTarget ?? 3)),
      updatedAt: doc?.updatedAt ? new Date(doc.updatedAt as string | Date).toISOString() : '',
    };
  }

  async saveWrongAnswerConfig(dto: SaveWrongAnswerConfigDto) {
    const db = await this.mongo.getDb();
    const current = await this.getWrongAnswerConfig();
    const now = new Date();
    const next = {
      key: 'GLOBAL',
      enableEndLessonMistakeReplay:
        dto.enableEndLessonMistakeReplay ?? current.enableEndLessonMistakeReplay,
      deductHeartDuringReplay: dto.deductHeartDuringReplay ?? current.deductHeartDuringReplay,
      autoSaveToMistakesInbox: dto.autoSaveToMistakesInbox ?? current.autoSaveToMistakesInbox,
      scheduleSpacedRepetition:
        dto.scheduleSpacedRepetition ?? current.scheduleSpacedRepetition,
      srsBox1Hours: Math.max(1, Number(dto.srsBox1Hours ?? current.srsBox1Hours)),
      srsBox2Hours: Math.max(1, Number(dto.srsBox2Hours ?? current.srsBox2Hours)),
      srsBox3Hours: Math.max(1, Number(dto.srsBox3Hours ?? current.srsBox3Hours)),
      masteryStreakTarget: Math.max(
        1,
        Number(dto.masteryStreakTarget ?? current.masteryStreakTarget),
      ),
      updatedAt: now,
    };
    await db
      .collection('admin_wrong_answer_config')
      .updateOne({ key: 'GLOBAL' }, { $set: next }, { upsert: true });
    await this.recordAudit(
      'UPDATE_WRONG_ANSWER_CONFIG',
      'WRONG_ANSWER_CONFIG',
      'Mistake Replay & Spaced Repetition',
    );
    return {
      ...next,
      updatedAt: now.toISOString(),
    };
  }

  async getNotificationsAdminOverview() {
    const db = await this.mongo.getDb();
    const todayKey = new Date().toISOString().slice(0, 10);

    const [
      configDoc,
      campaignDocs,
      stateDocs,
      studentDocs,
      walletDocs,
      categoryDocs,
      startedCourseDocs,
      categoryPageDocs,
    ] = await Promise.all([
      db.collection('admin_notification_config').findOne({ key: 'GLOBAL' }),
      db
        .collection('admin_notification_campaigns')
        .find({})
        .sort({ pinned: -1, updatedAt: -1, createdAt: -1 })
        .toArray(),
      db.collection('user_notification_states').find({}).toArray(),
      db
        .collection('users')
        .find({ role: 'STUDENT', isActive: { $ne: false } })
        .sort({ createdAt: -1 })
        .toArray(),
      db.collection('user_economy_wallets').find({}).toArray(),
      db
        .collection('admin_course_categories')
        .find({})
        .sort({ displayOrder: 1, createdAt: 1 })
        .toArray(),
      db.collection('user_started_courses').find({}).toArray(),
      db.collection('admin_category_pages').find({}).toArray(),
    ]);

    const config = normalizeNotificationSystemConfig(
      configDoc as Record<string, unknown> | null,
    );

    const walletByUid = new Map<string, Record<string, unknown>>();
    for (const w of walletDocs) {
      const uid = String(w.userId ?? '');
      if (uid) walletByUid.set(uid, w as Record<string, unknown>);
    }

    const subToCategoryId = new Map<string, string>();
    const routeToCategoryId = new Map<string, string>();
    for (const c of categoryDocs) {
      const cid = c._id.toHexString();
      const cta = String(c.ctaLink ?? '').trim();
      if (cta) routeToCategoryId.set(cta.toLowerCase(), cid);
    }
    for (const page of categoryPageDocs) {
      const route = String(page.route ?? '').trim().toLowerCase();
      const pageCatId = String(page.categoryId ?? '').trim() || routeToCategoryId.get(route) || '';
      if (route && pageCatId) routeToCategoryId.set(route, pageCatId);
      const subs = Array.isArray(page.subCategories)
        ? (page.subCategories as Array<Record<string, unknown>>)
        : [];
      for (const s of subs) {
        const sid = String(s.id ?? '').trim();
        if (sid && pageCatId) subToCategoryId.set(sid, pageCatId);
      }
    }

    const categoryIdsByUid = new Map<string, Set<string>>();
    for (const sc of startedCourseDocs) {
      const uid = String(sc.userId ?? '').trim();
      if (!uid) continue;
      let set = categoryIdsByUid.get(uid);
      if (!set) {
        set = new Set<string>();
        categoryIdsByUid.set(uid, set);
      }
      const subId = String(sc.subCategoryId ?? '').trim();
      const route = String(sc.categoryPageRoute ?? '').trim().toLowerCase();
      const mappedFromSub = subId ? subToCategoryId.get(subId) : undefined;
      const mappedFromRoute = route ? routeToCategoryId.get(route) : undefined;
      if (mappedFromSub) set.add(mappedFromSub);
      if (mappedFromRoute) set.add(mappedFromRoute);
    }

    const students = studentDocs.map((u) => {
      const id = u._id.toHexString();
      const w = walletByUid.get(id);
      const activeDates = Array.isArray(w?.activeDates) ? (w.activeDates as string[]) : [];
      return {
        id,
        displayName: String(u.displayName || u.email || 'Student'),
        email: String(u.email ?? ''),
        targetTrack: String(u.targetTrack ?? 'JLPT_N5'),
        leagueTier: String(w?.leagueTier ?? 'BRONZE').toUpperCase(),
        completedToday: activeDates.includes(todayKey),
        dailyReminder: u.dailyReminder !== false,
      };
    });

    const statsByNotifId = new Map<
      string,
      { readCount: number; clickCount: number; dismissCount: number }
    >();
    for (const st of stateDocs) {
      const nid = String(st.notificationId ?? '').trim();
      if (!nid) continue;
      const cur = statsByNotifId.get(nid) ?? { readCount: 0, clickCount: 0, dismissCount: 0 };
      if (st.readAt) cur.readCount += 1;
      if (st.clickedAt) cur.clickCount += 1;
      if (st.dismissedAt) cur.dismissCount += 1;
      statsByNotifId.set(nid, cur);
    }

    const countAudienceReach = (
      audienceType: string,
      audienceValue: string,
      audienceUserIds: string[],
    ): number => {
      if (audienceType === 'SPECIFIC_USERS') {
        const idSet = new Set(audienceUserIds);
        return students.filter((s) => idSet.has(s.id)).length;
      }
      if (audienceType === 'TARGET_TRACK') {
        const cleanTrack = audienceValue.trim().toUpperCase();
        return students.filter((s) => s.targetTrack.toUpperCase() === cleanTrack).length;
      }
      if (audienceType === 'LEAGUE_TIER') {
        const cleanTier = audienceValue.trim().toUpperCase();
        return students.filter((s) => s.leagueTier === cleanTier).length;
      }
      if (audienceType === 'INACTIVE_TODAY') {
        return students.filter((s) => !s.completedToday).length;
      }
      if (audienceType === 'COURSE_CATEGORY') {
        const cleanCat = audienceValue.trim();
        return students.filter((s) => categoryIdsByUid.get(s.id)?.has(cleanCat) ?? false).length;
      }
      return students.length;
    };

    const campaigns = campaignDocs.map((doc) => {
      const id = doc._id.toHexString();
      const audienceType = String(doc.audienceType ?? 'ALL_STUDENTS');
      const audienceValue = String(doc.audienceValue ?? '');
      const audienceUserIds = Array.isArray(doc.audienceUserIds)
        ? (doc.audienceUserIds as unknown[]).map((v) => String(v))
        : [];
      const engagement = statsByNotifId.get(`camp-${id}`) ?? {
        readCount: 0,
        clickCount: 0,
        dismissCount: 0,
      };
      const targetReach = countAudienceReach(audienceType, audienceValue, audienceUserIds);

      return {
        id,
        title: String(doc.title ?? ''),
        message: String(doc.message ?? ''),
        badge: String(doc.badge ?? 'Notice'),
        tone: normalizeNotificationTone(doc.tone, 'lime'),
        category: String(doc.category ?? 'ANNOUNCEMENT'),
        priority: normalizeNotificationPriority(doc.priority, 'NORMAL'),
        channels: normalizeNotificationChannels(doc.channels),
        audienceType,
        audienceValue,
        audienceUserIds,
        actionLabel: String(doc.actionLabel ?? 'View Now'),
        actionTarget: String(doc.actionTarget ?? 'COURSES'),
        pinned: Boolean(doc.pinned),
        dismissible: doc.dismissible !== false,
        status: String(doc.status ?? 'ACTIVE'),
        startsAt: doc.startsAt ? String(doc.startsAt) : null,
        expiresAt: doc.expiresAt ? String(doc.expiresAt) : null,
        createdAt:
          doc.createdAt instanceof Date
            ? doc.createdAt.toISOString()
            : String(doc.createdAt ?? new Date().toISOString()),
        updatedAt:
          doc.updatedAt instanceof Date
            ? doc.updatedAt.toISOString()
            : String(doc.updatedAt ?? new Date().toISOString()),
        metrics: {
          targetReach,
          readCount: engagement.readCount,
          clickCount: engagement.clickCount,
          dismissCount: engagement.dismissCount,
        },
      };
    });

    const categories = categoryDocs.map((c) => ({
      id: c._id.toHexString(),
      title: String(c.title ?? c.name ?? 'Category'),
      countryCode: String(c.countryCode ?? 'JP'),
    }));

    let totalReads = 0;
    let totalClicks = 0;
    let totalDismissals = 0;
    for (const val of statsByNotifId.values()) {
      totalReads += val.readCount;
      totalClicks += val.clickCount;
      totalDismissals += val.dismissCount;
    }

    return {
      config,
      campaigns,
      students,
      categories,
      summary: {
        totalStudents: students.length,
        activeCampaigns: campaigns.filter((c) => c.status === 'ACTIVE').length,
        enabledAutomatedRules: config.automatedRules.filter((r) => r.enabled).length,
        totalAutomatedRules: config.automatedRules.length,
        totalReads,
        totalClicks,
        totalDismissals,
      },
    };
  }

  async saveNotificationSystemConfig(dto: SaveNotificationSystemConfigDto) {
    const db = await this.mongo.getDb();
    const existingDoc = await db.collection('admin_notification_config').findOne({ key: 'GLOBAL' });
    const current = normalizeNotificationSystemConfig(
      existingDoc as Record<string, unknown> | null,
    );

    const mergedRaw: Record<string, unknown> = {
      masterNotificationsEnabled:
        dto.masterNotificationsEnabled ?? current.masterNotificationsEnabled,
      enableNavbarBellDropdown:
        dto.enableNavbarBellDropdown ?? current.enableNavbarBellDropdown,
      enableDashboardFeedCard:
        dto.enableDashboardFeedCard ?? current.enableDashboardFeedCard,
      enableTopStickyBanner: dto.enableTopStickyBanner ?? current.enableTopStickyBanner,
      enableBrowserPushAlerts: dto.enableBrowserPushAlerts ?? current.enableBrowserPushAlerts,
      maxDropdownItems: Math.min(
        30,
        Math.max(1, Number(dto.maxDropdownItems ?? current.maxDropdownItems)),
      ),
      respectStudentDailyReminderOptOut:
        dto.respectStudentDailyReminderOptOut ?? current.respectStudentDailyReminderOptOut,
      automatedRules: dto.automatedRules ?? current.automatedRules,
      updatedAt: new Date(),
    };

    const normalized = normalizeNotificationSystemConfig(mergedRaw);
    const now = new Date();
    await db.collection('admin_notification_config').updateOne(
      { key: 'GLOBAL' },
      {
        $set: {
          key: 'GLOBAL',
          masterNotificationsEnabled: normalized.masterNotificationsEnabled,
          enableNavbarBellDropdown: normalized.enableNavbarBellDropdown,
          enableDashboardFeedCard: normalized.enableDashboardFeedCard,
          enableTopStickyBanner: normalized.enableTopStickyBanner,
          enableBrowserPushAlerts: normalized.enableBrowserPushAlerts,
          maxDropdownItems: normalized.maxDropdownItems,
          respectStudentDailyReminderOptOut: normalized.respectStudentDailyReminderOptOut,
          automatedRules: normalized.automatedRules,
          updatedAt: now,
        },
      },
      { upsert: true },
    );

    await this.recordAudit(
      'UPDATE_NOTIFICATION_CONFIG',
      'NOTIFICATION_CONFIG',
      `Master=${normalized.masterNotificationsEnabled}, ActiveRules=${normalized.automatedRules.filter((r) => r.enabled).length}`,
    );

    return {
      ...normalized,
      updatedAt: now.toISOString(),
    };
  }

  async saveNotificationCampaign(dto: SaveNotificationCampaignDto) {
    const db = await this.mongo.getDb();
    const now = new Date();

    const validAudienceTypes = [
      'ALL_STUDENTS',
      'COURSE_CATEGORY',
      'TARGET_TRACK',
      'LEAGUE_TIER',
      'SPECIFIC_USERS',
      'INACTIVE_TODAY',
    ];
    const cleanAudienceType = validAudienceTypes.includes(String(dto.audienceType ?? ''))
      ? String(dto.audienceType)
      : 'ALL_STUDENTS';

    const validStatuses = ['ACTIVE', 'DRAFT', 'SCHEDULED', 'PAUSED', 'ARCHIVED'];
    const cleanStatus = validStatuses.includes(String(dto.status ?? '').toUpperCase())
      ? String(dto.status).toUpperCase()
      : 'ACTIVE';

    const payload = {
      title: dto.title.trim(),
      message: dto.message.trim(),
      badge: (dto.badge ?? 'Notice').trim() || 'Notice',
      tone: normalizeNotificationTone(dto.tone, 'lime'),
      category: (dto.category ?? 'ANNOUNCEMENT').trim().toUpperCase() || 'ANNOUNCEMENT',
      priority: normalizeNotificationPriority(dto.priority, 'NORMAL'),
      channels: normalizeNotificationChannels(dto.channels),
      audienceType: cleanAudienceType,
      audienceValue: (dto.audienceValue ?? '').trim(),
      audienceUserIds: Array.isArray(dto.audienceUserIds)
        ? dto.audienceUserIds.map((v) => v.trim()).filter(Boolean)
        : [],
      actionLabel: (dto.actionLabel ?? 'View Now').trim() || 'View Now',
      actionTarget: (dto.actionTarget ?? 'COURSES').trim() || 'COURSES',
      pinned: Boolean(dto.pinned),
      dismissible: dto.dismissible !== false,
      status: cleanStatus,
      startsAt: dto.startsAt && dto.startsAt.trim() ? dto.startsAt.trim() : null,
      expiresAt: dto.expiresAt && dto.expiresAt.trim() ? dto.expiresAt.trim() : null,
      updatedAt: now,
    };

    let campaignId = '';
    if (dto.id && ObjectId.isValid(dto.id)) {
      const oid = new ObjectId(dto.id);
      await db
        .collection('admin_notification_campaigns')
        .updateOne({ _id: oid }, { $set: payload }, { upsert: true });
      campaignId = oid.toHexString();
      await this.recordAudit(
        'UPDATE_NOTIFICATION_CAMPAIGN',
        'NOTIFICATION_CAMPAIGN',
        payload.title,
      );
    } else {
      const inserted = await db.collection('admin_notification_campaigns').insertOne({
        ...payload,
        createdAt: now,
      });
      campaignId = inserted.insertedId.toHexString();
      await this.recordAudit(
        'CREATE_NOTIFICATION_CAMPAIGN',
        'NOTIFICATION_CAMPAIGN',
        payload.title,
      );
    }

    return {
      id: campaignId,
      ...payload,
      updatedAt: now.toISOString(),
    };
  }

  async updateNotificationCampaignStatus(
    id: string,
    dto: UpdateNotificationCampaignStatusDto,
  ) {
    if (!ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid notification campaign ID');
    }
    const db = await this.mongo.getDb();
    const oid = new ObjectId(id);
    const existing = await db.collection('admin_notification_campaigns').findOne({ _id: oid });
    if (!existing) {
      throw new NotFoundException('Notification campaign not found');
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (dto.status) {
      updates.status = dto.status.trim().toUpperCase();
    }
    await db.collection('admin_notification_campaigns').updateOne({ _id: oid }, { $set: updates });

    if (dto.retrigger) {
      await db
        .collection('user_notification_states')
        .deleteMany({ notificationId: `camp-${id}` });
      await this.recordAudit(
        'RETRIGGER_NOTIFICATION_CAMPAIGN',
        'NOTIFICATION_CAMPAIGN',
        String(existing.title ?? id),
      );
    }

    return { ok: true, id, status: String(updates.status ?? existing.status ?? 'ACTIVE') };
  }

  async deleteNotificationCampaign(id: string) {
    if (!ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid notification campaign ID');
    }
    const db = await this.mongo.getDb();
    const oid = new ObjectId(id);
    const existing = await db.collection('admin_notification_campaigns').findOne({ _id: oid });
    await db.collection('admin_notification_campaigns').deleteOne({ _id: oid });
    await db
      .collection('user_notification_states')
      .deleteMany({ notificationId: `camp-${id}` });
    await this.recordAudit(
      'DELETE_NOTIFICATION_CAMPAIGN',
      'NOTIFICATION_CAMPAIGN',
      String(existing?.title ?? id),
    );
    return { deleted: true, id };
  }

  async getAdminSubscriptionsOverview() {
    const db = await this.mongo.getDb();
    const [configDoc, studentDocs, walletDocs, ledgerDocs] = await Promise.all([
      db.collection('admin_subscription_config').findOne({ key: 'GLOBAL' }),
      db
        .collection('users')
        .find({ role: 'STUDENT', isActive: { $ne: false } })
        .sort({ createdAt: -1 })
        .toArray(),
      db.collection('user_economy_wallets').find({}).toArray(),
      db
        .collection('subscription_ledger')
        .find({})
        .sort({ createdAt: -1 })
        .limit(100)
        .toArray(),
    ]);

    const config = normalizeGlobalSubscriptionConfig(
      configDoc as Record<string, unknown> | null,
    );
    const planById = new Map(config.plans.map((p) => [p.planId, p]));
    const freePlan = planById.get('FREE') ?? config.plans[0]!;

    const walletByUid = new Map<string, Record<string, unknown>>();
    for (const w of walletDocs) {
      const uid = String(w.userId ?? '').trim();
      if (uid) walletByUid.set(uid, w as Record<string, unknown>);
    }

    const countsByPlan: Record<SubscriptionPlanId, number> = {
      FREE: 0,
      PRO: 0,
      MAX: 0,
      SUPREME: 0,
    };
    let totalDiamondsInCirculation = 0;

    const students = studentDocs.map((u) => {
      const userId = u._id.toHexString();
      const w = walletByUid.get(userId);
      const planId = normalizePlanId(w?.planId, 'FREE');
      const plan = planById.get(planId) ?? freePlan;
      const isInit = Boolean(w?.subscriptionInitialized);
      const diamonds = Math.max(
        0,
        Number(isInit ? (w?.diamonds ?? 0) : freePlan.welcomeDiamonds),
      );
      const freeQuestionsRemaining = Math.max(
        0,
        Number(isInit ? (w?.freeQuestionsRemaining ?? 0) : freePlan.welcomeFreeQuestions),
      );
      const totalQuestionsAnswered = Math.max(0, Number(w?.totalQuestionsAnswered ?? 0));

      countsByPlan[planId] += 1;
      totalDiamondsInCirculation += diamonds;

      return {
        userId,
        displayName: String(u.displayName || u.email || 'Student'),
        email: String(u.email ?? ''),
        planId,
        planName: plan.name,
        priceMonthlyUsd: plan.priceMonthlyUsd,
        diamonds,
        freeQuestionsRemaining,
        totalQuestionsAnswered,
        lastDailyDiamondsDate: w?.lastDailyDiamondsDate
          ? String(w.lastDailyDiamondsDate)
          : null,
        updatedAt:
          w?.updatedAt instanceof Date
            ? w.updatedAt.toISOString()
            : u.createdAt instanceof Date
              ? u.createdAt.toISOString()
              : new Date().toISOString(),
      };
    });

    const userById = new Map(students.map((s) => [s.userId, s]));
    const ledger = ledgerDocs.map((d) => {
      const uid = String(d.userId ?? '');
      const stu = userById.get(uid);
      return {
        id: d._id.toHexString(),
        userId: uid,
        displayName: String(d.displayName || stu?.displayName || 'Student'),
        email: String(d.email || stu?.email || ''),
        fromPlanId: normalizePlanId(d.fromPlanId, 'FREE'),
        toPlanId: normalizePlanId(d.toPlanId, 'FREE'),
        status: String(d.status ?? 'ACTIVE'),
        actor: String(d.actor ?? 'STUDENT'),
        note: String(d.note ?? ''),
        diamondsGranted: Math.max(0, Number(d.diamondsGranted ?? 0)),
        freeQuestionsGranted: Math.max(0, Number(d.freeQuestionsGranted ?? 0)),
        createdAt:
          d.createdAt instanceof Date
            ? d.createdAt.toISOString()
            : String(d.createdAt ?? new Date().toISOString()),
      };
    });

    const estimatedMonthlyRevenueUsd = Number(
      students.reduce((sum, s) => sum + s.priceMonthlyUsd, 0).toFixed(2),
    );
    const pendingRequestsCount = ledger.filter((l) => l.status === 'PENDING').length;

    return {
      config,
      students,
      ledger,
      summary: {
        totalStudents: students.length,
        countsByPlan,
        paidSubscribersCount:
          countsByPlan.PRO + countsByPlan.MAX + countsByPlan.SUPREME,
        estimatedMonthlyRevenueUsd,
        totalDiamondsInCirculation,
        pendingRequestsCount,
      },
    };
  }

  async saveGlobalSubscriptionConfig(dto: SaveGlobalSubscriptionConfigDto) {
    const db = await this.mongo.getDb();
    const existing = await db
      .collection('admin_subscription_config')
      .findOne({ key: 'GLOBAL' });
    const current = normalizeGlobalSubscriptionConfig(
      existing as Record<string, unknown> | null,
    );

    const now = new Date();
    const normalized = normalizeGlobalSubscriptionConfig({
      enforceDiamondQuestionCost:
        dto.enforceDiamondQuestionCost ?? current.enforceDiamondQuestionCost,
      chargeDiamondsOnMistakeReplay:
        dto.chargeDiamondsOnMistakeReplay ?? current.chargeDiamondsOnMistakeReplay,
      allowInstantStudentPlanSwitch:
        dto.allowInstantStudentPlanSwitch ?? current.allowInstantStudentPlanSwitch,
      plans: dto.plans ?? current.plans,
      updatedAt: now,
    });

    await db.collection('admin_subscription_config').updateOne(
      { key: 'GLOBAL' },
      {
        $set: {
          key: 'GLOBAL',
          enforceDiamondQuestionCost: normalized.enforceDiamondQuestionCost,
          chargeDiamondsOnMistakeReplay: normalized.chargeDiamondsOnMistakeReplay,
          allowInstantStudentPlanSwitch: normalized.allowInstantStudentPlanSwitch,
          plans: normalized.plans,
          updatedAt: now,
        },
      },
      { upsert: true },
    );

    await this.recordAudit(
      'UPDATE_SUBSCRIPTION_PLANS',
      'SUBSCRIPTION_CONFIG',
      normalized.plans.map((p) => `${p.name}=$${p.priceMonthlyUsd}`).join(', '),
    );

    return {
      ...normalized,
      updatedAt: now.toISOString(),
    };
  }

  async applySubscriptionBenefits(rawPlanId: string) {
    const db = await this.mongo.getDb();
    const configDoc = await db.collection('admin_subscription_config').findOne({ key: 'GLOBAL' });
    const config = normalizeGlobalSubscriptionConfig(configDoc as Record<string, unknown> | null);
    const planId = normalizePlanId(rawPlanId, 'FREE');
    const plan = config.plans.find((item) => item.planId === planId);
    if (!plan) {
      throw new NotFoundException('Plan not found');
    }

    const [studentDocs, walletDocs, ecoCfgDoc] = await Promise.all([
      db.collection('users').find({ role: 'STUDENT', isActive: { $ne: false } }).toArray(),
      db.collection('user_economy_wallets').find({}).toArray(),
      db.collection('admin_economy_config').findOne({ key: 'GLOBAL' }),
    ]);

    const walletByUid = new Map<string, Record<string, unknown>>();
    for (const wallet of walletDocs) {
      const uid = String(wallet.userId ?? '').trim();
      if (uid) walletByUid.set(uid, wallet as Record<string, unknown>);
    }

    const targets = new Map<string, { diamonds: number; freeQuestions: number }>();
    const consider = (uid: string, wallet?: Record<string, unknown>) => {
      if (!uid) return;
      const currentPlan = normalizePlanId(wallet?.planId, 'FREE');
      if (currentPlan !== plan.planId) return;
      targets.set(uid, {
        diamonds: Math.max(0, Math.round(Number(wallet?.diamonds ?? 0))),
        freeQuestions: Math.max(0, Math.round(Number(wallet?.freeQuestionsRemaining ?? 0))),
      });
    };

    for (const [uid, wallet] of walletByUid) consider(uid, wallet);
    for (const student of studentDocs) consider(student._id.toHexString(), walletByUid.get(student._id.toHexString()));

    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const maxHearts = Math.max(1, Number(ecoCfgDoc?.maxHearts ?? 5));
    const welcomeGems = Math.max(0, Number(ecoCfgDoc?.welcomeGems ?? 250));
    const walletsCol = db.collection('user_economy_wallets');

    for (const [userId, current] of targets) {
      await walletsCol.updateOne(
        { userId },
        {
          $set: {
            planId: plan.planId,
            diamonds: Math.max(current.diamonds, plan.welcomeDiamonds),
            freeQuestionsRemaining: Math.max(current.freeQuestions, plan.welcomeFreeQuestions),
            subscriptionInitialized: true,
            subscriptionUpdatedAt: now,
            updatedAt: now,
          },
          $setOnInsert: {
            userId,
            hearts: maxHearts,
            gems: welcomeGems,
            totalQuestionsAnswered: 0,
            lastDailyDiamondsDate: todayKey,
            createdAt: now,
          },
        },
        { upsert: true },
      );
    }

    await this.recordAudit(
      'APPLY_SUBSCRIPTION_BENEFITS',
      'SUBSCRIPTION_CONFIG',
      `${plan.name} benefits applied to ${targets.size} users`,
    );

    return {
      planId: plan.planId,
      planName: plan.name,
      studentsUpdated: targets.size,
      welcomeDiamonds: plan.welcomeDiamonds,
      welcomeFreeQuestions: plan.welcomeFreeQuestions,
      dailyDiamonds: plan.dailyDiamonds,
      diamondCostPerQuestion: plan.diamondCostPerQuestion,
      unlimitedQuestions: plan.unlimitedQuestions,
      unlimitedHearts: plan.unlimitedHearts,
    };
  }

  async adminManualUpdateUserSubscription(dto: AdminManualUserSubscriptionDto) {
    const db = await this.mongo.getDb();
    const userId = dto.userId.trim();
    if (!ObjectId.isValid(userId)) {
      throw new BadRequestException('Invalid student userId');
    }

    const [userDoc, subCfgDoc, ecoCfgDoc, existingWallet] = await Promise.all([
      db.collection('users').findOne({ _id: new ObjectId(userId) }),
      db.collection('admin_subscription_config').findOne({ key: 'GLOBAL' }),
      db.collection('admin_economy_config').findOne({ key: 'GLOBAL' }),
      db.collection('user_economy_wallets').findOne({ userId }),
    ]);

    if (!userDoc) {
      throw new NotFoundException('Student not found');
    }

    const subCfg = normalizeGlobalSubscriptionConfig(
      subCfgDoc as Record<string, unknown> | null,
    );
    const freePlan = subCfg.plans.find((p) => p.planId === 'FREE') ?? subCfg.plans[0]!;
    const prevPlanId = normalizePlanId(existingWallet?.planId, 'FREE');
    const nextPlanId = dto.planId ? normalizePlanId(dto.planId, prevPlanId) : prevPlanId;
    const targetPlan = subCfg.plans.find((p) => p.planId === nextPlanId) ?? freePlan;

    const isInit = Boolean(existingWallet?.subscriptionInitialized);
    let nextDiamonds = Math.max(
      0,
      Number(isInit ? (existingWallet?.diamonds ?? 0) : freePlan.welcomeDiamonds),
    );
    let nextFreeQuestions = Math.max(
      0,
      Number(
        isInit
          ? (existingWallet?.freeQuestionsRemaining ?? 0)
          : freePlan.welcomeFreeQuestions,
      ),
    );

    let grantedDiamonds = 0;
    let grantedFreeQs = 0;

    if (dto.grantPlanBundle) {
      nextDiamonds += targetPlan.welcomeDiamonds;
      nextFreeQuestions += targetPlan.welcomeFreeQuestions;
      grantedDiamonds += targetPlan.welcomeDiamonds;
      grantedFreeQs += targetPlan.welcomeFreeQuestions;
    }

    if (typeof dto.setDiamonds === 'number') {
      nextDiamonds = Math.max(0, Math.round(dto.setDiamonds));
    } else if (typeof dto.deltaDiamonds === 'number') {
      nextDiamonds = Math.max(0, nextDiamonds + Math.round(dto.deltaDiamonds));
      if (dto.deltaDiamonds > 0) grantedDiamonds += Math.round(dto.deltaDiamonds);
    }

    if (typeof dto.setFreeQuestions === 'number') {
      nextFreeQuestions = Math.max(0, Math.round(dto.setFreeQuestions));
    } else if (typeof dto.deltaFreeQuestions === 'number') {
      nextFreeQuestions = Math.max(0, nextFreeQuestions + Math.round(dto.deltaFreeQuestions));
      if (dto.deltaFreeQuestions > 0) grantedFreeQs += Math.round(dto.deltaFreeQuestions);
    }

    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const todayKey = `${y}-${m}-${d}`;
    const maxHearts = Math.max(1, Number(ecoCfgDoc?.maxHearts ?? 5));
    const welcomeGems = Math.max(0, Number(ecoCfgDoc?.welcomeGems ?? 250));

    await db.collection('user_economy_wallets').updateOne(
      { userId },
      {
        $set: {
          planId: nextPlanId,
          diamonds: nextDiamonds,
          freeQuestionsRemaining: nextFreeQuestions,
          subscriptionInitialized: true,
          subscriptionUpdatedAt: now,
          updatedAt: now,
        },
        $setOnInsert: {
          userId,
          hearts: maxHearts,
          gems: welcomeGems,
          totalQuestionsAnswered: 0,
          lastDailyDiamondsDate: todayKey,
          lastRefillAnchorAt: null,
          unlimitedHeartsUntil: null,
          claimedKeys: [],
          currentStreak: 0,
          longestStreak: 0,
          streakFreezes: 0,
          activeDates: [],
          frozenDates: [],
          dailyXpByDate: {},
          dailyGoalTier: 'REGULAR',
          dailyGoalXp: 20,
          dailyGoalRewardedDates: [],
          createdAt: now,
        },
      },
      { upsert: true },
    );

    await db.collection('subscription_ledger').insertOne({
      userId,
      displayName: String(userDoc.displayName || userDoc.email || 'Student'),
      email: String(userDoc.email ?? ''),
      fromPlanId: prevPlanId,
      toPlanId: nextPlanId,
      status: 'ACTIVE',
      actor: 'ADMIN',
      note:
        (dto.note ?? '').trim() ||
        `Manual update: ${targetPlan.name} (${nextDiamonds} Diamonds, ${nextFreeQuestions} Free Qs)`,
      diamondsGranted: grantedDiamonds,
      freeQuestionsGranted: grantedFreeQs,
      createdAt: now,
      updatedAt: now,
    });

    await this.recordAudit(
      'MANUAL_USER_SUBSCRIPTION_UPDATE',
      'USER_SUBSCRIPTION',
      `${String(userDoc.email ?? userId)} -> ${nextPlanId} (Diamonds=${nextDiamonds}, FreeQs=${nextFreeQuestions})`,
    );

    return this.getAdminSubscriptionsOverview();
  }

  async resolveSubscriptionRequest(id: string, dto: ResolveSubscriptionRequestDto) {
    if (!ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid subscription request ID');
    }
    const db = await this.mongo.getDb();
    const oid = new ObjectId(id);
    const reqDoc = await db.collection('subscription_ledger').findOne({ _id: oid });
    if (!reqDoc) {
      throw new NotFoundException('Subscription request not found');
    }

    const decision = dto.decision === 'REJECTED' ? 'REJECTED' : 'APPROVED';
    const now = new Date();

    if (decision === 'APPROVED') {
      const targetPlanId = normalizePlanId(reqDoc.toPlanId, 'PRO');
      await this.adminManualUpdateUserSubscription({
        userId: String(reqDoc.userId ?? ''),
        planId: targetPlanId,
        grantPlanBundle: true,
        note: `Approved plan upgrade request to ${targetPlanId}`,
      });
    }

    await db.collection('subscription_ledger').updateOne(
      { _id: oid },
      {
        $set: {
          status: decision,
          resolvedAt: now,
          updatedAt: now,
        },
      },
    );

    return this.getAdminSubscriptionsOverview();
  }

  async listRecentActivities(limit = 80) {
    const db = await this.mongo.getDb();
    const safeLimit = Math.min(200, Math.max(1, Math.floor(limit)));
    const docs = await db
      .collection('admin_audit_logs')
      .find({})
      .sort({ createdAt: -1 })
      .limit(safeLimit)
      .toArray();
    return {
      total: await db.collection('admin_audit_logs').countDocuments({}),
      items: docs.map((doc) => ({
        id: doc._id.toHexString(),
        action: String(doc.action ?? 'UPDATE'),
        entityType: String(doc.entityType ?? 'SYSTEM'),
        label: String(doc.label ?? ''),
        createdAt: this.toIso(doc.createdAt),
      })),
    };
  }

  async getPlatformAnalytics() {
    const db = await this.mongo.getDb();
    const [
      users,
      wallets,
      startedCourses,
      alphabetProgress,
      readingProgress,
      categoryPages,
      categories,
      countries,
      examLevels,
      theoryDocs,
      learningPaths,
      payments,
      alphabetPractices,
      readingPractices,
      vocabularyBanks,
      kanjiBanks,
      standaloneQuestions,
      courseTimes,
    ] = await Promise.all([
      db.collection('users').find({}).toArray(),
      db.collection('user_economy_wallets').find({}).toArray(),
      db.collection('user_started_courses').find({}).toArray(),
      db.collection('user_alphabet_progress').find({}).toArray(),
      db.collection('user_reading_progress').find({}).toArray(),
      db.collection('admin_category_pages').find({}).toArray(),
      db.collection('admin_course_categories').find({}).toArray(),
      db.collection('admin_countries').find({}).toArray(),
      db.collection('admin_exam_levels').find({}).toArray(),
      db.collection('admin_theory').find({}).toArray(),
      db.collection('admin_learning_paths').find({}).toArray(),
      db.collection('checkout_payments').find({}).sort({ createdAt: -1 }).toArray(),
      db.collection('admin_foundation_alphabet').countDocuments({}),
      db.collection('admin_foundation_reading').countDocuments({}),
      db.collection('admin_vocabulary_banks').countDocuments({}),
      db.collection('admin_kanji_banks').countDocuments({}),
      db.collection('admin_questions').countDocuments({}),
      db.collection('user_course_time').find({}).toArray(),
    ]);

    const dayKeys = this.lastDayKeys(14);
    const daySet = new Set(dayKeys);
    const learnersByDay = new Map<string, Set<string>>(dayKeys.map((day) => [day, new Set()]));
    const xpByDay = new Map<string, number>(dayKeys.map((day) => [day, 0]));
    const updatesByDay = new Map<string, number>(dayKeys.map((day) => [day, 0]));

    const noteActivity = (userId: string, when: unknown, xp = 0) => {
      const day = this.toDayKey(when);
      if (!day || !daySet.has(day)) return;
      if (userId) learnersByDay.get(day)?.add(userId);
      updatesByDay.set(day, (updatesByDay.get(day) ?? 0) + 1);
      if (xp > 0) xpByDay.set(day, (xpByDay.get(day) ?? 0) + xp);
    };

    for (const wallet of wallets) {
      const userId = String(wallet.userId ?? '');
      const xpMap = this.asRecord(wallet.dailyXpByDate);
      for (const [day, xp] of Object.entries(xpMap)) {
        if (!daySet.has(day)) continue;
        const amount = Number(xp ?? 0);
        if (amount > 0) {
          learnersByDay.get(day)?.add(userId);
          xpByDay.set(day, (xpByDay.get(day) ?? 0) + amount);
        }
      }
      for (const day of this.asStringList(wallet.activeDates)) {
        if (daySet.has(day)) learnersByDay.get(day)?.add(userId);
      }
    }
    for (const course of startedCourses) {
      noteActivity(String(course.userId ?? ''), course.updatedAt, Number(course.xpEarned ?? 0));
    }
    for (const row of alphabetProgress) {
      noteActivity(String(row.userId ?? ''), row.updatedAt, Number(row.xpEarned ?? 0));
    }
    for (const row of readingProgress) {
      noteActivity(String(row.userId ?? ''), row.updatedAt, Number(row.xpEarned ?? 0));
    }

    const completedLevels = startedCourses.reduce(
      (sum, course) => sum + this.asNumberList(course.completedLevelNumbers).length,
      0,
    );
    const offeredLevels = startedCourses.reduce(
      (sum, course) => sum + Number(course.totalLevels ?? 0),
      0,
    );
    const startedWithProgress = startedCourses.filter(
      (course) => this.asNumberList(course.completedLevelNumbers).length > 0,
    ).length;
    const fullyCompleted = startedCourses.filter((course) => {
      const total = Number(course.totalLevels ?? 0);
      return total > 0 && this.asNumberList(course.completedLevelNumbers).length >= total;
    }).length;
    const courseXp = startedCourses.reduce((sum, course) => sum + Number(course.xpEarned ?? 0), 0);
    const alphabetXp = alphabetProgress.reduce((sum, row) => sum + Number(row.xpEarned ?? 0), 0);
    const readingXp = readingProgress.reduce((sum, row) => sum + Number(row.xpEarned ?? 0), 0);
    const readingScores = readingProgress
      .map((row) => Number(row.accuracyScore ?? NaN))
      .filter((score) => Number.isFinite(score));

    const students = users.filter((user) => String(user.role ?? '') === 'STUDENT');
    const walletByUser = new Map(wallets.map((wallet) => [String(wallet.userId ?? ''), wallet]));
    const startedByUser = new Map<string, number>();
    for (const course of startedCourses) {
      const userId = String(course.userId ?? '');
      startedByUser.set(userId, (startedByUser.get(userId) ?? 0) + 1);
    }

    const streakBuckets = [
      { label: 'No streak', count: 0 },
      { label: '1–3 days', count: 0 },
      { label: '4–7 days', count: 0 },
      { label: '8+ days', count: 0 },
    ];
    const planCounts = new Map<string, number>();
    const atRisk: Array<{ id: string; name: string; track: string; planId: string; courses: number }> = [];
    for (const student of students) {
      const id = student._id.toHexString();
      const wallet = walletByUser.get(id);
      const streak = Number(wallet?.currentStreak ?? 0);
      const bucket = streak <= 0 ? 0 : streak <= 3 ? 1 : streak <= 7 ? 2 : 3;
      const streakRow = streakBuckets[bucket];
      if (streakRow) streakRow.count += 1;
      const planId = String(wallet?.planId ?? 'FREE');
      planCounts.set(planId, (planCounts.get(planId) ?? 0) + 1);
      const courses = startedByUser.get(id) ?? 0;
      if (courses === 0 && streak <= 0) {
        atRisk.push({
          id,
          name: String(student.displayName ?? 'Student'),
          track: String(student.targetTrack ?? ''),
          planId,
          courses,
        });
      }
    }

    const roles = new Map<string, number>();
    for (const user of users) {
      const role = String(user.role ?? 'STUDENT');
      roles.set(role, (roles.get(role) ?? 0) + 1);
    }
    const tracks = new Map<string, number>();
    for (const student of students) {
      const track = String(student.targetTrack ?? 'Unset');
      tracks.set(track, (tracks.get(track) ?? 0) + 1);
    }
    const signups = dayKeys.map((day) => ({
      day,
      count: students.filter((student) => this.toDayKey(student.createdAt) === day).length,
    }));

    const subCategories = categoryPages.flatMap((page) => {
      const items = Array.isArray(page.subCategories) ? page.subCategories : [];
      return items.map((item) => {
        const row = this.asRecord(item);
        return {
          id: String(row.id ?? ''),
          title: String(row.title ?? 'Course'),
          category: String(page.heading ?? page.targetRoute ?? 'Course'),
        };
      });
    });

    const courseRows = subCategories.map((course) => {
      const enrollments = startedCourses.filter(
        (row) => String(row.subCategoryId ?? '') === course.id || String(row.subCategoryTitle ?? '') === course.title,
      );
      const levels = examLevels.filter(
        (level) =>
          String(level.subCategoryId ?? '') === course.id || String(level.subCategoryTitle ?? '') === course.title,
      );
      const questions = levels.reduce(
        (sum, level) => sum + (Array.isArray(level.questions) ? level.questions.length : 0),
        0,
      );
      const learnerIds = new Set(enrollments.map((row) => String(row.userId ?? '')));
      return {
        id: course.id || course.title,
        title: course.title,
        category: course.category,
        learners: learnerIds.size,
        enrollments: enrollments.length,
        publishedLevels: levels.filter((level) => String(level.status ?? '') === 'PUBLISHED').length,
        totalLevels: levels.length,
        questions,
        completedLevels: enrollments.reduce(
          (sum, row) => sum + this.asNumberList(row.completedLevelNumbers).length,
          0,
        ),
        xp: enrollments.reduce((sum, row) => sum + Number(row.xpEarned ?? 0), 0),
        lastActivity: enrollments
          .map((row) => this.toIso(row.updatedAt))
          .sort()
          .at(-1) ?? null,
      };
    });
    courseRows.sort((a, b) => b.learners - a.learners || b.questions - a.questions);

    const levelRows = examLevels
      .map((level) => ({
        id: level._id.toHexString(),
        title: String(level.levelTitle ?? level.subCategoryTitle ?? 'Level'),
        course: String(level.subCategoryTitle ?? ''),
        levelNumber: Number(level.levelNumber ?? 0),
        status: String(level.status ?? 'DRAFT'),
        questions: Array.isArray(level.questions) ? level.questions.length : 0,
      }))
      .sort((a, b) => a.course.localeCompare(b.course) || a.levelNumber - b.levelNumber);

    const succeededPayments = payments.filter((payment) => String(payment.status ?? '') === 'SUCCEEDED');
    const revenueUsd = succeededPayments.reduce((sum, payment) => sum + Number(payment.amountUsd ?? 0), 0);

    return {
      generatedAt: new Date().toISOString(),
      learning: {
        activeLearners14d: new Set(
          dayKeys.flatMap((day) => Array.from(learnersByDay.get(day) ?? [])),
        ).size,
        enrollments: startedCourses.length,
        completedLevels,
        offeredLevels,
        startedWithProgress,
        fullyCompleted,
        xpEarned: courseXp + alphabetXp + readingXp,
        alphabetSessions: alphabetProgress.length,
        readingSessions: readingProgress.length,
        averageReadingAccuracy:
          readingScores.length > 0
            ? Math.round(readingScores.reduce((sum, score) => sum + score, 0) / readingScores.length)
            : null,
        series: dayKeys.map((day) => ({
          day,
          learners: learnersByDay.get(day)?.size ?? 0,
          xp: xpByDay.get(day) ?? 0,
          updates: updatesByDay.get(day) ?? 0,
        })),
      },
      students: {
        totalUsers: users.length,
        totalStudents: students.length,
        activeStudents: students.filter((student) => student.isActive !== false).length,
        roles: Array.from(roles, ([role, count]) => ({ role, count })).sort((a, b) => b.count - a.count),
        tracks: Array.from(tracks, ([track, count]) => ({ track, count })).sort((a, b) => b.count - a.count),
        plans: Array.from(planCounts, ([planId, count]) => ({ planId, count })).sort((a, b) => b.count - a.count),
        streaks: streakBuckets,
        signups,
        atRisk,
        studying: users.filter((user) => (startedByUser.get(user._id.toHexString()) ?? 0) > 0).length,
        notStudying: users.filter((user) => (startedByUser.get(user._id.toHexString()) ?? 0) === 0).length,
        roster: users.map((user) => {
          const id = user._id.toHexString();
          const wallet = walletByUser.get(id);
          const mine = courseTimes.filter((row) => String(row.userId ?? '') === id);
          const studyMs = mine.reduce(
            (sum, row) => sum + courseTimeView(row as CourseTimeDoc, new Date()).activeMs,
            0,
          );
          const courses = startedByUser.get(id) ?? 0;
          return {
            id,
            name: String(user.displayName ?? 'User'),
            email: String(user.email ?? ''),
            role: String(user.role ?? 'STUDENT'),
            planId: String(wallet?.planId ?? 'FREE'),
            courses,
            studying: courses > 0,
            studyMs,
            streak: Number(wallet?.currentStreak ?? 0),
            createdAt: this.toIso(user.createdAt),
          };
        }),
      },
      content: {
        countries: countries.length,
        categories: categories.length,
        courses: subCategories.length,
        examLevels: examLevels.length,
        publishedExamLevels: examLevels.filter((level) => String(level.status ?? '') === 'PUBLISHED').length,
        examQuestions: levelRows.reduce((sum, level) => sum + level.questions, 0),
        standaloneQuestions,
        theoryLessons: theoryDocs.length,
        publishedTheory: theoryDocs.filter((doc) => String(doc.status ?? '') === 'PUBLISHED').length,
        learningPaths: learningPaths.filter((path) => path.isTemplate !== true).length,
        pathTemplates: learningPaths.filter((path) => path.isTemplate === true).length,
        alphabetPractices,
        readingPractices,
        vocabularyBanks,
        kanjiBanks,
        levels: levelRows,
        theory: theoryDocs.map((doc) => ({
          id: doc._id.toHexString(),
          title: String(doc.title ?? 'Theory'),
          status: String(doc.status ?? 'DRAFT'),
          course: String(doc.subCategoryTitle ?? doc.categoryTitle ?? ''),
        })),
      },
      courses: {
        rows: courseRows,
        payments: succeededPayments.slice(0, 12).map((payment) => ({
          id: payment._id.toHexString(),
          label: String(payment.planName ?? payment.subCategoryTitle ?? 'Payment'),
          course: String(payment.subCategoryTitle ?? ''),
          amountUsd: Number(payment.amountUsd ?? 0),
          billing: String(payment.billing ?? ''),
          createdAt: this.toIso(payment.createdAt),
        })),
        revenueUsd: Math.round(revenueUsd * 100) / 100,
        succeededPayments: succeededPayments.length,
      },
    };
  }

  async getStudentDetail(userId: string) {
    if (!ObjectId.isValid(userId)) {
      throw new NotFoundException('Student not found.');
    }
    const db = await this.mongo.getDb();
    const user = await db.collection('users').findOne({ _id: new ObjectId(userId) });
    if (!user) throw new NotFoundException('Student not found.');
    const [wallet, courses, times, payments, alphabet, reading, siteActivity] = await Promise.all([
      db.collection('user_economy_wallets').findOne({ userId }),
      db.collection('user_started_courses').find({ userId }).toArray(),
      db.collection('user_course_time').find({ userId }).toArray(),
      db.collection('checkout_payments').find({ userId }).sort({ createdAt: -1 }).limit(12).toArray(),
      db.collection('user_alphabet_progress').find({ userId }).toArray(),
      db.collection('user_reading_progress').find({ userId }).toArray(),
      db.collection('user_site_activity').findOne({ userId }),
    ]);
    const now = new Date();
    const todayKey = now.toISOString().slice(0, 10);
    const xpMap =
      wallet?.dailyXpByDate && typeof wallet.dailyXpByDate === 'object'
        ? (wallet.dailyXpByDate as Record<string, unknown>)
        : {};
    const timeByCourse = new Map(times.map((row) => [String(row.subCategoryId ?? ''), row]));
    const courseIds = new Set<string>([
      ...courses.map((row) => String(row.subCategoryId ?? '')),
      ...times.map((row) => String(row.subCategoryId ?? '')),
    ]);
    return {
      profile: {
        id: user._id.toHexString(),
        name: String(user.displayName ?? 'User'),
        email: String(user.email ?? ''),
        role: String(user.role ?? 'STUDENT'),
        track: String(user.targetTrack ?? ''),
        active: user.isActive !== false,
        createdAt: this.toIso(user.createdAt),
      },
      wallet: {
        planId: String(wallet?.planId ?? 'FREE'),
        hearts: Number(wallet?.hearts ?? 0),
        gems: Number(wallet?.gems ?? 0),
        diamonds: Number(wallet?.diamonds ?? 0),
        streak: Number(wallet?.currentStreak ?? 0),
        todayXp: Number(xpMap[todayKey] ?? 0),
        freeQuestions: Number(wallet?.freeQuestionsRemaining ?? 0),
      },
      courses: Array.from(courseIds)
        .filter(Boolean)
        .map((id) => {
          const course = courses.find((row) => String(row.subCategoryId ?? '') === id);
          const time = timeByCourse.get(id);
          const view = time ? courseTimeView(time as CourseTimeDoc, now, todayKey) : null;
          const completed = this.asNumberList(course?.completedLevelNumbers).length;
          const total = Number(course?.totalLevels ?? 0);
          return {
            subCategoryId: id,
            title: String(course?.subCategoryTitle ?? 'Course'),
            completedLevels: completed,
            totalLevels: total,
            xpEarned: Number(course?.xpEarned ?? 0),
            progressPercent: total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0,
            courseStartedAt: view?.courseStartedAt ?? this.toIso(course?.createdAt),
            courseFinishedAt: view?.courseFinishedAt ?? null,
            courseSpanMs: view?.courseSpanMs ?? 0,
            activeMs: view?.activeMs ?? 0,
            todayMs: view?.todayMs ?? 0,
            days: view?.days ?? [],
            levels: this.normalizeLevelProgress(course?.levelProgress),
          };
        }),
      payments: payments.map((payment) => ({
        id: payment._id.toHexString(),
        label: String(payment.planName ?? 'Payment'),
        amountUsd: Number(payment.amountUsd ?? 0),
        status: String(payment.status ?? ''),
        createdAt: this.toIso(payment.createdAt),
      })),
      practice: {
        alphabetSessions: alphabet.length,
        alphabetXp: alphabet.reduce((sum, row) => sum + Number(row.xpEarned ?? 0), 0),
        readingSessions: reading.length,
        readingXp: reading.reduce((sum, row) => sum + Number(row.xpEarned ?? 0), 0),
      },
      siteActivity: siteActivityView((siteActivity ?? { userId }) as SiteActivityDoc, now, todayKey),
    };
  }

  private lastDayKeys(count: number): string[] {
    const keys: string[] = [];
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    for (let offset = count - 1; offset >= 0; offset -= 1) {
      const day = new Date(today);
      day.setUTCDate(today.getUTCDate() - offset);
      keys.push(day.toISOString().slice(0, 10));
    }
    return keys;
  }

  private toIso(value: unknown): string {
    if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
    const parsed = new Date(String(value ?? ''));
    return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString();
  }

  private toDayKey(value: unknown): string {
    const iso = this.toIso(value);
    return iso ? iso.slice(0, 10) : '';
  }

  private asRecord(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  }

  private asStringList(value: unknown): string[] {
    return Array.isArray(value) ? value.map((item) => String(item)) : [];
  }

  private normalizeLevelProgress(value: unknown) {
    if (!Array.isArray(value)) return [];
    return value.map((item) => {
      const row = item as Record<string, unknown>;
      return {
        levelNumber: Number(row.levelNumber ?? 0),
        questionCount: Number(row.questionCount ?? 0),
        questionsDone: Number(row.questionsDone ?? 0),
        repracticeCount: Number(row.repracticeCount ?? 0),
      };
    });
  }

  private asNumberList(value: unknown): number[] {
    return Array.isArray(value) ? value.map((item) => Number(item)).filter((item) => Number.isFinite(item)) : [];
  }

  async listCourseDurations() {
    const db = await this.mongo.getDb();
    const [pages, levels, saved, categories] = await Promise.all([
      db.collection('admin_category_pages').find({}).toArray(),
      db.collection('admin_exam_levels').find({}).toArray(),
      db.collection('admin_course_durations').find({}).toArray(),
      db.collection('admin_course_categories').find({}).toArray(),
    ]);
    const savedByCourse = new Map(saved.map((doc) => [String(doc.subCategoryId ?? ''), doc]));
    const courses: Array<{
      subCategoryId: string;
      title: string;
      categoryTitle: string;
      publishedQuestions: number;
      questionCount: number;
    }> = [];
    const seen = new Set<string>();
    for (const page of pages) {
      const pageCatId = String(page.categoryId ?? '');
      const targetRoute = String(page.targetRoute ?? '');
      const matchedCat = categories.find(
        (category) =>
          category._id.toHexString() === pageCatId || String(category.ctaLink ?? '') === targetRoute,
      );
      const categoryTitle = String(matchedCat?.title ?? page.heading ?? targetRoute ?? 'Course');
      const subs = Array.isArray(page.subCategories) ? page.subCategories : [];
      for (const sub of subs) {
        const row = sub as Record<string, unknown>;
        const id = String(row.id ?? '').trim();
        if (!id || seen.has(id)) continue;
        seen.add(id);
        courses.push({
          subCategoryId: id,
          title: String(row.title ?? 'Course'),
          categoryTitle,
          publishedQuestions: 0,
          questionCount: 0,
        });
      }
    }
    for (const level of levels) {
      const id = String(level.subCategoryId ?? '').trim();
      if (!id) continue;
      const questions = Array.isArray(level.questions) ? level.questions.length : 0;
      let course = courses.find((item) => item.subCategoryId === id);
      if (!course) {
        course = {
          subCategoryId: id,
          title: String(level.subCategoryTitle ?? 'Course'),
          categoryTitle: 'Course',
          publishedQuestions: 0,
          questionCount: 0,
        };
        courses.push(course);
        seen.add(id);
      }
      course.questionCount += questions;
      if (String(level.status ?? '') === 'PUBLISHED') course.publishedQuestions += questions;
    }

    return {
      courses: courses.map((course) => {
        const doc = savedByCourse.get(course.subCategoryId);
        const minutesPerQuestion = Math.max(1, Number(doc?.minutesPerQuestion ?? 3));
        const minutesPerStudyDay = Math.max(1, Number(doc?.minutesPerStudyDay ?? 25));
        const studyDaysPerWeek = Math.max(1, Math.min(7, Number(doc?.studyDaysPerWeek ?? 5)));
        const counted = course.publishedQuestions || course.questionCount;
        const totalMinutes = counted * minutesPerQuestion;
        const plans = (doc ? normalizeDurationPlans(doc.plans) : defaultDurationPlans()).map((plan) => ({
          ...plan,
          ...paceForPlan(counted, totalMinutes, plan.months),
        }));
        return {
          ...course,
          minutesPerQuestion,
          minutesPerStudyDay,
          studyDaysPerWeek,
          totalMinutes,
          suggestedMonths: suggestedMonths(
            counted,
            minutesPerQuestion,
            minutesPerStudyDay,
            studyDaysPerWeek,
          ),
          plans,
          timeFreezePlans: normalizeTimeFreezePlans(doc?.timeFreezePlans),
          guiderSchedules: normalizeGuiderSchedules(doc?.guiderSchedules),
        };
      }),
    };
  }

  async saveCourseDuration(dto: SaveCourseDurationDto) {
    const db = await this.mongo.getDb();
    const subCategoryId = dto.subCategoryId.trim();
    if (!subCategoryId) {
      throw new BadRequestException('Choose a course.');
    }
    const existing = await db.collection('admin_course_durations').findOne({ subCategoryId });
    const plans: DurationPlan[] = normalizeDurationPlans(dto.plans);
    const timeFreezePlans =
      dto.timeFreezePlans === undefined
        ? normalizeTimeFreezePlans(existing?.timeFreezePlans)
        : normalizeTimeFreezePlans(dto.timeFreezePlans);
    const guiderSchedules =
      dto.guiderSchedules === undefined
        ? normalizeGuiderSchedules(existing?.guiderSchedules)
        : normalizeGuiderSchedules(dto.guiderSchedules);
    const now = new Date();
    const doc = {
      subCategoryId,
      minutesPerQuestion: Math.max(1, Math.round(dto.minutesPerQuestion)),
      minutesPerStudyDay: Math.max(1, Math.round(dto.minutesPerStudyDay)),
      studyDaysPerWeek: Math.max(1, Math.min(7, Math.round(dto.studyDaysPerWeek))),
      plans,
      timeFreezePlans,
      guiderSchedules,
      updatedAt: now,
    };
    await db.collection('admin_course_durations').updateOne(
      { subCategoryId },
      { $set: doc, $setOnInsert: { createdAt: now } },
      { upsert: true },
    );
    const label = plans.map((plan) => `${plan.label} $${plan.priceUsd}`).join(', ');
    await this.recordAudit('SAVE_COURSE_DURATION', 'COURSE_DURATION', `${subCategoryId}: ${label}`);
    const listed = await this.listCourseDurations();
    return listed.courses.find((course) => course.subCategoryId === subCategoryId) ?? doc;
  }

  async listEmailCampaigns() {
    const db = await this.mongo.getDb();
    const docs = await db.collection('admin_email_campaigns').find({}).sort({ createdAt: -1 }).toArray();
    return {
      campaigns: docs.map((doc) => ({
        id: doc._id.toHexString(),
        name: String(doc.name ?? ''),
        subject: String(doc.subject ?? ''),
        body: String(doc.body ?? ''),
        audience: String(doc.audience ?? 'students'),
        status: String(doc.status ?? 'draft'),
        sentCount: Number(doc.sentCount ?? 0),
        failedCount: Number(doc.failedCount ?? 0),
        createdAt: doc.createdAt ? new Date(doc.createdAt as Date).toISOString() : '',
        sentAt: doc.sentAt ? new Date(doc.sentAt as Date).toISOString() : '',
      })),
    };
  }

  async saveEmailCampaign(dto: {
    id?: string;
    name: string;
    subject: string;
    body: string;
    audience: 'all' | 'students' | 'free' | 'teachers';
  }) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const fields = {
      name: dto.name.trim(),
      subject: dto.subject.trim(),
      body: dto.body.trim(),
      audience: dto.audience,
      updatedAt: now,
    };
    if (dto.id && ObjectId.isValid(dto.id)) {
      const updated = await db.collection('admin_email_campaigns').findOneAndUpdate(
        { _id: new ObjectId(dto.id) },
        { $set: fields },
        { returnDocument: 'after' },
      );
      if (!updated) throw new NotFoundException('Campaign not found.');
      return { id: dto.id, ...fields, status: String(updated.status ?? 'draft') };
    }
    const inserted = await db.collection('admin_email_campaigns').insertOne({
      ...fields,
      status: 'draft',
      sentCount: 0,
      failedCount: 0,
      createdAt: now,
    });
    await this.recordAudit('SAVE_EMAIL_CAMPAIGN', 'MARKETING', fields.name);
    return { id: inserted.insertedId.toHexString(), ...fields, status: 'draft' };
  }

  async deleteEmailCampaign(id: string) {
    if (!ObjectId.isValid(id)) throw new BadRequestException('Campaign id is not valid.');
    const db = await this.mongo.getDb();
    const res = await db.collection('admin_email_campaigns').deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) throw new NotFoundException('Campaign not found.');
    return { deleted: true, id };
  }

  async sendEmailCampaign(id: string, testTo?: string) {
    if (!ObjectId.isValid(id)) throw new BadRequestException('Campaign id is not valid.');
    const db = await this.mongo.getDb();
    const campaign = await db.collection('admin_email_campaigns').findOne({ _id: new ObjectId(id) });
    if (!campaign) throw new NotFoundException('Campaign not found.');
    const audience = String(campaign.audience ?? 'students');
    const people = testTo?.trim()
      ? [{ email: testTo.trim(), displayName: 'there' }]
      : await this.marketingRecipients(audience);
    const html = this.marketingHtml(String(campaign.subject ?? ''), String(campaign.body ?? ''));
    let sent = 0;
    let failed = 0;
    let configured = true;
    for (const person of people.slice(0, 200)) {
      try {
        const ok = await this.emailService.sendMarketingEmail(person.email, String(campaign.subject ?? 'Knowmili'), html.replace('{{name}}', person.displayName));
        if (!ok) {
          configured = false;
          break;
        }
        sent += 1;
      } catch {
        failed += 1;
      }
    }
    if (!testTo?.trim()) {
      await db.collection('admin_email_campaigns').updateOne(
        { _id: campaign._id },
        {
          $set: {
            status: configured && sent > 0 ? 'sent' : 'draft',
            sentCount: sent,
            failedCount: failed,
            recipientCount: people.length,
            sentAt: configured && sent > 0 ? new Date() : null,
          },
        },
      );
      await this.recordAudit('SEND_EMAIL_CAMPAIGN', 'MARKETING', String(campaign.name ?? id));
    }
    return {
      id,
      sent,
      failed,
      recipients: people.length,
      configured,
      test: Boolean(testTo?.trim()),
    };
  }

  async getSocialConfig() {
    const db = await this.mongo.getDb();
    const doc = await db.collection('admin_social_config').findOne({ key: 'GLOBAL' });
    return {
      profiles: normalizeSocialProfiles(doc?.profiles),
      posts: normalizeSocialPosts(doc?.posts),
    };
  }

  async saveSocialConfig(profiles: unknown, posts: unknown) {
    const nextProfiles = normalizeSocialProfiles(profiles);
    const nextPosts = normalizeSocialPosts(posts);
    const db = await this.mongo.getDb();
    await db.collection('admin_social_config').updateOne(
      { key: 'GLOBAL' },
      { $set: { key: 'GLOBAL', profiles: nextProfiles, posts: nextPosts, updatedAt: new Date() } },
      { upsert: true },
    );
    await this.recordAudit('SAVE_SOCIAL', 'MARKETING', `${nextProfiles.length} profiles`);
    return { profiles: nextProfiles, posts: nextPosts };
  }

  private async marketingRecipients(audience: string) {
    const { users } = await this.listUserManagement();
    return users
      .filter((user) => user.isActive && user.email)
      .filter((user) => {
        if (audience === 'students') return user.role === 'STUDENT';
        if (audience === 'teachers') return user.role === 'TEACHER';
        if (audience === 'free') return user.planId === 'FREE';
        return true;
      })
      .map((user) => ({ email: user.email, displayName: user.displayName || 'Learner' }));
  }

  private marketingHtml(subject: string, body: string) {
    const safe = body
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '<br />');
    return `<div style="font-family:Arial,sans-serif;background:#F6FDE8;padding:24px"><div style="max-width:560px;margin:0 auto;background:#fff;border-radius:24px;padding:28px"><p style="font-size:12px;font-weight:800;letter-spacing:.08em">KNOWMILI</p><h1 style="font-size:22px;margin:8px 0">${subject.replace(/</g, '')}</h1><p style="font-size:14px;line-height:1.6;color:#333">Hi {{name}},</p><p style="font-size:14px;line-height:1.6;color:#333">${safe}</p></div></div>`;
  }

  private async recordAudit(action: string, entityType: string, label: string): Promise<void> {
    const db = await this.mongo.getDb();
    await db.collection('admin_audit_logs').insertOne({
      action,
      entityType,
      label,
      createdAt: new Date(),
    });
  }
}
