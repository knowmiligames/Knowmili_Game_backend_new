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
import { defaultShopProducts, normalizeShopProducts } from './shop-products';
import {
  normalizeGlobalSubscriptionConfig,
  normalizePlanId,
  type SubscriptionPlanDefinition,
  type SubscriptionPlanId,
} from '@/common/subscriptions/subscription-defaults';
import { DEFAULT_COUNTRIES } from './default-countries';
import {
  defaultDurationPlans,
  normalizeDurationPlans,
  normalizeTimeFreezePlans,
  paceForPlan,
  suggestedMonths,
} from './course-duration';
import { courseTimeView, type CourseTimeDay, type CourseTimeDoc } from './course-time';
import {
  siteActivityView,
  type SiteActivityDay,
  type SiteActivityDoc,
  type SiteActivityPage,
  type SiteActivitySection,
} from './site-activity';
import {
  normalizeMarketingAds,
  normalizeSocialPosts,
  normalizeSocialProfiles,
} from './marketing';
import { money, normalizePriceRules, quotePrice } from './price-discounts';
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
      levelProgress: this.normalizeLevelProgress(d.levelProgress),
      updatedAt: d.updatedAt ? new Date(d.updatedAt as string | Date).toISOString() : '',
    }));
  }

  private readonly maxUserBookmarks = 30;

  private async syncTheoryBookmarks(userId: string) {
    const db = await this.mongo.getDb();
    const readers = await db
      .collection('user_theory_reader')
      .find({ userId, bookmarked: true })
      .toArray();
    if (readers.length === 0) return;
    const existing = await db.collection('user_course_bookmarks').find({ userId }).toArray();
    const keys = new Set(existing.map((doc) => `${String(doc.kind ?? '')}:${String(doc.courseId ?? '')}`));
    let count = existing.length;
    const now = new Date();
    for (const reader of readers) {
      const theoryId = String(reader.theoryId ?? '').trim();
      if (!theoryId || keys.has(`theory:${theoryId}`) || count >= this.maxUserBookmarks) continue;
      let title = 'Theory chapter';
      let description = '';
      if (ObjectId.isValid(theoryId)) {
        const theory = await db.collection('admin_theory').findOne({ _id: new ObjectId(theoryId) });
        if (theory?.title) title = String(theory.title);
        description = String(theory?.summary ?? theory?.subCategoryTitle ?? '');
      }
      await db.collection('user_course_bookmarks').updateOne(
        { userId, courseId: theoryId, kind: 'theory' },
        {
          $set: {
            userId,
            courseId: theoryId,
            kind: 'theory',
            title,
            description,
            path: `/${userId}/dashboard/theory?theoryId=${encodeURIComponent(theoryId)}`,
            updatedAt: now,
          },
          $setOnInsert: { createdAt: now },
        },
        { upsert: true },
      );
      keys.add(`theory:${theoryId}`);
      count += 1;
    }
  }

  async listCourseBookmarks(userId: string) {
    const safeUserId = (userId || '').trim();
    if (!safeUserId) return [];
    await this.syncTheoryBookmarks(safeUserId);
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('user_course_bookmarks')
      .find({ userId: safeUserId })
      .sort({ createdAt: -1 })
      .limit(this.maxUserBookmarks)
      .toArray();
    return docs.map((doc) => ({
      id: doc._id.toHexString(),
      userId: String(doc.userId ?? ''),
      courseId: String(doc.courseId ?? ''),
      kind: String(doc.kind ?? 'course'),
      title: String(doc.title ?? 'Course'),
      description: String(doc.description ?? ''),
      path: String(doc.path ?? '/courses'),
      createdAt: doc.createdAt ? new Date(doc.createdAt as string | Date).toISOString() : '',
    }));
  }

  async saveCourseBookmark(payload: {
    userId: string;
    courseId: string;
    kind: string;
    title: string;
    description?: string;
    path: string;
  }) {
    const userId = payload.userId.trim();
    const courseId = payload.courseId.trim();
    const kind = payload.kind.trim();
    if (!userId || !courseId || !kind) {
      throw new BadRequestException('Choose a course to bookmark.');
    }
    const db = await this.mongo.getDb();
    const now = new Date();
    const existing = await db.collection('user_course_bookmarks').findOne({ userId, courseId, kind });
    if (!existing) {
      const count = await db.collection('user_course_bookmarks').countDocuments({ userId });
      if (count >= this.maxUserBookmarks) {
        throw new BadRequestException('You can save up to 30 bookmarks.');
      }
    }
    await db.collection('user_course_bookmarks').updateOne(
      { userId, courseId, kind },
      {
        $set: {
          userId,
          courseId,
          kind,
          title: payload.title.trim() || 'Course',
          description: (payload.description ?? '').trim(),
          path: payload.path.trim() || '/courses',
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true },
    );
    return this.listCourseBookmarks(userId);
  }

  async removeCourseBookmark(payload: { userId: string; courseId: string; kind: string }) {
    const userId = payload.userId.trim();
    const courseId = payload.courseId.trim();
    const kind = payload.kind.trim();
    const db = await this.mongo.getDb();
    await db.collection('user_course_bookmarks').deleteOne({ userId, courseId, kind });
    if (kind === 'theory') {
      await db.collection('user_theory_reader').updateOne(
        { userId, theoryId: courseId },
        { $set: { bookmarked: false, updatedAt: new Date() } },
      );
    }
    return this.listCourseBookmarks(userId);
  }

  async getFreeCourseAccess(userId: string) {
    const safeUserId = (userId || 'guest').trim() || 'guest';
    const wallet = await this.getOrRefreshEconomyWallet(safeUserId);
    const db = await this.mongo.getDb();
    const [walletDoc, subscriptions, started] = await Promise.all([
      db.collection('user_economy_wallets').findOne({ userId: safeUserId }),
      db
        .collection('user_course_subscriptions')
        .find({ userId: safeUserId, status: 'ACTIVE' })
        .toArray()
        .then((rows) => rows.filter((row) => this.subscriptionIsCurrent(row.expiresAt))),
      db
        .collection('user_started_courses')
        .find({ userId: safeUserId })
        .sort({ createdAt: 1, _id: 1 })
        .toArray(),
    ]);
    const subscribedCourseIds = subscriptions
      .map((row) => String(row.subCategoryId ?? ''))
      .filter(Boolean);
    const durations = subscriptions.map((row) => ({
      subCategoryId: String(row.subCategoryId ?? ''),
      label: String(row.durationLabel ?? ''),
      months: Number(row.durationMonths ?? 0),
      pace: String(row.pace ?? ''),
      expiresAt: row.expiresAt ? new Date(row.expiresAt as string | Date).toISOString() : null,
    }));
    const subscribed = new Set(subscribedCourseIds);
    const planId = wallet.subscription?.planId ?? 'FREE';
    const freeSlot = started.find((row) => !subscribed.has(String(row.subCategoryId ?? '')));
    const todayKey = wallet.streak.todayKey;
    const economy = await this.getGlobalEconomyConfig();
    const amount = economy.dailyGemGiftEnabled ? economy.dailyGemGiftAmount : 0;
    return {
      planId,
      unlimitedCourses: planId !== 'FREE',
      freeCourseId: freeSlot ? String(freeSlot.subCategoryId ?? '') : null,
      freeCourseTitle: freeSlot ? String(freeSlot.subCategoryTitle ?? 'your course') : null,
      subscribedCourseIds,
      durations,
      dailyGemGift: {
        enabled: economy.dailyGemGiftEnabled && amount > 0,
        amount,
        claimedToday: String(walletDoc?.lastDailyGemGiftDate ?? '') === todayKey,
      },
    };
  }

  private async coursePassIsActive(userId: string, subCategoryId: string) {
    const courseId = subCategoryId.trim();
    if (!userId || !courseId) return false;
    const db = await this.mongo.getDb();
    const row = await db.collection('user_course_subscriptions').findOne({
      userId,
      subCategoryId: courseId,
      status: 'ACTIVE',
    });
    return Boolean(row && this.subscriptionIsCurrent(row.expiresAt));
  }

  private subscriptionIsCurrent(expiresAt: unknown) {
    if (!expiresAt) return true;
    const date = expiresAt instanceof Date ? expiresAt : new Date(String(expiresAt));
    return Number.isNaN(date.getTime()) || date.getTime() > Date.now();
  }

  async listCourseDurationOffers(subCategoryId?: string) {
    const db = await this.mongo.getDb();
    const courses = await this.findPublishedSubCategories();
    const selected = subCategoryId?.trim();
    const targets = selected ? courses.filter((course) => course.id === selected) : courses;
    const [levels, saved, rules] = await Promise.all([
      db.collection('admin_exam_levels').find({ status: 'PUBLISHED' }).toArray(),
      db.collection('admin_course_durations').find({}).toArray(),
      this.loadPriceRules(),
    ]);
    const savedByCourse = new Map(saved.map((doc) => [String(doc.subCategoryId ?? ''), doc]));
    return {
      courses: targets.map((course) => {
        const questionCount = levels
          .filter((level) => String(level.subCategoryId ?? '') === course.id)
          .reduce((sum, level) => sum + (Array.isArray(level.questions) ? level.questions.length : 0), 0);
        const doc = savedByCourse.get(course.id);
        const minutesPerQuestion = Math.max(1, Number(doc?.minutesPerQuestion ?? 3));
        const minutesPerStudyDay = Math.max(1, Number(doc?.minutesPerStudyDay ?? 25));
        const studyDaysPerWeek = Math.max(1, Number(doc?.studyDaysPerWeek ?? 5));
        const totalMinutes = questionCount * minutesPerQuestion;
        const plans = (doc ? normalizeDurationPlans(doc.plans) : defaultDurationPlans())
          .filter((plan) => plan.active)
          .map((plan) => {
            const quote = quotePrice(plan.priceUsd, rules.get(`course:${course.id}:${plan.id}`));
            return {
              ...plan,
              ...paceForPlan(questionCount, totalMinutes, plan.months),
              listPriceUsd: quote.listPrice,
              priceUsd: quote.salePrice,
              discountLabel: quote.label,
            };
          });
        return {
          subCategoryId: course.id,
          title: course.title,
          questionCount,
          totalMinutes,
          suggestedMonths: suggestedMonths(
            questionCount,
            minutesPerQuestion,
            minutesPerStudyDay,
            studyDaysPerWeek,
          ),
          plans,
          timeFreezePlans: normalizeTimeFreezePlans(doc?.timeFreezePlans)
            .filter((plan) => plan.active)
            .map((plan) => {
              const quote = quotePrice(plan.priceUsd, rules.get(`course:${course.id}:${plan.id}`));
              return {
                ...plan,
                listPriceUsd: quote.listPrice,
                priceUsd: quote.salePrice,
                discountLabel: quote.label,
              };
            }),
        };
      }),
    };
  }

  courseIsOpen(
    access: {
      unlimitedCourses: boolean;
      freeCourseId: string | null;
      subscribedCourseIds: string[];
    },
    subCategoryId: string,
  ) {
    if (access.unlimitedCourses) return true;
    if (access.subscribedCourseIds.includes(subCategoryId)) return true;
    return !access.freeCourseId || access.freeCourseId === subCategoryId;
  }

  async claimDailyGemGift(userId: string, subCategoryId: string) {
    const safeUserId = (userId || '').trim();
    const courseId = subCategoryId.trim();
    if (!safeUserId || !courseId) {
      throw new BadRequestException('Choose the course before claiming the daily gems gift.');
    }
    const access = await this.getFreeCourseAccess(safeUserId);
    if (!this.courseIsOpen(access, courseId)) {
      throw new BadRequestException(
        `The Free plan includes ${access.freeCourseTitle}. Upgrade your Knowmili plan, or buy this course on its own.`,
      );
    }
    if (access.planId !== 'FREE') {
      throw new BadRequestException('The daily gems gift is for the Free plan.');
    }
    const wallet = await this.getOrRefreshEconomyWallet(safeUserId);
    const amount = access.dailyGemGift.amount;
    if (!access.dailyGemGift.enabled || amount <= 0) {
      throw new BadRequestException('The daily gems gift is turned off.');
    }
    if (access.dailyGemGift.claimedToday) {
      return { gemsAdded: 0, alreadyClaimed: true, amount, wallet };
    }
    const db = await this.mongo.getDb();
    await db.collection('user_economy_wallets').updateOne(
      { userId: safeUserId },
      {
        $inc: { gems: amount },
        $set: {
          lastDailyGemGiftDate: wallet.streak.todayKey,
          lastDailyGemGiftCourseId: courseId,
          updatedAt: new Date(),
        },
      },
    );
    return {
      gemsAdded: amount,
      alreadyClaimed: false,
      amount,
      wallet: await this.getOrRefreshEconomyWallet(safeUserId),
    };
  }

  async getDailyPracticeRewards(userId: string) {
    const safeUserId = (userId || '').trim() || 'guest';
    const [economy, wallet] = await Promise.all([
      this.getGlobalEconomyConfig(),
      this.getOrRefreshEconomyWallet(safeUserId),
    ]);
    const db = await this.mongo.getDb();
    const walletDoc = await db.collection('user_economy_wallets').findOne({ userId: safeUserId });
    const monthKey = wallet.streak.todayKey.slice(0, 7);
    const rawState =
      walletDoc?.dailyPracticeRewardState && typeof walletDoc.dailyPracticeRewardState === 'object'
        ? (walletDoc.dailyPracticeRewardState as Record<string, unknown>)
        : null;
    const isSameMonth = String(rawState?.monthKey ?? '') === monthKey;
    const claimedDays = isSameMonth && Array.isArray(rawState?.claimedDays)
      ? (rawState.claimedDays as Array<{
          day: number;
          rewardType: 'GEMS' | 'DIAMONDS' | 'XP' | 'HEARTS';
          amount: number;
          claimedAt: string;
          subCategoryId: string;
        }>)
      : [];
    const claimedMap = new Map(claimedDays.map((c) => [Number(c.day), c]));
    const nextUnlockAt =
      isSameMonth && typeof rawState?.nextUnlockAt === 'string' ? rawState.nextUnlockAt : null;
    const nowMs = Date.now();
    const unlockMs = nextUnlockAt ? new Date(nextUnlockAt).getTime() : 0;
    const cooldownRemainingSeconds =
      unlockMs > nowMs ? Math.ceil((unlockMs - nowMs) / 1000) : 0;

    const nextDay = claimedDays.length < 10 ? claimedDays.length + 1 : null;
    const canClaimNow =
      economy.dailyGemGiftEnabled && nextDay !== null && cooldownRemainingSeconds === 0;

    const days = economy.dailyPracticeRewards.map((cfg) => {
      const claimed = claimedMap.get(cfg.day);
      let status: 'CLAIMED' | 'AVAILABLE' | 'COOLDOWN' | 'LOCKED' = 'LOCKED';
      if (claimed) {
        status = 'CLAIMED';
      } else if (nextDay === cfg.day) {
        status = cooldownRemainingSeconds > 0 ? 'COOLDOWN' : 'AVAILABLE';
      }
      return {
        day: cfg.day,
        rewardType: cfg.rewardType,
        amount: cfg.amount,
        status,
        claimedAt: claimed?.claimedAt ?? null,
      };
    });

    const recentClaims = Array.isArray(walletDoc?.dailyPracticeRewardHistory)
      ? (walletDoc.dailyPracticeRewardHistory as Array<Record<string, unknown>>).slice(0, 20)
      : claimedDays;

    return {
      enabled: economy.dailyGemGiftEnabled,
      monthKey,
      days,
      nextDay,
      canClaimNow,
      cooldownRemainingSeconds,
      nextUnlockAt: cooldownRemainingSeconds > 0 ? nextUnlockAt : null,
      claimedCount: claimedDays.length,
      totalDays: 10,
      recentClaims,
    };
  }

  async claimDailyPracticeReward(userId: string, subCategoryId: string) {
    const safeUserId = (userId || '').trim();
    const courseId = (subCategoryId || '').trim();
    if (!safeUserId || !courseId) {
      throw new BadRequestException('Choose the course before claiming your daily practice reward.');
    }
    const state = await this.getDailyPracticeRewards(safeUserId);
    if (!state.enabled) {
      throw new BadRequestException('Daily practice rewards are currently turned off.');
    }
    if (state.nextDay === null) {
      throw new BadRequestException('You have already claimed all 10 days for this month.');
    }
    if (state.cooldownRemainingSeconds > 0) {
      throw new BadRequestException('Next day reward is still on a 24-hour cooldown.');
    }
    const dayCfg = state.days.find((d) => d.day === state.nextDay);
    if (!dayCfg) {
      throw new BadRequestException('Reward configuration for this day was not found.');
    }

    const db = await this.mongo.getDb();
    const now = new Date();
    const nowIso = now.toISOString();
    const nextUnlockAt =
      state.nextDay < 10 ? new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString() : null;

    const existingWallet = await this.getOrRefreshEconomyWallet(safeUserId);
    const incPatch: Record<string, number> = {};
    if (dayCfg.rewardType === 'GEMS' && dayCfg.amount > 0) incPatch.gems = dayCfg.amount;
    if (dayCfg.rewardType === 'DIAMONDS' && dayCfg.amount > 0) incPatch.diamonds = dayCfg.amount;
    if (dayCfg.rewardType === 'XP' && dayCfg.amount > 0) incPatch.totalXp = dayCfg.amount;

    const setPatch: Record<string, unknown> = {
      updatedAt: now,
    };
    if (dayCfg.rewardType === 'HEARTS' && dayCfg.amount > 0) {
      setPatch.hearts = Math.min(existingWallet.maxHearts, existingWallet.hearts + dayCfg.amount);
    }

    const newClaim = {
      day: state.nextDay,
      monthKey: state.monthKey,
      rewardType: dayCfg.rewardType,
      amount: dayCfg.amount,
      claimedAt: nowIso,
      subCategoryId: courseId,
    };

    const existingClaimed = state.days
      .filter((d) => d.status === 'CLAIMED')
      .map((d) => ({
        day: d.day,
        rewardType: d.rewardType,
        amount: d.amount,
        claimedAt: d.claimedAt ?? nowIso,
        subCategoryId: courseId,
      }));

    setPatch.dailyPracticeRewardState = {
      monthKey: state.monthKey,
      claimedDays: [...existingClaimed, newClaim],
      nextUnlockAt,
      lastActionAt: nowIso,
    };

    await db.collection('user_economy_wallets').updateOne(
      { userId: safeUserId },
      {
        ...(Object.keys(incPatch).length > 0 ? { $inc: incPatch } : {}),
        $set: setPatch,
        $push: {
          dailyPracticeRewardHistory: {
            $each: [newClaim],
            $position: 0,
            $slice: 50,
          },
        } as never,
      },
    );

    return {
      claimed: newClaim,
      rewardState: await this.getDailyPracticeRewards(safeUserId),
      wallet: await this.getOrRefreshEconomyWallet(safeUserId),
    };
  }

  async dismissDailyPracticeReward(userId: string, subCategoryId: string) {
    const safeUserId = (userId || '').trim();
    if (!safeUserId) {
      return { ok: false };
    }
    const state = await this.getDailyPracticeRewards(safeUserId);
    if (!state.enabled || state.nextDay === null || state.cooldownRemainingSeconds > 0) {
      return { rewardState: state };
    }
    const db = await this.mongo.getDb();
    const now = new Date();
    const nextUnlockAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
    const existingClaimed = state.days
      .filter((d) => d.status === 'CLAIMED')
      .map((d) => ({
        day: d.day,
        rewardType: d.rewardType,
        amount: d.amount,
        claimedAt: d.claimedAt ?? now.toISOString(),
        subCategoryId: subCategoryId || '',
      }));

    await db.collection('user_economy_wallets').updateOne(
      { userId: safeUserId },
      {
        $set: {
          dailyPracticeRewardState: {
            monthKey: state.monthKey,
            claimedDays: existingClaimed,
            nextUnlockAt,
            lastActionAt: now.toISOString(),
          },
          updatedAt: now,
        },
      },
    );
    return {
      rewardState: await this.getDailyPracticeRewards(safeUserId),
    };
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
    };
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
    levelProgress?: Array<{
      levelNumber: number;
      questionCount: number;
      questionsDone: number;
      repracticeCount: number;
    }>;
  }) {
    const access = await this.getFreeCourseAccess(payload.userId);
    if (!this.courseIsOpen(access, payload.subCategoryId)) {
      throw new BadRequestException(
        `The Free plan includes one course: ${access.freeCourseTitle}. Upgrade your Knowmili plan, or buy this course on its own.`,
      );
    }
    const db = await this.mongo.getDb();
    const now = new Date();
    const existing = await db.collection('user_started_courses').findOne({
      userId: payload.userId,
      subCategoryId: payload.subCategoryId,
    });
    const existingCompleted = Array.isArray(existing?.completedLevelNumbers)
      ? existing.completedLevelNumbers.map((item) => Number(item)).filter((item) => item > 0)
      : [];
    const incomingCompleted = (payload.completedLevelNumbers ?? [])
      .map((item) => Number(item))
      .filter((item) => item > 0);
    const mergedProgress = this.mergeLevelProgress(
      existing?.levelProgress,
      payload.levelProgress,
    );
    const doc = {
      userId: payload.userId,
      subCategoryId: payload.subCategoryId,
      subCategoryTitle: payload.subCategoryTitle ?? String(existing?.subCategoryTitle ?? ''),
      categoryPageRoute: payload.categoryPageRoute ?? String(existing?.categoryPageRoute ?? '/courses'),
      examPath: payload.examPath ?? String(existing?.examPath ?? `/exam/${payload.subCategoryId}`),
      totalLevels: payload.totalLevels ?? Number(existing?.totalLevels ?? 1),
      completedLevelNumbers: Array.from(new Set([...existingCompleted, ...incomingCompleted])).sort(
        (a, b) => a - b,
      ),
      lastLevelNumber: payload.lastLevelNumber ?? Number(existing?.lastLevelNumber ?? 1),
      xpEarned: Math.max(Number(existing?.xpEarned ?? 0), payload.xpEarned ?? 0),
      updatedAt: now,
      levelProgress: mergedProgress,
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

  async listCourseTime(userId: string, dayKey = '') {
    const safeUserId = (userId || '').trim();
    const db = await this.mongo.getDb();
    const [rows, started] = await Promise.all([
      db.collection('user_course_time').find({ userId: safeUserId }).toArray(),
      db.collection('user_started_courses').find({ userId: safeUserId }).toArray(),
    ]);
    const titles = new Map(started.map((row) => [String(row.subCategoryId ?? ''), String(row.subCategoryTitle ?? 'Course')]));
    const now = new Date();
    return {
      courses: rows.map((row) => ({
        ...courseTimeView(row as CourseTimeDoc, now, dayKey),
        title: titles.get(String(row.subCategoryId ?? '')) || 'Course',
      })),
    };
  }

  async recordCourseTime(payload: {
    userId: string;
    subCategoryId: string;
    action: 'enter' | 'leave' | 'heartbeat';
    dayKey?: string;
    finished?: boolean;
  }) {
    const userId = payload.userId.trim();
    const subCategoryId = payload.subCategoryId.trim();
    if (!userId || !subCategoryId) {
      throw new BadRequestException('Choose a course before timing it.');
    }
    const dayKey = /^\d{4}-\d{2}-\d{2}$/.test(payload.dayKey ?? '')
      ? String(payload.dayKey)
      : new Date().toISOString().slice(0, 10);
    const db = await this.mongo.getDb();
    const col = db.collection('user_course_time');
    const now = new Date();
    const [existing, startedCourse] = await Promise.all([
      col.findOne({ userId, subCategoryId }),
      db.collection('user_started_courses').findOne({ userId, subCategoryId }),
    ]);
    const originalStart = startedCourse?.createdAt ? new Date(startedCourse.createdAt as string | Date) : null;
    const savedStart = existing?.courseStartedAt ? new Date(existing.courseStartedAt as string | Date) : null;
    const courseStartedAt =
      savedStart && originalStart
        ? new Date(Math.min(savedStart.getTime(), originalStart.getTime()))
        : (savedStart ?? originalStart ?? now);
    const doc: CourseTimeDoc & { days: CourseTimeDay[] } = {
      userId,
      subCategoryId,
      courseStartedAt,
      courseFinishedAt: existing?.courseFinishedAt
        ? new Date(existing.courseFinishedAt as string | Date)
        : null,
      openSince: existing?.openSince ? new Date(existing.openSince as string | Date) : null,
      lastBeatAt: existing?.lastBeatAt ? new Date(existing.lastBeatAt as string | Date) : null,
      openDay: existing?.openDay ? String(existing.openDay) : null,
      closedActiveMs: Math.max(0, Number(existing?.closedActiveMs ?? 0)),
      days: Array.isArray(existing?.days) ? (existing.days as CourseTimeDay[]) : [],
    };

    const addActive = (ms: number, day: string) => {
      if (!doc.courseFinishedAt) doc.closedActiveMs = Number(doc.closedActiveMs ?? 0) + ms;
      const row = doc.days.find((item) => item.day === day);
      if (row) row.activeMs = Number(row.activeMs ?? 0) + ms;
      else doc.days.push({ day, activeMs: ms, visits: 0 });
    };

    const closeOpen = (endAt: number) => {
      if (!doc.openSince) return;
      const opened = new Date(doc.openSince).getTime();
      const add = Math.max(0, endAt - opened);
      addActive(add, doc.openDay || dayKey);
      doc.openSince = null;
      doc.lastBeatAt = null;
      doc.openDay = null;
    };

    if (payload.action === 'enter') {
      if (doc.openSince) {
        const beat = doc.lastBeatAt ? new Date(doc.lastBeatAt).getTime() : new Date(doc.openSince).getTime();
        closeOpen(Math.min(now.getTime(), beat + 20_000));
      }
      doc.openSince = now;
      doc.lastBeatAt = now;
      doc.openDay = dayKey;
      const today = doc.days.find((item) => item.day === dayKey);
      if (today) today.visits = Number(today.visits ?? 0) + 1;
      else doc.days.push({ day: dayKey, activeMs: 0, visits: 1 });
    } else if (payload.action === 'heartbeat') {
      if (!doc.openSince) {
        doc.openSince = now;
        doc.openDay = dayKey;
        const today = doc.days.find((item) => item.day === dayKey);
        if (today) today.visits = Number(today.visits ?? 0) + 1;
        else doc.days.push({ day: dayKey, activeMs: 0, visits: 1 });
      }
      doc.lastBeatAt = now;
    } else {
      closeOpen(now.getTime());
    }

    if (payload.finished && !doc.courseFinishedAt) {
      if (doc.openSince) closeOpen(now.getTime());
      doc.courseFinishedAt = now;
    }

    await col.updateOne(
      { userId, subCategoryId },
      {
        $set: {
          userId,
          subCategoryId,
          courseStartedAt: doc.courseStartedAt,
          courseFinishedAt: doc.courseFinishedAt,
          openSince: doc.openSince,
          lastBeatAt: doc.lastBeatAt,
          openDay: doc.openDay,
          closedActiveMs: doc.closedActiveMs,
          days: doc.days,
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true },
    );
    const started = await db.collection('user_started_courses').findOne({ userId, subCategoryId });
    return {
      ...courseTimeView(doc, now, dayKey),
      title: String(started?.subCategoryTitle ?? 'Course'),
    };
  }

  async listSiteActivity(userId: string, dayKey = '') {
    const safeUserId = (userId || '').trim();
    const db = await this.mongo.getDb();
    const row = await db.collection('user_site_activity').findOne({ userId: safeUserId });
    return siteActivityView((row ?? { userId: safeUserId }) as SiteActivityDoc, new Date(), dayKey);
  }

  async recordSiteActivity(payload: {
    userId: string;
    action: 'enter' | 'heartbeat' | 'leave' | 'page' | 'question' | 'login';
    dayKey?: string;
    path?: string;
    title?: string;
    section?: string;
    login?: boolean;
    question?: {
      questionId: string;
      prompt?: string;
      subCategoryId?: string;
      levelNumber?: number;
      timeMs: number;
      correct?: boolean;
      source?: string;
    };
  }) {
    const userId = payload.userId.trim();
    if (!userId) throw new BadRequestException('Sign in before recording site time.');
    const dayKey = /^\d{4}-\d{2}-\d{2}$/.test(payload.dayKey ?? '')
      ? String(payload.dayKey)
      : new Date().toISOString().slice(0, 10);
    const path = String(payload.path ?? '').trim().slice(0, 300) || '/';
    const title = String(payload.title ?? '').trim().slice(0, 160) || path;
    const section = String(payload.section ?? '').trim().slice(0, 80) || 'Website';
    const db = await this.mongo.getDb();
    const col = db.collection('user_site_activity');
    const now = new Date();
    const [existing, user] = await Promise.all([
      col.findOne({ userId }),
      ObjectId.isValid(userId) ? db.collection('users').findOne({ _id: new ObjectId(userId) }) : Promise.resolve(null),
    ]);
    const accountStart = user?.createdAt ? new Date(user.createdAt as string | Date) : null;
    const savedStart = existing?.firstSeenAt ? new Date(existing.firstSeenAt as string | Date) : null;
    const firstSeenAt =
      savedStart && accountStart
        ? new Date(Math.min(savedStart.getTime(), accountStart.getTime()))
        : (savedStart ?? accountStart ?? now);

    const doc: SiteActivityDoc & { days: SiteActivityDay[] } = {
      userId,
      firstSeenAt,
      lastSeenAt: existing?.lastSeenAt ? new Date(existing.lastSeenAt as string | Date) : now,
      openSince: existing?.openSince ? new Date(existing.openSince as string | Date) : null,
      lastBeatAt: existing?.lastBeatAt ? new Date(existing.lastBeatAt as string | Date) : null,
      openDay: existing?.openDay ? String(existing.openDay) : null,
      openPath: existing?.openPath ? String(existing.openPath) : null,
      openTitle: existing?.openTitle ? String(existing.openTitle) : null,
      openSection: existing?.openSection ? String(existing.openSection) : null,
      closedActiveMs: Math.max(0, Number(existing?.closedActiveMs ?? 0)),
      days: Array.isArray(existing?.days) ? (existing.days as SiteActivityDay[]) : [],
    };

    const ensureDay = (day: string) => {
      let row = doc.days.find((item) => item.day === day);
      if (!row) {
        row = {
          day,
          activeMs: 0,
          visits: 0,
          loggedIn: false,
          loginCount: 0,
          pages: [],
          sections: [],
          questions: [],
          pageViews: [],
        };
        doc.days.push(row);
      }
      row.pages = Array.isArray(row.pages) ? row.pages : [];
      row.sections = Array.isArray(row.sections) ? row.sections : [];
      row.questions = Array.isArray(row.questions) ? row.questions : [];
      row.pageViews = Array.isArray(row.pageViews) ? row.pageViews : [];
      return row;
    };

    const addPageTime = (day: string, pagePath: string, pageTitle: string, pageSection: string, ms: number) => {
      const row = ensureDay(day);
      row.activeMs = Number(row.activeMs ?? 0) + ms;
      const page = row.pages.find((item) => item.path === pagePath);
      if (page) page.activeMs = Number(page.activeMs ?? 0) + ms;
      else {
        row.pages.push({
          path: pagePath,
          title: pageTitle,
          section: pageSection,
          activeMs: ms,
          visits: 0,
        });
      }
      const sectionRow = row.sections.find((item) => item.section === pageSection);
      if (sectionRow) sectionRow.activeMs = Number(sectionRow.activeMs ?? 0) + ms;
      else row.sections.push({ section: pageSection, activeMs: ms, visits: 0 });
    };

    const closeOpen = (endAt: number) => {
      if (!doc.openSince) return;
      const opened = new Date(doc.openSince).getTime();
      const add = Math.max(0, endAt - opened);
      doc.closedActiveMs = Number(doc.closedActiveMs ?? 0) + add;
      addPageTime(
        doc.openDay || dayKey,
        String(doc.openPath || path),
        String(doc.openTitle || title),
        String(doc.openSection || section),
        add,
      );
      doc.openSince = null;
      doc.lastBeatAt = null;
      doc.openDay = null;
    };

    const markLogin = (day: string) => {
      const row = ensureDay(day);
      row.loggedIn = true;
      row.loginCount = Number(row.loginCount ?? 0) + 1;
      if (!row.firstLoginAt) row.firstLoginAt = now.toISOString();
    };

    const notePage = (day: string, nextPath: string, nextTitle: string, nextSection: string) => {
      const row = ensureDay(day);
      row.loggedIn = true;
      const page = row.pages.find((item) => item.path === nextPath);
      if (page) {
        page.visits = Number(page.visits ?? 0) + 1;
        page.title = nextTitle;
        page.section = nextSection;
        page.lastSeenAt = now.toISOString();
      } else {
        const created: SiteActivityPage = {
          path: nextPath,
          title: nextTitle,
          section: nextSection,
          activeMs: 0,
          visits: 1,
          lastSeenAt: now.toISOString(),
        };
        row.pages.push(created);
      }
      const sectionRow = row.sections.find((item) => item.section === nextSection);
      if (sectionRow) sectionRow.visits = Number(sectionRow.visits ?? 0) + 1;
      else {
        const created: SiteActivitySection = { section: nextSection, activeMs: 0, visits: 1 };
        row.sections.push(created);
      }
      row.pageViews.push({
        path: nextPath,
        title: nextTitle,
        section: nextSection,
        at: now.toISOString(),
      });
      if (row.pageViews.length > 120) row.pageViews = row.pageViews.slice(-120);
      if (row.pages.length > 80) {
        row.pages.sort((a, b) => Number(b.activeMs ?? 0) - Number(a.activeMs ?? 0));
        row.pages = row.pages.slice(0, 80);
      }
    };

    if (payload.action === 'enter' || payload.action === 'login') {
      if (doc.openSince) {
        const beat = doc.lastBeatAt ? new Date(doc.lastBeatAt).getTime() : new Date(doc.openSince).getTime();
        closeOpen(Math.min(now.getTime(), beat + 20_000));
      }
      doc.openSince = now;
      doc.lastBeatAt = now;
      doc.openDay = dayKey;
      doc.openPath = path;
      doc.openTitle = title;
      doc.openSection = section;
      const today = ensureDay(dayKey);
      today.visits = Number(today.visits ?? 0) + 1;
      today.loggedIn = true;
      notePage(dayKey, path, title, section);
      if (payload.action === 'login' || payload.login) markLogin(dayKey);
    } else if (payload.action === 'page') {
      if (doc.openSince) {
        const beat = doc.lastBeatAt ? new Date(doc.lastBeatAt).getTime() : new Date(doc.openSince).getTime();
        closeOpen(Math.min(now.getTime(), beat + 20_000));
      }
      doc.openSince = now;
      doc.lastBeatAt = now;
      doc.openDay = dayKey;
      doc.openPath = path;
      doc.openTitle = title;
      doc.openSection = section;
      ensureDay(dayKey).loggedIn = true;
      notePage(dayKey, path, title, section);
    } else if (payload.action === 'heartbeat') {
      if (!doc.openSince) {
        doc.openSince = now;
        doc.openDay = dayKey;
        doc.openPath = path;
        doc.openTitle = title;
        doc.openSection = section;
        const today = ensureDay(dayKey);
        today.visits = Number(today.visits ?? 0) + 1;
        today.loggedIn = true;
        notePage(dayKey, path, title, section);
      } else if (doc.openPath && doc.openPath !== path) {
        const beat = doc.lastBeatAt ? new Date(doc.lastBeatAt).getTime() : new Date(doc.openSince).getTime();
        closeOpen(Math.min(now.getTime(), beat + 20_000));
        doc.openSince = now;
        doc.openDay = dayKey;
        doc.openPath = path;
        doc.openTitle = title;
        doc.openSection = section;
        notePage(dayKey, path, title, section);
      }
      doc.lastBeatAt = now;
      doc.openPath = path;
      doc.openTitle = title;
      doc.openSection = section;
      ensureDay(dayKey).loggedIn = true;
    } else if (payload.action === 'question') {
      const question = payload.question;
      if (question?.questionId) {
        const row = ensureDay(dayKey);
        row.questions.push({
          questionId: String(question.questionId).slice(0, 80),
          prompt: String(question.prompt ?? 'Question').slice(0, 400),
          subCategoryId: question.subCategoryId ? String(question.subCategoryId).slice(0, 80) : undefined,
          levelNumber: Number.isFinite(Number(question.levelNumber)) ? Number(question.levelNumber) : undefined,
          timeMs: Math.max(0, Number(question.timeMs ?? 0)),
          answeredAt: now.toISOString(),
          correct: typeof question.correct === 'boolean' ? question.correct : undefined,
          source: question.source ? String(question.source).slice(0, 40) : 'course-exam',
        });
        if (row.questions.length > 250) row.questions = row.questions.slice(-250);
      }
    } else {
      closeOpen(now.getTime());
    }

    doc.lastSeenAt = now;
    if (doc.days.length > 400) {
      doc.days.sort((a, b) => a.day.localeCompare(b.day));
      doc.days = doc.days.slice(-400);
    }

    await col.updateOne(
      { userId },
      {
        $set: {
          userId,
          firstSeenAt: doc.firstSeenAt,
          lastSeenAt: doc.lastSeenAt,
          openSince: doc.openSince,
          lastBeatAt: doc.lastBeatAt,
          openDay: doc.openDay,
          openPath: doc.openPath,
          openTitle: doc.openTitle,
          openSection: doc.openSection,
          closedActiveMs: doc.closedActiveMs,
          days: doc.days,
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true },
    );
    return siteActivityView(doc, now, dayKey);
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
    reset?: boolean;
  }) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const existing = await db.collection('user_alphabet_progress').findOne({
      userId: payload.userId,
      practiceId: payload.practiceId,
    });
    const incomingIds = Array.from(
      new Set((payload.completedCharacterIds ?? []).map((s) => String(s)).filter(Boolean)),
    );
    const existingIds = Array.isArray(existing?.completedCharacterIds)
      ? existing.completedCharacterIds.map((x) => String(x)).filter(Boolean)
      : [];
    const uniqueIds = payload.reset
      ? incomingIds
      : Array.from(new Set([...existingIds, ...incomingIds]));
    const existingXp = Math.max(0, Number(existing?.xpEarned ?? 0));
    const incomingXp = Math.max(0, Number(payload.xpEarned) || 0);
    const doc = {
      userId: payload.userId,
      practiceId: payload.practiceId,
      completedCharacterIds: uniqueIds,
      xpEarned: payload.reset ? incomingXp : Math.max(existingXp, incomingXp),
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

  async findAllTheoryLessons(userId = '') {
    const db = await this.mongo.getDb();
    const safeUserId = userId.trim();
    const [theoryDocs, examDocs, startedCourses, alphabetDocs, categoryPages, alphabetProgress] =
      await Promise.all([
        db
          .collection('admin_theory')
          .find(safeUserId ? {} : { status: { $ne: 'DRAFT' } })
          .sort({ displayOrder: 1, createdAt: 1 })
          .toArray(),
        safeUserId
          ? Promise.resolve([])
          : db.collection('admin_exam_levels').find({}).sort({ levelNumber: 1 }).toArray(),
        safeUserId
          ? db.collection('user_started_courses').find({ userId: safeUserId }).toArray()
          : Promise.resolve([]),
        safeUserId
          ? db.collection('admin_foundation_alphabet').find({}).toArray()
          : Promise.resolve([]),
        safeUserId
          ? db.collection('admin_category_pages').find({}).toArray()
          : Promise.resolve([]),
        safeUserId
          ? db.collection('user_alphabet_progress').find({ userId: safeUserId }).toArray()
          : Promise.resolve([]),
      ]);
    const maxReachedLevelByCourse = new Map<string, number>();
    const rememberReachedLevel = (courseId: string, levelNumber: number) => {
      if (!courseId || levelNumber <= 0) return;
      const current = maxReachedLevelByCourse.get(courseId) ?? 0;
      if (levelNumber > current) maxReachedLevelByCourse.set(courseId, levelNumber);
    };
    for (const course of startedCourses) {
      const subCategoryId = String(course.subCategoryId ?? '').trim();
      if (!subCategoryId) continue;
      rememberReachedLevel(subCategoryId, Math.max(1, Math.round(Number(course.lastLevelNumber) || 1)));
      if (Array.isArray(course.completedLevelNumbers)) {
        for (const value of course.completedLevelNumbers) {
          rememberReachedLevel(subCategoryId, Math.round(Number(value) || 0));
        }
      }
      if (Array.isArray(course.levelProgress)) {
        for (const row of course.levelProgress as Array<{ levelNumber?: number }>) {
          rememberReachedLevel(subCategoryId, Math.round(Number(row?.levelNumber) || 0));
        }
      }
    }
    for (const progress of alphabetProgress) {
      const practiceId = String(progress.practiceId ?? '').trim();
      if (practiceId) rememberReachedLevel(practiceId, 1);
    }

    const categoryIdBySubCategory = new Map<string, string>();
    const categoryIdByRoute = new Map<string, string>();
    for (const page of categoryPages) {
      const categoryId = String(page.categoryId ?? '').trim();
      const route = String(page.targetRoute ?? '')
        .trim()
        .toLowerCase();
      if (categoryId && route) categoryIdByRoute.set(route, categoryId);
      const subs = Array.isArray(page.subCategories)
        ? (page.subCategories as Array<Record<string, unknown>>)
        : [];
      for (const sub of subs) {
        const subId = String(sub.id ?? '').trim();
        if (subId && categoryId) categoryIdBySubCategory.set(subId, categoryId);
      }
    }

    const maxReachedLevelByCategory = new Map<string, number>();
    for (const course of startedCourses) {
      const subCategoryId = String(course.subCategoryId ?? '').trim();
      const reachedLevel = maxReachedLevelByCourse.get(subCategoryId) ?? 0;
      if (!reachedLevel) continue;
      const route = String(course.categoryPageRoute ?? '')
        .trim()
        .toLowerCase();
      const categoryId =
        categoryIdBySubCategory.get(subCategoryId) || categoryIdByRoute.get(route) || '';
      if (!categoryId) continue;
      const current = maxReachedLevelByCategory.get(categoryId) ?? 0;
      if (reachedLevel > current) maxReachedLevelByCategory.set(categoryId, reachedLevel);
    }

    const alphabetCategoryById = new Map<string, string>();
    for (const alphabet of alphabetDocs) {
      const alphabetId = alphabet._id.toHexString();
      const categoryId = String(alphabet.categoryId ?? '').trim();
      const courseId = String(alphabet.courseId ?? '').trim();
      const route = String(alphabet.categoryRoute ?? '')
        .trim()
        .toLowerCase();
      const resolvedCategoryId =
        categoryId || categoryIdBySubCategory.get(courseId) || categoryIdByRoute.get(route) || '';
      alphabetCategoryById.set(alphabetId, resolvedCategoryId);
      const courseReached = courseId ? maxReachedLevelByCourse.get(courseId) ?? 0 : 0;
      const categoryReached = resolvedCategoryId
        ? maxReachedLevelByCategory.get(resolvedCategoryId) ?? 0
        : 0;
      const alphabetReached = Math.max(
        maxReachedLevelByCourse.get(alphabetId) ?? 0,
        courseReached,
        categoryReached,
      );
      if (alphabetReached > 0) rememberReachedLevel(alphabetId, alphabetReached);
    }

    const items: Array<{
      id: string;
      code: string;
      title: string;
      category: string;
      countryCode?: string;
      categoryId: string;
      categoryTitle: string;
      subCategoryId: string;
      subCategoryTitle: string;
      levelNumber: number;
      levelTitle: string;
      summary: string;
      documentHtml: string;
      blocks: Array<Record<string, unknown>>;
      displayOrder: number;
      source: 'theory_doc' | 'exam_question';
      updatedAt: string;
    }> = [];

    theoryDocs.forEach((d, idx) => {
      const subCategoryId = String(d.subCategoryId ?? '');
      const levelNumber = Math.max(0, Math.round(Number(d.levelNumber) || 0));
      if (safeUserId) {
        const alphabetCategoryId = alphabetCategoryById.get(subCategoryId) ?? '';
        const reachedLevel = Math.max(
          maxReachedLevelByCourse.get(subCategoryId) ?? 0,
          alphabetCategoryId ? maxReachedLevelByCategory.get(alphabetCategoryId) ?? 0 : 0,
        );
        if (!reachedLevel) return;
        const theoryLevel = levelNumber > 0 ? levelNumber : 1;
        if (theoryLevel > reachedLevel) return;
      }
      items.push({
        id: d._id.toHexString(),
        code: String(d.code ?? `TH-${idx + 1}`),
        title: String(d.title ?? 'Theory Lesson'),
        category: String(d.category ?? d.subCategoryTitle ?? d.categoryTitle ?? 'THEORY'),
        countryCode: String(d.countryCode ?? '').toUpperCase(),
        categoryId: String(d.categoryId ?? ''),
        categoryTitle: String(d.categoryTitle ?? ''),
        subCategoryId,
        subCategoryTitle: String(d.subCategoryTitle ?? ''),
        levelNumber,
        levelTitle: String(d.levelTitle ?? ''),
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
            levelNumber: levelNum,
            levelTitle: String(lvl.levelTitle ?? `Level ${levelNum}`),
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
      dailyGemGiftEnabled: doc?.dailyGemGiftEnabled !== false,
      dailyGemGiftAmount: Math.max(0, Number(doc?.dailyGemGiftAmount ?? 20)),
      heartsOnLevelComplete: Math.max(0, Number(doc?.heartsOnLevelComplete ?? 4)),
      dailyPracticeRewards: this.normalizeDailyPracticeRewards(doc?.dailyPracticeRewards),
    };
  }

  private normalizeDailyPracticeRewards(raw: unknown): Array<{
    day: number;
    rewardType: 'GEMS' | 'DIAMONDS' | 'XP' | 'HEARTS';
    amount: number;
  }> {
    const defaults: Array<{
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
    return defaults.map((def) => byDay.get(def.day) ?? def);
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

  private static readonly FREE_HEART_INTERVAL_MS = 3 * 60 * 60 * 1000;
  private static readonly FREE_HEART_HOLD_MS = 24 * 60 * 60 * 1000;

  private settleFreeHearts(input: {
    hearts: number;
    maxHearts: number;
    active: boolean;
    hold: Date | null;
    anchor: Date | null;
    emptyCount: number;
    emptyDate: string;
    todayKey: string;
    now: Date;
  }) {
    const interval = CatalogRepository.FREE_HEART_INTERVAL_MS;
    let hearts = input.hearts;
    let active = input.active;
    let hold = input.hold;
    let anchor = input.anchor;
    let emptyCount = input.emptyCount;
    let emptyDate = input.emptyDate;
    const max = input.maxHearts;
    const nowMs = input.now.getTime();
    let dirty = false;

    if (hearts >= max) {
      if (anchor || active || hold) dirty = true;
      return {
        hearts,
        active: false,
        hold: null as Date | null,
        anchor: null as Date | null,
        emptyCount,
        emptyDate,
        dirty,
        nextHeartInSeconds: 0,
        heartRegen: 'idle' as const,
      };
    }

    if (hold && hold.getTime() > nowMs) {
      if (anchor || active) dirty = true;
      return {
        hearts,
        active: false,
        hold,
        anchor: null as Date | null,
        emptyCount,
        emptyDate,
        dirty,
        nextHeartInSeconds: Math.max(1, Math.ceil((hold.getTime() - nowMs) / 1000)),
        heartRegen: 'wait_1_day' as const,
      };
    }

    if (hold && hold.getTime() <= nowMs) {
      const holdEnded = hold.getTime();
      const elapsed = nowMs - holdEnded;
      const steps = 1 + Math.floor(elapsed / interval);
      hearts = Math.min(max, hearts + steps);
      hold = null;
      active = hearts < max;
      anchor = hearts >= max ? null : new Date(holdEnded + (steps - 1) * interval);
      dirty = true;
    } else if (active) {
      if (!anchor) {
        anchor = input.now;
        dirty = true;
      } else {
        const elapsed = nowMs - anchor.getTime();
        if (elapsed >= interval) {
          const gained = Math.floor(elapsed / interval);
          hearts = Math.min(max, hearts + gained);
          anchor = hearts >= max ? null : new Date(anchor.getTime() + gained * interval);
          active = hearts < max;
          dirty = true;
        }
      }
    } else if (hearts === 0) {
      active = true;
      anchor = input.now;
      if (emptyDate !== input.todayKey) {
        emptyCount = 1;
        emptyDate = input.todayKey;
      }
      dirty = true;
    } else if (anchor) {
      anchor = null;
      dirty = true;
    }

    if (hearts >= max) {
      active = false;
      anchor = null;
      hold = null;
    }

    const nextHeartInSeconds =
      hearts >= max || !active || !anchor
        ? 0
        : Math.max(1, Math.ceil((interval - (nowMs - anchor.getTime())) / 1000));

    return {
      hearts,
      active,
      hold,
      anchor,
      emptyCount,
      emptyDate,
      dirty,
      nextHeartInSeconds,
      heartRegen: active ? ('every_3h' as const) : ('idle' as const),
    };
  }

  private freeHeartLossFields(
    doc: Record<string, unknown> | null | undefined,
    currentHearts: number,
    nextHearts: number,
    now: Date,
  ) {
    if (currentHearts <= 0 || nextHearts > 0) {
      return {
        hearts: nextHearts,
        lastRefillAnchorAt: doc?.heartRegenActive ? (doc.lastRefillAnchorAt ?? null) : null,
      };
    }
    const today = this.formatLocalDateKey(now);
    const prevDate = String(doc?.heartEmptyCountDate ?? '');
    const prevCount = prevDate === today ? Math.max(0, Number(doc?.heartEmptyCount ?? 0)) : 0;
    const count = prevCount + 1;
    const existingHold = doc?.heartRegenHoldUntil
      ? new Date(doc.heartRegenHoldUntil as string | Date)
      : null;
    const holdStillRunning = Boolean(existingHold && existingHold.getTime() > now.getTime());
    if (count >= 2 || holdStillRunning) {
      return {
        hearts: 0,
        heartEmptyCount: count,
        heartEmptyCountDate: today,
        heartRegenActive: false,
        heartRegenHoldUntil: holdStillRunning
          ? existingHold
          : new Date(now.getTime() + CatalogRepository.FREE_HEART_HOLD_MS),
        lastRefillAnchorAt: null,
      };
    }
    return {
      hearts: 0,
      heartEmptyCount: count,
      heartEmptyCountDate: today,
      heartRegenActive: true,
      heartRegenHoldUntil: null,
      lastRefillAnchorAt: now,
    };
  }

  private freeHeartGrantFields(
    nextHearts: number,
    maxHearts: number,
    doc: Record<string, unknown> | null | undefined,
  ) {
    if (nextHearts >= maxHearts) {
      return {
        hearts: nextHearts,
        lastRefillAnchorAt: null,
        heartRegenActive: false,
        heartRegenHoldUntil: null,
      };
    }
    return {
      hearts: nextHearts,
      lastRefillAnchorAt: doc?.heartRegenActive ? (doc.lastRefillAnchorAt ?? null) : null,
    };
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
        dailyCompletionsByDate: {} as Record<string, number>,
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
    const rawDailyCompletions =
      doc?.dailyCompletionsByDate && typeof doc.dailyCompletionsByDate === 'object'
        ? (doc.dailyCompletionsByDate as Record<string, unknown>)
        : {};
    const dailyCompletionsByDate: Record<string, number> = {};
    for (const [k, v] of Object.entries(rawDailyCompletions)) {
      dailyCompletionsByDate[k] = Math.max(0, Number(v ?? 0));
    }
    const rawTier = String(doc?.dailyGoalTier ?? 'REGULAR').toUpperCase();
    const dailyGoalTier: 'CASUAL' | 'REGULAR' | 'SERIOUS' | 'INTENSE' =
      rawTier === 'CASUAL' || rawTier === 'SERIOUS' || rawTier === 'INTENSE'
        ? rawTier
        : 'REGULAR';
    const dailyGoalXp = Math.max(5, Number(doc?.dailyGoalXp ?? 20));

    const intervalMs = config.refillMinutesPerHeart * 60 * 1000;
    let dirty = false;
    const subscription = await this.ensureSubscriptionWallet(
      userId,
      doc as Record<string, unknown> | null,
      todayKey,
      now,
    );
    const unlimitedByPlan = Boolean(subscription.unlimitedHearts);
    const freeLimited = subscription.planId === 'FREE' && !unlimitedByPlan && !hasUnlimitedHearts;
    let heartRegenActive = Boolean(doc?.heartRegenActive);
    let heartRegenHoldUntil: Date | null = doc?.heartRegenHoldUntil
      ? new Date(doc.heartRegenHoldUntil as string | Date)
      : null;
    let heartEmptyCount = Math.max(0, Number(doc?.heartEmptyCount ?? 0));
    let heartEmptyCountDate = String(doc?.heartEmptyCountDate ?? '');
    let nextHeartInSeconds = 0;
    let heartRegen: 'every_3h' | 'wait_1_day' | 'idle' = 'idle';

    if (freeLimited) {
      const settled = this.settleFreeHearts({
        hearts,
        maxHearts: Math.min(5, config.maxHearts),
        active: heartRegenActive,
        hold: heartRegenHoldUntil,
        anchor,
        emptyCount: heartEmptyCount,
        emptyDate: heartEmptyCountDate,
        todayKey,
        now,
      });
      hearts = settled.hearts;
      anchor = settled.anchor;
      heartRegenActive = settled.active;
      heartRegenHoldUntil = settled.hold;
      heartEmptyCount = settled.emptyCount;
      heartEmptyCountDate = settled.emptyDate;
      nextHeartInSeconds = settled.nextHeartInSeconds;
      heartRegen = settled.heartRegen;
      if (settled.dirty) dirty = true;
    } else if (hearts >= config.maxHearts) {
      if (anchor !== null) {
        anchor = null;
        dirty = true;
      }
    } else if (!anchor) {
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
            ...(freeLimited
              ? {
                  heartRegenActive,
                  heartRegenHoldUntil,
                  heartEmptyCount,
                  heartEmptyCountDate,
                }
              : {}),
            currentStreak,
            longestStreak,
            streakFreezes,
            frozenDates,
            updatedAt: now,
          },
        },
      );
    }

    if (!freeLimited) {
      nextHeartInSeconds =
        hearts >= config.maxHearts || !anchor
          ? 0
          : Math.max(1, Math.ceil((intervalMs - (now.getTime() - anchor.getTime())) / 1000));
    }

    const mistakesCount = await mistakesCol.countDocuments({
      userId,
      status: { $ne: 'MASTERED' },
    });

    const todayXp = dailyXpByDate[todayKey] ?? 0;
    const todayCompletions = dailyCompletionsByDate[todayKey] ?? 0;
    const completedToday = activeDates.includes(todayKey);
    const frozenYesterday = frozenDates.includes(yesterdayKey);
    const dailyGoalMetToday = todayXp >= dailyGoalXp;
    const effectiveUnlimitedHearts = hasUnlimitedHearts || unlimitedByPlan;

    return {
      userId,
      hearts: effectiveUnlimitedHearts ? config.maxHearts : hearts,
      rawHearts: hearts,
      maxHearts: config.maxHearts,
      gems,
      hasUnlimitedHearts: effectiveUnlimitedHearts,
      unlimitedHeartsUntil:
        hasUnlimitedHearts && unlimitedUntil ? unlimitedUntil.toISOString() : null,
      nextHeartInSeconds,
      heartRegen,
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
        todayCompletions,
        dailyCompletionsByDate,
        dailyGoalTier,
        dailyGoalXp,
        dailyGoalMetToday,
        activeDates,
        frozenDates,
        dailyXpByDate,
      },
      config,
      subscription,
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

    const coveredByCourse = await this.coursePassIsActive(
      userId,
      String(payload.mistake?.subCategoryId ?? ''),
    );
    const finishedLevel = await this.levelAlreadyFinished(
      userId,
      String(payload.mistake?.subCategoryId ?? ''),
      Number(payload.mistake?.levelNumber ?? 0),
    );
    const shouldDeductHeart =
      !finishedLevel &&
      !coveredByCourse &&
      !wallet.hasUnlimitedHearts &&
      (!isReplayPhase || wrongCfg.deductHeartDuringReplay);

    if (shouldDeductHeart) {
      const walletsCol = db.collection('user_economy_wallets');
      const currentDoc = await walletsCol.findOne({ userId });
      const currentHearts = Math.max(0, Number(currentDoc?.hearts ?? wallet.rawHearts));
      const nextHearts = Math.max(0, currentHearts - 1);
      const freeLimited =
        wallet.subscription?.planId === 'FREE' && !wallet.hasUnlimitedHearts;
      const heartFields = freeLimited
        ? this.freeHeartLossFields(
            currentDoc as Record<string, unknown> | null,
            currentHearts,
            nextHearts,
            now,
          )
        : {
            hearts: nextHearts,
            lastRefillAnchorAt:
              nextHearts < wallet.maxHearts
                ? currentDoc?.lastRefillAnchorAt
                  ? new Date(currentDoc.lastRefillAnchorAt as string | Date)
                  : now
                : null,
          };

      await walletsCol.updateOne(
        { userId },
        {
          $set: {
            ...heartFields,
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

    const freeLimited = wallet.subscription?.planId === 'FREE' && !wallet.hasUnlimitedHearts;
    const heartDoc = freeLimited
      ? await db.collection('user_economy_wallets').findOne({ userId })
      : null;
    await db.collection('user_economy_wallets').updateOne(
      { userId },
      {
        $set: {
          gems: Math.max(0, wallet.gems - cost),
          unlimitedHeartsUntil: nextUnlimitedUntil,
          updatedAt: now,
          ...(freeLimited
            ? this.freeHeartGrantFields(
                nextHearts,
                config.maxHearts,
                heartDoc as Record<string, unknown> | null,
              )
            : { hearts: nextHearts, lastRefillAnchorAt: nextAnchor }),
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
    const dailyCompletionsByDate = { ...(wallet.streak.dailyCompletionsByDate ?? {}) };
    dailyCompletionsByDate[todayKey] = (dailyCompletionsByDate[todayKey] ?? 0) + 1;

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
          dailyCompletionsByDate,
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
        heartsAdded: 0,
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

    const grantLevelHearts =
      payload.reason === 'LESSON_COMPLETE' || payload.reason === 'PERFECT_LESSON';
    const heartsReward = grantLevelHearts ? Math.max(0, Number(config.heartsOnLevelComplete ?? 4)) : 0;
    const currentHearts = Math.max(0, Number(doc?.hearts ?? wallet.rawHearts));
    const nextHearts = Math.min(config.maxHearts, currentHearts + heartsReward);
    const heartsAdded = nextHearts - currentHearts;

    const freeLimited = wallet.subscription?.planId === 'FREE' && !wallet.hasUnlimitedHearts;
    const updateDoc: Record<string, unknown> = {
      $inc: { gems: gemsToAdd },
      $set: {
        updatedAt: new Date(),
        ...(heartsAdded > 0
          ? freeLimited
            ? this.freeHeartGrantFields(nextHearts, config.maxHearts, doc as Record<string, unknown> | null)
            : {
                hearts: nextHearts,
                lastRefillAnchorAt:
                  nextHearts >= config.maxHearts ? null : (doc?.lastRefillAnchorAt ?? new Date()),
              }
          : {}),
      },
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
      heartsAdded,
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
    const freeLimited = wallet.subscription?.planId === 'FREE' && !wallet.hasUnlimitedHearts;
    const existingAnchor = doc?.lastRefillAnchorAt
      ? new Date(doc.lastRefillAnchorAt as string | Date)
      : now;
    const heartFields = freeLimited
      ? this.freeHeartGrantFields(nextHearts, config.maxHearts, doc as Record<string, unknown> | null)
      : {
          hearts: nextHearts,
          lastRefillAnchorAt: nextHearts >= config.maxHearts ? null : existingAnchor,
        };

    await walletsCol.updateOne(
      { userId },
      {
        $set: {
          ...heartFields,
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

  async getPublicSubscriptionPlans() {
    const config = await this.readSubscriptionConfig();
    const rules = await this.loadPriceRules();
    return {
      ...config,
      plans: config.plans.map((plan) => {
        const month = quotePrice(plan.priceMonthlyUsd, rules.get(`plan:${plan.planId}:month`));
        const year = quotePrice(plan.priceAnnualUsd, rules.get(`plan:${plan.planId}:year`));
        return {
          ...plan,
          listPriceMonthlyUsd: month.listPrice,
          listPriceAnnualUsd: year.listPrice,
          priceMonthlyUsd: month.salePrice,
          priceAnnualUsd: year.salePrice,
          discountLabel: month.label || year.label,
        };
      }),
    };
  }

  private async readSubscriptionConfig() {
    const db = await this.mongo.getDb();
    const doc = await db.collection('admin_subscription_config').findOne({ key: 'GLOBAL' });
    return normalizeGlobalSubscriptionConfig(doc as Record<string, unknown> | null);
  }

  private async loadPriceRules() {
    const db = await this.mongo.getDb();
    const doc = await db.collection('admin_price_discounts').findOne({ key: 'GLOBAL' });
    return new Map(normalizePriceRules(doc?.rules).map((rule) => [rule.id, rule]));
  }

  private async ensureSubscriptionWallet(
    userId: string,
    doc: Record<string, unknown> | null | undefined,
    todayKey: string,
    now: Date,
  ) {
    const db = await this.mongo.getDb();
    const cfgDoc = await db.collection('admin_subscription_config').findOne({ key: 'GLOBAL' });
    const config = normalizeGlobalSubscriptionConfig(cfgDoc as Record<string, unknown> | null);
    const freePlan = config.plans.find((p) => p.planId === 'FREE') ?? config.plans[0]!;
    const initialized = Boolean(doc?.subscriptionInitialized);
    let planId: SubscriptionPlanId = normalizePlanId(doc?.planId, 'FREE');
    let plan: SubscriptionPlanDefinition =
      config.plans.find((p) => p.planId === planId) ?? freePlan;
    let diamonds = Math.max(0, Math.round(Number(doc?.diamonds ?? 0)));
    let freeQuestionsRemaining = Math.max(
      0,
      Math.round(Number(doc?.freeQuestionsRemaining ?? 0)),
    );
    let lastDaily = doc?.lastDailyDiamondsDate ? String(doc.lastDailyDiamondsDate) : '';
    let dailyDiamondsGranted = 0;
    let dirty = false;

    if (!initialized) {
      planId = 'FREE';
      plan = freePlan;
      diamonds = freePlan.welcomeDiamonds;
      freeQuestionsRemaining = freePlan.welcomeFreeQuestions;
      lastDaily = todayKey;
      dirty = true;
    } else if (lastDaily !== todayKey) {
      diamonds += plan.dailyDiamonds;
      dailyDiamondsGranted = plan.dailyDiamonds;
      lastDaily = todayKey;
      dirty = true;
    }

    if (dirty) {
      await db.collection('user_economy_wallets').updateOne(
        { userId },
        {
          $set: {
            planId,
            diamonds,
            freeQuestionsRemaining,
            lastDailyDiamondsDate: lastDaily,
            subscriptionInitialized: true,
            subscriptionUpdatedAt: now,
            updatedAt: now,
          },
        },
      );
    }

    return {
      planId,
      planName: plan.name,
      priceMonthlyUsd: plan.priceMonthlyUsd,
      diamonds,
      freeQuestionsRemaining,
      diamondCostPerQuestion: plan.diamondCostPerQuestion,
      dailyDiamonds: plan.dailyDiamonds,
      welcomeDiamonds: plan.welcomeDiamonds,
      welcomeFreeQuestions: plan.welcomeFreeQuestions,
      unlimitedQuestions: plan.unlimitedQuestions,
      unlimitedHearts: plan.unlimitedHearts,
      enforceDiamondQuestionCost: config.enforceDiamondQuestionCost,
      chargeDiamondsOnMistakeReplay: config.chargeDiamondsOnMistakeReplay,
      allowInstantStudentPlanSwitch: config.allowInstantStudentPlanSwitch,
      totalQuestionsAnswered: Math.max(0, Math.round(Number(doc?.totalQuestionsAnswered ?? 0))),
      lastDailyDiamondsDate: lastDaily || null,
      dailyDiamondsGranted,
    };
  }

  private normalizeLevelProgress(value: unknown) {
    if (!Array.isArray(value)) return [];
    return value
      .map((item) => {
        const row = item as Record<string, unknown>;
        return {
          levelNumber: Math.max(1, Math.round(Number(row.levelNumber ?? 0))),
          questionCount: Math.max(0, Math.round(Number(row.questionCount ?? 0))),
          questionsDone: Math.max(0, Math.round(Number(row.questionsDone ?? 0))),
          repracticeCount: Math.max(0, Math.round(Number(row.repracticeCount ?? 0))),
        };
      })
      .filter((item) => item.levelNumber > 0);
  }

  private mergeLevelProgress(existingValue: unknown, incomingValue: unknown) {
    const byLevel = new Map<
      number,
      { levelNumber: number; questionCount: number; questionsDone: number; repracticeCount: number }
    >();
    for (const item of this.normalizeLevelProgress(existingValue)) {
      byLevel.set(item.levelNumber, item);
    }
    for (const item of this.normalizeLevelProgress(incomingValue)) {
      const current = byLevel.get(item.levelNumber);
      byLevel.set(item.levelNumber, {
        levelNumber: item.levelNumber,
        questionCount: Math.max(current?.questionCount ?? 0, item.questionCount),
        questionsDone: Math.max(current?.questionsDone ?? 0, item.questionsDone),
        repracticeCount: Math.max(current?.repracticeCount ?? 0, item.repracticeCount),
      });
    }
    return Array.from(byLevel.values()).sort((a, b) => a.levelNumber - b.levelNumber);
  }

  private async levelAlreadyFinished(userId: string, subCategoryId: string, levelNumber: number) {
    const courseId = subCategoryId.trim();
    if (!userId || !courseId || !Number.isFinite(levelNumber) || levelNumber < 1) return false;
    const db = await this.mongo.getDb();
    const row = await db.collection('user_started_courses').findOne({ userId, subCategoryId: courseId });
    const done = Array.isArray(row?.completedLevelNumbers)
      ? row.completedLevelNumbers.map((item) => Number(item))
      : [];
    return done.includes(levelNumber);
  }

  async spendQuestionDiamonds(
    rawUserId: string,
    isReplayPhase = false,
    subCategoryId = '',
    levelNumber = 0,
  ) {
    const userId = (rawUserId || 'guest').trim() || 'guest';
    const wallet = await this.getOrRefreshEconomyWallet(userId);
    const sub = wallet.subscription;
    const db = await this.mongo.getDb();
    const walletsCol = db.collection('user_economy_wallets');
    const now = new Date();
    const lessonFreeTime = await this.lessonFreePassIsActive(userId, subCategoryId, levelNumber);
    const gemCost = lessonFreeTime ? 0 : 5;
    const freshWallet = async () => this.getOrRefreshEconomyWallet(userId);
    const repractice = await this.levelAlreadyFinished(userId, subCategoryId, levelNumber);
    if (repractice) {
      return {
        allowed: true,
        chargedDiamonds: 0,
        chargedGems: 0,
        usedFreeQuestion: false,
        coveredByCourse: false,
        repractice: true,
        wallet: await freshWallet(),
      };
    }

    const coveredByCourse = await this.coursePassIsActive(userId, subCategoryId);
    if (coveredByCourse) {
      await walletsCol.updateOne(
        { userId },
        { $inc: { totalQuestionsAnswered: 1 }, $set: { updatedAt: now } },
      );
      return {
        allowed: true,
        chargedDiamonds: 0,
        chargedGems: 0,
        usedFreeQuestion: false,
        coveredByCourse: true,
        repractice: false,
        wallet: await freshWallet(),
      };
    }

    const takeGems = async (filter: Record<string, unknown>, extraInc: Record<string, number>) =>
      walletsCol.findOneAndUpdate(
        { userId, ...(gemCost > 0 ? { gems: { $gte: gemCost } } : {}), ...filter },
        {
          $inc: {
            ...(gemCost > 0 ? { gems: -gemCost } : {}),
            totalQuestionsAnswered: 1,
            ...extraInc,
          },
          $set: { updatedAt: now },
        },
        { returnDocument: 'after' },
      );

    const skipCharge =
      !sub.enforceDiamondQuestionCost ||
      (isReplayPhase && !sub.chargeDiamondsOnMistakeReplay) ||
      sub.unlimitedQuestions ||
      sub.diamondCostPerQuestion <= 0;

    if (skipCharge) {
      const spent = await takeGems({}, {});
      if (!spent) {
        throw new BadRequestException(
          `Each question costs ${gemCost} Gems. You have ${wallet.gems} Gems.`,
        );
      }
      return {
        allowed: true,
        chargedDiamonds: 0,
        chargedGems: gemCost,
        usedFreeQuestion: false,
        coveredByCourse: false,
        repractice: false,
        lessonFreeTime,
        wallet: await freshWallet(),
      };
    }

    const freeSpend = await takeGems({ freeQuestionsRemaining: { $gt: 0 } }, { freeQuestionsRemaining: -1 });
    if (freeSpend) {
      return {
        allowed: true,
        chargedDiamonds: 0,
        chargedGems: gemCost,
        usedFreeQuestion: true,
        coveredByCourse: false,
        repractice: false,
        lessonFreeTime,
        wallet: await freshWallet(),
      };
    }

    const paidSpend = await takeGems(
      { diamonds: { $gte: sub.diamondCostPerQuestion } },
      { diamonds: -sub.diamondCostPerQuestion },
    );
    if (paidSpend) {
      return {
        allowed: true,
        chargedDiamonds: sub.diamondCostPerQuestion,
        chargedGems: gemCost,
        usedFreeQuestion: false,
        coveredByCourse: false,
        repractice: false,
        lessonFreeTime,
        wallet: await freshWallet(),
      };
    }

    if (gemCost > 0 && wallet.gems < gemCost) {
      throw new BadRequestException(
        `Each question costs ${gemCost} Gems. You have ${wallet.gems} Gems.`,
      );
    }
    throw new BadRequestException(
      `Not enough Diamonds. This question costs ${sub.diamondCostPerQuestion} Diamonds and ${gemCost} Gems. You have ${sub.diamonds} Diamonds and ${sub.freeQuestionsRemaining} welcome questions left.`,
    );
  }

  async requestStudentPlanChange(rawUserId: string, rawPlanId: string) {
    const userId = rawUserId.trim();
    if (!ObjectId.isValid(userId)) {
      throw new BadRequestException('Sign in with a student account to change plans.');
    }
    const db = await this.mongo.getDb();
    const userDoc = await db.collection('users').findOne({ _id: new ObjectId(userId) });
    if (!userDoc) {
      throw new BadRequestException('Student account not found.');
    }

    const config = await this.getPublicSubscriptionPlans();
    const nextPlanId = normalizePlanId(rawPlanId, 'FREE');
    const target = config.plans.find((p) => p.planId === nextPlanId) ?? config.plans[0]!;
    if (!target.isActive) {
      throw new BadRequestException(`${target.name} is not available right now.`);
    }

    const wallet = await this.getOrRefreshEconomyWallet(userId);
    const prevPlanId = wallet.subscription.planId;
    if (prevPlanId === nextPlanId) {
      return { status: 'UNCHANGED' as const, wallet };
    }

    const now = new Date();
    const prevPlan = config.plans.find((p) => p.planId === prevPlanId);
    const listMonthlyOf = (item?: { listPriceMonthlyUsd?: number; priceMonthlyUsd?: number }) =>
      Number(item?.listPriceMonthlyUsd ?? item?.priceMonthlyUsd ?? 0);
    const upgrading = listMonthlyOf(target) > listMonthlyOf(prevPlan);

    if (!config.allowInstantStudentPlanSwitch) {
      await db.collection('subscription_ledger').insertOne({
        userId,
        displayName: String(userDoc.displayName || userDoc.email || 'Student'),
        email: String(userDoc.email ?? ''),
        fromPlanId: prevPlanId,
        toPlanId: nextPlanId,
        status: 'PENDING',
        actor: 'STUDENT',
        note: `Student requested ${target.name}`,
        diamondsGranted: 0,
        freeQuestionsGranted: 0,
        createdAt: now,
        updatedAt: now,
      });
      return {
        status: 'PENDING' as const,
        wallet: await this.getOrRefreshEconomyWallet(userId),
      };
    }

    const grantDiamonds = upgrading ? target.welcomeDiamonds : 0;
    const grantFree = upgrading ? target.welcomeFreeQuestions : 0;
    await db.collection('user_economy_wallets').updateOne(
      { userId },
      {
        $set: {
          planId: nextPlanId,
          subscriptionInitialized: true,
          subscriptionUpdatedAt: now,
          updatedAt: now,
        },
        $inc: {
          diamonds: grantDiamonds,
          freeQuestionsRemaining: grantFree,
        },
      },
    );
    await db.collection('subscription_ledger').insertOne({
      userId,
      displayName: String(userDoc.displayName || userDoc.email || 'Student'),
      email: String(userDoc.email ?? ''),
      fromPlanId: prevPlanId,
      toPlanId: nextPlanId,
      status: 'ACTIVE',
      actor: 'STUDENT',
      note: `Student switched to ${target.name}`,
      diamondsGranted: grantDiamonds,
      freeQuestionsGranted: grantFree,
      createdAt: now,
      updatedAt: now,
    });

    return {
      status: 'ACTIVE' as const,
      wallet: await this.getOrRefreshEconomyWallet(userId),
    };
  }

  async listCourseSubscriptions(rawUserId: string) {
    const userId = (rawUserId || '').trim();
    const db = await this.mongo.getDb();
    const docs = userId
      ? (await db.collection('user_course_subscriptions').find({ userId, status: 'ACTIVE' }).toArray()).filter(
          (row) => this.subscriptionIsCurrent(row.expiresAt),
        )
      : [];
    return {
      monthlyUsd: 6.99,
      annualUsd: 59.9,
      items: docs.map((doc) => ({
        subCategoryId: String(doc.subCategoryId ?? ''),
        title: String(doc.title ?? ''),
        levelAccess: 'SEPARATE' as const,
        durationLabel: String(doc.durationLabel ?? ''),
        durationMonths: Number(doc.durationMonths ?? 0),
        expiresAt: doc.expiresAt ? new Date(doc.expiresAt as string | Date).toISOString() : null,
      })),
    };
  }

  async completeCardCheckout(payload: {
    userId: string;
    kind?: string;
    planId?: string;
    billing: string;
    subCategoryId?: string;
    durationPlanId?: string;
    cardholderName: string;
    cardNumber: string;
    expiry: string;
    cvc: string;
  }) {
    const userId = payload.userId.trim();
    if (!ObjectId.isValid(userId)) {
      throw new BadRequestException('Sign in to complete payment.');
    }
    const digits = payload.cardNumber.replace(/\D/g, '');
    if (digits.length < 13 || digits.length > 19 || !this.cardNumberIsValid(digits)) {
      throw new BadRequestException('Check the card number and try again.');
    }
    if (digits === '4000000000000002') {
      throw new BadRequestException('Your card was declined. Try a different card.');
    }
    const expiryMatch = payload.expiry.trim().match(/^(\d{2})\s*\/\s*(\d{2})$/);
    if (!expiryMatch) {
      throw new BadRequestException('Enter the expiry as MM/YY.');
    }
    const expMonth = Number(expiryMatch[1]);
    const expYear = 2000 + Number(expiryMatch[2]);
    const now = new Date();
    const expired =
      expMonth < 1 ||
      expMonth > 12 ||
      expYear < now.getFullYear() ||
      (expYear === now.getFullYear() && expMonth < now.getMonth() + 1);
    if (expired) {
      throw new BadRequestException('This card is expired.');
    }
    if (!/^\d{3,4}$/.test(payload.cvc.trim())) {
      throw new BadRequestException('Enter the 3-digit security code.');
    }
    const cardholderName = payload.cardholderName.trim();
    if (cardholderName.length < 2) {
      throw new BadRequestException('Enter the name on the card.');
    }

    const db = await this.mongo.getDb();
    const userDoc = await db.collection('users').findOne({ _id: new ObjectId(userId) });
    if (!userDoc) {
      throw new BadRequestException('Student account not found.');
    }

    const kind = payload.kind === 'course' ? 'course' : 'knowmili';
    const billing = payload.billing === 'year' ? 'year' : 'month';
    const last4 = digits.slice(-4);
    const brand = this.cardBrand(digits);
    const receiptId = new ObjectId();
    const courses = await this.findPublishedSubCategories();

    if (kind === 'course') {
      const course = courses.find((item) => item.id === String(payload.subCategoryId ?? '').trim());
      if (!course) {
        throw new BadRequestException('Choose a course before paying.');
      }
      const offers = await this.listCourseDurationOffers(course.id);
      const offer = offers.courses[0];
      const requestedPlanId = String(payload.durationPlanId ?? '');
      const freezePlan = offer?.timeFreezePlans?.find((plan) => plan.id === requestedPlanId);
      const guidedPlan =
        offer?.plans.find((plan) => plan.id === requestedPlanId) ??
        (freezePlan ? undefined : offer?.plans[0]);
      const duration = freezePlan ?? guidedPlan;
      if (!duration) {
        throw new BadRequestException('Choose a course duration before paying.');
      }
      const amountUsd = duration.priceUsd;
      const expiresAt = new Date(now);
      if (freezePlan) {
        expiresAt.setDate(expiresAt.getDate() + Math.max(1, freezePlan.days || freezePlan.months * 30));
      } else {
        expiresAt.setMonth(expiresAt.getMonth() + duration.months);
      }
      const levels = await this.findPublishedExamLevels(course.id);
      await db.collection('user_course_subscriptions').updateOne(
        { userId, subCategoryId: course.id },
        {
          $set: {
            userId,
            subCategoryId: course.id,
            title: course.title,
            levelAccess: 'SEPARATE',
            levelNumbers: levels.map((level) => level.levelNumber),
            billing: 'duration',
            amountUsd,
            durationPlanId: duration.id,
            durationLabel: duration.label,
            durationMonths: duration.months,
            pace: freezePlan ? 'TIME_FREEZE' : guidedPlan?.pace ?? 'CUSTOM',
            expiresAt,
            status: 'ACTIVE',
            updatedAt: now,
          },
          $setOnInsert: { createdAt: now },
        },
        { upsert: true },
      );
      const existingCourse = await db.collection('user_started_courses').findOne({
        userId,
        subCategoryId: course.id,
      });
      if (!existingCourse) {
        await this.upsertUserStartedCourse({
          userId,
          subCategoryId: course.id,
          subCategoryTitle: course.title,
          categoryPageRoute: course.targetRoute,
          examPath: `/${userId}/exam/${course.id}`,
          totalLevels: Math.max(1, levels.length),
          completedLevelNumbers: [],
          lastLevelNumber: 1,
          xpEarned: 0,
        });
      }
      await db.collection('checkout_payments').insertOne({
        _id: receiptId,
        userId,
        kind,
        planName: `${course.title} · ${duration.label}`,
        billing: 'duration',
        amountUsd,
        durationPlanId: duration.id,
        durationLabel: duration.label,
        subCategoryId: course.id,
        subCategoryTitle: course.title,
        cardholderName,
        cardBrand: brand,
        cardLast4: last4,
        status: 'SUCCEEDED',
        createdAt: now,
      });
      return {
        status: 'SUCCEEDED' as const,
        kind,
        receiptId: receiptId.toHexString(),
        amountUsd,
        billing: 'duration',
        planId: null,
        planName: `${course.title} · ${duration.label}`,
        courseTitle: course.title,
        coursePath: `/${userId}/exam/${course.id}`,
        benefits: [
          `${duration.label} · ${duration.months} months`,
          'Learn this course without spending Diamonds, hearts, or gems',
          'Every level in this course opens on its own',
          'You can start any level without finishing the one before it',
        ],
        cardBrand: brand,
        cardLast4: last4,
        wallet: await this.getOrRefreshEconomyWallet(userId),
      };
    }

    const config = await this.getPublicSubscriptionPlans();
    const planId = normalizePlanId(payload.planId, 'PRO');
    const plan = config.plans.find((item) => item.planId === planId) ?? config.plans[0]!;
    if (!plan.isActive) {
      throw new BadRequestException(`${plan.name} is not available right now.`);
    }
    const amountUsd = Number((billing === 'year' ? plan.priceAnnualUsd : plan.priceMonthlyUsd).toFixed(2));
    const wallet = await this.getOrRefreshEconomyWallet(userId);
    const prevPlanId = wallet.subscription.planId;
    const prevPlan = config.plans.find((item) => item.planId === prevPlanId);
    const listMonthly = (item?: { listPriceMonthlyUsd?: number; priceMonthlyUsd?: number }) =>
      Number(item?.listPriceMonthlyUsd ?? item?.priceMonthlyUsd ?? 0);
    const upgrading = listMonthly(plan) > listMonthly(prevPlan);
    const grantDiamonds = prevPlanId === plan.planId || !upgrading ? 0 : plan.welcomeDiamonds;
    const grantFree = prevPlanId === plan.planId || !upgrading ? 0 : plan.welcomeFreeQuestions;
    const benefits = [
      ...(plan.features ?? []),
      plan.unlimitedQuestions
        ? 'Lesson questions cost 0 Diamonds'
        : `${plan.diamondCostPerQuestion} Diamonds per lesson question`,
      plan.unlimitedHearts ? 'Unlimited hearts' : 'Hearts follow the normal refill',
      `${plan.welcomeDiamonds.toLocaleString()} welcome Diamonds when you move up to this plan`,
      `${plan.welcomeFreeQuestions.toLocaleString()} welcome questions when you move up to this plan`,
      `+${plan.dailyDiamonds.toLocaleString()} Diamonds every day`,
    ];

    await db.collection('user_economy_wallets').updateOne(
      { userId },
      {
        $set: {
          planId: plan.planId,
          subscriptionInitialized: true,
          subscriptionUpdatedAt: now,
          updatedAt: now,
        },
        $inc: {
          diamonds: grantDiamonds,
          freeQuestionsRemaining: grantFree,
        },
      },
    );
    await db.collection('checkout_payments').insertOne({
      _id: receiptId,
      userId,
      kind,
      planId: plan.planId,
      planName: plan.name,
      billing,
      amountUsd,
      benefits,
      cardholderName,
      cardBrand: brand,
      cardLast4: last4,
      status: 'SUCCEEDED',
      createdAt: now,
    });
    await db.collection('subscription_ledger').insertOne({
      userId,
      displayName: String(userDoc.displayName || userDoc.email || 'Student'),
      email: String(userDoc.email ?? ''),
      fromPlanId: prevPlanId,
      toPlanId: plan.planId,
      status: 'ACTIVE',
      actor: 'STUDENT',
      note: `Knowmili plan payment ${brand} •••• ${last4} for ${plan.name} (${billing})`,
      diamondsGranted: grantDiamonds,
      freeQuestionsGranted: grantFree,
      createdAt: now,
      updatedAt: now,
    });

    return {
      status: 'SUCCEEDED' as const,
      kind,
      receiptId: receiptId.toHexString(),
      amountUsd,
      billing,
      planId: plan.planId,
      planName: plan.name,
      courseTitle: null,
      coursePath: null,
      benefits,
      cardBrand: brand,
      cardLast4: last4,
      wallet: await this.getOrRefreshEconomyWallet(userId),
    };
  }

  private async lessonFreePassIsActive(userId: string, subCategoryId: string, levelNumber: number) {
    const courseId = subCategoryId.trim();
    if (!userId || !courseId || !Number.isFinite(levelNumber) || levelNumber < 1) return false;
    const db = await this.mongo.getDb();
    const row = await db.collection('user_lesson_free_passes').findOne({
      userId,
      subCategoryId: courseId,
      levelNumber,
      expiresAt: { $gt: new Date() },
    });
    return Boolean(row);
  }

  async listShopProducts(activeOnly = false) {
    const db = await this.mongo.getDb();
    const doc = await db.collection('admin_shop_config').findOne({ key: 'GLOBAL' });
    const saved = normalizeShopProducts(doc?.products);
    const products = saved.length > 0 ? saved : defaultShopProducts();
    const visible = activeOnly ? products.filter((product) => product.active) : products;
    if (!activeOnly) return { products: visible };
    const rules = await this.loadPriceRules();
    return {
      products: visible.map((product) => {
        const quote = quotePrice(product.priceUsd, rules.get(`shop:${product.id}`));
        return { ...product, listPriceUsd: quote.listPrice, priceUsd: quote.salePrice, discountLabel: quote.label };
      }),
    };
  }

  async saveShopProducts(products: unknown) {
    const normalized = normalizeShopProducts(products);
    const db = await this.mongo.getDb();
    const now = new Date();
    await db.collection('admin_shop_config').updateOne(
      { key: 'GLOBAL' },
      { $set: { key: 'GLOBAL', products: normalized, updatedAt: now }, $setOnInsert: { createdAt: now } },
      { upsert: true },
    );
    return { products: normalized };
  }

  async purchaseShopProduct(payload: {
    userId: string;
    productId: string;
    lessonId?: string;
    cardholderName: string;
    cardNumber: string;
    expiry: string;
    cvc: string;
  }) {
    const userId = payload.userId.trim();
    if (!ObjectId.isValid(userId)) {
      throw new BadRequestException('Sign in to buy from the shop.');
    }
    const digits = payload.cardNumber.replace(/\D/g, '');
    if (digits.length < 13 || digits.length > 19 || !this.cardNumberIsValid(digits)) {
      throw new BadRequestException('Check the card number and try again.');
    }
    if (digits === '4000000000000002') {
      throw new BadRequestException('Your card was declined. Try a different card.');
    }
    const expiryMatch = payload.expiry.trim().match(/^(\d{2})\s*\/\s*(\d{2})$/);
    if (!expiryMatch) throw new BadRequestException('Enter the expiry as MM/YY.');
    const expMonth = Number(expiryMatch[1]);
    const expYear = 2000 + Number(expiryMatch[2]);
    const now = new Date();
    const expired =
      expMonth < 1 ||
      expMonth > 12 ||
      expYear < now.getFullYear() ||
      (expYear === now.getFullYear() && expMonth < now.getMonth() + 1);
    if (expired) throw new BadRequestException('This card is expired.');
    if (!/^\d{3,4}$/.test(payload.cvc.trim())) {
      throw new BadRequestException('Enter the 3-digit security code.');
    }
    if (payload.cardholderName.trim().length < 2) {
      throw new BadRequestException('Enter the name on the card.');
    }

    const { products } = await this.listShopProducts(true);
    const product = products.find((item) => item.id === payload.productId.trim());
    if (!product) throw new BadRequestException('This shop product is not available.');

    const db = await this.mongo.getDb();
    const userDoc = await db.collection('users').findOne({ _id: new ObjectId(userId) });
    if (!userDoc) throw new BadRequestException('Student account not found.');

    let lesson: {
      id: string;
      subCategoryId: string;
      subCategoryTitle: string;
      levelNumber: number;
      levelTitle: string;
    } | null = null;
    if (product.productType === 'LESSON_FREE_TIME') {
      const levels = await this.findPublishedExamLevels();
      const match = levels.find((level) => level.id === String(payload.lessonId ?? '').trim());
      if (!match) throw new BadRequestException('Choose the lesson for this free time.');
      lesson = {
        id: match.id,
        subCategoryId: match.subCategoryId,
        subCategoryTitle: match.subCategoryTitle,
        levelNumber: match.levelNumber,
        levelTitle: match.levelTitle,
      };
    }

    if (product.productType === 'HEARTS') {
      const wallet = await this.getOrRefreshEconomyWallet(userId);
      if (wallet.rawHearts >= wallet.maxHearts) {
        throw new BadRequestException('Hearts are already full.');
      }
    }

    const walletBefore = await this.getOrRefreshEconomyWallet(userId);
    if (product.productType === 'DIAMONDS') {
      await db.collection('user_economy_wallets').updateOne(
        { userId },
        { $inc: { diamonds: product.amount }, $set: { updatedAt: now } },
      );
    } else if (product.productType === 'GEMS') {
      await db.collection('user_economy_wallets').updateOne(
        { userId },
        { $inc: { gems: product.amount }, $set: { updatedAt: now } },
      );
    } else if (product.productType === 'HEARTS') {
      const nextHearts = Math.min(walletBefore.maxHearts, walletBefore.rawHearts + product.amount);
      const freeLimited =
        walletBefore.subscription?.planId === 'FREE' && !walletBefore.hasUnlimitedHearts;
      const heartDoc = freeLimited
        ? await db.collection('user_economy_wallets').findOne({ userId })
        : null;
      await db.collection('user_economy_wallets').updateOne(
        { userId },
        {
          $set: {
            updatedAt: now,
            ...(freeLimited
              ? this.freeHeartGrantFields(
                  nextHearts,
                  walletBefore.maxHearts,
                  heartDoc as Record<string, unknown> | null,
                )
              : {
                  hearts: nextHearts,
                  lastRefillAnchorAt: nextHearts >= walletBefore.maxHearts ? null : now,
                }),
          },
        },
      );
    } else if (product.productType === 'XP') {
      await this.recordDailyStudyActivity({ userId, xpEarned: product.amount });
    } else if (lesson) {
      const existing = await db.collection('user_lesson_free_passes').findOne({
        userId,
        subCategoryId: lesson.subCategoryId,
        levelNumber: lesson.levelNumber,
      });
      const currentExpiry = existing?.expiresAt ? new Date(existing.expiresAt as string | Date) : null;
      const base = currentExpiry && currentExpiry.getTime() > now.getTime() ? currentExpiry : now;
      const expiresAt = new Date(base.getTime() + product.amount * 60 * 1000);
      await db.collection('user_lesson_free_passes').updateOne(
        { userId, subCategoryId: lesson.subCategoryId, levelNumber: lesson.levelNumber },
        {
          $set: {
            userId,
            lessonId: lesson.id,
            subCategoryId: lesson.subCategoryId,
            subCategoryTitle: lesson.subCategoryTitle,
            levelNumber: lesson.levelNumber,
            levelTitle: lesson.levelTitle,
            expiresAt,
            updatedAt: now,
          },
          $setOnInsert: { createdAt: now },
        },
        { upsert: true },
      );
    }

    await db.collection('checkout_payments').insertOne({
      userId,
      kind: 'shop',
      productId: product.id,
      planName: product.name,
      productType: product.productType,
      amount: product.amount,
      amountUsd: product.priceUsd,
      lessonId: lesson?.id ?? '',
      lessonTitle: lesson ? `${lesson.subCategoryTitle} · Level ${lesson.levelNumber}` : '',
      status: 'SUCCEEDED',
      last4: digits.slice(-4),
      brand: this.cardBrand(digits),
      createdAt: now,
    });

    const wallet = await this.getOrRefreshEconomyWallet(userId);
    return {
      product,
      lesson,
      wallet,
      granted:
        product.productType === 'LESSON_FREE_TIME'
          ? `${product.amount} minutes of free lesson time`
          : `${product.amount} ${product.productType.toLowerCase().replace('_', ' ')}`,
    };
  }

  private cardNumberIsValid(digits: string): boolean {
    let sum = 0;
    let alt = false;
    for (let i = digits.length - 1; i >= 0; i -= 1) {
      let n = Number(digits[i]);
      if (alt) {
        n *= 2;
        if (n > 9) n -= 9;
      }
      sum += n;
      alt = !alt;
    }
    return sum % 10 === 0;
  }

  async listMarketingAds(placement?: string, plan?: string, includeInactive = false) {
    const db = await this.mongo.getDb();
    const doc = await db.collection('admin_marketing_ads').findOne({ key: 'GLOBAL' });
    const ads = normalizeMarketingAds(doc?.ads).sort((a, b) => a.sortOrder - b.sortOrder);
    if (includeInactive) return { ads };
    const paid = String(plan || 'free').toLowerCase() !== 'free';
    return {
      ads: ads.filter((ad) => {
        if (placement && ad.placement !== placement) return false;
        if (!ad.active) return false;
        if (paid && ad.audience === 'free') return false;
        return true;
      }),
    };
  }

  async saveMarketingAds(ads: unknown) {
    const next = normalizeMarketingAds(ads);
    const db = await this.mongo.getDb();
    await db.collection('admin_marketing_ads').updateOne(
      { key: 'GLOBAL' },
      { $set: { key: 'GLOBAL', ads: next, updatedAt: new Date() } },
      { upsert: true },
    );
    return { ads: next };
  }

  async listPublicSocial() {
    const db = await this.mongo.getDb();
    const doc = await db.collection('admin_social_config').findOne({ key: 'GLOBAL' });
    return {
      profiles: normalizeSocialProfiles(doc?.profiles).filter((profile) => profile.active),
      posts: normalizeSocialPosts(doc?.posts).filter((post) => post.status === 'published'),
    };
  }

  async listPriceDesk() {
    const db = await this.mongo.getDb();
    const [config, courses, durations, shopDoc, rules] = await Promise.all([
      this.readSubscriptionConfig(),
      this.findPublishedSubCategories(),
      db.collection('admin_course_durations').find({}).toArray(),
      db.collection('admin_shop_config').findOne({ key: 'GLOBAL' }),
      this.loadPriceRules(),
    ]);
    const durationByCourse = new Map(durations.map((doc) => [String(doc.subCategoryId ?? ''), doc]));
    const shopProducts = normalizeShopProducts(shopDoc?.products);
    const products = shopProducts.length > 0 ? shopProducts : defaultShopProducts();
    const rows = [
      ...config.plans.flatMap((plan) => [
        this.priceRow(`plan:${plan.planId}:month`, 'plan-month', 'Subscriptions', `${plan.name} monthly`, plan.planId, '', plan.priceMonthlyUsd, rules),
        this.priceRow(`plan:${plan.planId}:year`, 'plan-year', 'Subscriptions', `${plan.name} annual`, plan.planId, '', plan.priceAnnualUsd, rules),
      ]),
      ...courses.flatMap((course) => {
        const doc = durationByCourse.get(course.id);
        const plans = doc ? normalizeDurationPlans(doc.plans) : defaultDurationPlans();
        return plans.map((plan) =>
          this.priceRow(
            `course:${course.id}:${plan.id}`,
            'course',
            'Courses',
            `${course.title} · ${plan.label}`,
            plan.id,
            course.id,
            plan.priceUsd,
            rules,
          ),
        );
      }),
      ...products.map((product) =>
        this.priceRow(`shop:${product.id}`, 'shop', 'Shop', product.name, product.id, '', product.priceUsd, rules),
      ),
    ];
    return { rows };
  }

  async savePriceDesk(input: unknown) {
    const rows = Array.isArray(input) ? input : [];
    const db = await this.mongo.getDb();
    const config = await this.readSubscriptionConfig();
    let plansChanged = false;
    for (const raw of rows) {
      if (!raw || typeof raw !== 'object') continue;
      const row = raw as Record<string, unknown>;
      const listPrice = money(Number(row.listPrice ?? 0));
      if (row.kind === 'plan-month' || row.kind === 'plan-year') {
        const plan = config.plans.find((item) => item.planId === String(row.targetId ?? ''));
        if (!plan) continue;
        if (row.kind === 'plan-month' && plan.priceMonthlyUsd !== listPrice) {
          plan.priceMonthlyUsd = listPrice;
          plansChanged = true;
        }
        if (row.kind === 'plan-year' && plan.priceAnnualUsd !== listPrice) {
          plan.priceAnnualUsd = listPrice;
          plansChanged = true;
        }
      }
    }
    if (plansChanged) {
      await db.collection('admin_subscription_config').updateOne(
        { key: 'GLOBAL' },
        { $set: { ...config, key: 'GLOBAL', updatedAt: new Date() } },
        { upsert: true },
      );
    }

    const courseRows = rows.filter((raw) => raw && typeof raw === 'object' && (raw as { kind?: string }).kind === 'course') as Array<Record<string, unknown>>;
    const byCourse = new Map<string, Array<Record<string, unknown>>>();
    for (const row of courseRows) {
      const subCategoryId = String(row.subCategoryId ?? '');
      if (!subCategoryId) continue;
      byCourse.set(subCategoryId, [...(byCourse.get(subCategoryId) ?? []), row]);
    }
    for (const [subCategoryId, updates] of byCourse) {
      const existing = await db.collection('admin_course_durations').findOne({ subCategoryId });
      const plans = existing ? normalizeDurationPlans(existing.plans) : defaultDurationPlans();
      let changed = false;
      for (const update of updates) {
        const plan = plans.find((item) => item.id === String(update.targetId ?? ''));
        if (!plan) continue;
        const next = money(Number(update.listPrice ?? plan.priceUsd));
        if (plan.priceUsd !== next) {
          plan.priceUsd = next;
          changed = true;
        }
      }
      if (changed) {
        const now = new Date();
        await db.collection('admin_course_durations').updateOne(
          { subCategoryId },
          {
            $set: {
              subCategoryId,
              minutesPerQuestion: Math.max(1, Number(existing?.minutesPerQuestion ?? 3)),
              minutesPerStudyDay: Math.max(1, Number(existing?.minutesPerStudyDay ?? 25)),
              studyDaysPerWeek: Math.max(1, Math.min(7, Number(existing?.studyDaysPerWeek ?? 5))),
              plans,
              updatedAt: now,
            },
            $setOnInsert: { createdAt: now },
          },
          { upsert: true },
        );
      }
    }

    const shopRows = rows.filter((raw) => raw && typeof raw === 'object' && (raw as { kind?: string }).kind === 'shop') as Array<Record<string, unknown>>;
    if (shopRows.length > 0) {
      const shopDoc = await db.collection('admin_shop_config').findOne({ key: 'GLOBAL' });
      const products = normalizeShopProducts(shopDoc?.products);
      const nextProducts = (products.length > 0 ? products : defaultShopProducts()).map((product) => {
        const update = shopRows.find((row) => String(row.targetId ?? '') === product.id);
        if (!update) return product;
        return { ...product, priceUsd: money(Number(update.listPrice ?? product.priceUsd)) };
      });
      const now = new Date();
      await db.collection('admin_shop_config').updateOne(
        { key: 'GLOBAL' },
        { $set: { key: 'GLOBAL', products: nextProducts, updatedAt: now }, $setOnInsert: { createdAt: now } },
        { upsert: true },
      );
    }

    const rules = normalizePriceRules(
      rows.map((raw) => {
        const row = raw as Record<string, unknown>;
        return { id: row.id, mode: row.mode, value: row.value, label: row.label, active: row.active };
      }),
    );
    await db.collection('admin_price_discounts').updateOne(
      { key: 'GLOBAL' },
      { $set: { key: 'GLOBAL', rules, updatedAt: new Date() } },
      { upsert: true },
    );
    return this.listPriceDesk();
  }

  private priceRow(
    id: string,
    kind: string,
    group: string,
    name: string,
    targetId: string,
    subCategoryId: string,
    listPrice: number,
    rules: Map<string, { mode: 'none' | 'percent' | 'amount'; value: number; label: string; active: boolean }>,
  ) {
    const rule = rules.get(id);
    const quote = quotePrice(listPrice, rule);
    return {
      id,
      kind,
      group,
      name,
      targetId,
      subCategoryId,
      listPrice: quote.listPrice,
      mode: rule?.mode ?? 'none',
      value: rule?.value ?? 0,
      label: rule?.label ?? '',
      active: rule?.active !== false,
      salePrice: quote.salePrice,
    };
  }

  private cardBrand(digits: string): string {
    if (/^3[47]/.test(digits)) return 'Amex';
    if (/^5[1-5]/.test(digits) || /^2[2-7]/.test(digits)) return 'Mastercard';
    if (digits.startsWith('4')) return 'Visa';
    return 'Card';
  }

  async findPublishedPublicExamPaper(id: string) {
    if (!ObjectId.isValid(id)) return null;
    const db = await this.mongo.getDb();
    const doc = await db.collection('admin_public_exam_papers').findOne({ _id: new ObjectId(id) });
    if (!doc || String(doc.status ?? 'PUBLISHED') === 'DRAFT') return null;
    return {
      id: doc._id.toHexString(),
      examKind: String(doc.examKind ?? ''),
      paperType: String(doc.paperType ?? ''),
      countryCode: String(doc.countryCode ?? ''),
      categoryId: String(doc.categoryId ?? ''),
      categoryTitle: String(doc.categoryTitle ?? ''),
      subCategoryId: String(doc.subCategoryId ?? ''),
      subCategoryTitle: String(doc.subCategoryTitle ?? ''),
      paperNumber: Math.max(1, Number(doc.paperNumber) || 1),
      title: String(doc.title ?? 'Exam paper'),
      instructions: String(doc.instructions ?? ''),
      durationMinutes: Math.min(300, Math.max(1, Number(doc.durationMinutes) || 30)),
      passingScore: Math.min(100, Math.max(1, Number(doc.passingScore) || 60)),
      xpReward: Math.max(1, Number(doc.xpReward) || 15),
      status: 'PUBLISHED',
      shuffleQuestions: Boolean(doc.shuffleQuestions),
      showAnswersAfterSubmit: doc.showAnswersAfterSubmit !== false,
      questions: Array.isArray(doc.questions) ? doc.questions : [],
    };
  }

  async listPublishedTeacherExamPapers(subCategoryId?: string) {
    const db = await this.mongo.getDb();
    const filter: Record<string, string> = { examKind: 'FULL', status: 'PUBLISHED' };
    if (subCategoryId) filter.subCategoryId = subCategoryId.trim();
    const docs = await db
      .collection('teacher_full_exam_papers')
      .find(filter)
      .sort({ updatedAt: -1 })
      .toArray();
    return docs.map((doc) => ({
      id: doc._id.toHexString(),
      teacherId: String(doc.teacherId ?? ''),
      issuedByName: String(doc.issuedByName ?? 'Teacher'),
      examKind: 'FULL',
      paperType: String(doc.paperType ?? ''),
      countryCode: String(doc.countryCode ?? ''),
      categoryId: String(doc.categoryId ?? ''),
      categoryTitle: String(doc.categoryTitle ?? ''),
      subCategoryId: String(doc.subCategoryId ?? ''),
      subCategoryTitle: String(doc.subCategoryTitle ?? ''),
      paperNumber: Math.max(1, Number(doc.paperNumber) || 1),
      title: String(doc.title ?? 'Exam paper'),
      durationMinutes: Math.min(300, Math.max(1, Number(doc.durationMinutes) || 30)),
      passingScore: Math.min(100, Math.max(1, Number(doc.passingScore) || 60)),
      status: 'PUBLISHED',
    }));
  }

  async listLearningPathSkips(userId: string, subCategoryId?: string) {
    const db = await this.mongo.getDb();
    const filter: Record<string, string> = { userId };
    if (subCategoryId) filter.subCategoryId = subCategoryId;
    const docs = await db
      .collection('user_learning_path_skips')
      .find(filter)
      .sort({ updatedAt: -1 })
      .toArray();
    return docs.map((doc) => ({
      userId: String(doc.userId ?? ''),
      subCategoryId: String(doc.subCategoryId ?? ''),
      nodeId: String(doc.nodeId ?? ''),
      paperId: String(doc.paperId ?? ''),
      scorePercent: Math.max(0, Number(doc.scorePercent) || 0),
      passed: Boolean(doc.passed),
      completedBy: doc.passed ? 'skip_exam' : undefined,
      contentType: doc.contentType ? String(doc.contentType) : undefined,
      levelNumber: Number(doc.levelNumber) > 0 ? Number(doc.levelNumber) : undefined,
      nodeTitle: doc.nodeTitle ? String(doc.nodeTitle) : undefined,
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt as string | Date).toISOString() : '',
    }));
  }

  async saveLearningPathSkip(payload: {
    userId: string;
    subCategoryId: string;
    nodeId: string;
    paperId: string;
    scorePercent: number;
  }) {
    const userId = payload.userId.trim();
    const subCategoryId = payload.subCategoryId.trim();
    const nodeId = payload.nodeId.trim();
    const paperId = payload.paperId.trim();
    if (!userId || !subCategoryId || !nodeId || !paperId) {
      throw new BadRequestException('Skip exam details are required.');
    }

    const paths = await this.findPublishedLearningPaths([subCategoryId]);
    const path = paths[0];
    const node = path?.nodes.find((item) => item.id === nodeId);
    const skipNode = node?.skipNode;
    if (!path || !node || !skipNode || skipNode.paperId !== paperId) {
      throw new BadRequestException('This skip exam is not attached to the learning path step.');
    }

    const paper = await this.findPublishedPublicExamPaper(paperId);
    if (!paper) {
      throw new BadRequestException('This skip exam paper is not published.');
    }

    const scorePercent = Math.min(100, Math.max(0, Number(payload.scorePercent) || 0));
    const passingScore = Math.min(100, Math.max(1, Number(paper.passingScore) || skipNode.passingScore || 60));
    const passed = scorePercent >= passingScore;
    const db = await this.mongo.getDb();
    const existing = await db.collection('user_learning_path_skips').findOne({ userId, nodeId });
    const alreadyPassed = Boolean(existing?.passed);
    const now = new Date();
    await db.collection('user_learning_path_skips').updateOne(
      { userId, nodeId },
      {
        $set: {
          userId,
          subCategoryId,
          nodeId,
          paperId,
          scorePercent: alreadyPassed
            ? Math.max(scorePercent, Number(existing?.scorePercent) || 0)
            : scorePercent,
          passed: alreadyPassed || passed,
          passingScore,
          contentType: String(node.contentType ?? ''),
          levelNumber: Number(node.levelNumber) || 0,
          nodeTitle: String(node.title ?? ''),
          completedBy: alreadyPassed || passed ? 'skip_exam' : 'level',
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true },
    );

    if (alreadyPassed || passed) {
      const contentType = String(node.contentType ?? '');
      if (contentType === 'exam_level' || (!contentType && node.examLevelId)) {
        const examSubCategoryId = String(node.examSubCategoryId || subCategoryId);
        await this.upsertUserStartedCourse({
          userId,
          subCategoryId: examSubCategoryId,
          subCategoryTitle: String(node.examSubCategoryTitle || path.subCategoryTitle || ''),
          completedLevelNumbers: [Math.max(1, Number(node.levelNumber) || 1)],
          lastLevelNumber: Math.max(1, Number(node.levelNumber) || 1),
        });
      }
    }

    return {
      userId,
      subCategoryId,
      nodeId,
      paperId,
      scorePercent,
      passed: alreadyPassed || passed,
      passingScore,
      completedBy: alreadyPassed || passed ? 'skip_exam' : 'level',
      contentType: String(node.contentType ?? ''),
      levelNumber: Number(node.levelNumber) || 0,
      nodeTitle: String(node.title ?? ''),
      updatedAt: now.toISOString(),
    };
  }

  private mapTheoryReaderDoc(doc: Record<string, unknown>) {
    const highlights = Array.isArray(doc.highlights) ? doc.highlights : [];
    const notes = Array.isArray(doc.notes) ? doc.notes : [];
    const rememberItems = Array.isArray(doc.rememberItems) ? doc.rememberItems : [];
    return {
      userId: String(doc.userId ?? ''),
      theoryId: String(doc.theoryId ?? ''),
      highlights: highlights.slice(0, 200).map((row) => {
        const item = row as Record<string, unknown>;
        return {
          id: String(item.id ?? ''),
          quote: String(item.quote ?? ''),
          prefix: String(item.prefix ?? ''),
          suffix: String(item.suffix ?? ''),
          color: String(item.color ?? 'yellow'),
          comment: String(item.comment ?? ''),
          createdAt: item.createdAt ? new Date(item.createdAt as string | Date).toISOString() : '',
        };
      }),
      notes: notes.slice(0, 200).map((row) => {
        const item = row as Record<string, unknown>;
        return {
          id: String(item.id ?? ''),
          text: String(item.text ?? ''),
          quote: String(item.quote ?? ''),
          createdAt: item.createdAt ? new Date(item.createdAt as string | Date).toISOString() : '',
        };
      }),
      rememberItems: rememberItems.slice(0, 200).map((row) => {
        const item = row as Record<string, unknown>;
        return {
          id: String(item.id ?? ''),
          text: String(item.text ?? ''),
          createdAt: item.createdAt ? new Date(item.createdAt as string | Date).toISOString() : '',
        };
      }),
      bookmarked: Boolean(doc.bookmarked),
      markedRead: Boolean(doc.markedRead),
      fontSize: Math.min(24, Math.max(13, Math.round(Number(doc.fontSize) || 16))),
      scrollTop: Math.max(0, Math.round(Number(doc.scrollTop) || 0)),
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt as string | Date).toISOString() : '',
    };
  }

  async listTheoryReaderStates(userId: string, theoryId = '') {
    const safeUserId = (userId || '').trim();
    if (!safeUserId) return [];
    const db = await this.mongo.getDb();
    const filter: Record<string, unknown> = { userId: safeUserId };
    const safeTheoryId = theoryId.trim();
    if (safeTheoryId) filter.theoryId = safeTheoryId;
    const docs = await db
      .collection('user_theory_reader')
      .find(filter)
      .sort({ updatedAt: -1 })
      .toArray();
    return docs.map((doc) => this.mapTheoryReaderDoc(doc as Record<string, unknown>));
  }

  async saveTheoryReaderState(payload: {
    userId: string;
    theoryId: string;
    highlights?: Array<{
      id: string;
      quote: string;
      prefix?: string;
      suffix?: string;
      color: string;
      comment?: string;
      createdAt?: string;
    }>;
    notes?: Array<{ id: string; text: string; quote?: string; createdAt?: string }>;
    rememberItems?: Array<{ id: string; text: string; createdAt?: string }>;
    bookmarked?: boolean;
    markedRead?: boolean;
    fontSize?: number;
    scrollTop?: number;
  }) {
    const userId = payload.userId.trim();
    const theoryId = payload.theoryId.trim();
    if (!userId || !theoryId) {
      throw new BadRequestException('Choose a theory chapter to save notes.');
    }
    const db = await this.mongo.getDb();
    const now = new Date();
    const existing = await db.collection('user_theory_reader').findOne({ userId, theoryId });
    const next = {
      userId,
      theoryId,
      highlights: (payload.highlights ?? existing?.highlights ?? []).slice(0, 200),
      notes: (payload.notes ?? existing?.notes ?? []).slice(0, 200),
      rememberItems: (payload.rememberItems ?? existing?.rememberItems ?? []).slice(0, 200),
      bookmarked: payload.bookmarked ?? Boolean(existing?.bookmarked),
      markedRead: payload.markedRead ?? Boolean(existing?.markedRead),
      fontSize: Math.min(24, Math.max(13, Math.round(Number(payload.fontSize ?? existing?.fontSize) || 16))),
      scrollTop: Math.max(0, Math.round(Number(payload.scrollTop ?? existing?.scrollTop) || 0)),
      updatedAt: now,
    };
    await db.collection('user_theory_reader').updateOne(
      { userId, theoryId },
      { $set: next, $setOnInsert: { createdAt: now } },
      { upsert: true },
    );
    if (next.bookmarked) {
      let title = 'Theory chapter';
      let description = '';
      if (ObjectId.isValid(theoryId)) {
        const theory = await db.collection('admin_theory').findOne({ _id: new ObjectId(theoryId) });
        if (theory?.title) title = String(theory.title);
        description = String(theory?.summary ?? theory?.subCategoryTitle ?? '');
      }
      try {
        await this.saveCourseBookmark({
          userId,
          courseId: theoryId,
          kind: 'theory',
          title,
          description,
          path: `/${userId}/dashboard/theory?theoryId=${encodeURIComponent(theoryId)}`,
        });
      } catch (error) {
        await db.collection('user_theory_reader').updateOne(
          { userId, theoryId },
          { $set: { bookmarked: false, updatedAt: new Date() } },
        );
        throw error;
      }
    } else if (existing?.bookmarked) {
      await db.collection('user_course_bookmarks').deleteOne({
        userId,
        courseId: theoryId,
        kind: 'theory',
      });
    }
    const saved = await db.collection('user_theory_reader').findOne({ userId, theoryId });
    return this.mapTheoryReaderDoc((saved ?? next) as Record<string, unknown>);
  }

  private normalizeExplorePath(raw?: string) {
    const trimmed = String(raw ?? '').trim();
    if (!trimmed) return '/explore';
    const withSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    return withSlash.length > 1 ? withSlash.replace(/\/+$/, '') : withSlash;
  }

  private mapExploreMenuItem(doc: Record<string, unknown> & { _id?: { toHexString?: () => string } }) {
    return {
      id: String(doc.id ?? doc._id?.toHexString?.() ?? ''),
      parentId: doc.parentId ? String(doc.parentId) : null,
      label: String(doc.label ?? ''),
      path: this.normalizeExplorePath(String(doc.path ?? '')),
      filterType: String(doc.filterType ?? 'NONE'),
      filterValue: String(doc.filterValue ?? ''),
      displayOrder: Number(doc.displayOrder ?? 0),
      status: String(doc.status ?? 'PUBLISHED'),
      showOnHome: doc.showOnHome !== false,
    };
  }

  private defaultExploreMenuItems() {
    const now = new Date();
    const item = (
      id: string,
      parentId: string | null,
      label: string,
      path: string,
      filterType: string,
      filterValue: string,
      displayOrder: number,
    ) => ({
      id,
      parentId,
      label,
      path,
      filterType,
      filterValue,
      displayOrder,
      status: 'PUBLISHED',
      showOnHome: true,
      createdAt: now,
      updatedAt: now,
    });
    return [
      item('explore-exam-practice', null, 'Exam practice Courses', '/explore/exam-practice', 'ALL_COURSES', '', 1),
      item('explore-certificate', null, 'Certificate Courses', '/explore/certificate-courses', 'KEYWORD', 'Certificate', 2),
      item('explore-complete-exams', null, 'Complete Exams', '/explore/complete-exams', 'PAPER_KIND', 'FULL', 3),
      item('explore-mock', null, 'Mock Exam Practice', '/explore/mock-exam-practice', 'PAPER_KIND', 'MOCK', 4),
      item('explore-teachers', null, 'Find a Teacher', '/teachers', 'TEACHERS', '', 5),
      item('explore-games', null, 'Games', '/explore/games', 'GAMES', '', 6),
      item('explore-languages', 'explore-exam-practice', 'Languages', '/explore/exam-practice/languages', 'KEYWORD', 'Language', 1),
      item('explore-development', 'explore-exam-practice', 'Development', '/explore/exam-practice/development', 'KEYWORD', 'Development', 2),
      item('explore-government', 'explore-exam-practice', 'Government Exams', '/explore/exam-practice/government-exams', 'KEYWORD', 'Government', 3),
      item('explore-it', 'explore-exam-practice', 'IT and Software', '/explore/exam-practice/it-and-software', 'KEYWORD', 'Software', 4),
      item('explore-marketing', 'explore-exam-practice', 'Marketing', '/explore/exam-practice/marketing', 'KEYWORD', 'Marketing', 5),
      item('explore-skills', 'explore-exam-practice', 'Skills and Development', '/explore/exam-practice/skills-and-development', 'KEYWORD', 'SSW', 6),
      item('explore-japanese', 'explore-languages', 'Japanese', '/explore/exam-practice/languages/japanese', 'KEYWORD', 'Japanese', 1),
      item('explore-english', 'explore-languages', 'English', '/explore/exam-practice/languages/english', 'KEYWORD', 'English', 2),
      item('explore-sinhala', 'explore-languages', 'Sinhala', '/explore/exam-practice/languages/sinhala', 'KEYWORD', 'Sinhala', 3),
      item('explore-ssw', 'explore-skills', 'Japan SSW Exam practice', '/explore/exam-practice/skills-and-development/japan-ssw', 'CATEGORY', '6b2af10367b739be53e57de8', 1),
    ];
  }

  async ensureExploreMenuSeeded() {
    const db = await this.mongo.getDb();
    await this.dedupeExploreMenu();
    await db.collection('admin_explore_menu').createIndex({ id: 1 }, { unique: true });
    const meta = await db.collection('admin_explore_menu_meta').findOne({ key: 'SEEDED' });
    if (meta) return;
    const count = await db.collection('admin_explore_menu').countDocuments();
    if (count === 0) {
      try {
        await db.collection('admin_explore_menu').insertMany(this.defaultExploreMenuItems(), { ordered: false });
      } catch {
        // Concurrent first loads can race; unique ids keep one copy of each item.
      }
    }
    await this.dedupeExploreMenu();
    await db.collection('admin_explore_menu_meta').updateOne(
      { key: 'SEEDED' },
      { $set: { key: 'SEEDED', seededAt: new Date() } },
      { upsert: true },
    );
  }

  private async dedupeExploreMenu() {
    const db = await this.mongo.getDb();
    const docs = await db.collection('admin_explore_menu').find({}).toArray();
    const seen = new Set<string>();
    const duplicateIds = [];
    for (const doc of docs) {
      const id = String(doc.id ?? '');
      if (!id) continue;
      if (seen.has(id)) duplicateIds.push(doc._id);
      else seen.add(id);
    }
    if (duplicateIds.length > 0) {
      await db.collection('admin_explore_menu').deleteMany({ _id: { $in: duplicateIds } });
    }
  }

  async listExploreMenu(publishedOnly = false) {
    await this.ensureExploreMenuSeeded();
    const db = await this.mongo.getDb();
    const filter = publishedOnly ? { status: 'PUBLISHED' } : {};
    const docs = await db
      .collection('admin_explore_menu')
      .find(filter)
      .sort({ displayOrder: 1, label: 1 })
      .toArray();
    return docs.map((doc) => this.mapExploreMenuItem(doc as Record<string, unknown>));
  }

  async saveExploreMenuItem(payload: {
    id?: string;
    parentId?: string | null;
    label: string;
    path: string;
    filterType?: string;
    filterValue?: string;
    displayOrder?: number;
    status?: string;
    showOnHome?: boolean;
  }) {
    await this.ensureExploreMenuSeeded();
    const label = String(payload.label ?? '').trim();
    const path = this.normalizeExplorePath(payload.path);
    if (!label) throw new BadRequestException('Menu label is required.');
    if (!path.startsWith('/')) throw new BadRequestException('Page path is required.');
    const allowedFilters = [
      'NONE',
      'ALL_COURSES',
      'CATEGORY',
      'SUBCATEGORY',
      'COUNTRY',
      'KEYWORD',
      'PAPER_KIND',
      'TEACHERS',
      'GAMES',
    ];
    const filterType = allowedFilters.includes(String(payload.filterType ?? 'NONE'))
      ? String(payload.filterType ?? 'NONE')
      : 'NONE';
    const db = await this.mongo.getDb();
    const id = String(payload.id ?? '').trim() || `explore-${Date.now()}`;
    const parentId = payload.parentId ? String(payload.parentId).trim() : null;
    if (parentId === id) throw new BadRequestException('A menu item cannot be its own parent.');
    const duplicate = await db.collection('admin_explore_menu').findOne({ path, id: { $ne: id } });
    if (duplicate) throw new BadRequestException('That page path is already used by another Explore item.');
    const now = new Date();
    const doc = {
      id,
      parentId,
      label,
      path,
      filterType,
      filterValue: String(payload.filterValue ?? '').trim(),
      displayOrder: Number(payload.displayOrder ?? 0),
      status: payload.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
      showOnHome: payload.showOnHome !== false,
      updatedAt: now,
    };
    await db.collection('admin_explore_menu').updateOne(
      { id },
      { $set: doc, $setOnInsert: { createdAt: now } },
      { upsert: true },
    );
    return this.mapExploreMenuItem(doc);
  }

  async deleteExploreMenuItem(id: string) {
    const db = await this.mongo.getDb();
    const itemId = String(id ?? '').trim();
    if (!itemId) throw new BadRequestException('Menu item id is required.');
    const children = await db.collection('admin_explore_menu').find({ parentId: itemId }).toArray();
    const ids = [itemId, ...children.map((child) => String(child.id ?? ''))];
    const nested = await db.collection('admin_explore_menu').find({ parentId: { $in: ids } }).toArray();
    const allIds = Array.from(new Set([...ids, ...nested.map((child) => String(child.id ?? ''))]));
    await db.collection('admin_explore_menu').deleteMany({ id: { $in: allIds } });
    return { deleted: allIds.length };
  }

  private textMatchesKeyword(haystack: string, keyword: string) {
    const needle = keyword.trim().toLowerCase();
    if (!needle) return true;
    return haystack.toLowerCase().includes(needle);
  }

  async getExplorePage(path: string) {
    const items = await this.listExploreMenu(true);
    const normalized = this.normalizeExplorePath(path);
    const item =
      items.find((entry) => entry.path === normalized) ??
      (normalized === '/explore' ? items.find((entry) => entry.parentId === null) : undefined);
    if (!item && normalized !== '/explore') {
      return {
        item: null,
        children: [],
        categories: [],
        subCategories: [],
        papers: [],
        games: [],
      };
    }
    const current = item ?? {
      id: 'explore-root',
      parentId: null,
      label: 'Explore',
      path: '/explore',
      filterType: 'ALL_COURSES',
      filterValue: '',
      displayOrder: 0,
      status: 'PUBLISHED',
      showOnHome: true,
    };
    const children = items
      .filter((entry) => entry.parentId === current.id)
      .sort((a, b) => a.displayOrder - b.displayOrder);
    const [categories, subCategories] = await Promise.all([
      this.findPublishedCourseCategories(),
      this.findPublishedSubCategories(),
    ]);
    const keyword = current.filterValue;
    const categoryHaystack = (card: { title: string; description: string; badgeLabel: string; countryCode: string }) =>
      `${card.title} ${card.description} ${card.badgeLabel} ${card.countryCode}`;
    const subHaystack = (card: { title: string; categoryTitle: string }) =>
      `${card.title} ${card.categoryTitle}`;

    let filteredCategories = categories;
    let filteredSubs = subCategories;
    if (current.filterType === 'CATEGORY') {
      filteredCategories = categories.filter((card) => card.id === current.filterValue);
      filteredSubs = subCategories.filter((card) => card.categoryId === current.filterValue);
    } else if (current.filterType === 'SUBCATEGORY') {
      filteredCategories = [];
      filteredSubs = subCategories.filter((card) => card.id === current.filterValue);
    } else if (current.filterType === 'COUNTRY') {
      filteredCategories = categories.filter(
        (card) => card.countryCode.toUpperCase() === current.filterValue.toUpperCase(),
      );
      const categoryIds = new Set(filteredCategories.map((card) => card.id));
      filteredSubs = subCategories.filter((card) => categoryIds.has(card.categoryId));
    } else if (current.filterType === 'KEYWORD') {
      filteredCategories = categories.filter((card) => this.textMatchesKeyword(categoryHaystack(card), keyword));
      filteredSubs = subCategories.filter((card) => this.textMatchesKeyword(subHaystack(card), keyword));
      if (keyword.toLowerCase() === 'japanese') {
        filteredCategories = categories.filter((card) =>
          this.textMatchesKeyword(`${categoryHaystack(card)} ජපන් භාෂාව JLPT`, 'japanese') ||
          card.title.includes('ජපන්') ||
          card.title.toLowerCase().includes('japanese'),
        );
        const categoryIds = new Set(filteredCategories.map((card) => card.id));
        filteredSubs = subCategories.filter(
          (card) =>
            categoryIds.has(card.categoryId) ||
            this.textMatchesKeyword(subHaystack(card), 'japanese') ||
            card.title.includes('ජපන්') ||
            card.title.toLowerCase().includes('japanese'),
        );
      }
    } else if (current.filterType === 'ALL_COURSES' || current.filterType === 'NONE') {
      filteredCategories = categories;
      filteredSubs = subCategories;
    } else {
      filteredCategories = [];
      filteredSubs = [];
    }

    const db = await this.mongo.getDb();
    let papers: Array<Record<string, unknown>> = [];
    if (current.filterType === 'PAPER_KIND') {
      const examKind = current.filterValue.trim().toUpperCase() || 'FULL';
      const docs = await db
        .collection('admin_public_exam_papers')
        .find({ examKind, status: 'PUBLISHED' })
        .sort({ paperNumber: 1, updatedAt: -1 })
        .toArray();
      papers = docs.map((doc) => ({
        id: doc._id.toHexString(),
        title: String(doc.title ?? 'Exam paper'),
        examKind: String(doc.examKind ?? examKind),
        paperType: String(doc.paperType ?? ''),
        subCategoryId: String(doc.subCategoryId ?? ''),
        subCategoryTitle: String(doc.subCategoryTitle ?? ''),
        durationMinutes: Number(doc.durationMinutes ?? 30),
        passingScore: Number(doc.passingScore ?? 60),
      }));
    }

    let games: Array<Record<string, unknown>> = [];
    if (current.filterType === 'GAMES') {
      const [alphabet, reading] = await Promise.all([
        this.findPublishedAlphabetPractices(),
        this.findPublishedReadingPractices(),
      ]);
      games = [
        ...alphabet.map((practice) => ({
          id: practice.id,
          title: practice.cardTitle || practice.title,
          description: practice.cardDescription || practice.description,
          path: practice.cardCtaLink,
          kind: 'Alphabet game',
        })),
        ...reading.map((practice) => ({
          id: practice.id,
          title: practice.title,
          description: practice.levelLabel,
          path: `/foundation/reading/${practice.id}`,
          kind: 'Reading game',
        })),
      ];
    }

    return {
      item: current,
      children,
      categories: filteredCategories,
      subCategories: filteredSubs,
      papers,
      games,
    };
  }
}
