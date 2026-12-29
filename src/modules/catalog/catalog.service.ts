import { Injectable } from '@nestjs/common';
import { CatalogRepository } from './catalog.repository';
import type { CourseSummaryDto } from './dto/course-summary.dto';

@Injectable()
export class CatalogService {
  constructor(private readonly catalogRepository: CatalogRepository) {}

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
    return this.catalogRepository.upsertUserStartedCourse(payload);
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
    return this.catalogRepository.requestStudentPlanChange(userId, planId);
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
    return this.catalogRepository.completeCardCheckout(payload);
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

  purchaseShopProduct(payload: {
    userId: string;
    productId: string;
    lessonId?: string;
    cardholderName: string;
    cardNumber: string;
    expiry: string;
    cvc: string;
  }) {
    return this.catalogRepository.purchaseShopProduct(payload);
  }

  async deductUserHeart(payload: { userId: string; mistake?: Record<string, unknown> }) {
    return this.catalogRepository.deductUserHeart(payload);
  }

  async buyUserHeartsWithGems(payload: {
    userId: string;
    item: 'ONE_HEART' | 'FULL_REFILL' | 'UNLIMITED_24H' | 'STREAK_FREEZE';
  }) {
    return this.catalogRepository.buyUserHeartsWithGems(payload);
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
    return this.catalogRepository.rewardUserGems(payload);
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
