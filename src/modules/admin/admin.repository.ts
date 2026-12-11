import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes, scryptSync } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { MongoService } from '@/infrastructure/mongo/mongo.service';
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
  SaveExamLevelDto,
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

@Injectable()
export class AdminRepository {
  constructor(private readonly mongo: MongoService) {}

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
    ]);

    return {
      totalStudents,
      activeStudents,
      publishedCourses,
      totalCourses,
      totalQuestions,
      publishedQuestions,
      draftQuestions,
      pendingReviewQuestions,
      totalTheoryLessons,
      totalGameSequences,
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
      categoryId: String(d.categoryId ?? ''),
      categoryTitle: String(d.categoryTitle ?? ''),
      subCategoryId: String(d.subCategoryId ?? ''),
      subCategoryTitle: String(d.subCategoryTitle ?? ''),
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
    let categoryTitle = (dto.categoryTitle ?? '').trim();
    let subCategoryTitle = (dto.subCategoryTitle ?? '').trim();

    if (categoryId && !categoryTitle && ObjectId.isValid(categoryId)) {
      const catDoc = await db
        .collection('admin_course_categories')
        .findOne({ _id: new ObjectId(categoryId) });
      if (catDoc?.title) {
        categoryTitle = String(catDoc.title).trim();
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
      categoryId,
      categoryTitle,
      subCategoryId,
      subCategoryTitle,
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

  async deleteExamLevel(id: string) {
    const db = await this.mongo.getDb();
    const res = await db.collection('admin_exam_levels').deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Exam level "${id}" not found`);
    }
    await this.recordAudit('DELETE_EXAM_LEVEL', 'EXAM_LEVEL', id);
    return { deleted: true, id };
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
    const allowedContentTypes = new Set(['exam_level', 'alphabet', 'reading', 'theory']);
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
        xp: Math.max(5, Number(n.xp) || 15),
        nodeColor: String(n.nodeColor || fallbackColor || '#58CC02'),
        offsetPx: Number.isFinite(Number(n.offsetPx)) ? Number(n.offsetPx) : 0,
      };
    });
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
      role: dto.role || 'TEACHER',
      targetTrack: dto.targetTrack ?? 'JLPT_N5',
      locale: dto.locale ?? 'en',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    const res = await db.collection('users').insertOne(doc);
    await this.recordAudit('CREATE_USER', 'USER', `${doc.displayName} (${doc.role})`);
    return {
      id: res.insertedId.toHexString(),
      email: doc.email,
      displayName: doc.displayName,
      role: doc.role,
      targetTrack: doc.targetTrack,
      locale: doc.locale,
      isActive: doc.isActive,
      createdAt: now.toISOString(),
    };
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

  async deleteUser(id: string) {
    const db = await this.mongo.getDb();
    const res = await db.collection('users').deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`User "${id}" not found`);
    }
    await this.recordAudit('DELETE_USER', 'USER', id);
    return { deleted: true, id };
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
