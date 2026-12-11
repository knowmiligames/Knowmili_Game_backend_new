import { BadRequestException, Injectable } from '@nestjs/common';
import { ObjectId } from 'mongodb';
import {
  interpolateNotificationTemplate,
  normalizeNotificationChannels,
  normalizeNotificationPriority,
  normalizeNotificationSystemConfig,
  normalizeNotificationTone,
  priorityRank,
  type BuiltNotificationItem,
} from '@/common/notifications/notification-defaults';
import { MongoService } from '@/infrastructure/mongo/mongo.service';
import { DEFAULT_COUNTRIES } from './default-countries';
import type { CourseSummaryDto } from './dto/course-summary.dto';

@Injectable()
export class CatalogRepository {
  constructor(private readonly mongo: MongoService) {}

  async findPublishedCourses(countryCode?: string): Promise<CourseSummaryDto[]> {
    const db = await this.mongo.getDb();
    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (countryCode) {
      filter.countryCode = countryCode.toUpperCase();
    }

    const docs = await db
      .collection('admin_courses')
      .find(filter)
      .sort({ displayOrder: 1, createdAt: 1 })
      .toArray();

    return docs.map((d) => ({
      id: d._id.toHexString(),
      countryCode: String(d.countryCode ?? 'JP'),
      code: String(d.code ?? ''),
      slug: String(d.slug ?? ''),
      englishName: String(d.englishName ?? d.code ?? ''),
      japaneseName: d.japaneseName ? String(d.japaneseName) : undefined,
      shortDescription: d.shortDescription ? String(d.shortDescription) : undefined,
      category: String(d.category ?? 'JLPT'),
      level: String(d.level ?? ''),
      displayOrder: Number(d.displayOrder ?? 0),
      status: String(d.status ?? 'PUBLISHED'),
    }));
  }

  async findPublishedCourseCategories(countryCode?: string) {
    const db = await this.mongo.getDb();
    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (countryCode) {
      filter.countryCode = countryCode.toUpperCase();
    }

    const docs = await db
      .collection('admin_course_categories')
      .find(filter)
      .sort({ displayOrder: 1, createdAt: 1 })
      .toArray();

    return docs.map((d) => ({
      id: d._id.toHexString(),
      title: String(d.title ?? ''),
      badgeLabel: String(d.badgeLabel ?? ''),
      description: String(d.description ?? ''),
      ctaText: String(d.ctaText ?? 'Start Course'),
      ctaLink: String(d.ctaLink ?? '/courses'),
      accentColor: String(d.accentColor ?? '#7956CF'),
      countryCode: String(d.countryCode ?? 'JP'),
      displayOrder: Number(d.displayOrder ?? 0),
      status: String(d.status ?? 'PUBLISHED'),
    }));
  }

  private normalizeCategoryRoute(raw?: string): string {
    const trimmed = String(raw ?? '').trim();
    if (!trimmed) return '/courses';
    const withSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    return withSlash.length > 1 ? withSlash.replace(/\/+$/, '').toLowerCase() : withSlash;
  }

  async findPublishedCategoryPageByRoute(route: string) {
    const db = await this.mongo.getDb();
    const normalized = this.normalizeCategoryRoute(route);

    const [doc, categories] = await Promise.all([
      db.collection('admin_category_pages').findOne({
        targetRoute: normalized,
        status: 'PUBLISHED',
      }),
      db.collection('admin_course_categories').find({ status: 'PUBLISHED' }).toArray(),
    ]);

    const matchedCategory = categories.find(
      (c) =>
        (doc?.categoryId && c._id.toHexString() === String(doc.categoryId)) ||
        this.normalizeCategoryRoute(String(c.ctaLink ?? '')) === normalized,
    );

    if (doc) {
      return {
        id: doc._id.toHexString(),
        categoryId: String(doc.categoryId || (matchedCategory ? matchedCategory._id.toHexString() : '')),
        categoryTitle: String(matchedCategory?.title ?? doc.heading ?? ''),
        targetRoute: String(doc.targetRoute ?? normalized),
        welcomeMessage: String(doc.welcomeMessage ?? ''),
        heading: String(doc.heading ?? ''),
        subheading: String(doc.subheading ?? ''),
        subCategories: Array.isArray(doc.subCategories) ? doc.subCategories : [],
        status: String(doc.status ?? 'PUBLISHED'),
      };
    }

    if (matchedCategory) {
      const catId = matchedCategory._id.toHexString();
      const catTitle = String(matchedCategory.title ?? 'Course Category');
      return {
        id: catId,
        categoryId: catId,
        categoryTitle: catTitle,
        targetRoute: normalized,
        welcomeMessage: String(matchedCategory.badgeLabel || `Welcome to ${catTitle}`),
        heading: catTitle,
        subheading: String(matchedCategory.description ?? ''),
        subCategories: [],
        status: 'PUBLISHED',
      };
    }

    return null;
  }

  async findPublishedExamLevels(subCategoryId?: string) {
    const db = await this.mongo.getDb();
    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (subCategoryId) {
      filter.subCategoryId = subCategoryId;
    }
    const docs = await db
      .collection('admin_exam_levels')
      .find(filter)
      .sort({ levelNumber: 1, updatedAt: -1 })
      .toArray();
    return docs.map((d) => ({
      id: d._id.toHexString(),
      subCategoryId: String(d.subCategoryId ?? ''),
      subCategoryTitle: String(d.subCategoryTitle ?? ''),
      categoryPageRoute: String(d.categoryPageRoute ?? ''),
      examPath: String(d.examPath ?? `/exam/${String(d.subCategoryId ?? '')}`),
      levelNumber: Number(d.levelNumber ?? 1),
      levelTitle: String(d.levelTitle ?? ''),
      xpReward: Number(d.xpReward ?? 15),
      questions: Array.isArray(d.questions) ? d.questions : [],
      status: String(d.status ?? 'PUBLISHED'),
    }));
  }

  async findUserStartedCourses(userId: string) {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('user_started_courses')
      .find({ userId })
      .sort({ updatedAt: -1 })
      .toArray();
    return docs.map((d) => ({
      id: d._id.toHexString(),
      userId: String(d.userId ?? ''),
      subCategoryId: String(d.subCategoryId ?? ''),
      subCategoryTitle: String(d.subCategoryTitle ?? ''),
      categoryPageRoute: String(d.categoryPageRoute ?? '/courses'),
      examPath: String(d.examPath ?? `/exam/${String(d.subCategoryId ?? '')}`),
      totalLevels: Number(d.totalLevels ?? 1),
      completedLevelNumbers: Array.isArray(d.completedLevelNumbers) ? d.completedLevelNumbers : [],
      lastLevelNumber: Number(d.lastLevelNumber ?? 1),
      xpEarned: Number(d.xpEarned ?? 0),
      updatedAt: d.updatedAt ? new Date(d.updatedAt as string | Date).toISOString() : '',
    }));
  }

  async upsertUserStartedCourse(payload: {
    userId: string;
    subCategoryId: string;
    subCategoryTitle?: string;
    categoryPageRoute?: string;
    examPath?: string;
    totalLevels?: number;
    completedLevelNumbers?: number[];
    lastLevelNumber?: number;
    xpEarned?: number;
  }) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const doc = {
      userId: payload.userId,
      subCategoryId: payload.subCategoryId,
      subCategoryTitle: payload.subCategoryTitle ?? '',
      categoryPageRoute: payload.categoryPageRoute ?? '/courses',
      examPath: payload.examPath ?? `/exam/${payload.subCategoryId}`,
      totalLevels: payload.totalLevels ?? 1,
      completedLevelNumbers: payload.completedLevelNumbers ?? [],
      lastLevelNumber: payload.lastLevelNumber ?? 1,
      xpEarned: payload.xpEarned ?? 0,
      updatedAt: now,
    };
    await db
      .collection('user_started_courses')
      .updateOne(
        { userId: payload.userId, subCategoryId: payload.subCategoryId },
        { $set: doc, $setOnInsert: { createdAt: now } },
        { upsert: true },
      );
    return doc;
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

  async findPublishedSubCategories() {
    const db = await this.mongo.getDb();
    const [pages, categories] = await Promise.all([
      db
        .collection('admin_category_pages')
        .find({ status: 'PUBLISHED' })
        .sort({ updatedAt: -1 })
        .toArray(),
      db
        .collection('admin_course_categories')
        .find({ status: 'PUBLISHED' })
        .sort({ displayOrder: 1, createdAt: 1 })
        .toArray(),
    ]);

    const items: Array<{
      id: string;
      title: string;
      categoryId: string;
      categoryTitle: string;
      targetRoute: string;
    }> = [];
    const seen = new Set<string>();

    for (const page of pages) {
      const pageCatId = String(page.categoryId ?? '');
      const targetRoute = String(page.targetRoute ?? '/courses');
      const matchedCat = categories.find(
        (c) => c._id.toHexString() === pageCatId || String(c.ctaLink ?? '') === targetRoute,
      );
      const subs = Array.isArray(page.subCategories)
        ? (page.subCategories as Array<Record<string, unknown>>)
        : [];
      for (const sub of subs) {
        const subId = String(sub.id ?? '').trim();
        if (!subId || seen.has(subId)) continue;
        seen.add(subId);
        items.push({
          id: subId,
          title: String(sub.title ?? ''),
          categoryId: matchedCat ? matchedCat._id.toHexString() : pageCatId,
          categoryTitle: String(matchedCat?.title ?? page.heading ?? targetRoute),
          targetRoute,
        });
      }
    }

    return items;
  }

  async findPublishedLearningPaths(subCategoryIds?: string[]) {
    const db = await this.mongo.getDb();
    const filter: Record<string, unknown> = {
      status: 'PUBLISHED',
      isTemplate: { $ne: true },
    };
    if (subCategoryIds && subCategoryIds.length > 0) {
      filter.subCategoryId = { $in: subCategoryIds };
    } else {
      filter.subCategoryId = { $nin: ['', null] };
    }
    const docs = await db
      .collection('admin_learning_paths')
      .find(filter)
      .sort({ updatedAt: -1 })
      .toArray();

    const seenSubCategories = new Set<string>();
    const results: Array<{
      id: string;
      title: string;
      description: string;
      categoryId: string;
      categoryTitle: string;
      subCategoryId: string;
      subCategoryTitle: string;
      themeColor: string;
      accentColor: string;
      nodes: ReturnType<CatalogRepository['normalizePathNodes']>;
      status: string;
      updatedAt: string;
    }> = [];

    for (const d of docs) {
      const subCategoryId = String(d.subCategoryId ?? '').trim();
      if (!subCategoryId || seenSubCategories.has(subCategoryId)) continue;
      seenSubCategories.add(subCategoryId);
      const accentColor = String(d.accentColor ?? '#58CC02');
      results.push({
        id: d._id.toHexString(),
        title: String(d.title ?? ''),
        description: String(d.description ?? ''),
        categoryId: String(d.categoryId ?? ''),
        categoryTitle: String(d.categoryTitle ?? ''),
        subCategoryId,
        subCategoryTitle: String(d.subCategoryTitle ?? ''),
        themeColor: String(d.themeColor ?? '#000000'),
        accentColor,
        nodes: this.normalizePathNodes(d.nodes, accentColor),
        status: String(d.status ?? 'PUBLISHED'),
        updatedAt: d.updatedAt ? new Date(d.updatedAt as string | Date).toISOString() : '',
      });
    }

    return results;
  }

  async findPublishedLearningPathOrganizers() {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('admin_learning_path_organizers')
      .find({ status: 'PUBLISHED' })
      .sort({ updatedAt: -1 })
      .toArray();

    const seenCategories = new Set<string>();
    const results: Array<{
      id: string;
      categoryId: string;
      categoryTitle: string;
      title: string;
      description: string;
      themeColor: string;
      connectedSubCategoryIds: string[];
      enforceSequentialLock: boolean;
      status: string;
      updatedAt: string;
    }> = [];

    for (const d of docs) {
      const catId = String(d.categoryId ?? '').trim();
      if (!catId || seenCategories.has(catId)) continue;
      seenCategories.add(catId);
      const connectedSubCategoryIds = Array.isArray(d.connectedSubCategoryIds)
        ? Array.from(
            new Set(d.connectedSubCategoryIds.map((s) => String(s).trim()).filter(Boolean)),
          )
        : [];
      if (connectedSubCategoryIds.length === 0) continue;
      results.push({
        id: d._id.toHexString(),
        categoryId: catId,
        categoryTitle: String(d.categoryTitle ?? ''),
        title: String(d.title ?? ''),
        description: String(d.description ?? ''),
        themeColor: String(d.themeColor ?? '#000000'),
        connectedSubCategoryIds,
        enforceSequentialLock: d.enforceSequentialLock !== false,
        status: String(d.status ?? 'PUBLISHED'),
        updatedAt: d.updatedAt ? new Date(d.updatedAt as string | Date).toISOString() : '',
      });
    }

    return results;
  }

  async findPublishedCountries() {
    const db = await this.mongo.getDb();
    const col = db.collection('admin_countries');
    const totalCount = await col.countDocuments({});
    if (totalCount === 0) {
      const now = new Date();
      await col.insertMany(
        DEFAULT_COUNTRIES.map((c) => ({
          ...c,
          createdAt: now,
          updatedAt: now,
        })),
      );
    }
    const docs = await col
      .find({ status: 'PUBLISHED' })
      .sort({ displayOrder: 1, createdAt: 1 })
      .toArray();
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
    }));
  }

  async findPublishedAlphabetPractices(countryCode?: string) {
    const db = await this.mongo.getDb();
    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (countryCode) {
      filter.countryCode = countryCode.trim().toUpperCase();
    }
    const docs = await db
      .collection('admin_foundation_alphabet')
      .find(filter)
      .sort({ displayOrder: 1, createdAt: 1, _id: 1 })
      .toArray();
    return docs.map((d) => {
      const id = d._id.toHexString();
      const scriptName = String(d.scriptName ?? '');
      const title = String(d.title ?? '');
      const description = String(d.description ?? '');
      return {
        id,
        countryCode: String(d.countryCode ?? 'JP'),
        categoryId: String(d.categoryId ?? ''),
        categoryTitle: String(d.categoryTitle ?? ''),
        categoryRoute: String(d.categoryRoute ?? ''),
        courseId: String(d.courseId ?? ''),
        courseTitle: String(d.courseTitle ?? ''),
        scriptName,
        scriptBadge: String(d.scriptBadge ?? ''),
        title,
        description,
        cardTitle: String(d.cardTitle || title),
        cardBadge: String(d.cardBadge || `Foundation • ${scriptName}`),
        cardDescription: String(d.cardDescription || description),
        cardCtaText: String(d.cardCtaText || `Start ${scriptName || 'Alphabet'} Practice`),
        cardCtaLink: String(d.cardCtaLink || `/foundation/alphabet/${id}`),
        ttsLocale: String(d.ttsLocale ?? 'ja-JP'),
        accentColor: String(d.accentColor ?? '#58CC02'),
        xpReward: Number(d.xpReward ?? 15),
        displayOrder: Number(d.displayOrder ?? 1),
        tilesPerRow: Math.min(12, Math.max(1, Number(d.tilesPerRow) || 5)),
        subTopics: Array.isArray(d.subTopics) ? d.subTopics : [],
        lessonArrangements:
          d.lessonArrangements && typeof d.lessonArrangements === 'object'
            ? d.lessonArrangements
            : {},
        characters: Array.isArray(d.characters) ? d.characters : [],
        status: String(d.status ?? 'PUBLISHED'),
      };
    });
  }

  async findPublishedReadingPractices(countryCode?: string) {
    const db = await this.mongo.getDb();
    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (countryCode) {
      filter.countryCode = countryCode.trim().toUpperCase();
    }
    const docs = await db
      .collection('admin_foundation_reading')
      .find(filter)
      .sort({ displayOrder: 1, updatedAt: -1 })
      .toArray();
    return docs.map((d) => ({
      id: d._id.toHexString(),
      countryCode: String(d.countryCode ?? 'JP'),
      levelLabel: String(d.levelLabel ?? 'Foundation Level 1'),
      title: String(d.title ?? ''),
      passageText: String(d.passageText ?? ''),
      phoneticGuide: String(d.phoneticGuide ?? ''),
      translationText: String(d.translationText ?? ''),
      ttsLocale: String(d.ttsLocale ?? 'ja-JP'),
      accentColor: String(d.accentColor ?? '#0B5FFF'),
      xpReward: Number(d.xpReward ?? 20),
      displayOrder: Number(d.displayOrder ?? 1),
      passThreshold: Math.min(100, Math.max(50, Number(d.passThreshold) || 80)),
      acceptedVariants: Array.isArray(d.acceptedVariants)
        ? d.acceptedVariants.map((v) => String(v)).filter(Boolean)
        : [],
      vocabulary: Array.isArray(d.vocabulary) ? d.vocabulary : [],
      questions: Array.isArray(d.questions) ? d.questions : [],
      status: String(d.status ?? 'PUBLISHED'),
    }));
  }

  async findUserAlphabetProgress(userId: string, practiceId?: string) {
    const db = await this.mongo.getDb();
    const filter: Record<string, unknown> = { userId };
    if (practiceId) {
      filter.practiceId = practiceId;
    }
    const docs = await db
      .collection('user_alphabet_progress')
      .find(filter)
      .sort({ updatedAt: -1 })
      .toArray();
    return docs.map((d) => ({
      id: d._id.toHexString(),
      userId: String(d.userId ?? ''),
      practiceId: String(d.practiceId ?? ''),
      completedCharacterIds: Array.isArray(d.completedCharacterIds)
        ? d.completedCharacterIds.map((x) => String(x))
        : [],
      xpEarned: Number(d.xpEarned ?? 0),
      updatedAt: d.updatedAt ? new Date(d.updatedAt as string | Date).toISOString() : '',
    }));
  }

  async upsertUserAlphabetProgress(payload: {
    userId: string;
    practiceId: string;
    completedCharacterIds?: string[];
    xpEarned?: number;
  }) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const uniqueIds = Array.from(
      new Set((payload.completedCharacterIds ?? []).map((s) => String(s)).filter(Boolean)),
    );
    const doc = {
      userId: payload.userId,
      practiceId: payload.practiceId,
      completedCharacterIds: uniqueIds,
      xpEarned: Math.max(0, Number(payload.xpEarned) || 0),
      updatedAt: now,
    };
    await db
      .collection('user_alphabet_progress')
      .updateOne(
        { userId: payload.userId, practiceId: payload.practiceId },
        { $set: doc, $setOnInsert: { createdAt: now } },
        { upsert: true },
      );
    return doc;
  }

  async findUserReadingProgress(userId: string) {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('user_reading_progress')
      .find({ userId })
      .sort({ updatedAt: -1 })
      .toArray();
    return docs.map((d) => ({
      id: d._id.toHexString(),
      userId: String(d.userId ?? ''),
      readingPracticeId: String(d.readingPracticeId ?? ''),
      subCategoryId: String(d.subCategoryId ?? ''),
      completedNodeIds: Array.isArray(d.completedNodeIds)
        ? d.completedNodeIds.map((x) => String(x))
        : [],
      accuracyScore: Number(d.accuracyScore ?? 100),
      xpEarned: Number(d.xpEarned ?? 0),
      updatedAt: d.updatedAt ? new Date(d.updatedAt as string | Date).toISOString() : '',
    }));
  }

  async upsertUserReadingProgress(payload: {
    userId: string;
    readingPracticeId: string;
    subCategoryId?: string;
    nodeId?: string;
    accuracyScore?: number;
    xpEarned?: number;
  }) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const col = db.collection('user_reading_progress');
    const existing = await col.findOne({
      userId: payload.userId,
      readingPracticeId: payload.readingPracticeId,
    });
    const prevNodes = Array.isArray(existing?.completedNodeIds)
      ? existing.completedNodeIds.map((x) => String(x))
      : [];
    const nextNodes = Array.from(
      new Set([...prevNodes, ...(payload.nodeId ? [payload.nodeId] : [])].filter(Boolean)),
    );
    const doc = {
      userId: payload.userId,
      readingPracticeId: payload.readingPracticeId,
      subCategoryId: payload.subCategoryId ?? String(existing?.subCategoryId ?? ''),
      completedNodeIds: nextNodes,
      accuracyScore: Math.max(
        Number(existing?.accuracyScore ?? 0),
        Math.round(Number(payload.accuracyScore ?? 100)),
      ),
      xpEarned: Math.max(Number(existing?.xpEarned ?? 0), Math.max(0, Number(payload.xpEarned) || 0)),
      updatedAt: now,
    };
    await col.updateOne(
      { userId: payload.userId, readingPracticeId: payload.readingPracticeId },
      { $set: doc, $setOnInsert: { createdAt: now } },
      { upsert: true },
    );
    return doc;
  }

  async findAllTheoryLessons() {
    const db = await this.mongo.getDb();
    const [theoryDocs, examDocs] = await Promise.all([
      db
        .collection('admin_theory')
        .find({ status: { $ne: 'DRAFT' } })
        .sort({ displayOrder: 1, createdAt: 1 })
        .toArray(),
      db.collection('admin_exam_levels').find({}).sort({ levelNumber: 1 }).toArray(),
    ]);

    const items: Array<{
      id: string;
      code: string;
      title: string;
      category: string;
      categoryId: string;
      categoryTitle: string;
      subCategoryId: string;
      subCategoryTitle: string;
      summary: string;
      documentHtml: string;
      blocks: Array<Record<string, unknown>>;
      displayOrder: number;
      source: 'theory_doc' | 'exam_question';
      updatedAt: string;
    }> = [];

    theoryDocs.forEach((d, idx) => {
      items.push({
        id: d._id.toHexString(),
        code: String(d.code ?? `TH-${idx + 1}`),
        title: String(d.title ?? 'Theory Lesson'),
        category: String(d.category ?? d.subCategoryTitle ?? d.categoryTitle ?? 'THEORY'),
        categoryId: String(d.categoryId ?? ''),
        categoryTitle: String(d.categoryTitle ?? ''),
        subCategoryId: String(d.subCategoryId ?? ''),
        subCategoryTitle: String(d.subCategoryTitle ?? ''),
        summary: String(d.summary ?? ''),
        documentHtml: String(d.documentHtml ?? ''),
        blocks: Array.isArray(d.blocks) ? (d.blocks as Array<Record<string, unknown>>) : [],
        displayOrder: Number(d.displayOrder ?? idx + 1),
        source: 'theory_doc',
        updatedAt: d.updatedAt ? new Date(d.updatedAt as string | Date).toISOString() : '',
      });
    });

    for (const lvl of examDocs) {
      const lvlId = lvl._id.toHexString();
      const subId = String(lvl.subCategoryId ?? '');
      const subTitle = String(lvl.subCategoryTitle ?? 'Course');
      const levelNum = Number(lvl.levelNumber ?? 1);
      const questions = Array.isArray(lvl.questions)
        ? (lvl.questions as Array<Record<string, unknown>>)
        : [];
      for (const q of questions) {
        const theory = q.theory as Record<string, unknown> | undefined;
        const tBlocks = Array.isArray(theory?.blocks)
          ? (theory.blocks as Array<Record<string, unknown>>)
          : [];
        const tTitle = String(theory?.title ?? '').trim();
        if (tTitle || tBlocks.length > 0) {
          const qId = String(q.id ?? 'q');
          items.push({
            id: `qt_${lvlId}_${qId}`,
            code: `L${levelNum}`,
            title: tTitle || `${subTitle} Level ${levelNum} Theory`,
            category: subTitle,
            categoryId: '',
            categoryTitle: '',
            subCategoryId: subId,
            subCategoryTitle: subTitle,
            summary: String(theory?.summary ?? ''),
            documentHtml: '',
            blocks: tBlocks,
            displayOrder: 900 + levelNum,
            source: 'exam_question',
            updatedAt: '',
          });
        }
      }
    }

    return items;
  }

  async findPublishedVocabularyBanks(categoryId?: string, subCategoryId?: string) {
    const db = await this.mongo.getDb();
    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (categoryId) {
      filter.categoryId = categoryId.trim();
    }
    if (subCategoryId) {
      filter.subCategoryId = subCategoryId.trim();
    }
    const docs = await db
      .collection('admin_vocabulary_banks')
      .find(filter)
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

  async findPublishedKanjiBanks(categoryId?: string, subCategoryId?: string) {
    const db = await this.mongo.getDb();
    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (categoryId) {
      filter.categoryId = categoryId.trim();
    }
    if (subCategoryId) {
      filter.subCategoryId = subCategoryId.trim();
    }
    const docs = await db
      .collection('admin_kanji_banks')
      .find(filter)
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

  async getGlobalEconomyConfig() {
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
    };
  }

  private formatLocalDateKey(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private parseDateKeyToUtcMs(key: string): number {
    const parts = key.split('-');
    const y = Number(parts[0] ?? 2026);
    const m = Number(parts[1] ?? 1);
    const d = Number(parts[2] ?? 1);
    return Date.UTC(y, m - 1, d);
  }

  private diffCalendarDays(fromKey: string, toKey: string): number {
    const msPerDay = 24 * 60 * 60 * 1000;
    return Math.round((this.parseDateKeyToUtcMs(toKey) - this.parseDateKeyToUtcMs(fromKey)) / msPerDay);
  }

  private addCalendarDays(baseKey: string, deltaDays: number): string {
    const msPerDay = 24 * 60 * 60 * 1000;
    const dt = new Date(this.parseDateKeyToUtcMs(baseKey) + deltaDays * msPerDay);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  async getOrRefreshEconomyWallet(rawUserId: string) {
    const userId = (rawUserId || 'guest').trim() || 'guest';
    const db = await this.mongo.getDb();
    const config = await this.getGlobalEconomyConfig();
    const walletsCol = db.collection('user_economy_wallets');
    const mistakesCol = db.collection('user_mistake_questions');
    const now = new Date();
    const todayKey = this.formatLocalDateKey(now);
    const yesterdayKey = this.addCalendarDays(todayKey, -1);

    let doc = await walletsCol.findOne({ userId });
    if (!doc) {
      const fresh = {
        userId,
        hearts: config.maxHearts,
        gems: config.welcomeGems,
        lastRefillAnchorAt: null as Date | null,
        unlimitedHeartsUntil: null as Date | null,
        claimedKeys: [] as string[],
        currentStreak: 0,
        longestStreak: 0,
        streakFreezes: 0,
        activeDates: [] as string[],
        frozenDates: [] as string[],
        dailyXpByDate: {} as Record<string, number>,
        dailyGoalTier: 'REGULAR',
        dailyGoalXp: 20,
        dailyGoalRewardedDates: [] as string[],
        createdAt: now,
        updatedAt: now,
      };
      await walletsCol.insertOne(fresh);
      doc = await walletsCol.findOne({ userId });
    }

    let hearts = Math.min(
      config.maxHearts,
      Math.max(0, Number(doc?.hearts ?? config.maxHearts)),
    );
    const gems = Math.max(0, Number(doc?.gems ?? config.welcomeGems));
    let anchor: Date | null = doc?.lastRefillAnchorAt
      ? new Date(doc.lastRefillAnchorAt as string | Date)
      : null;
    const unlimitedUntil: Date | null = doc?.unlimitedHeartsUntil
      ? new Date(doc.unlimitedHeartsUntil as string | Date)
      : null;
    const hasUnlimitedHearts = Boolean(unlimitedUntil && unlimitedUntil.getTime() > now.getTime());

    // Streak & Freeze evaluation
    let currentStreak = Math.max(0, Number(doc?.currentStreak ?? 0));
    let longestStreak = Math.max(currentStreak, Number(doc?.longestStreak ?? 0));
    let streakFreezes = Math.min(
      config.maxStreakFreezes,
      Math.max(0, Number(doc?.streakFreezes ?? 0)),
    );
    const activeDates = Array.isArray(doc?.activeDates)
      ? Array.from(new Set((doc.activeDates as string[]).map((s) => String(s)).filter(Boolean))).sort()
      : [];
    let frozenDates = Array.isArray(doc?.frozenDates)
      ? Array.from(new Set((doc.frozenDates as string[]).map((s) => String(s)).filter(Boolean))).sort()
      : [];
    const rawDailyXp =
      doc?.dailyXpByDate && typeof doc.dailyXpByDate === 'object'
        ? (doc.dailyXpByDate as Record<string, unknown>)
        : {};
    const dailyXpByDate: Record<string, number> = {};
    for (const [k, v] of Object.entries(rawDailyXp)) {
      dailyXpByDate[k] = Math.max(0, Number(v ?? 0));
    }
    const rawTier = String(doc?.dailyGoalTier ?? 'REGULAR').toUpperCase();
    const dailyGoalTier: 'CASUAL' | 'REGULAR' | 'SERIOUS' | 'INTENSE' =
      rawTier === 'CASUAL' || rawTier === 'SERIOUS' || rawTier === 'INTENSE'
        ? rawTier
        : 'REGULAR';
    const dailyGoalXp = Math.max(5, Number(doc?.dailyGoalXp ?? 20));

    const intervalMs = config.refillMinutesPerHeart * 60 * 1000;
    let dirty = false;

    if (hearts >= config.maxHearts) {
      if (anchor !== null) {
        anchor = null;
        dirty = true;
      }
    } else {
      if (!anchor) {
        anchor = now;
        dirty = true;
      } else {
        const elapsedMs = now.getTime() - anchor.getTime();
        if (elapsedMs >= intervalMs) {
          const gained = Math.floor(elapsedMs / intervalMs);
          hearts = Math.min(config.maxHearts, hearts + gained);
          anchor =
            hearts >= config.maxHearts ? null : new Date(anchor.getTime() + gained * intervalMs);
          dirty = true;
        }
      }
    }

    // Evaluate missed calendar days since last active/frozen date
    const allCoveredDates = Array.from(new Set([...activeDates, ...frozenDates])).sort();
    const lastCoveredKey = allCoveredDates[allCoveredDates.length - 1];
    if (!lastCoveredKey) {
      if (currentStreak !== 0) {
        currentStreak = 0;
        dirty = true;
      }
    } else {
      const dayGap = this.diffCalendarDays(lastCoveredKey, todayKey);
      if (dayGap > 1) {
        const missedDaysCount = dayGap - 1;
        if (currentStreak > 0 && streakFreezes >= missedDaysCount) {
          // Automatically protect the streak using equipped Streak Freezes!
          streakFreezes -= missedDaysCount;
          const newlyFrozen: string[] = [];
          for (let i = 1; i <= missedDaysCount; i += 1) {
            newlyFrozen.push(this.addCalendarDays(lastCoveredKey, i));
          }
          frozenDates = Array.from(new Set([...frozenDates, ...newlyFrozen])).sort();
          dirty = true;
        } else if (currentStreak > 0) {
          currentStreak = 0;
          dirty = true;
        }
      }
    }

    if (dirty) {
      await walletsCol.updateOne(
        { userId },
        {
          $set: {
            hearts,
            lastRefillAnchorAt: anchor,
            currentStreak,
            longestStreak,
            streakFreezes,
            frozenDates,
            updatedAt: now,
          },
        },
      );
    }

    const nextHeartInSeconds =
      hearts >= config.maxHearts || !anchor
        ? 0
        : Math.max(1, Math.ceil((intervalMs - (now.getTime() - anchor.getTime())) / 1000));

    const mistakesCount = await mistakesCol.countDocuments({
      userId,
      status: { $ne: 'MASTERED' },
    });

    const todayXp = dailyXpByDate[todayKey] ?? 0;
    const completedToday = activeDates.includes(todayKey);
    const frozenYesterday = frozenDates.includes(yesterdayKey);
    const dailyGoalMetToday = todayXp >= dailyGoalXp;

    return {
      userId,
      hearts: hasUnlimitedHearts ? config.maxHearts : hearts,
      rawHearts: hearts,
      maxHearts: config.maxHearts,
      gems,
      hasUnlimitedHearts,
      unlimitedHeartsUntil:
        hasUnlimitedHearts && unlimitedUntil ? unlimitedUntil.toISOString() : null,
      nextHeartInSeconds,
      mistakesCount,
      streak: {
        currentStreak,
        longestStreak,
        completedToday,
        frozenYesterday,
        streakFreezes,
        maxStreakFreezes: config.maxStreakFreezes,
        todayKey,
        todayXp,
        dailyGoalTier,
        dailyGoalXp,
        dailyGoalMetToday,
        activeDates,
        frozenDates,
        dailyXpByDate,
      },
      config,
    };
  }

  async getGlobalWrongAnswerConfig() {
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
    };
  }

  async deductUserHeart(payload: { userId: string; mistake?: Record<string, unknown> }) {
    const userId = (payload.userId || 'guest').trim() || 'guest';
    const db = await this.mongo.getDb();
    const [wallet, wrongCfg] = await Promise.all([
      this.getOrRefreshEconomyWallet(userId),
      this.getGlobalWrongAnswerConfig(),
    ]);
    const now = new Date();
    const isReplayPhase = Boolean(payload.mistake?.isReplayPhase);

    // Save any missed question structure into Personal Mistakes Inbox & SRS queue
    if (wrongCfg.autoSaveToMistakesInbox && payload.mistake && typeof payload.mistake === 'object') {
      const m = payload.mistake;
      const prompt = String(m.prompt ?? '').trim();
      const structure = String(m.structure ?? 'MULTIPLE_CHOICE').trim() || 'MULTIPLE_CHOICE';
      const japaneseText = String(m.japaneseText ?? '').trim();
      const audioText = String(m.audioText ?? '').trim();

      const wordTiles = Array.isArray(m.wordTiles)
        ? m.wordTiles.map((t) => String(t ?? '').trim()).filter(Boolean)
        : [];
      const correctSentenceOrder = Array.isArray(m.correctSentenceOrder)
        ? m.correctSentenceOrder.map((t) => String(t ?? '').trim()).filter(Boolean)
        : [];
      const pairs = Array.isArray(m.pairs)
        ? (m.pairs as Array<Record<string, unknown>>)
            .map((p) => ({
              left: String(p.left ?? '').trim(),
              right: String(p.right ?? '').trim(),
            }))
            .filter((p) => p.left && p.right)
        : [];
      const correctBoolean =
        typeof m.correctBoolean === 'boolean' ? m.correctBoolean : true;

      let options = Array.isArray(m.options)
        ? m.options.map((o) => String(o ?? '').trim()).filter(Boolean)
        : [];
      let correctOptionIndex = Math.max(0, Number(m.correctOptionIndex ?? 0));

      // Synthesize fallback options for Sentence Builder / Matching Pairs / True-False so quick MC drills work too
      if (options.length < 2) {
        if (structure === 'TRUE_FALSE') {
          options = ['True', 'False'];
          correctOptionIndex = correctBoolean ? 0 : 1;
        } else if (structure === 'SENTENCE_BUILDER' && correctSentenceOrder.length > 0) {
          const rightSent = correctSentenceOrder.join(' ');
          const revSent = [...correctSentenceOrder].reverse().join(' ');
          const swapped =
            correctSentenceOrder.length >= 2
              ? [
                  correctSentenceOrder[1],
                  correctSentenceOrder[0],
                  ...correctSentenceOrder.slice(2),
                ].join(' ')
              : `${rightSent} か`;
          options = Array.from(new Set([rightSent, revSent, swapped])).filter(Boolean);
          if (options.length < 2) options.push(`${rightSent} (alt)`);
          correctOptionIndex = 0;
        } else if (structure === 'MATCHING_PAIRS' && pairs.length > 0) {
          const first = pairs[0];
          if (first) {
            const distractors = pairs.slice(1).map((p) => `${first.left} → ${p.right}`);
            options = [`${first.left} → ${first.right}`, ...distractors];
            if (options.length < 2) options.push(`${first.left} → (other)`);
            correctOptionIndex = 0;
          }
        }
      }

      if (correctOptionIndex >= options.length) {
        correctOptionIndex = 0;
      }

      let correctAnswerDisplay = options[correctOptionIndex] ?? '';
      if (structure === 'SENTENCE_BUILDER' && correctSentenceOrder.length > 0) {
        correctAnswerDisplay = correctSentenceOrder.join(' ');
      } else if (structure === 'MATCHING_PAIRS' && pairs.length > 0) {
        correctAnswerDisplay = pairs.map((p) => `${p.left} = ${p.right}`).join(' • ');
      } else if (structure === 'TRUE_FALSE') {
        correctAnswerDisplay = correctBoolean ? 'True' : 'False';
      }

      const weakTerm =
        japaneseText ||
        (correctSentenceOrder.length > 0 ? correctSentenceOrder.join(' ') : '') ||
        (pairs.length > 0 ? pairs.map((p) => p.left).join(' / ') : '') ||
        correctAnswerDisplay ||
        prompt.slice(0, 48);

      if (prompt) {
        const questionKey = String(m.questionId ?? prompt).slice(0, 160);
        await db.collection('user_mistake_questions').updateOne(
          { userId, questionKey },
          {
            $set: {
              userId,
              questionKey,
              structure,
              subCategoryId: String(m.subCategoryId ?? ''),
              subCategoryTitle: String(m.subCategoryTitle ?? 'Course Review'),
              prompt,
              japaneseText,
              audioText,
              options,
              correctOptionIndex,
              wordTiles,
              correctSentenceOrder,
              pairs,
              correctBoolean,
              weakTerm,
              correctAnswerDisplay,
              explanation: String(m.explanation ?? ''),
              explanationFontSize: Math.min(
                40,
                Math.max(10, Number(m.explanationFontSize) || 14),
              ),
              srsBox: 0,
              correctStreak: 0,
              status: 'LEARNING',
              nextReviewAt: now,
              updatedAt: now,
            },
            $inc: { wrongCount: 1 },
            $setOnInsert: { createdAt: now },
          },
          { upsert: true },
        );
      }
    }

    const shouldDeductHeart =
      !wallet.hasUnlimitedHearts &&
      (!isReplayPhase || wrongCfg.deductHeartDuringReplay);

    if (shouldDeductHeart) {
      const walletsCol = db.collection('user_economy_wallets');
      const currentDoc = await walletsCol.findOne({ userId });
      const currentHearts = Math.max(0, Number(currentDoc?.hearts ?? wallet.rawHearts));
      const nextHearts = Math.max(0, currentHearts - 1);
      const existingAnchor = currentDoc?.lastRefillAnchorAt
        ? new Date(currentDoc.lastRefillAnchorAt as string | Date)
        : null;
      const nextAnchor = nextHearts < wallet.maxHearts ? (existingAnchor ?? now) : null;

      await walletsCol.updateOne(
        { userId },
        {
          $set: {
            hearts: nextHearts,
            lastRefillAnchorAt: nextAnchor,
            updatedAt: now,
          },
        },
      );
    }

    return this.getOrRefreshEconomyWallet(userId);
  }

  async buyUserHeartsWithGems(payload: {
    userId: string;
    item: 'ONE_HEART' | 'FULL_REFILL' | 'UNLIMITED_24H' | 'STREAK_FREEZE';
  }) {
    const userId = (payload.userId || 'guest').trim() || 'guest';
    const db = await this.mongo.getDb();
    const wallet = await this.getOrRefreshEconomyWallet(userId);
    const { config } = wallet;
    const now = new Date();

    if (payload.item === 'STREAK_FREEZE') {
      if (wallet.streak.streakFreezes >= config.maxStreakFreezes) {
        throw new BadRequestException(
          `You already have the maximum ${config.maxStreakFreezes}/${config.maxStreakFreezes} Streak Freezes equipped!`,
        );
      }
      const freezeCost = config.gemCostStreakFreeze;
      if (wallet.gems < freezeCost) {
        throw new BadRequestException(
          `Not enough Gems (need ${freezeCost} Gems, you have ${wallet.gems}).`,
        );
      }
      await db.collection('user_economy_wallets').updateOne(
        { userId },
        {
          $set: {
            gems: Math.max(0, wallet.gems - freezeCost),
            streakFreezes: Math.min(config.maxStreakFreezes, wallet.streak.streakFreezes + 1),
            updatedAt: now,
          },
        },
      );
      return this.getOrRefreshEconomyWallet(userId);
    }

    let cost = config.gemCostOneHeart;
    let nextHearts = wallet.rawHearts;
    let nextAnchor: Date | null = null;
    let nextUnlimitedUntil: Date | null = wallet.unlimitedHeartsUntil
      ? new Date(wallet.unlimitedHeartsUntil)
      : null;

    if (payload.item === 'ONE_HEART') {
      if (wallet.rawHearts >= config.maxHearts) {
        throw new BadRequestException('Your Hearts are already full!');
      }
      cost = config.gemCostOneHeart;
      if (wallet.gems < cost) {
        throw new BadRequestException(
          `Not enough Gems (need ${cost} Gems, you have ${wallet.gems}). Practice to earn a free Heart!`,
        );
      }
      nextHearts = Math.min(config.maxHearts, wallet.rawHearts + 1);
      if (nextHearts < config.maxHearts) {
        const doc = await db.collection('user_economy_wallets').findOne({ userId });
        nextAnchor = doc?.lastRefillAnchorAt
          ? new Date(doc.lastRefillAnchorAt as string | Date)
          : now;
      } else {
        nextAnchor = null;
      }
    } else if (payload.item === 'FULL_REFILL') {
      if (wallet.rawHearts >= config.maxHearts) {
        throw new BadRequestException('Your Hearts are already full!');
      }
      cost = config.gemCostFullRefill;
      if (wallet.gems < cost) {
        throw new BadRequestException(
          `Not enough Gems (need ${cost} Gems, you have ${wallet.gems}).`,
        );
      }
      nextHearts = config.maxHearts;
      nextAnchor = null;
    } else if (payload.item === 'UNLIMITED_24H') {
      cost = config.gemCostUnlimited24h;
      if (wallet.gems < cost) {
        throw new BadRequestException(
          `Not enough Gems (need ${cost} Gems, you have ${wallet.gems}).`,
        );
      }
      nextHearts = config.maxHearts;
      nextAnchor = null;
      const baseTime =
        nextUnlimitedUntil && nextUnlimitedUntil.getTime() > now.getTime()
          ? nextUnlimitedUntil.getTime()
          : now.getTime();
      nextUnlimitedUntil = new Date(baseTime + 24 * 60 * 60 * 1000);
    } else {
      throw new BadRequestException('Unsupported shop item.');
    }

    await db.collection('user_economy_wallets').updateOne(
      { userId },
      {
        $set: {
          hearts: nextHearts,
          gems: Math.max(0, wallet.gems - cost),
          lastRefillAnchorAt: nextAnchor,
          unlimitedHeartsUntil: nextUnlimitedUntil,
          updatedAt: now,
        },
      },
    );

    return this.getOrRefreshEconomyWallet(userId);
  }

  async recordDailyStudyActivity(payload: { userId: string; xpEarned: number }) {
    const userId = (payload.userId || 'guest').trim() || 'guest';
    const db = await this.mongo.getDb();
    const wallet = await this.getOrRefreshEconomyWallet(userId);
    const { config } = wallet;
    const walletsCol = db.collection('user_economy_wallets');
    const doc = await walletsCol.findOne({ userId });
    const now = new Date();
    const todayKey = wallet.streak.todayKey;

    const xpToAdd = Math.max(1, Math.round(Number(payload.xpEarned) || 10));
    const dailyXpByDate = { ...wallet.streak.dailyXpByDate };
    dailyXpByDate[todayKey] = (dailyXpByDate[todayKey] ?? 0) + xpToAdd;

    let activeDates = [...wallet.streak.activeDates];
    let frozenDates = wallet.streak.frozenDates.filter((d) => d !== todayKey);
    let currentStreak = wallet.streak.currentStreak;
    let longestStreak = wallet.streak.longestStreak;
    let streakExtendedJustNow = false;
    let bonusGemsAwarded = 0;

    if (!activeDates.includes(todayKey)) {
      activeDates = Array.from(new Set([...activeDates, todayKey])).sort();
      currentStreak += 1;
      longestStreak = Math.max(longestStreak, currentStreak);
      streakExtendedJustNow = true;
      if (currentStreak > 0 && currentStreak % 7 === 0) {
        bonusGemsAwarded += config.gemRewardStreakMilestone7;
      }
    }

    const rewardedDates = Array.isArray(doc?.dailyGoalRewardedDates)
      ? (doc.dailyGoalRewardedDates as string[]).map((s) => String(s))
      : [];
    let dailyGoalJustMet = false;
    if (
      dailyXpByDate[todayKey] >= wallet.streak.dailyGoalXp &&
      !rewardedDates.includes(todayKey)
    ) {
      rewardedDates.push(todayKey);
      bonusGemsAwarded += config.gemRewardDailyGoalMet;
      dailyGoalJustMet = true;
    }

    await walletsCol.updateOne(
      { userId },
      {
        $set: {
          activeDates,
          frozenDates,
          currentStreak,
          longestStreak,
          dailyXpByDate,
          dailyGoalRewardedDates: rewardedDates,
          updatedAt: now,
        },
        ...(bonusGemsAwarded > 0 ? { $inc: { gems: bonusGemsAwarded } } : {}),
      },
    );

    const updatedWallet = await this.getOrRefreshEconomyWallet(userId);
    return {
      wallet: updatedWallet,
      streakExtendedJustNow,
      dailyGoalJustMet,
      bonusGemsAwarded,
    };
  }

  async updateUserDailyGoal(payload: {
    userId: string;
    dailyGoalTier: 'CASUAL' | 'REGULAR' | 'SERIOUS' | 'INTENSE';
    dailyGoalXp: number;
  }) {
    const userId = (payload.userId || 'guest').trim() || 'guest';
    const db = await this.mongo.getDb();
    await this.getOrRefreshEconomyWallet(userId);
    const safeXp = Math.max(5, Math.min(500, Math.round(Number(payload.dailyGoalXp) || 20)));
    await db.collection('user_economy_wallets').updateOne(
      { userId },
      {
        $set: {
          dailyGoalTier: payload.dailyGoalTier,
          dailyGoalXp: safeXp,
          updatedAt: new Date(),
        },
      },
    );
    return this.getOrRefreshEconomyWallet(userId);
  }

  async rewardUserGems(payload: {
    userId: string;
    reason:
      | 'LESSON_COMPLETE'
      | 'PERFECT_LESSON'
      | 'CHEST_CLAIM'
      | 'ALPHABET_COMPLETE'
      | 'READING_COMPLETE';
    claimKey?: string;
    xpEarned?: number;
  }) {
    const userId = (payload.userId || 'guest').trim() || 'guest';
    const db = await this.mongo.getDb();
    const wallet = await this.getOrRefreshEconomyWallet(userId);
    const { config } = wallet;
    const walletsCol = db.collection('user_economy_wallets');
    const doc = await walletsCol.findOne({ userId });
    const claimedKeys = Array.isArray(doc?.claimedKeys) ? (doc.claimedKeys as string[]) : [];

    if (payload.claimKey && claimedKeys.includes(payload.claimKey)) {
      return {
        wallet,
        gemsAdded: 0,
        alreadyClaimed: true,
      };
    }

    let gemsToAdd = config.gemRewardLessonComplete;
    let defaultXp = 15;
    if (payload.reason === 'PERFECT_LESSON') {
      gemsToAdd = config.gemRewardLessonComplete + config.gemRewardPerfectBonus;
      defaultXp = 20;
    } else if (payload.reason === 'CHEST_CLAIM') {
      gemsToAdd = config.gemRewardChest;
      defaultXp = 10;
    } else if (
      payload.reason === 'ALPHABET_COMPLETE' ||
      payload.reason === 'READING_COMPLETE'
    ) {
      gemsToAdd = Math.max(5, Math.round(config.gemRewardLessonComplete * 0.75));
      defaultXp = 15;
    }

    const updateDoc: Record<string, unknown> = {
      $inc: { gems: gemsToAdd },
      $set: { updatedAt: new Date() },
    };
    if (payload.claimKey) {
      updateDoc.$addToSet = { claimedKeys: payload.claimKey };
    }

    await walletsCol.updateOne({ userId }, updateDoc);

    // Automatically record Daily XP & extend Daily Flame Streak on any study completion!
    let streakResultBonus = 0;
    if (payload.reason !== 'CHEST_CLAIM') {
      const act = await this.recordDailyStudyActivity({
        userId,
        xpEarned: payload.xpEarned ?? defaultXp,
      });
      streakResultBonus = act.bonusGemsAwarded;
    }

    const updatedWallet = await this.getOrRefreshEconomyWallet(userId);
    return {
      wallet: updatedWallet,
      gemsAdded: gemsToAdd + streakResultBonus,
      alreadyClaimed: false,
    };
  }

  async getHeartPracticeQuestions(rawUserId: string) {
    const userId = (rawUserId || 'guest').trim() || 'guest';
    const db = await this.mongo.getDb();
    const config = await this.getGlobalEconomyConfig();
    const targetCount = config.practiceQuestionsPerHeart;

    const savedMistakes = await db
      .collection('user_mistake_questions')
      .find({ userId, status: { $ne: 'MASTERED' } })
      .sort({ nextReviewAt: 1, wrongCount: -1, updatedAt: -1 })
      .limit(targetCount)
      .toArray();

    const questions: Array<{
      id: string;
      mistakeDocId?: string;
      source: 'mistake' | 'course_review';
      subCategoryTitle: string;
      prompt: string;
      japaneseText?: string;
      options: string[];
      correctOptionIndex: number;
      explanation?: string;
    }> = savedMistakes.map((m) => ({
      id: m._id.toHexString(),
      mistakeDocId: m._id.toHexString(),
      source: 'mistake',
      subCategoryTitle: String(m.subCategoryTitle || 'Past Mistake'),
      prompt: String(m.prompt ?? ''),
      japaneseText: String(m.japaneseText ?? ''),
      options: Array.isArray(m.options) ? (m.options as string[]) : [],
      correctOptionIndex: Number(m.correctOptionIndex ?? 0),
      explanation: String(m.explanation ?? ''),
    }));

    if (questions.length < targetCount) {
      // Supplement with multiple-choice questions from published exam levels (preferring user's active courses)
      const started = await db.collection('user_started_courses').find({ userId }).toArray();
      const startedSubIds = new Set(started.map((s) => String(s.subCategoryId ?? '')));
      const examDocs = await db
        .collection('admin_exam_levels')
        .find({ status: 'PUBLISHED' })
        .limit(15)
        .toArray();

      const sortedExams = [...examDocs].sort((a, b) => {
        const aStarted = startedSubIds.has(String(a.subCategoryId ?? '')) ? 0 : 1;
        const bStarted = startedSubIds.has(String(b.subCategoryId ?? '')) ? 0 : 1;
        return aStarted - bStarted;
      });

      const seenPrompts = new Set(questions.map((q) => q.prompt));
      for (const lvl of sortedExams) {
        if (questions.length >= targetCount) break;
        const rawQs = Array.isArray(lvl.questions)
          ? (lvl.questions as Array<Record<string, unknown>>)
          : [];
        for (const q of rawQs) {
          if (questions.length >= targetCount) break;
          const opts = Array.isArray(q.options)
            ? q.options.map((o) => String(o ?? '').trim()).filter(Boolean)
            : [];
          const prompt = String(q.prompt ?? '').trim();
          if (opts.length >= 2 && prompt && !seenPrompts.has(prompt)) {
            seenPrompts.add(prompt);
            questions.push({
              id: String(q.id ?? `rev-${questions.length}`),
              source: 'course_review',
              subCategoryTitle: String(lvl.subCategoryTitle || 'Course Review'),
              prompt,
              japaneseText: String(q.japaneseText ?? ''),
              options: opts,
              correctOptionIndex: Math.max(0, Number(q.correctOptionIndex ?? 0)),
              explanation: String(q.explanation ?? ''),
            });
          }
        }
      }
    }

    // Ultimate built-in foundation fallback so Practice-for-Hearts always has targetCount questions
    const builtInFallbacks = [
      {
        id: 'fb-wa',
        source: 'course_review' as const,
        subCategoryTitle: 'Foundation Grammar',
        prompt: 'Choose the correct topic particle: わたし（　）がくせい です。',
        japaneseText: 'わたしは がくせい です。',
        options: ['を (o)', 'は (wa)', 'に (ni)', 'へ (e)'],
        correctOptionIndex: 1,
        explanation: 'は (pronounced "wa") marks the topic of the sentence.',
      },
      {
        id: 'fb-arigatou',
        source: 'course_review' as const,
        subCategoryTitle: 'Foundation Expressions',
        prompt: 'What does "ありがとうございます" mean?',
        japaneseText: 'ありがとうございます',
        options: ['Good morning', 'Excuse me', 'Thank you very much', 'Goodbye'],
        correctOptionIndex: 2,
        explanation: 'ありがとうございます is the polite expression for "Thank you very much."',
      },
      {
        id: 'fb-nihon',
        source: 'course_review' as const,
        subCategoryTitle: 'Core Kanji & Vocabulary',
        prompt: 'How do you read the word "日本" (Japan)?',
        japaneseText: '日本',
        options: ['にほん (nihon)', 'がっこう (gakkou)', 'せんせい (sensei)', 'まいにち (mainichi)'],
        correctOptionIndex: 0,
        explanation: '日本 is read にほん (nihon) and means Japan.',
      },
      {
        id: 'fb-tabemasu',
        source: 'course_review' as const,
        subCategoryTitle: 'Daily Action Verbs',
        prompt: 'Select the meaning of "たべます (食べます)".',
        japaneseText: 'あさごはんを たべます。',
        options: ['To drink', 'To go', 'To eat', 'To sleep'],
        correctOptionIndex: 2,
        explanation: 'たべます (tabemasu) means "to eat".',
      },
      {
        id: 'fb-sensei',
        source: 'course_review' as const,
        subCategoryTitle: 'People & School',
        prompt: 'Which Japanese word means "Teacher"?',
        japaneseText: 'せんせい',
        options: ['ともだち (tomodachi)', 'せんせい (sensei)', 'かぞく (kazoku)', 'えき (eki)'],
        correctOptionIndex: 1,
        explanation: 'せんせい (sensei) means teacher or instructor.',
      },
    ];

    for (const fb of builtInFallbacks) {
      if (questions.length >= targetCount) break;
      if (!questions.some((q) => q.prompt === fb.prompt)) {
        questions.push(fb);
      }
    }

    return {
      targetCount,
      questions: questions.slice(0, targetCount),
    };
  }

  async completeHeartPracticeSession(payload: {
    userId: string;
    resolvedMistakeIds?: string[];
  }) {
    const userId = (payload.userId || 'guest').trim() || 'guest';
    const db = await this.mongo.getDb();
    const [wallet, wrongCfg] = await Promise.all([
      this.getOrRefreshEconomyWallet(userId),
      this.getGlobalWrongAnswerConfig(),
    ]);
    const { config } = wallet;
    const now = new Date();

    // Advance Spaced Repetition SRS box for each practiced mistake (instead of deleting immediately!)
    const validIds = (payload.resolvedMistakeIds ?? [])
      .filter((id) => ObjectId.isValid(id))
      .map((id) => new ObjectId(id));
    if (validIds.length > 0) {
      const docs = await db
        .collection('user_mistake_questions')
        .find({ userId, _id: { $in: validIds } })
        .toArray();
      for (const mDoc of docs) {
        await this.applySrsOutcomeToMistakeDoc(mDoc, true, wrongCfg, now);
      }
    }

    const walletsCol = db.collection('user_economy_wallets');
    const doc = await walletsCol.findOne({ userId });
    const nextHearts = Math.min(config.maxHearts, wallet.rawHearts + 1);
    const existingAnchor = doc?.lastRefillAnchorAt
      ? new Date(doc.lastRefillAnchorAt as string | Date)
      : now;
    const nextAnchor = nextHearts >= config.maxHearts ? null : existingAnchor;

    await walletsCol.updateOne(
      { userId },
      {
        $set: {
          hearts: nextHearts,
          lastRefillAnchorAt: nextAnchor,
          updatedAt: now,
        },
        $inc: { gems: 5 },
      },
    );

    // Practice round also counts toward today's Daily Flame Streak & Daily XP Goal (+10 XP)!
    const streakAct = await this.recordDailyStudyActivity({ userId, xpEarned: 10 });
    const updatedWallet = streakAct.wallet;
    return {
      wallet: updatedWallet,
      heartEarned: nextHearts > wallet.rawHearts ? 1 : 0,
      bonusGems: 5 + streakAct.bonusGemsAwarded,
    };
  }

  private async applySrsOutcomeToMistakeDoc(
    mDoc: Record<string, unknown>,
    isCorrect: boolean,
    wrongCfg: {
      scheduleSpacedRepetition: boolean;
      srsBox1Hours: number;
      srsBox2Hours: number;
      srsBox3Hours: number;
      masteryStreakTarget: number;
    },
    now = new Date(),
  ) {
    const db = await this.mongo.getDb();
    const col = db.collection('user_mistake_questions');

    if (!isCorrect) {
      await col.updateOne(
        { _id: mDoc._id as ObjectId },
        {
          $set: {
            srsBox: 0,
            correctStreak: 0,
            status: 'LEARNING',
            nextReviewAt: now,
            lastPracticedAt: now,
            updatedAt: now,
          },
          $inc: { wrongCount: 1 },
        },
      );
      return;
    }

    const prevStreak = Math.max(0, Number(mDoc.correctStreak ?? 0));
    const nextStreak = prevStreak + 1;
    const nextBox = Math.min(3, Math.max(0, Number(mDoc.srsBox ?? 0)) + 1);
    const isMastered = !wrongCfg.scheduleSpacedRepetition || nextStreak >= wrongCfg.masteryStreakTarget;

    const hoursToWait =
      nextBox <= 1
        ? wrongCfg.srsBox1Hours
        : nextBox === 2
          ? wrongCfg.srsBox2Hours
          : wrongCfg.srsBox3Hours;
    const nextReviewAt = new Date(now.getTime() + hoursToWait * 60 * 60 * 1000);

    await col.updateOne(
      { _id: mDoc._id as ObjectId },
      {
        $set: {
          srsBox: nextBox,
          correctStreak: nextStreak,
          status: isMastered ? 'MASTERED' : 'LEARNING',
          nextReviewAt,
          lastPracticedAt: now,
          updatedAt: now,
        },
      },
    );
  }

  async getMistakesInbox(rawUserId: string) {
    const userId = (rawUserId || 'guest').trim() || 'guest';
    const db = await this.mongo.getDb();
    const wrongCfg = await this.getGlobalWrongAnswerConfig();
    const now = new Date();

    const docs = await db
      .collection('user_mistake_questions')
      .find({ userId })
      .sort({ status: 1, nextReviewAt: 1, wrongCount: -1, updatedAt: -1 })
      .toArray();

    const items = docs.map((d) => {
      const status = String(d.status ?? 'LEARNING');
      const nextReviewDate = d.nextReviewAt ? new Date(d.nextReviewAt as string | Date) : now;
      const isDueNow = status !== 'MASTERED' && nextReviewDate.getTime() <= now.getTime();
      const options = Array.isArray(d.options) ? (d.options as string[]) : [];
      const correctOptionIndex = Math.max(0, Number(d.correctOptionIndex ?? 0));

      return {
        id: d._id.toHexString(),
        structure: String(d.structure ?? 'MULTIPLE_CHOICE'),
        subCategoryId: String(d.subCategoryId ?? ''),
        subCategoryTitle: String(d.subCategoryTitle ?? 'Course Review'),
        prompt: String(d.prompt ?? ''),
        japaneseText: String(d.japaneseText ?? ''),
        audioText: String(d.audioText ?? ''),
        options,
        correctOptionIndex,
        wordTiles: Array.isArray(d.wordTiles) ? (d.wordTiles as string[]) : [],
        correctSentenceOrder: Array.isArray(d.correctSentenceOrder)
          ? (d.correctSentenceOrder as string[])
          : [],
        pairs: Array.isArray(d.pairs)
          ? (d.pairs as Array<{ left: string; right: string }>)
          : [],
        correctBoolean: typeof d.correctBoolean === 'boolean' ? d.correctBoolean : true,
        weakTerm: String(d.weakTerm || d.japaneseText || options[correctOptionIndex] || ''),
        correctAnswerDisplay: String(
          d.correctAnswerDisplay || options[correctOptionIndex] || '',
        ),
        explanation: String(d.explanation ?? ''),
        explanationFontSize: Math.min(40, Math.max(10, Number(d.explanationFontSize) || 14)),
        wrongCount: Math.max(1, Number(d.wrongCount ?? 1)),
        srsBox: Math.max(0, Number(d.srsBox ?? 0)),
        correctStreak: Math.max(0, Number(d.correctStreak ?? 0)),
        masteryTarget: wrongCfg.masteryStreakTarget,
        status,
        nextReviewAt: nextReviewDate.toISOString(),
        isDueNow,
      };
    });

    // Aggregate Weak Words / Key Expressions from missed questions
    const weakMap = new Map<
      string,
      {
        term: string;
        correctAnswerDisplay: string;
        prompt: string;
        subCategoryTitle: string;
        totalMisses: number;
        status: string;
        mistakeId: string;
      }
    >();

    for (const item of items) {
      const key = (item.weakTerm || item.prompt).trim();
      if (!key) continue;
      const existing = weakMap.get(key);
      if (existing) {
        existing.totalMisses += item.wrongCount;
        if (item.status !== 'MASTERED') existing.status = 'LEARNING';
      } else {
        weakMap.set(key, {
          term: key,
          correctAnswerDisplay: item.correctAnswerDisplay,
          prompt: item.prompt,
          subCategoryTitle: item.subCategoryTitle,
          totalMisses: item.wrongCount,
          status: item.status,
          mistakeId: item.id,
        });
      }
    }

    const weakWords = Array.from(weakMap.values()).sort(
      (a, b) => b.totalMisses - a.totalMisses,
    );

    const activeCount = items.filter((i) => i.status !== 'MASTERED').length;
    const dueNowCount = items.filter((i) => i.isDueNow).length;
    const masteredCount = items.filter((i) => i.status === 'MASTERED').length;

    return {
      items,
      weakWords,
      summary: {
        total: items.length,
        activeCount,
        dueNowCount,
        masteredCount,
      },
      wrongAnswerConfig: wrongCfg,
    };
  }

  async reviewMistakeSrs(payload: { userId: string; mistakeId: string; isCorrect: boolean }) {
    const userId = (payload.userId || 'guest').trim() || 'guest';
    if (!ObjectId.isValid(payload.mistakeId)) {
      throw new BadRequestException('Invalid mistake item ID.');
    }
    const db = await this.mongo.getDb();
    const wrongCfg = await this.getGlobalWrongAnswerConfig();
    const mDoc = await db
      .collection('user_mistake_questions')
      .findOne({ _id: new ObjectId(payload.mistakeId), userId });
    if (!mDoc) {
      return this.getMistakesInbox(userId);
    }
    await this.applySrsOutcomeToMistakeDoc(mDoc, payload.isCorrect, wrongCfg, new Date());
    return this.getMistakesInbox(userId);
  }

  async dismissMistakeFromInbox(rawUserId: string, mistakeId: string) {
    const userId = (rawUserId || 'guest').trim() || 'guest';
    if (ObjectId.isValid(mistakeId)) {
      const db = await this.mongo.getDb();
      await db
        .collection('user_mistake_questions')
        .deleteOne({ _id: new ObjectId(mistakeId), userId });
    }
    return this.getMistakesInbox(userId);
  }

  private getCurrentWeekWindow(now = new Date()) {
    const dayOfWeek = now.getDay();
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
    const weekDateKeys: string[] = [];
    for (let i = 0; i < 7; i += 1) {
      weekDateKeys.push(
        this.formatLocalDateKey(
          new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i),
        ),
      );
    }
    return {
      weekKey: this.formatLocalDateKey(monday),
      weekDateKeys,
      weekStartsAt: monday.toISOString(),
      weekEndsAt: sundayEnd.toISOString(),
      secondsRemaining: Math.max(0, Math.floor((sundayEnd.getTime() - now.getTime()) / 1000)),
    };
  }

  async getGlobalLeaderboardConfig() {
    const db = await this.mongo.getDb();
    const doc = await db.collection('admin_leaderboard_config').findOne({ key: 'GLOBAL' });
    return {
      promotionZoneCount: Math.max(1, Number(doc?.promotionZoneCount ?? 10)),
      demotionZoneCount: Math.max(0, Number(doc?.demotionZoneCount ?? 5)),
      gemPrizeRank1: Math.max(0, Number(doc?.gemPrizeRank1 ?? 150)),
      gemPrizeRank2: Math.max(0, Number(doc?.gemPrizeRank2 ?? 100)),
      gemPrizeRank3: Math.max(0, Number(doc?.gemPrizeRank3 ?? 60)),
      gemPrizePromotion: Math.max(0, Number(doc?.gemPrizePromotion ?? 25)),
    };
  }

  async getWeeklyLeaderboard(rawUserId: string, requestedTier?: string) {
    const userId = (rawUserId || 'guest').trim() || 'guest';
    const db = await this.mongo.getDb();
    const tiers = ['BRONZE', 'SILVER', 'GOLD', 'SAPPHIRE', 'DIAMOND'] as const;
    type LeagueTierKey = (typeof tiers)[number];

    if (ObjectId.isValid(userId)) {
      await this.getOrRefreshEconomyWallet(userId);
    }

    const [config, walletDocs, usersDocs, startedDocs, alphaDocs, readingDocs] = await Promise.all([
      this.getGlobalLeaderboardConfig(),
      db.collection('user_economy_wallets').find({}).toArray(),
      db.collection('users').find({ isActive: { $ne: false } }).toArray(),
      db.collection('user_started_courses').find({}).toArray(),
      db.collection('user_alphabet_progress').find({}).toArray(),
      db.collection('user_reading_progress').find({}).toArray(),
    ]);

    const weekWindow = this.getCurrentWeekWindow();
    const weekStartMs = new Date(weekWindow.weekStartsAt).getTime();

    const walletByUid = new Map<string, Record<string, unknown>>();
    for (const w of walletDocs) {
      walletByUid.set(String(w.userId ?? ''), w as Record<string, unknown>);
    }

    // Aggregate real earned XP from actual progress records updated during this current week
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

    const callerWallet = walletByUid.get(userId);
    const rawCallerTier = String(callerWallet?.leagueTier ?? 'BRONZE').toUpperCase();
    const userLeagueTier: LeagueTierKey = (tiers as readonly string[]).includes(rawCallerTier)
      ? (rawCallerTier as LeagueTierKey)
      : 'BRONZE';
    const leaderboardOptIn = callerWallet?.leaderboardOptIn !== false;
    const lastWeekOutcome =
      callerWallet?.lastWeekOutcome && typeof callerWallet.lastWeekOutcome === 'object'
        ? callerWallet.lastWeekOutcome
        : null;

    const cleanRequested = (requestedTier ?? '').trim().toUpperCase();
    const activeViewTier: LeagueTierKey = (tiers as readonly string[]).includes(cleanRequested)
      ? (cleanRequested as LeagueTierKey)
      : userLeagueTier;
    const tierIndex = tiers.indexOf(activeViewTier);

    const makeInitials = (name: string) =>
      name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => (p[0] ?? '').toUpperCase())
        .join('') || 'ST';

    // 100% REAL registered users ONLY (no mock bots or synthetic IDs)
    const realByTier: Record<
      LeagueTierKey,
      Array<{
        userId: string;
        displayName: string;
        initials: string;
        targetTrack: string;
        weeklyXp: number;
        currentStreak: number;
        isCurrentUser: boolean;
      }>
    > = {
      BRONZE: [],
      SILVER: [],
      GOLD: [],
      SAPPHIRE: [],
      DIAMOND: [],
    };

    for (const u of usersDocs) {
      const uid = u._id.toHexString();
      const role = String(u.role ?? 'STUDENT');
      if (role !== 'STUDENT' && uid !== userId) continue;

      const w = walletByUid.get(uid);
      if (w?.leaderboardOptIn === false && uid !== userId) continue;

      const rTierRaw = String(w?.leagueTier ?? 'BRONZE').toUpperCase();
      const rTier: LeagueTierKey = (tiers as readonly string[]).includes(rTierRaw)
        ? (rTierRaw as LeagueTierKey)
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

      const displayName = String(u.displayName || u.email || 'Student');
      realByTier[rTier].push({
        userId: uid,
        displayName,
        initials: makeInitials(displayName),
        targetTrack: String(u.targetTrack ?? 'JLPT_N5').replace(/_/g, ' '),
        weeklyXp,
        currentStreak: Math.max(0, Number(w?.currentStreak ?? 0)),
        isCurrentUser: uid === userId,
      });
    }

    const activePool = [...realByTier[activeViewTier]];

    activePool.sort((a, b) => {
      if (b.weeklyXp !== a.weeklyXp) return b.weeklyXp - a.weeklyXp;
      if (b.currentStreak !== a.currentStreak) return b.currentStreak - a.currentStreak;
      if (a.isCurrentUser !== b.isCurrentUser) return a.isCurrentUser ? -1 : 1;
      return a.displayName.localeCompare(b.displayName);
    });

    const totalInCohort = activePool.length;
    const standings = activePool.map((item, idx) => {
      const rank = idx + 1;
      let zone: 'PROMOTION' | 'CHAMPION' | 'SAFE' | 'DEMOTION' = 'SAFE';

      if (activeViewTier === 'DIAMOND') {
        if (rank <= 3) {
          zone = 'CHAMPION';
        } else if (
          config.demotionZoneCount > 0 &&
          totalInCohort > config.promotionZoneCount &&
          rank > totalInCohort - config.demotionZoneCount
        ) {
          zone = 'DEMOTION';
        }
      } else {
        if (rank <= config.promotionZoneCount) {
          zone = 'PROMOTION';
        } else if (
          tierIndex > 0 &&
          config.demotionZoneCount > 0 &&
          totalInCohort > config.promotionZoneCount &&
          rank > totalInCohort - config.demotionZoneCount
        ) {
          zone = 'DEMOTION';
        }
      }

      let gemPrizePreview = 0;
      if (rank === 1) gemPrizePreview = config.gemPrizeRank1;
      else if (rank === 2) gemPrizePreview = config.gemPrizeRank2;
      else if (rank === 3) gemPrizePreview = config.gemPrizeRank3;
      else if (zone === 'PROMOTION') gemPrizePreview = config.gemPrizePromotion;

      return {
        ...item,
        rank,
        zone,
        gemPrizePreview,
      };
    });

    const currentUserRow = standings.find((s) => s.isCurrentUser) ?? null;

    return {
      userId,
      userLeagueTier,
      activeViewTier,
      leaderboardOptIn,
      lastWeekOutcome,
      currentUserRank: currentUserRow?.rank ?? null,
      currentUserWeeklyXp: currentUserRow?.weeklyXp ?? 0,
      weekWindow,
      config,
      standings,
      tiersMeta: tiers.map((t, idx) => ({
        tier: t,
        order: idx + 1,
        realCount: realByTier[t].length,
      })),
    };
  }

  async updateLeaderboardOptIn(payload: { userId: string; optIn: boolean }) {
    const userId = (payload.userId || 'guest').trim() || 'guest';
    const db = await this.mongo.getDb();
    await this.getOrRefreshEconomyWallet(userId);
    await db.collection('user_economy_wallets').updateOne(
      { userId },
      { $set: { leaderboardOptIn: Boolean(payload.optIn), updatedAt: new Date() } },
    );
    return this.getWeeklyLeaderboard(userId);
  }

  async getUserNotificationsFeed(rawUserId: string) {
    const userId = (rawUserId || 'guest').trim() || 'guest';
    const db = await this.mongo.getDb();

    const [
      configDoc,
      campaignDocs,
      stateDocs,
      userDoc,
      wallet,
      walletRawDoc,
      startedCourseDocs,
      categoryDocs,
      categoryPageDocs,
    ] = await Promise.all([
      db.collection('admin_notification_config').findOne({ key: 'GLOBAL' }),
      db
        .collection('admin_notification_campaigns')
        .find({ status: { $in: ['ACTIVE', 'SCHEDULED'] } })
        .sort({ pinned: -1, updatedAt: -1, createdAt: -1 })
        .toArray(),
      db.collection('user_notification_states').find({ userId }).toArray(),
      ObjectId.isValid(userId)
        ? db.collection('users').findOne({ _id: new ObjectId(userId) })
        : Promise.resolve(null),
      this.getOrRefreshEconomyWallet(userId),
      db.collection('user_economy_wallets').findOne({ userId }),
      db
        .collection('user_started_courses')
        .find({ userId })
        .sort({ updatedAt: -1 })
        .toArray(),
      db.collection('admin_course_categories').find({}).toArray(),
      db.collection('admin_category_pages').find({}).toArray(),
    ]);

    const config = normalizeNotificationSystemConfig(
      configDoc as Record<string, unknown> | null,
    );

    if (!config.masterNotificationsEnabled) {
      return {
        enabled: false,
        channels: {
          navbarDropdown: false,
          dashboardCard: false,
          topBanner: false,
          browserPush: false,
        },
        unreadCount: 0,
        dismissedCount: 0,
        dropdownItems: [],
        dashboardItems: [],
        bannerItems: [],
      };
    }

    const displayName = String(userDoc?.displayName || 'Learner').trim() || 'Learner';
    const firstName = displayName.split(/\s+/)[0] || displayName;
    const rawTrack = String(userDoc?.targetTrack || 'JLPT_N5').trim() || 'JLPT_N5';
    const trackLabel = rawTrack.replace(/_/g, ' ');
    const dailyReminderEnabled = userDoc ? userDoc.dailyReminder !== false : true;
    const rawLeagueTier = String(walletRawDoc?.leagueTier || 'BRONZE')
      .trim()
      .toUpperCase();
    const leagueTierLabel =
      rawLeagueTier.charAt(0) + rawLeagueTier.slice(1).toLowerCase();

    const routeToCategoryId = new Map<string, string>();
    const subToCategoryId = new Map<string, string>();
    for (const c of categoryDocs) {
      const cid = c._id.toHexString();
      const cta = String(c.ctaLink ?? '').trim().toLowerCase();
      if (cta) routeToCategoryId.set(cta, cid);
    }
    for (const p of categoryPageDocs) {
      const route = String(p.route ?? '').trim().toLowerCase();
      const cid = String(p.categoryId ?? '').trim() || routeToCategoryId.get(route) || '';
      if (route && cid) routeToCategoryId.set(route, cid);
      const subs = Array.isArray(p.subCategories)
        ? (p.subCategories as Array<Record<string, unknown>>)
        : [];
      for (const s of subs) {
        const sid = String(s.id ?? '').trim();
        if (sid && cid) subToCategoryId.set(sid, cid);
      }
    }

    const enrolledCategoryIds = new Set<string>();
    for (const sc of startedCourseDocs) {
      const sid = String(sc.subCategoryId ?? '').trim();
      const route = String(sc.categoryPageRoute ?? '').trim().toLowerCase();
      const fromSub = sid ? subToCategoryId.get(sid) : undefined;
      const fromRoute = route ? routeToCategoryId.get(route) : undefined;
      if (fromSub) enrolledCategoryIds.add(fromSub);
      if (fromRoute) enrolledCategoryIds.add(fromRoute);
    }

    const firstStarted = startedCourseDocs[0];
    const firstCourseTitle = firstStarted
      ? String(firstStarted.subCategoryTitle ?? firstStarted.title ?? '').trim()
      : '';
    const firstCourseProgress = firstStarted
      ? Math.max(0, Math.min(100, Number(firstStarted.progressPercent ?? 0)))
      : 0;
    const hasStartedCourse = Boolean(firstCourseTitle);

    const vars: Record<string, string | number> = {
      name: firstName,
      fullName: displayName,
      track: trackLabel,
      streak: wallet.streak.currentStreak,
      todayXp: wallet.streak.todayXp,
      dailyGoalXp: wallet.streak.dailyGoalXp,
      freezes: wallet.streak.streakFreezes,
      maxFreezes: wallet.streak.maxStreakFreezes,
      hearts: wallet.hearts,
      maxHearts: wallet.maxHearts,
      gems: wallet.gems,
      mistakesCount: wallet.mistakesCount,
      courseTitle: firstCourseTitle || `${trackLabel} Path`,
      progressPercent: firstCourseProgress,
      leagueTier: leagueTierLabel,
    };

    const stateByNotifId = new Map<string, { isRead: boolean; isDismissed: boolean }>();
    for (const st of stateDocs) {
      const nid = String(st.notificationId ?? '').trim();
      if (!nid) continue;
      stateByNotifId.set(nid, {
        isRead: Boolean(st.readAt),
        isDismissed: Boolean(st.dismissedAt),
      });
    }

    const builtItems: BuiltNotificationItem[] = [];
    const nowMs = Date.now();

    for (const doc of campaignDocs) {
      const rawStatus = String(doc.status ?? 'ACTIVE').toUpperCase();
      const startsAtStr = doc.startsAt ? String(doc.startsAt).trim() : '';
      const expiresAtStr = doc.expiresAt ? String(doc.expiresAt).trim() : '';

      if (startsAtStr) {
        const startMs = new Date(startsAtStr).getTime();
        if (!Number.isNaN(startMs) && startMs > nowMs) continue;
      } else if (rawStatus === 'SCHEDULED') {
        continue;
      }

      if (expiresAtStr) {
        const expMs = new Date(expiresAtStr).getTime();
        if (!Number.isNaN(expMs) && expMs < nowMs) continue;
      }

      const audienceType = String(doc.audienceType ?? 'ALL_STUDENTS');
      const audienceValue = String(doc.audienceValue ?? '').trim();
      const audienceUserIds = Array.isArray(doc.audienceUserIds)
        ? (doc.audienceUserIds as unknown[]).map((v) => String(v))
        : [];

      let eligible = true;
      if (audienceType === 'SPECIFIC_USERS') {
        eligible = audienceUserIds.includes(userId);
      } else if (audienceType === 'TARGET_TRACK') {
        eligible = rawTrack.toUpperCase() === audienceValue.toUpperCase();
      } else if (audienceType === 'LEAGUE_TIER') {
        eligible = rawLeagueTier === audienceValue.toUpperCase();
      } else if (audienceType === 'INACTIVE_TODAY') {
        eligible = !wallet.streak.completedToday;
      } else if (audienceType === 'COURSE_CATEGORY') {
        eligible = enrolledCategoryIds.has(audienceValue);
      }
      if (!eligible) continue;

      const id = `camp-${doc._id.toHexString()}`;
      const dismissible = doc.dismissible !== false;
      const st = stateByNotifId.get(id);

      builtItems.push({
        id,
        source: 'CAMPAIGN',
        category: String(doc.category ?? 'ANNOUNCEMENT'),
        title: interpolateNotificationTemplate(String(doc.title ?? ''), vars),
        description: interpolateNotificationTemplate(String(doc.message ?? ''), vars),
        badge: interpolateNotificationTemplate(String(doc.badge ?? 'Notice'), vars),
        tone: normalizeNotificationTone(doc.tone, 'lime'),
        priority: normalizeNotificationPriority(doc.priority, 'NORMAL'),
        channels: normalizeNotificationChannels(doc.channels),
        actionLabel: String(doc.actionLabel ?? 'View Now'),
        actionTarget: String(doc.actionTarget ?? 'COURSES'),
        pinned: Boolean(doc.pinned),
        dismissible,
        isRead: Boolean(st?.isRead),
        isDismissed: dismissible ? Boolean(st?.isDismissed) : false,
        createdAt:
          doc.updatedAt instanceof Date
            ? doc.updatedAt.toISOString()
            : doc.createdAt instanceof Date
              ? doc.createdAt.toISOString()
              : new Date().toISOString(),
      });
    }

    const todayKey = wallet.streak.todayKey;
    for (const rule of config.automatedRules) {
      if (!rule.enabled) continue;
      if (
        config.respectStudentDailyReminderOptOut &&
        !dailyReminderEnabled &&
        rule.isRoutineReminder
      ) {
        continue;
      }

      let matchesCondition = false;
      let idSuffix = todayKey;

      switch (rule.ruleKey) {
        case 'DAILY_STREAK_REMINDER':
          matchesCondition = !wallet.streak.completedToday;
          idSuffix = `${todayKey}-pending`;
          break;
        case 'DAILY_STREAK_COMPLETED':
          matchesCondition = wallet.streak.completedToday;
          idSuffix = `${todayKey}-done`;
          break;
        case 'STREAK_FREEZE_USED':
          matchesCondition = wallet.streak.frozenYesterday;
          idSuffix = `${todayKey}-freeze`;
          break;
        case 'OUT_OF_HEARTS':
          matchesCondition = !wallet.hasUnlimitedHearts && wallet.rawHearts === 0;
          idSuffix = `${todayKey}-empty`;
          break;
        case 'HEARTS_REFILLING':
          matchesCondition =
            !wallet.hasUnlimitedHearts &&
            wallet.rawHearts > 0 &&
            wallet.rawHearts < wallet.maxHearts;
          idSuffix = `${todayKey}-refill`;
          break;
        case 'MISTAKES_DUE_REVIEW':
          matchesCondition = wallet.mistakesCount > 0;
          idSuffix = `count-${wallet.mistakesCount}`;
          break;
        case 'COURSE_CONTINUE':
          matchesCondition = hasStartedCourse;
          idSuffix = firstCourseTitle || 'active';
          break;
        case 'WELCOME_START_COURSE':
          matchesCondition = !hasStartedCourse;
          idSuffix = 'welcome';
          break;
        case 'WEEKLY_LEAGUE_UPDATE':
          matchesCondition = true;
          idSuffix = `${todayKey}-${rawLeagueTier}`;
          break;
        case 'NEW_MOCK_AVAILABLE':
          matchesCondition = true;
          idSuffix = `${todayKey}-mock`;
          break;
        default:
          matchesCondition = false;
          break;
      }

      if (!matchesCondition) continue;

      const id = `auto-${rule.ruleKey}-${idSuffix}`;
      const st = stateByNotifId.get(id);
      builtItems.push({
        id,
        source: 'AUTOMATED',
        category: rule.ruleKey,
        title: interpolateNotificationTemplate(rule.titleTemplate, vars),
        description: interpolateNotificationTemplate(rule.messageTemplate, vars),
        badge: interpolateNotificationTemplate(rule.badgeTemplate, vars),
        tone: rule.tone,
        priority: rule.priority,
        channels: rule.channels,
        actionLabel: interpolateNotificationTemplate(rule.actionLabel, vars),
        actionTarget: rule.actionTarget,
        pinned: false,
        dismissible: rule.dismissible,
        isRead: Boolean(st?.isRead),
        isDismissed: rule.dismissible ? Boolean(st?.isDismissed) : false,
        createdAt: new Date().toISOString(),
      });
    }

    builtItems.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      const pDiff = priorityRank(b.priority) - priorityRank(a.priority);
      if (pDiff !== 0) return pDiff;
      if (a.source !== b.source) return a.source === 'CAMPAIGN' ? -1 : 1;
      return b.createdAt.localeCompare(a.createdAt);
    });

    const dismissedCount = builtItems.filter((item) => item.isDismissed).length;
    const activeVisible = builtItems.filter((item) => !item.isDismissed);

    const dropdownItems = config.enableNavbarBellDropdown
      ? activeVisible
          .filter((item) => item.channels.navbarDropdown)
          .slice(0, config.maxDropdownItems)
      : [];
    const dashboardItems = config.enableDashboardFeedCard
      ? activeVisible.filter((item) => item.channels.dashboardCard)
      : [];
    const bannerItems = config.enableTopStickyBanner
      ? activeVisible.filter((item) => item.channels.topBanner)
      : [];

    const unreadCount = dropdownItems.filter((item) => !item.isRead).length;

    return {
      enabled: true,
      channels: {
        navbarDropdown: config.enableNavbarBellDropdown,
        dashboardCard: config.enableDashboardFeedCard,
        topBanner: config.enableTopStickyBanner,
        browserPush: config.enableBrowserPushAlerts,
      },
      unreadCount,
      dismissedCount,
      dropdownItems,
      dashboardItems,
      bannerItems,
    };
  }

  async updateUserNotificationState(payload: {
    userId: string;
    action: string;
    notificationId?: string;
    notificationIds?: string[];
  }) {
    const userId = (payload.userId || 'guest').trim() || 'guest';
    const action = (payload.action || '').trim().toUpperCase();
    const db = await this.mongo.getDb();
    const col = db.collection('user_notification_states');
    const now = new Date();

    const ids = Array.from(
      new Set(
        [
          ...(payload.notificationId ? [payload.notificationId.trim()] : []),
          ...(Array.isArray(payload.notificationIds)
            ? payload.notificationIds.map((v) => v.trim())
            : []),
        ].filter(Boolean),
      ),
    );

    if (action === 'RESTORE_DISMISSED') {
      await col.updateMany(
        { userId, dismissedAt: { $ne: null } },
        { $set: { dismissedAt: null, updatedAt: now } },
      );
    } else if (action === 'MARK_READ' || action === 'MARK_ALL_READ') {
      await Promise.all(
        ids.map((nid) =>
          col.updateOne(
            { userId, notificationId: nid },
            {
              $set: { userId, notificationId: nid, readAt: now, updatedAt: now },
              $setOnInsert: { createdAt: now },
            },
            { upsert: true },
          ),
        ),
      );
    } else if (action === 'CLICK') {
      await Promise.all(
        ids.map((nid) =>
          col.updateOne(
            { userId, notificationId: nid },
            {
              $set: {
                userId,
                notificationId: nid,
                readAt: now,
                clickedAt: now,
                updatedAt: now,
              },
              $setOnInsert: { createdAt: now },
            },
            { upsert: true },
          ),
        ),
      );
    } else if (action === 'DISMISS' || action === 'CLEAR_ALL') {
      await Promise.all(
        ids.map((nid) =>
          col.updateOne(
            { userId, notificationId: nid },
            {
              $set: {
                userId,
                notificationId: nid,
                readAt: now,
                dismissedAt: now,
                updatedAt: now,
              },
              $setOnInsert: { createdAt: now },
            },
            { upsert: true },
          ),
        ),
      );
    }

    return this.getUserNotificationsFeed(userId);
  }
}
