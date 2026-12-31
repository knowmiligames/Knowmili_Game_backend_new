import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ObjectId } from 'mongodb';
import { MongoService } from '@/infrastructure/mongo/mongo.service';
import { EmailService } from '@/modules/auth/email.service';
import { Role } from '@/common/types/role.enum';
import {
  ECOSYSTEM_COLLECTIONS,
  countryRateCurrency,
  type PaginatedResult,
  type PlatformMarketplaceConfigDoc,
  type ReleaseCourseItem,
  type TeacherCatalogCategory,
  type TeacherTeachingCatalog,
} from '../teacher-ecosystem.types';
import { EcosystemRealtimeService } from '../realtime.service';

@Injectable()
export class CoursesAndAuditService {
  constructor(
    private readonly mongo: MongoService,
    private readonly emailService: EmailService,
    private readonly realtime: EcosystemRealtimeService,
  ) {}

  async getPlatformConfig(): Promise<PlatformMarketplaceConfigDoc> {
    const db = await this.mongo.getDb();
    const doc = await db
      .collection<PlatformMarketplaceConfigDoc>(ECOSYSTEM_COLLECTIONS.PLATFORM_CONFIG)
      .findOne({ key: 'GLOBAL' });
    return {
      key: 'GLOBAL',
      defaultCommissionPercent: Number(doc?.defaultCommissionPercent ?? 20),
      payoutHoldDays: Number(doc?.payoutHoldDays ?? 0),
      minWithdrawalJpy: Number(doc?.minWithdrawalJpy ?? 3000),
      minWithdrawalUsd: Number(doc?.minWithdrawalUsd ?? 25),
      defaultCurrency: doc?.defaultCurrency === 'USD' ? 'USD' : 'JPY',
      extraSswCategories: Array.isArray(doc?.extraSswCategories) ? doc.extraSswCategories : [],
      paymentSandboxMode: doc?.paymentSandboxMode !== false,
      updatedAt: doc?.updatedAt instanceof Date ? doc.updatedAt : new Date(),
    };
  }

  private inferTeachingLanguage(
    category: Record<string, unknown>,
    countryCode: string,
  ): string {
    const explicit = String(category.language ?? '').trim();
    if (explicit) return explicit;
    const text = `${category.title ?? ''} ${category.badgeLabel ?? ''} ${category.description ?? ''}`.toLowerCase();
    const badge = String(category.badgeLabel ?? '').trim().toUpperCase();
    if (
      text.includes('japanese') ||
      text.includes('ජපන්') ||
      text.includes('jlpt') ||
      text.includes('jft') ||
      badge === 'JP' ||
      badge === 'SSW' ||
      countryCode === 'JP'
    ) {
      return 'Japanese';
    }
    if (countryCode === 'DE' || text.includes('german') || text.includes('goethe')) {
      return 'German';
    }
    if (text.includes('sinhala') || text.includes('සිංහල')) {
      return 'Sinhala';
    }
    if (
      countryCode === 'AU' ||
      countryCode === 'UK' ||
      countryCode === 'CA' ||
      text.includes('ielts') ||
      text.includes('english')
    ) {
      return 'English';
    }
    return String(category.badgeLabel ?? countryCode ?? 'General').trim() || 'General';
  }

  async listTeacherTeachingCatalog(): Promise<TeacherTeachingCatalog> {
    const db = await this.mongo.getDb();
    const [countries, categories, pages, adminCourses] = await Promise.all([
      db.collection('admin_countries').find({ status: 'PUBLISHED' }).sort({ displayOrder: 1 }).toArray(),
      db
        .collection('admin_course_categories')
        .find({ status: 'PUBLISHED' })
        .sort({ displayOrder: 1, createdAt: 1 })
        .toArray(),
      db.collection('admin_category_pages').find({ status: 'PUBLISHED' }).toArray(),
      db.collection('admin_courses').find({ status: 'PUBLISHED' }).toArray(),
    ]);

    const catalogCategories: TeacherCatalogCategory[] = [];
    for (const category of categories) {
      const categoryId = category._id.toHexString();
      const countryCode = String(category.countryCode ?? 'JP').toUpperCase();
      const route = String(category.ctaLink ?? '').trim();
      const page = pages.find(
        (item) =>
          String(item.categoryId ?? '') === categoryId ||
          String(item.targetRoute ?? '') === route,
      );
      const rawSubs = Array.isArray(page?.subCategories)
        ? (page.subCategories as Array<Record<string, unknown>>)
        : [];
      const subCategories = rawSubs
        .filter((sub) => String(sub.status ?? 'PUBLISHED').toUpperCase() !== 'DRAFT')
        .map((sub) => ({
          id: String(sub.id ?? '').trim(),
          title: String(sub.title ?? sub.heading ?? '').trim(),
          description: String(sub.description ?? '').trim(),
          badgeLabel: String(sub.badgeLabel ?? '').trim(),
          level: String(sub.level ?? sub.badgeLabel ?? '').trim(),
        }))
        .filter((sub) => sub.id && sub.title);
      if (subCategories.length === 0) continue;
      catalogCategories.push({
        id: categoryId,
        title: String(category.title ?? '').trim(),
        description: String(category.description ?? '').trim(),
        countryCode,
        language: this.inferTeachingLanguage(category, countryCode),
        subCategories,
      });
    }

    for (const course of adminCourses) {
      const code = String(course.code ?? course._id.toHexString()).trim();
      const title = String(course.englishName ?? code).trim();
      if (!code || !title) continue;
      const countryCode = String(course.countryCode ?? 'JP').toUpperCase();
      const language = this.inferTeachingLanguage(course, countryCode);
      const existing = catalogCategories.find(
        (item) => item.countryCode === countryCode && item.language === language && item.id === `admin-${countryCode}`,
      );
      const sub = {
        id: code,
        title,
        description: String(course.shortDescription ?? title),
        badgeLabel: String(course.japaneseName ?? ''),
        level: String(course.level ?? ''),
      };
      if (existing) {
        if (!existing.subCategories.some((item) => item.id === sub.id)) {
          existing.subCategories.push(sub);
        }
      } else {
        catalogCategories.push({
          id: `admin-${countryCode}`,
          title: `${language} courses`,
          description: '',
          countryCode,
          language,
          subCategories: [sub],
        });
      }
    }

    const languages = Array.from(new Set(catalogCategories.map((item) => item.language)))
      .filter(Boolean)
      .map((name) => ({ id: name, name }));

    return {
      languages,
      countries: countries.map((country) => {
        const code = String(country.code ?? '').toUpperCase();
        return {
          code,
          name: String(country.name ?? ''),
          nativeName: String(country.nativeName ?? ''),
          flagEmoji: String(country.flagEmoji ?? ''),
          currency: countryRateCurrency(code),
        };
      }),
      categories: catalogCategories,
    };
  }

  /**
   * Teacher-facing courses come from published catalog categories and sub-categories only.
   */
  async listEnabledReleaseCourses(): Promise<ReleaseCourseItem[]> {
    const catalog = await this.listTeacherTeachingCatalog();
    const courses: ReleaseCourseItem[] = [];
    for (const category of catalog.categories) {
      for (const sub of category.subCategories) {
        courses.push({
          courseId: sub.id,
          code: sub.id.toUpperCase(),
          title: sub.title,
          japaneseTitle: sub.badgeLabel,
          category: category.title,
          level: sub.level || category.countryCode,
          description: sub.description || category.description,
          enabled: true,
          linkedSubCategoryId: sub.id,
          countryCode: category.countryCode,
          language: category.language,
          categoryId: category.id,
          categoryTitle: category.title,
        });
      }
    }
    return courses;
  }

  async listCurrentTeacherSubjects(): Promise<ReleaseCourseItem[]> {
    return this.listEnabledReleaseCourses();
  }

  async resolveCourseTitle(courseId: string): Promise<string> {
    const courses = await this.listEnabledReleaseCourses();
    const match = courses.find(
      (c) => c.courseId === courseId || c.code === courseId || c.linkedSubCategoryId === courseId,
    );
    return match?.title ?? courseId;
  }

  async getUserSummaryMap(
    userIds: string[],
  ): Promise<
    Map<string, { id: string; displayName: string; email: string; avatarUrl: string; locale: string }>
  > {
    const uniqueObjIds = Array.from(new Set(userIds.filter((id) => ObjectId.isValid(id)))).map(
      (id) => new ObjectId(id),
    );
    const map = new Map<
      string,
      { id: string; displayName: string; email: string; avatarUrl: string; locale: string }
    >();
    if (uniqueObjIds.length === 0) return map;

    const db = await this.mongo.getDb();
    const docs = await db
      .collection('users')
      .find({ _id: { $in: uniqueObjIds } })
      .toArray();
    for (const d of docs) {
      const id = d._id.toHexString();
      map.set(id, {
        id,
        displayName: String(d.displayName ?? 'Learner'),
        email: String(d.email ?? ''),
        avatarUrl: String(d.avatarUrl ?? ''),
        locale: String(d.locale ?? 'en'),
      });
    }
    return map;
  }

  async recordAudit(input: {
    actorId: string;
    actorRole: string;
    action: string;
    entityType: string;
    entityId: string;
    label?: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    const db = await this.mongo.getDb();
    const now = new Date();
    await db.collection(ECOSYSTEM_COLLECTIONS.AUDIT_LOGS).insertOne({
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      label: input.label ?? `${input.action} on ${input.entityType}`,
      metadata: input.metadata ?? {},
      createdAt: now,
    });
    if (input.actorRole === Role.ADMIN) {
      await db.collection('admin_audit_logs').insertOne({
        action: input.action,
        entityType: input.entityType,
        label: input.label ?? `${input.action} (${input.entityId})`,
        createdAt: now,
      });
    }
  }

  async sendNotification(input: {
    userId: string;
    actorId?: string;
    category: string;
    title: string;
    body: string;
    actionUrl?: string;
    dedupeKey?: string;
    sendEmail?: boolean;
  }): Promise<void> {
    if (!input.userId) return;
    const db = await this.mongo.getDb();
    const now = new Date();

    if (input.dedupeKey) {
      const existing = await db
        .collection(ECOSYSTEM_COLLECTIONS.NOTIFICATIONS)
        .findOne({ dedupeKey: input.dedupeKey });
      if (existing) {
        return;
      }
    }

    const doc = {
      userId: input.userId,
      actorId: input.actorId ?? null,
      category: input.category,
      title: input.title,
      body: input.body,
      actionUrl: input.actionUrl ?? '',
      ...(input.dedupeKey ? { dedupeKey: input.dedupeKey } : {}),
      isRead: false,
      readAt: null,
      emailSent: false,
      createdAt: now,
    };

    const inserted = await db.collection(ECOSYSTEM_COLLECTIONS.NOTIFICATIONS).insertOne(doc);
    const notifId = inserted.insertedId.toHexString();

    this.realtime.emitToUsers([input.userId], 'notification.new', {
      notification: {
        id: notifId,
        category: doc.category,
        title: doc.title,
        body: doc.body,
        actionUrl: doc.actionUrl,
        isRead: false,
        createdAt: now.toISOString(),
      },
    });

    const shouldSendEmail = input.sendEmail !== false;
    if (shouldSendEmail && ObjectId.isValid(input.userId)) {
      void (async () => {
        try {
          const user = await db.collection('users').findOne({ _id: new ObjectId(input.userId) });
          if (user?.email) {
            const sent = await this.emailService.sendNotificationEmail(
              String(user.email),
              String(user.displayName ?? 'Learner'),
              {
                category: input.category,
                title: input.title,
                body: input.body,
                actionUrl: input.actionUrl,
              },
            );
            if (sent) {
              await db
                .collection(ECOSYSTEM_COLLECTIONS.NOTIFICATIONS)
                .updateOne({ _id: inserted.insertedId }, { $set: { emailSent: true } });
            }
          }
        } catch {
          // Non-blocking background email dispatch
        }
      })();
    }
  }

  /**
   * Resource-level authorization check: verifies a contract exists and belongs to the
   * requesting teacher (or ADMIN). Prevents teachers from accessing unassigned students.
   */
  async assertTeacherOwnsContract(contractId: string, actorId: string, actorRole: string) {
    if (!ObjectId.isValid(contractId)) {
      throw new NotFoundException('Teaching contract not found');
    }
    const db = await this.mongo.getDb();
    const contract = await db
      .collection(ECOSYSTEM_COLLECTIONS.TEACHING_CONTRACTS)
      .findOne({ _id: new ObjectId(contractId) });
    if (!contract) {
      throw new NotFoundException('Teaching contract not found');
    }
    if (actorRole !== Role.ADMIN && String(contract.teacherId) !== actorId) {
      throw new ForbiddenException('You are not assigned to this student contract');
    }
    return contract;
  }

  async assertStudentOwnsContract(contractId: string, studentId: string) {
    if (!ObjectId.isValid(contractId)) {
      throw new NotFoundException('Teaching contract not found');
    }
    const db = await this.mongo.getDb();
    const contract = await db
      .collection(ECOSYSTEM_COLLECTIONS.TEACHING_CONTRACTS)
      .findOne({ _id: new ObjectId(contractId) });
    if (!contract) {
      throw new NotFoundException('Teaching contract not found');
    }
    if (String(contract.studentId) !== studentId) {
      throw new ForbiddenException('You do not have access to this learning contract');
    }
    return contract;
  }

  async assertContractParticipant(contractId: string, actorId: string, actorRole: string) {
    if (!ObjectId.isValid(contractId)) {
      throw new NotFoundException('Teaching contract not found');
    }
    const db = await this.mongo.getDb();
    const contract = await db
      .collection(ECOSYSTEM_COLLECTIONS.TEACHING_CONTRACTS)
      .findOne({ _id: new ObjectId(contractId) });
    if (!contract) {
      throw new NotFoundException('Teaching contract not found');
    }
    if (
      actorRole !== Role.ADMIN &&
      String(contract.teacherId) !== actorId &&
      String(contract.studentId) !== actorId
    ) {
      throw new ForbiddenException('Unauthorized access to teaching contract');
    }
    return contract;
  }

  paginate<T>(items: T[], page = 1, limit = 20): PaginatedResult<T> {
    const safePage = Math.max(1, Math.floor(Number(page) || 1));
    const safeLimit = Math.min(100, Math.max(1, Math.floor(Number(limit) || 20)));
    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / safeLimit));
    const start = (safePage - 1) * safeLimit;
    return {
      items: items.slice(start, start + safeLimit),
      total,
      page: safePage,
      limit: safeLimit,
      totalPages,
    };
  }
}
