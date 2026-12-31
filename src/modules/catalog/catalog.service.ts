import { Injectable } from '@nestjs/common';
import { ObjectId } from 'mongodb';
import { MongoService } from '@/infrastructure/mongo/mongo.service';
import { EmailService } from '@/modules/auth/email.service';
import { CatalogRepository } from './catalog.repository';
import type { CourseSummaryDto } from './dto/course-summary.dto';

@Injectable()
export class CatalogService {
  constructor(
    private readonly catalogRepository: CatalogRepository,
    private readonly mongo: MongoService,
    private readonly emailService: EmailService,
  ) {}

  private async getUserContact(userId: string): Promise<{ email: string; displayName: string } | null> {
    if (!ObjectId.isValid(userId)) return null;
    try {
      const db = await this.mongo.getDb();
      const user = await db.collection('users').findOne(
        { _id: new ObjectId(userId) },
        { projection: { email: 1, displayName: 1 } },
      );
      if (!user?.email) return null;
      return {
        email: String(user.email),
        displayName: String(user.displayName ?? 'Learner'),
      };
    } catch {
      return null;
    }
  }

  async listPublishedCourses(countryCode?: string): Promise<CourseSummaryDto[]> {
    return this.catalogRepository.findPublishedCourses(countryCode);
  }

  async listPublishedCourseCategories(countryCode?: string) {
    return this.catalogRepository.findPublishedCourseCategories(countryCode);
  }

  async getPublishedCategoryPage(route: string) {
    return this.catalogRepository.findPublishedCategoryPageByRoute(route);
  }

  async listPublishedExamLevels(subCategoryId?: string) {
    return this.catalogRepository.findPublishedExamLevels(subCategoryId);
  }

  async listUserStartedCourses(userId: string) {
    return this.catalogRepository.findUserStartedCourses(userId);
  }

  listCourseBookmarks(userId: string) {
    return this.catalogRepository.listCourseBookmarks(userId);
  }

  saveCourseBookmark(payload: {
    userId: string;
    courseId: string;
    kind: string;
    title: string;
    description?: string;
    path: string;
  }) {
    return this.catalogRepository.saveCourseBookmark(payload);
  }

  removeCourseBookmark(payload: { userId: string; courseId: string; kind: string }) {
    return this.catalogRepository.removeCourseBookmark(payload);
  }

  getFreeCourseAccess(userId: string) {
    return this.catalogRepository.getFreeCourseAccess(userId);
  }

  claimDailyGemGift(userId: string, subCategoryId: string) {
    return this.catalogRepository.claimDailyGemGift(userId, subCategoryId);
  }

  getDailyPracticeRewards(userId: string) {
    return this.catalogRepository.getDailyPracticeRewards(userId);
  }

  claimDailyPracticeReward(userId: string, subCategoryId: string) {
    return this.catalogRepository.claimDailyPracticeReward(userId, subCategoryId);
  }

  dismissDailyPracticeReward(userId: string, subCategoryId: string) {
    return this.catalogRepository.dismissDailyPracticeReward(userId, subCategoryId);
  }

  getPracticeConfig() {
    return this.catalogRepository.getPracticeConfig();
  }

  listCourseTime(userId: string, dayKey?: string) {
    return this.catalogRepository.listCourseTime(userId, dayKey);
  }

  recordCourseTime(payload: {
    userId: string;
    subCategoryId: string;
    action: 'enter' | 'leave' | 'heartbeat';
    dayKey?: string;
    finished?: boolean;
  }) {
    return this.catalogRepository.recordCourseTime(payload);
  }

  listSiteActivity(userId: string, dayKey?: string) {
    return this.catalogRepository.listSiteActivity(userId, dayKey);
  }

  recordSiteActivity(payload: {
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
    return this.catalogRepository.recordSiteActivity(payload);
  }

  async saveUserStartedCourse(payload: {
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
    let wasAlreadyStarted = false;
    if (payload.userId && payload.subCategoryId) {
      try {
        const db = await this.mongo.getDb();
        const existing = await db.collection('user_started_courses').findOne(
          { userId: payload.userId, subCategoryId: payload.subCategoryId },
          { projection: { _id: 1 } },
        );
        wasAlreadyStarted = Boolean(existing);
      } catch {
        wasAlreadyStarted = true;
      }
    }

    const result = await this.catalogRepository.upsertUserStartedCourse(payload);

    if (!wasAlreadyStarted && payload.userId) {
      void this.getUserContact(payload.userId).then((contact) => {
        if (!contact) return;
        const courseTitle = result.subCategoryTitle || payload.subCategoryTitle || 'Knowmili Course';
        void this.emailService
          .sendCourseEnrolledEmail(
            contact.email,
            contact.displayName,
            courseTitle,
            result.examPath || `/${payload.userId}/dashboard/courses`,
          )
          .catch(() => undefined);
      });
    }

    return result;
  }

  async listPublishedLearningPaths(subCategoryIds?: string[]) {
    return this.catalogRepository.findPublishedLearningPaths(subCategoryIds);
  }

  async getPublishedPublicExamPaper(id: string) {
    return this.catalogRepository.findPublishedPublicExamPaper(id);
  }

  async listPublishedTeacherExamPapers(subCategoryId?: string) {
    return this.catalogRepository.listPublishedTeacherExamPapers(subCategoryId);
  }

  listExploreMenu(publishedOnly = true) {
    return this.catalogRepository.listExploreMenu(publishedOnly);
  }

  getExplorePage(path: string) {
    return this.catalogRepository.getExplorePage(path);
  }

  saveExploreMenuItem(payload: {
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
    return this.catalogRepository.saveExploreMenuItem(payload);
  }

  deleteExploreMenuItem(id: string) {
    return this.catalogRepository.deleteExploreMenuItem(id);
  }

  async listLearningPathSkips(userId: string, subCategoryId?: string) {
    return this.catalogRepository.listLearningPathSkips(userId, subCategoryId);
  }

  async saveLearningPathSkip(payload: {
    userId: string;
    subCategoryId: string;
    nodeId: string;
    paperId: string;
    scorePercent: number;
  }) {
    return this.catalogRepository.saveLearningPathSkip(payload);
  }

  async listPublishedLearningPathOrganizers() {
    return this.catalogRepository.findPublishedLearningPathOrganizers();
  }

  async listPublishedSubCategories() {
    return this.catalogRepository.findPublishedSubCategories();
  }

  async listPublishedCountries() {
    return this.catalogRepository.findPublishedCountries();
  }

  async listPublishedAlphabetPractices(countryCode?: string) {
    return this.catalogRepository.findPublishedAlphabetPractices(countryCode);
  }

  async listPublishedReadingPractices(countryCode?: string) {
    return this.catalogRepository.findPublishedReadingPractices(countryCode);
  }

  async listUserAlphabetProgress(userId: string, practiceId?: string) {
    return this.catalogRepository.findUserAlphabetProgress(userId, practiceId);
  }

  async saveUserAlphabetProgress(payload: {
    userId: string;
    practiceId: string;
    completedCharacterIds?: string[];
    xpEarned?: number;
    reset?: boolean;
  }) {
    return this.catalogRepository.upsertUserAlphabetProgress(payload);
  }

  async listUserReadingProgress(userId: string) {
    return this.catalogRepository.findUserReadingProgress(userId);
  }

  async saveUserReadingProgress(payload: {
    userId: string;
    readingPracticeId: string;
    subCategoryId?: string;
    nodeId?: string;
    accuracyScore?: number;
    xpEarned?: number;
  }) {
    return this.catalogRepository.upsertUserReadingProgress(payload);
  }

  async listAllTheoryLessons(userId?: string) {
    return this.catalogRepository.findAllTheoryLessons(userId ?? '');
  }

  listTheoryReaderStates(userId: string, theoryId?: string) {
    return this.catalogRepository.listTheoryReaderStates(userId, theoryId ?? '');
  }

  saveTheoryReaderState(payload: {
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
    return this.catalogRepository.saveTheoryReaderState(payload);
  }

  async listPublishedVocabularyBanks(categoryId?: string, subCategoryId?: string) {
    return this.catalogRepository.findPublishedVocabularyBanks(categoryId, subCategoryId);
  }

  async listPublishedKanjiBanks(categoryId?: string, subCategoryId?: string) {
    return this.catalogRepository.findPublishedKanjiBanks(categoryId, subCategoryId);
  }

  async getEconomyWallet(userId: string) {
    return this.catalogRepository.getOrRefreshEconomyWallet(userId);
  }

  async getPublicSubscriptionPlans() {
    return this.catalogRepository.getPublicSubscriptionPlans();
  }

  async spendQuestionDiamonds(
    userId: string,
    isReplayPhase?: boolean,
    subCategoryId?: string,
    levelNumber?: number,
  ) {
    return this.catalogRepository.spendQuestionDiamonds(
      userId,
      Boolean(isReplayPhase),
      subCategoryId,
      levelNumber,
    );
  }

  async requestStudentPlanChange(userId: string, planId: string) {
    const result = await this.catalogRepository.requestStudentPlanChange(userId, planId);
    void this.getUserContact(userId).then((contact) => {
      if (!contact) return;
      const planName = String((result as Record<string, unknown>)?.planName ?? planId);
      void this.emailService
        .sendNotificationEmail(contact.email, contact.displayName, {
          category: 'PAYMENTS',
          title: `Your Knowmili plan is now ${planName}`,
          body: `Your subscription plan on Knowmili has been updated to ${planName}. Your updated benefits and daily diamond allowance are active immediately.`,
          actionUrl: `/${userId}/dashboard`,
        })
        .catch(() => undefined);
    });
    return result;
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
    const result = await this.catalogRepository.completeCardCheckout(payload);
    void this.getUserContact(payload.userId).then((contact) => {
      if (!contact) return;
      const planOrItem = String(result.planName || result.courseTitle || payload.planId || 'Knowmili Plan');
      const amountLabel = `$${Number(result.amountUsd ?? 0).toFixed(2)} USD`;
      void this.emailService
        .sendPaymentReceiptEmail(contact.email, contact.displayName, {
          title: `Payment confirmed for ${planOrItem}`,
          summary: `Thank you for your purchase! Your access to ${planOrItem} is now active on Knowmili.`,
          amountLabel,
          planOrItem,
          referenceId: String(result.receiptId ?? ''),
          details: [
            { label: 'Payment Method', value: `${String(result.cardBrand ?? 'Card')} •••• ${String(result.cardLast4 ?? '')}` },
            { label: 'Billing Cycle', value: String(result.billing ?? payload.billing) },
          ],
          ctaUrl: String(result.coursePath || `/${payload.userId}/dashboard`),
        })
        .catch(() => undefined);
    });
    return result;
  }

  listCourseDurationOffers(subCategoryId?: string) {
    return this.catalogRepository.listCourseDurationOffers(subCategoryId);
  }

  async listCourseSubscriptions(userId: string) {
    return this.catalogRepository.listCourseSubscriptions(userId);
  }

  listPriceDesk() {
    return this.catalogRepository.listPriceDesk();
  }

  savePriceDesk(rows: unknown) {
    return this.catalogRepository.savePriceDesk(rows);
  }

  listMarketingAds(placement?: string, plan?: string, includeInactive = false) {
    return this.catalogRepository.listMarketingAds(placement, plan, includeInactive);
  }

  saveMarketingAds(ads: unknown) {
    return this.catalogRepository.saveMarketingAds(ads);
  }

  listPublicSocial() {
    return this.catalogRepository.listPublicSocial();
  }

  listShopProducts(activeOnly = false) {
    return this.catalogRepository.listShopProducts(activeOnly);
  }

  saveShopProducts(products: unknown) {
    return this.catalogRepository.saveShopProducts(products);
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
    const result = await this.catalogRepository.purchaseShopProduct(payload);
    void this.getUserContact(payload.userId).then((contact) => {
      if (!contact) return;
      const rec = result as Record<string, unknown>;
      const productName = String(rec.productTitle ?? rec.productName ?? payload.productId);
      const amountUsd = Number(rec.amountUsd ?? 0);
      void this.emailService
        .sendPaymentReceiptEmail(contact.email, contact.displayName, {
          title: `Shop purchase confirmed: ${productName}`,
          summary: `Your Knowmili Shop order for ${productName} has been completed and credited to your account.`,
          amountLabel: amountUsd > 0 ? `$${amountUsd.toFixed(2)} USD` : 'Confirmed',
          planOrItem: productName,
          referenceId: String(rec.receiptId ?? ''),
          ctaUrl: `/${payload.userId}/dashboard/shop`,
        })
        .catch(() => undefined);
    });
    return result;
  }

  async deductUserHeart(payload: { userId: string; mistake?: Record<string, unknown> }) {
    return this.catalogRepository.deductUserHeart(payload);
  }

  async buyUserHeartsWithGems(payload: {
    userId: string;
    item: 'ONE_HEART' | 'FULL_REFILL' | 'UNLIMITED_24H' | 'STREAK_FREEZE';
  }) {
    const result = await this.catalogRepository.buyUserHeartsWithGems(payload);
    if (payload.item === 'STREAK_FREEZE' || payload.item === 'UNLIMITED_24H') {
      void this.getUserContact(payload.userId).then((contact) => {
        if (!contact) return;
        const isFreeze = payload.item === 'STREAK_FREEZE';
        void this.emailService
          .sendRewardClaimedEmail(
            contact.email,
            contact.displayName,
            isFreeze ? 'Streak Freeze Equipped!' : '24-Hour Unlimited Hearts Activated!',
            isFreeze
              ? 'Your Streak Freeze is now active and will automatically protect your Knowmili study streak if you miss a day.'
              : 'You now have 24 hours of Unlimited Hearts on Knowmili. Practice freely without losing hearts!',
          )
          .catch(() => undefined);
      });
    }
    return result;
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
    const result = await this.catalogRepository.rewardUserGems(payload);
    if (payload.reason === 'CHEST_CLAIM' || String(payload.claimKey ?? '').includes('daily-practice')) {
      void this.getUserContact(payload.userId).then((contact) => {
        if (!contact) return;
        void this.emailService
          .sendRewardClaimedEmail(
            contact.email,
            contact.displayName,
            'Practice Reward Chest Claimed!',
            'Awesome progress! You unlocked a Knowmili practice reward chest and your bonus gems/rewards have been added to your wallet.',
          )
          .catch(() => undefined);
      });
    }
    return result;
  }

  async updateUserDailyGoal(payload: {
    userId: string;
    dailyGoalTier: 'CASUAL' | 'REGULAR' | 'SERIOUS' | 'INTENSE';
    dailyGoalXp: number;
  }) {
    return this.catalogRepository.updateUserDailyGoal(payload);
  }

  async recordDailyStudyActivity(payload: { userId: string; xpEarned: number }) {
    return this.catalogRepository.recordDailyStudyActivity(payload);
  }

  async getHeartPracticeQuestions(userId: string) {
    return this.catalogRepository.getHeartPracticeQuestions(userId);
  }

  async completeHeartPracticeSession(payload: {
    userId: string;
    resolvedMistakeIds?: string[];
  }) {
    return this.catalogRepository.completeHeartPracticeSession(payload);
  }

  async getMistakesInbox(userId: string) {
    return this.catalogRepository.getMistakesInbox(userId);
  }

  async reviewMistakeSrs(payload: { userId: string; mistakeId: string; isCorrect: boolean }) {
    return this.catalogRepository.reviewMistakeSrs(payload);
  }

  async dismissMistakeFromInbox(userId: string, mistakeId: string) {
    return this.catalogRepository.dismissMistakeFromInbox(userId, mistakeId);
  }

  async getWeeklyLeaderboard(userId: string, tier?: string) {
    return this.catalogRepository.getWeeklyLeaderboard(userId, tier);
  }

  async updateLeaderboardOptIn(payload: { userId: string; optIn: boolean }) {
    return this.catalogRepository.updateLeaderboardOptIn(payload);
  }

  async getUserNotificationsFeed(userId: string) {
    return this.catalogRepository.getUserNotificationsFeed(userId);
  }

  async updateUserNotificationState(payload: {
    userId: string;
    action: string;
    notificationId?: string;
    notificationIds?: string[];
  }) {
    return this.catalogRepository.updateUserNotificationState(payload);
  }
}
