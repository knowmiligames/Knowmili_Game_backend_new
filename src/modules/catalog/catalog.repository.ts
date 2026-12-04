import { Injectable } from '@nestjs/common';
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

  async findPublishedCategoryPageByRoute(route: string) {
    const db = await this.mongo.getDb();
    const raw = route.trim();
    const withSlash = raw.startsWith('/') ? raw : `/${raw}`;
    const normalized =
      withSlash.length > 1 ? withSlash.replace(/\/+$/, '').toLowerCase() : withSlash;
    const doc = await db.collection('admin_category_pages').findOne({
      targetRoute: normalized,
      status: 'PUBLISHED',
    });
    if (!doc) {
      return null;
    }
    return {
      id: doc._id.toHexString(),
      targetRoute: String(doc.targetRoute ?? normalized),
      welcomeMessage: String(doc.welcomeMessage ?? ''),
      heading: String(doc.heading ?? ''),
      subheading: String(doc.subheading ?? ''),
      subCategories: Array.isArray(doc.subCategories) ? doc.subCategories : [],
      status: String(doc.status ?? 'PUBLISHED'),
    };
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

  async findPublishedLearningPaths(subCategoryIds?: string[]) {
    const db = await this.mongo.getDb();
    const filter: Record<string, unknown> = { status: 'PUBLISHED', isTemplate: { $ne: true } };
    if (subCategoryIds && subCategoryIds.length > 0) {
      filter.subCategoryId = { $in: subCategoryIds };
    }
    const docs = await db
      .collection('admin_learning_paths')
      .find(filter)
      .sort({ updatedAt: -1 })
      .toArray();
    return docs.map((d) => ({
      id: d._id.toHexString(),
      title: String(d.title ?? ''),
      description: String(d.description ?? ''),
      categoryId: String(d.categoryId ?? ''),
      categoryTitle: String(d.categoryTitle ?? ''),
      subCategoryId: String(d.subCategoryId ?? ''),
      subCategoryTitle: String(d.subCategoryTitle ?? ''),
      themeColor: String(d.themeColor ?? '#7956CF'),
      accentColor: String(d.accentColor ?? '#58CC02'),
      nodes: Array.isArray(d.nodes) ? d.nodes : [],
      status: String(d.status ?? 'PUBLISHED'),
    }));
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
}
