import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Public } from '@/common/decorators/public.decorator';
import { CatalogService } from './catalog.service';
import { CourseSummaryDto } from './dto/course-summary.dto';
import {
  BuyHeartsWithGemsDto,
  CompleteHeartPracticeDto,
  ConsumeQuestionDiamondsDto,
  DeductHeartDto,
  RecordDailyActivityDto,
  ReviewMistakeSrsDto,
  RewardGemsDto,
  CheckoutCardPaymentDto,
  ClaimDailyGemGiftDto,
  RemoveCourseBookmarkDto,
  PurchaseShopProductDto,
  SaveCourseBookmarkDto,
  SaveShopProductsDto,
  SaveMarketingAdsDto,
  SaveLearningPathSkipDto,
  SaveTheoryReaderDto,
  CourseTimeEventDto,
  SiteActivityEventDto,
  SwitchUserSubscriptionPlanDto,
  UpdateDailyGoalDto,
  UpdateLeaderboardOptInDto,
  UpdateUserNotificationStateDto,
  UpsertAlphabetProgressDto,
  UpsertReadingProgressDto,
  UpsertUserCourseDto,
} from './dto/user-course.dto';

@ApiTags('Catalog')
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Public()
  @Get('courses')
  @ApiOperation({
    summary: 'List published database-driven courses filtered optionally by country',
  })
  @ApiQuery({ name: 'countryCode', required: false, example: 'JP' })
  @ApiOkResponse({ type: [CourseSummaryDto] })
  async listCourses(@Query('countryCode') countryCode?: string): Promise<CourseSummaryDto[]> {
    return this.catalogService.listPublishedCourses(countryCode);
  }

  @Public()
  @Get('course-categories')
  @ApiOperation({ summary: 'List published course category cards filtered optionally by country' })
  @ApiQuery({ name: 'countryCode', required: false, example: 'JP' })
  async listCourseCategories(@Query('countryCode') countryCode?: string) {
    return this.catalogService.listPublishedCourseCategories(countryCode);
  }

  @Public()
  @Get('category-page')
  @ApiOperation({
    summary: 'Get published category page heading, welcome message, and sub-categories by route',
  })
  @ApiQuery({ name: 'route', required: true, example: '/jlpt-n3' })
  async getCategoryPage(@Query('route') route: string) {
    return this.catalogService.getPublishedCategoryPage(route ?? '/');
  }

  @Public()
  @Get('exam-levels')
  @ApiOperation({
    summary: 'List published level-wise exams for a sub-category card',
  })
  @ApiQuery({ name: 'subCategoryId', required: false })
  async listExamLevels(@Query('subCategoryId') subCategoryId?: string) {
    return this.catalogService.listPublishedExamLevels(subCategoryId);
  }

  @Public()
  @Get('user-courses')
  @ApiOperation({ summary: 'List courses started by a specific user' })
  @ApiQuery({ name: 'userId', required: true })
  async listUserCourses(@Query('userId') userId: string) {
    return this.catalogService.listUserStartedCourses(userId ?? 'guest');
  }

  @Public()
  @Get('course-access')
  @ApiOperation({ summary: 'Free-plan course limit and daily gems gift status' })
  @ApiQuery({ name: 'userId', required: true })
  getCourseAccess(@Query('userId') userId: string) {
    return this.catalogService.getFreeCourseAccess(userId ?? 'guest');
  }

  @Public()
  @Post('daily-gem-gift')
  @ApiOperation({ summary: 'Claim the Free plan daily 20 gem gift for the open course' })
  claimDailyGemGift(@Body() body: ClaimDailyGemGiftDto) {
    return this.catalogService.claimDailyGemGift(body.userId, body.subCategoryId);
  }

  @Public()
  @Get('daily-practice-rewards')
  @ApiOperation({ summary: 'Get 10-day monthly practice reward status for a user' })
  @ApiQuery({ name: 'userId', required: true })
  getDailyPracticeRewards(@Query('userId') userId: string) {
    return this.catalogService.getDailyPracticeRewards(userId ?? 'guest');
  }

  @Public()
  @Post('daily-practice-rewards/claim')
  @ApiOperation({ summary: 'Claim the next unlocked day in the 10-day monthly practice reward cycle' })
  claimDailyPracticeReward(@Body() body: ClaimDailyGemGiftDto) {
    return this.catalogService.claimDailyPracticeReward(body.userId, body.subCategoryId);
  }

  @Public()
  @Post('daily-practice-rewards/dismiss')
  @ApiOperation({ summary: 'Minimize/dismiss the 10-day practice reward popup and start 24h cooldown' })
  dismissDailyPracticeReward(@Body() body: ClaimDailyGemGiftDto) {
    return this.catalogService.dismissDailyPracticeReward(body.userId, body.subCategoryId);
  }

  @Public()
  @Get('practice-config')
  @ApiOperation({ summary: 'Get public Practice section configuration for User Dashboard' })
  getPracticeConfig() {
    return this.catalogService.getPracticeConfig();
  }

  @Public()
  @Get('course-time')
  @ApiOperation({ summary: 'Course clocks from the start of a course and each daily visit' })
  @ApiQuery({ name: 'userId', required: true })
  @ApiQuery({ name: 'dayKey', required: false })
  listCourseTime(@Query('userId') userId: string, @Query('dayKey') dayKey?: string) {
    return this.catalogService.listCourseTime(userId ?? '', dayKey);
  }

  @Public()
  @Post('course-time')
  @ApiOperation({ summary: 'Start, beat, or stop the clock for a course visit' })
  recordCourseTime(@Body() body: CourseTimeEventDto) {
    return this.catalogService.recordCourseTime(body);
  }

  @Public()
  @Get('site-activity')
  @ApiOperation({ summary: 'Website timer and daily activity from the first visit day' })
  @ApiQuery({ name: 'userId', required: true })
  @ApiQuery({ name: 'dayKey', required: false })
  listSiteActivity(@Query('userId') userId: string, @Query('dayKey') dayKey?: string) {
    return this.catalogService.listSiteActivity(userId ?? '', dayKey);
  }

  @Public()
  @Post('site-activity')
  @ApiOperation({ summary: 'Start, beat, change page, or record a question on the website timer' })
  recordSiteActivity(@Body() body: SiteActivityEventDto) {
    return this.catalogService.recordSiteActivity(body);
  }

  @Public()
  @Get('marketing/prices')
  @ApiOperation({ summary: 'Every subscription, course, and shop price with its discount' })
  listPriceDesk() {
    return this.catalogService.listPriceDesk();
  }

  @Public()
  @Put('marketing/prices')
  @ApiOperation({ summary: 'Save list prices and discounts for every billable price' })
  savePriceDesk(@Body() body: { rows?: unknown }) {
    return this.catalogService.savePriceDesk(body?.rows ?? []);
  }

  @Public()
  @Get('marketing/ads')
  @ApiOperation({ summary: 'Active ads for a page or the free-plan exam' })
  @ApiQuery({ name: 'placement', required: false })
  @ApiQuery({ name: 'plan', required: false })
  @ApiQuery({ name: 'all', required: false })
  listMarketingAds(
    @Query('placement') placement?: string,
    @Query('plan') plan?: string,
    @Query('all') all?: string,
  ) {
    return this.catalogService.listMarketingAds(placement, plan, all === '1');
  }

  @Public()
  @Put('marketing/ads')
  @ApiOperation({ summary: 'Save the ads manager list' })
  saveMarketingAds(@Body() body: SaveMarketingAdsDto) {
    return this.catalogService.saveMarketingAds(body.ads);
  }

  @Public()
  @Get('marketing/social')
  @ApiOperation({ summary: 'Published social profiles and posts' })
  listPublicSocial() {
    return this.catalogService.listPublicSocial();
  }

  @Public()
  @Get('shop/products')
  @ApiOperation({ summary: 'Shop products. Pass all=1 to include hidden products for admin.' })
  @ApiQuery({ name: 'all', required: false })
  listShopProducts(@Query('all') all?: string) {
    return this.catalogService.listShopProducts(all !== '1');
  }

  @Public()
  @Put('shop/products')
  @ApiOperation({ summary: 'Save the shop product list' })
  saveShopProducts(@Body() body: SaveShopProductsDto) {
    return this.catalogService.saveShopProducts(body.products);
  }

  @Public()
  @Post('shop/purchase')
  @ApiOperation({ summary: 'Buy one shop product with a card' })
  purchaseShopProduct(@Body() body: PurchaseShopProductDto) {
    return this.catalogService.purchaseShopProduct(body);
  }

  @Public()
  @Get('course-bookmarks')
  @ApiOperation({ summary: 'Courses a user saved to their dashboard bookmarks' })
  @ApiQuery({ name: 'userId', required: true })
  listCourseBookmarks(@Query('userId') userId: string) {
    return this.catalogService.listCourseBookmarks(userId ?? '');
  }

  @Public()
  @Put('course-bookmarks')
  @ApiOperation({ summary: 'Save a course to the user dashboard bookmarks' })
  saveCourseBookmark(@Body() body: SaveCourseBookmarkDto) {
    return this.catalogService.saveCourseBookmark(body);
  }

  @Public()
  @Delete('course-bookmarks')
  @ApiOperation({ summary: 'Remove a course from the user dashboard bookmarks' })
  removeCourseBookmark(@Body() body: RemoveCourseBookmarkDto) {
    return this.catalogService.removeCourseBookmark(body);
  }

  @Public()
  @Put('user-courses')
  @ApiOperation({ summary: 'Record or update a started course for a user' })
  async saveUserCourse(@Body() body: UpsertUserCourseDto) {
    return this.catalogService.saveUserStartedCourse(body);
  }

  @Public()
  @Get('sub-categories')
  @ApiOperation({
    summary: 'List all published sub-categories across published category pages',
  })
  async listSubCategories() {
    return this.catalogService.listPublishedSubCategories();
  }

  @Public()
  @Get('learning-paths')
  @ApiOperation({
    summary: 'List published learning paths (optionally filtered by subCategoryIds)',
  })
  @ApiQuery({ name: 'subCategoryIds', required: false })
  async listLearningPaths(@Query('subCategoryIds') subCategoryIds?: string) {
    const ids = subCategoryIds
      ? subCategoryIds
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined;
    return this.catalogService.listPublishedLearningPaths(ids);
  }

  @Public()
  @Get('learning-path-organizers')
  @ApiOperation({
    summary: 'List published Course Category connected sub-category learning path orders',
  })
  async listLearningPathOrganizers() {
    return this.catalogService.listPublishedLearningPathOrganizers();
  }

  @Public()
  @Get('public-exam-papers/:id')
  @ApiOperation({ summary: 'Load one published public exam paper for a skip exam' })
  async getPublicExamPaper(@Param('id') id: string) {
    return this.catalogService.getPublishedPublicExamPaper(id);
  }

  @Public()
  @Get('teacher-exam-papers')
  @ApiOperation({ summary: 'List published Full Exam papers issued by teachers' })
  @ApiQuery({ name: 'subCategoryId', required: false })
  async listTeacherExamPapers(@Query('subCategoryId') subCategoryId?: string) {
    return this.catalogService.listPublishedTeacherExamPapers(subCategoryId);
  }

  @Public()
  @Get('explore-menu')
  @ApiOperation({ summary: 'List the published Explore mega-menu tree' })
  async listExploreMenu() {
    return this.catalogService.listExploreMenu(true);
  }

  @Public()
  @Get('explore-page')
  @ApiOperation({ summary: 'Load one Explore path and the courses filtered for that path' })
  @ApiQuery({ name: 'path', required: true, example: '/explore/exam-practice/languages/japanese' })
  async getExplorePage(@Query('path') path: string) {
    return this.catalogService.getExplorePage(path ?? '/explore');
  }

  @Public()
  @Get('learning-path-skips')
  @ApiOperation({ summary: 'List skip-exam results for a student' })
  @ApiQuery({ name: 'userId', required: true })
  @ApiQuery({ name: 'subCategoryId', required: false })
  async listLearningPathSkips(
    @Query('userId') userId: string,
    @Query('subCategoryId') subCategoryId?: string,
  ) {
    return this.catalogService.listLearningPathSkips(userId ?? 'guest', subCategoryId);
  }

  @Public()
  @Put('learning-path-skips')
  @ApiOperation({ summary: 'Record a skip-exam score and unlock the next step when the pass mark is met' })
  async saveLearningPathSkip(@Body() body: SaveLearningPathSkipDto) {
    return this.catalogService.saveLearningPathSkip(body);
  }

  @Public()
  @Get('countries')
  @ApiOperation({ summary: 'List published destination countries and their lock state' })
  async listCountries() {
    return this.catalogService.listPublishedCountries();
  }

  @Public()
  @Get('foundation/alphabet-practice')
  @ApiOperation({ summary: 'List published Foundation Level Alphabet Practice sets' })
  @ApiQuery({ name: 'countryCode', required: false, example: 'JP' })
  async listFoundationAlphabet(@Query('countryCode') countryCode?: string) {
    return this.catalogService.listPublishedAlphabetPractices(countryCode);
  }

  @Public()
  @Get('foundation/reading-practice')
  @ApiOperation({ summary: 'List published Foundation Level Reading Practice passages' })
  @ApiQuery({ name: 'countryCode', required: false, example: 'JP' })
  async listFoundationReading(@Query('countryCode') countryCode?: string) {
    return this.catalogService.listPublishedReadingPractices(countryCode);
  }

  @Public()
  @Get('foundation/alphabet-progress')
  @ApiOperation({ summary: 'Get completed & locked alphabet characters for a user' })
  @ApiQuery({ name: 'userId', required: true })
  @ApiQuery({ name: 'practiceId', required: false })
  async getAlphabetProgress(
    @Query('userId') userId: string,
    @Query('practiceId') practiceId?: string,
  ) {
    return this.catalogService.listUserAlphabetProgress(userId ?? 'guest', practiceId);
  }

  @Public()
  @Put('foundation/alphabet-progress')
  @ApiOperation({ summary: 'Record completed & locked alphabet characters for a user' })
  async saveAlphabetProgress(@Body() body: UpsertAlphabetProgressDto) {
    return this.catalogService.saveUserAlphabetProgress(body);
  }

  @Public()
  @Get('foundation/reading-progress')
  @ApiOperation({ summary: 'Get completed voice reading practice sessions for a user' })
  @ApiQuery({ name: 'userId', required: true })
  async getReadingProgress(@Query('userId') userId: string) {
    return this.catalogService.listUserReadingProgress(userId ?? 'guest');
  }

  @Public()
  @Put('foundation/reading-progress')
  @ApiOperation({ summary: 'Record completed voice reading practice session for a user' })
  async saveReadingProgress(@Body() body: UpsertReadingProgressDto) {
    return this.catalogService.saveUserReadingProgress(body);
  }

  @Public()
  @Get('theory')
  @ApiOperation({ summary: 'List available theory lessons and question theory guides' })
  @ApiQuery({ name: 'userId', required: false })
  async listTheoryLessons(@Query('userId') userId?: string) {
    return this.catalogService.listAllTheoryLessons(userId);
  }

  @Public()
  @Get('theory-reader')
  @ApiOperation({ summary: 'Saved highlights, comments, and remember notes for theory chapters' })
  @ApiQuery({ name: 'userId', required: true })
  @ApiQuery({ name: 'theoryId', required: false })
  listTheoryReader(@Query('userId') userId: string, @Query('theoryId') theoryId?: string) {
    return this.catalogService.listTheoryReaderStates(userId ?? '', theoryId);
  }

  @Public()
  @Put('theory-reader')
  @ApiOperation({ summary: 'Save theory highlights, comments, remember notes, and reading position' })
  saveTheoryReader(@Body() body: SaveTheoryReaderDto) {
    return this.catalogService.saveTheoryReaderState(body);
  }

  @Public()
  @Get('vocabulary-banks')
  @ApiOperation({ summary: 'List published multi-topic Vocabulary Banks' })
  @ApiQuery({ name: 'categoryId', required: false })
  @ApiQuery({ name: 'subCategoryId', required: false })
  async listVocabularyBanks(
    @Query('categoryId') categoryId?: string,
    @Query('subCategoryId') subCategoryId?: string,
  ) {
    return this.catalogService.listPublishedVocabularyBanks(categoryId, subCategoryId);
  }

  @Public()
  @Get('kanji-banks')
  @ApiOperation({ summary: 'List published thematic multi-chapter Kanji Banks' })
  @ApiQuery({ name: 'categoryId', required: false })
  @ApiQuery({ name: 'subCategoryId', required: false })
  async listKanjiBanks(
    @Query('categoryId') categoryId?: string,
    @Query('subCategoryId') subCategoryId?: string,
  ) {
    return this.catalogService.listPublishedKanjiBanks(categoryId, subCategoryId);
  }

  @Public()
  @Get('economy/wallet')
  @ApiOperation({
    summary: 'Get user live Hearts (with timestamp auto-refill), Gems balance, and Economy rules',
  })
  @ApiQuery({ name: 'userId', required: true })
  async getEconomyWallet(@Query('userId') userId: string) {
    return this.catalogService.getEconomyWallet(userId ?? 'guest');
  }

  @Public()
  @Get('subscriptions/plans')
  @ApiOperation({
    summary: 'Public pricing plans shared by the admin subscription studio and the student app',
  })
  async getSubscriptionPlans() {
    return this.catalogService.getPublicSubscriptionPlans();
  }

  @Public()
  @Post('subscriptions/switch')
  @ApiOperation({
    summary:
      'Student switches plan instantly, or files a pending request when admin requires manual approval',
  })
  async switchSubscription(@Body() body: SwitchUserSubscriptionPlanDto) {
    return this.catalogService.requestStudentPlanChange(body.userId, body.planId);
  }

  @Public()
  @Post('payments/checkout')
  @ApiOperation({
    summary:
      'Pay by card for a plan and selected course, then activate the plan and start that course',
  })
  async checkoutCard(@Body() body: CheckoutCardPaymentDto) {
    return this.catalogService.completeCardCheckout(body);
  }

  @Public()
  @Get('course-duration-offers')
  @ApiOperation({ summary: 'Duration prices for buying one course' })
  @ApiQuery({ name: 'subCategoryId', required: false })
  listCourseDurationOffers(@Query('subCategoryId') subCategoryId?: string) {
    return this.catalogService.listCourseDurationOffers(subCategoryId);
  }

  @Public()
  @Get('course-subscriptions')
  @ApiOperation({
    summary: 'Course subscriptions that unlock every level of a course on its own',
  })
  @ApiQuery({ name: 'userId', required: false })
  async listCourseSubscriptions(@Query('userId') userId?: string) {
    return this.catalogService.listCourseSubscriptions(userId ?? '');
  }

  @Public()
  @Post('economy/spend-question')
  @ApiOperation({
    summary:
      'Spend welcome free questions first, then Diamonds, using the student current plan cost',
  })
  async spendQuestion(@Body() body: ConsumeQuestionDiamondsDto) {
    return this.catalogService.spendQuestionDiamonds(
      body.userId,
      body.isReplayPhase,
      body.subCategoryId,
      body.levelNumber,
    );
  }

  @Public()
  @Post('economy/deduct-heart')
  @ApiOperation({
    summary: 'Deduct 1 Heart on wrong answer and optionally record the missed question for review',
  })
  async deductHeart(@Body() body: DeductHeartDto) {
    return this.catalogService.deductUserHeart(body);
  }

  @Public()
  @Post('economy/buy-hearts')
  @ApiOperation({
    summary: 'Spend Gems to refill +1 Heart, Full Hearts, or 24-hour Unlimited Hearts shield',
  })
  async buyHearts(@Body() body: BuyHeartsWithGemsDto) {
    return this.catalogService.buyUserHeartsWithGems(body);
  }

  @Public()
  @Post('economy/reward-gems')
  @ApiOperation({ summary: 'Award Gems for completing a lesson, perfect run, or claiming a chest' })
  async rewardGems(@Body() body: RewardGemsDto) {
    return this.catalogService.rewardUserGems(body);
  }

  @Public()
  @Get('economy/practice-questions')
  @ApiOperation({
    summary: 'Get mistake-review or foundational practice questions to earn +1 Heart',
  })
  @ApiQuery({ name: 'userId', required: true })
  async getHeartPracticeQuestions(@Query('userId') userId: string) {
    return this.catalogService.getHeartPracticeQuestions(userId ?? 'guest');
  }

  @Public()
  @Post('economy/complete-practice')
  @ApiOperation({
    summary: 'Complete a Practice-for-Hearts session, granting +1 Heart and advancing Spaced Repetition',
  })
  async completeHeartPractice(@Body() body: CompleteHeartPracticeDto) {
    return this.catalogService.completeHeartPracticeSession(body);
  }

  @Public()
  @Get('economy/mistakes-inbox')
  @ApiOperation({
    summary: 'Get user Personal Mistakes Inbox, Weak Words shelf, and Spaced Repetition schedule',
  })
  @ApiQuery({ name: 'userId', required: true })
  async getMistakesInbox(@Query('userId') userId: string) {
    return this.catalogService.getMistakesInbox(userId ?? 'guest');
  }

  @Public()
  @Post('economy/review-mistake')
  @ApiOperation({
    summary: 'Record a Spaced Repetition review outcome (advance box or reset on miss)',
  })
  async reviewMistake(@Body() body: ReviewMistakeSrsDto) {
    return this.catalogService.reviewMistakeSrs(body);
  }

  @Public()
  @Delete('economy/mistakes-inbox/:id')
  @ApiOperation({ summary: 'Dismiss or remove an item from the Personal Mistakes Inbox' })
  async dismissMistake(@Param('id') id: string, @Query('userId') userId: string) {
    return this.catalogService.dismissMistakeFromInbox(userId ?? 'guest', id);
  }

  @Public()
  @Put('economy/daily-goal')
  @ApiOperation({
    summary: 'Update user Daily XP Goal tier (10 Casual / 20 Regular / 50 Serious / 100 Intense)',
  })
  async updateDailyGoal(@Body() body: UpdateDailyGoalDto) {
    return this.catalogService.updateUserDailyGoal(body);
  }

  @Public()
  @Post('economy/record-activity')
  @ApiOperation({
    summary: 'Record earned XP toward today Daily Goal and ignite today Daily Flame Streak',
  })
  async recordDailyActivity(@Body() body: RecordDailyActivityDto) {
    return this.catalogService.recordDailyStudyActivity(body);
  }

  @Public()
  @Get('leaderboards')
  @ApiOperation({
    summary:
      'Get live 5-League Weekly Leaderboard standings (Bronze, Silver, Gold, Sapphire, Diamond) with Top 10 Promotion Zone',
  })
  @ApiQuery({ name: 'userId', required: true })
  @ApiQuery({ name: 'tier', required: false })
  async getWeeklyLeaderboard(
    @Query('userId') userId: string,
    @Query('tier') tier?: string,
  ) {
    return this.catalogService.getWeeklyLeaderboard(userId ?? 'guest', tier);
  }

  @Public()
  @Put('leaderboards/opt-in')
  @ApiOperation({ summary: 'Toggle student public Weekly Leaderboard participation' })
  async updateLeaderboardOptIn(@Body() body: UpdateLeaderboardOptInDto) {
    return this.catalogService.updateLeaderboardOptIn(body);
  }

  @Public()
  @Get('notifications')
  @ApiOperation({
    summary:
      'Get live admin-controlled student notifications feed (Navbar Bell Dropdown, Dashboard Card, and Top Sticky Banners)',
  })
  @ApiQuery({ name: 'userId', required: true })
  async getUserNotifications(@Query('userId') userId: string) {
    return this.catalogService.getUserNotificationsFeed(userId ?? 'guest');
  }

  @Public()
  @Post('notifications/state')
  @ApiOperation({
    summary: 'Record student notification read, click, dismiss, clear-all, or restore actions',
  })
  async updateUserNotificationState(@Body() body: UpdateUserNotificationStateDto) {
    return this.catalogService.updateUserNotificationState(body);
  }
}
