import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '@/common/decorators/public.decorator';
import { AdminService } from './admin.service';
import {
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
  ApplySubscriptionBenefitsDto,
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
  SaveSystemSettingsDto,
  SaveEmailCampaignDto,
  SaveSocialConfigDto,
  SendEmailCampaignDto,
  RemoveSystemUserDto,
  SaveExploreMenuItemDto,
  SaveWrongAnswerConfigDto,
  UpdateAdminUserDto,
  UpdateCountryDto,
  UpdateCourseCategoryDto,
  UpdateCourseDto,
  UpdateNotificationCampaignStatusDto,
  UpdateUserLeagueTierDto,
} from './dto/admin.dto';

@ApiTags('Admin')
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Public()
  @Get('overview')
  @ApiOperation({ summary: 'Get real database-backed admin dashboard statistics' })
  getOverview() {
    return this.adminService.getOverview();
  }

  @Public()
  @Get('activities')
  @ApiOperation({ summary: 'List real admin audit activity' })
  listActivities(@Query('limit') limit?: string) {
    const parsed = Number(limit);
    return this.adminService.listRecentActivities(Number.isFinite(parsed) ? parsed : 80);
  }

  @Public()
  @Get('students/:userId')
  @ApiOperation({ summary: 'Full study record for one user' })
  getStudentDetail(@Param('userId') userId: string) {
    return this.adminService.getStudentDetail(userId);
  }

  @Public()
  @Get('analytics')
  @ApiOperation({ summary: 'Learning, student, content, and course analytics from live data' })
  getAnalytics() {
    return this.adminService.getPlatformAnalytics();
  }

  @Public()
  @Get('courses')
  @ApiOperation({ summary: 'List all admin courses' })
  listCourses() {
    return this.adminService.listCourses();
  }

  @Public()
  @Post('courses')
  @ApiOperation({ summary: 'Create a new database-driven course' })
  createCourse(@Body() dto: CreateCourseDto) {
    return this.adminService.createCourse(dto);
  }

  @Public()
  @Patch('courses/:id')
  @ApiOperation({ summary: 'Update an existing course or its publication status' })
  updateCourse(@Param('id') id: string, @Body() dto: UpdateCourseDto) {
    return this.adminService.updateCourse(id, dto);
  }

  @Public()
  @Post('courses/:id/duplicate')
  @ApiOperation({ summary: 'Duplicate a course as a DRAFT' })
  duplicateCourse(@Param('id') id: string) {
    return this.adminService.duplicateCourse(id);
  }

  @Public()
  @Delete('courses/:id')
  @ApiOperation({ summary: 'Delete a course from the database' })
  deleteCourse(@Param('id') id: string) {
    return this.adminService.deleteCourse(id);
  }

  @Public()
  @Get('course-categories')
  @ApiOperation({ summary: 'List all course category cards' })
  listCourseCategories() {
    return this.adminService.listCourseCategories();
  }

  @Public()
  @Post('course-categories')
  @ApiOperation({ summary: 'Create a custom course category card' })
  createCourseCategory(@Body() dto: CreateCourseCategoryDto) {
    return this.adminService.createCourseCategory(dto);
  }

  @Public()
  @Patch('course-categories/:id')
  @ApiOperation({ summary: 'Update a course category card' })
  updateCourseCategory(@Param('id') id: string, @Body() dto: UpdateCourseCategoryDto) {
    return this.adminService.updateCourseCategory(id, dto);
  }

  @Public()
  @Delete('course-categories/:id')
  @ApiOperation({ summary: 'Delete a course category card' })
  deleteCourseCategory(@Param('id') id: string) {
    return this.adminService.deleteCourseCategory(id);
  }

  @Public()
  @Get('category-pages')
  @ApiOperation({ summary: 'List all configured category target pages & sub-categories' })
  listCategoryPages() {
    return this.adminService.listCategoryPages();
  }

  @Public()
  @Put('category-pages')
  @ApiOperation({ summary: 'Save welcome message, heading, and sub-category cards for a route' })
  saveCategoryPage(@Body() dto: SaveCategoryPageDto) {
    return this.adminService.saveCategoryPage(dto);
  }

  @Public()
  @Delete('category-pages/:id')
  @ApiOperation({ summary: 'Delete a configured category page' })
  deleteCategoryPage(@Param('id') id: string) {
    return this.adminService.deleteCategoryPage(id);
  }

  @Public()
  @Get('questions')
  @ApiOperation({ summary: 'List all questions in the central question bank' })
  listQuestions() {
    return this.adminService.listQuestions();
  }

  @Public()
  @Post('questions')
  @ApiOperation({ summary: 'Create a new question in the central question bank' })
  createQuestion(@Body() dto: CreateQuestionDto) {
    return this.adminService.createQuestion(dto);
  }

  @Public()
  @Get('theory')
  @ApiOperation({ summary: 'List all theory library records' })
  listTheory() {
    return this.adminService.listTheory();
  }

  @Public()
  @Post('theory')
  @ApiOperation({ summary: 'Create a new theory record' })
  createTheory(@Body() dto: CreateTheoryDto) {
    return this.adminService.createTheory(dto);
  }

  @Public()
  @Put('theory')
  @ApiOperation({ summary: 'Create or update a rich Course Category / Sub-Category theory document' })
  saveTheory(@Body() dto: CreateTheoryDto) {
    return this.adminService.saveTheory(dto);
  }

  @Public()
  @Delete('theory/:id')
  @ApiOperation({ summary: 'Delete a theory document' })
  deleteTheory(@Param('id') id: string) {
    return this.adminService.deleteTheory(id);
  }

  @Public()
  @Get('game-sequences')
  @ApiOperation({ summary: 'List all configured game lesson sequences' })
  listGameSequences() {
    return this.adminService.listGameSequences();
  }

  @Public()
  @Post('game-sequences')
  @ApiOperation({ summary: 'Save a lesson sequence and wrong-answer behavior configuration' })
  saveGameSequence(@Body() dto: SaveGameSequenceDto) {
    return this.adminService.saveGameSequence(dto);
  }

  @Public()
  @Get('course-durations')
  @ApiOperation({ summary: 'Course duration plans, question-time estimates, and course prices' })
  listCourseDurations() {
    return this.adminService.listCourseDurations();
  }

  @Public()
  @Put('course-durations')
  @ApiOperation({ summary: 'Save duration options and prices for one course' })
  saveCourseDuration(@Body() dto: SaveCourseDurationDto) {
    return this.adminService.saveCourseDuration(dto);
  }

  @Public()
  @Get('exam-levels')
  @ApiOperation({ summary: 'List all level-wise exams for sub-category cards' })
  listExamLevels(@Query('subCategoryId') subCategoryId?: string) {
    return this.adminService.listExamLevels(subCategoryId);
  }

  @Public()
  @Put('exam-levels')
  @ApiOperation({ summary: 'Create or update a level-wise exam and its questions' })
  saveExamLevel(@Body() dto: SaveExamLevelDto) {
    return this.adminService.saveExamLevel(dto);
  }

  @Public()
  @Delete('exam-levels/:id')
  @ApiOperation({ summary: 'Delete an exam level' })
  deleteExamLevel(@Param('id') id: string) {
    return this.adminService.deleteExamLevel(id);
  }

  @Public()
  @Get('public-exam-papers')
  @ApiOperation({ summary: 'List public exam papers by exam kind and paper type' })
  listPublicExamPapers(
    @Query('examKind') examKind?: string,
    @Query('paperType') paperType?: string,
    @Query('countryCode') countryCode?: string,
    @Query('categoryId') categoryId?: string,
    @Query('subCategoryId') subCategoryId?: string,
  ) {
    return this.adminService.listPublicExamPapers(
      examKind,
      paperType,
      countryCode,
      categoryId,
      subCategoryId,
    );
  }

  @Public()
  @Post('public-exam-papers')
  @ApiOperation({ summary: 'Add a public exam paper under one exam kind and paper type' })
  savePublicExamPaper(@Body() dto: SavePublicExamPaperDto) {
    return this.adminService.savePublicExamPaper(dto);
  }

  @Public()
  @Delete('public-exam-papers/:id')
  @ApiOperation({ summary: 'Delete a public exam paper' })
  deletePublicExamPaper(@Param('id') id: string) {
    return this.adminService.deletePublicExamPaper(id);
  }

  @Public()
  @Get('public-exam-merges')
  @ApiOperation({ summary: 'List merged public exam papers (Exam Merge Order)' })
  listPublicExamMerges() {
    return this.adminService.listPublicExamMerges();
  }

  @Public()
  @Post('public-exam-merges')
  @ApiOperation({ summary: 'Create or update a merged public exam paper' })
  savePublicExamMerge(@Body() dto: Record<string, unknown>) {
    return this.adminService.savePublicExamMerge(dto);
  }

  @Public()
  @Delete('public-exam-merges/:id')
  @ApiOperation({ summary: 'Delete a merged public exam paper' })
  deletePublicExamMerge(@Param('id') id: string) {
    return this.adminService.deletePublicExamMerge(id);
  }

  @Public()
  @Get('practice-config')
  @ApiOperation({ summary: 'Get User Dashboard Practice section configuration' })
  getPracticeConfig() {
    return this.adminService.getPracticeConfig();
  }

  @Public()
  @Put('practice-config')
  @ApiOperation({ summary: 'Save User Dashboard Practice section configuration' })
  savePracticeConfig(@Body() dto: Record<string, unknown>) {
    return this.adminService.savePracticeConfig(dto);
  }

  @Public()
  @Get('explore-menu')
  @ApiOperation({ summary: 'List every Explore menu item for admin editing' })
  listExploreMenu() {
    return this.adminService.listExploreMenu();
  }

  @Public()
  @Put('explore-menu')
  @ApiOperation({ summary: 'Create or update one Explore menu item, path, and page filter' })
  saveExploreMenuItem(@Body() dto: SaveExploreMenuItemDto) {
    return this.adminService.saveExploreMenuItem(dto);
  }

  @Public()
  @Delete('explore-menu/:id')
  @ApiOperation({ summary: 'Delete an Explore menu item and its child items' })
  deleteExploreMenuItem(@Param('id') id: string) {
    return this.adminService.deleteExploreMenuItem(id);
  }

  @Public()
  @Get('course-contents')
  @ApiOperation({ summary: 'Load course content for a country, course, and sub-category' })
  getCourseContent(
    @Query('countryCode') countryCode?: string,
    @Query('categoryId') categoryId?: string,
    @Query('subCategoryId') subCategoryId?: string,
  ) {
    return this.adminService.getCourseContent(countryCode, categoryId, subCategoryId);
  }

  @Public()
  @Put('course-contents')
  @ApiOperation({ summary: 'Save the full course content book for one sub-category' })
  saveCourseContent(@Body() dto: SaveCourseContentDto) {
    return this.adminService.saveCourseContent(dto);
  }

  @Public()
  @Delete('course-contents/:id')
  @ApiOperation({ summary: 'Delete saved course content' })
  deleteCourseContent(@Param('id') id: string) {
    return this.adminService.deleteCourseContent(id);
  }

  @Public()
  @Get('course-content-json-drive')
  @ApiOperation({ summary: 'Read the saved Google Drive path for course content JSON files' })
  getCourseContentJsonDrivePath() {
    return this.adminService.getCourseContentJsonDrivePath();
  }

  @Public()
  @Put('course-content-json-drive')
  @ApiOperation({ summary: 'Save or change the Google Drive path for course content JSON files' })
  saveCourseContentJsonDrivePath(@Body() dto: SaveExamJsonDrivePathDto) {
    return this.adminService.saveCourseContentJsonDrivePath(dto);
  }

  @Public()
  @Post('course-content-json-drive/save-file')
  @ApiOperation({ summary: 'Save a course content JSON file to the configured Google Drive path' })
  saveCourseContentJsonFile(@Body() dto: SaveExamJsonFileDto) {
    return this.adminService.saveCourseContentJsonFile(dto);
  }

  @Public()
  @Put('exam-levels/question-theory')
  @ApiOperation({ summary: 'Save rich theory document (paragraphs, tables) for an exam question' })
  saveQuestionTheory(@Body() dto: SaveQuestionTheoryDto) {
    return this.adminService.saveQuestionTheory(dto);
  }

  @Public()
  @Get('exam-json-drive')
  @ApiOperation({ summary: 'Read the saved Google Drive path for exam JSON files' })
  getExamJsonDrivePath() {
    return this.adminService.getExamJsonDrivePath();
  }

  @Public()
  @Put('exam-json-drive')
  @ApiOperation({ summary: 'Save or change the Google Drive path for exam JSON files' })
  saveExamJsonDrivePath(@Body() dto: SaveExamJsonDrivePathDto) {
    return this.adminService.saveExamJsonDrivePath(dto);
  }

  @Public()
  @Post('exam-json-drive/save-file')
  @ApiOperation({ summary: 'Save an exam JSON file to the configured Google Drive path' })
  saveExamJsonFile(@Body() dto: SaveExamJsonFileDto) {
    return this.adminService.saveExamJsonFile(dto);
  }

  @Public()
  @Get('learning-paths')
  @ApiOperation({ summary: 'List all learning paths and path templates' })
  listLearningPaths() {
    return this.adminService.listLearningPaths();
  }

  @Public()
  @Put('learning-paths')
  @ApiOperation({ summary: 'Create or update a learning path or template' })
  saveLearningPath(@Body() dto: SaveLearningPathDto) {
    return this.adminService.saveLearningPath(dto);
  }

  @Public()
  @Delete('learning-paths/:id')
  @ApiOperation({ summary: 'Delete a learning path or template' })
  deleteLearningPath(@Param('id') id: string) {
    return this.adminService.deleteLearningPath(id);
  }

  @Public()
  @Get('game-icons')
  @ApiOperation({ summary: 'List custom game icons' })
  listGameIcons() {
    return this.adminService.listGameIcons();
  }

  @Public()
  @Put('game-icons/:gameId')
  @ApiOperation({ summary: 'Save custom icon image for a game' })
  saveGameIcon(@Param('gameId') gameId: string, @Body() body: { iconDataUrl?: string }) {
    return this.adminService.saveGameIcon(gameId, String(body?.iconDataUrl ?? ''));
  }

  @Public()
  @Delete('game-icons/:gameId')
  @ApiOperation({ summary: 'Reset custom icon image for a game' })
  deleteGameIcon(@Param('gameId') gameId: string) {
    return this.adminService.deleteGameIcon(gameId);
  }

  @Public()
  @Get('game-coming-soon')
  @ApiOperation({ summary: 'List coming-soon locked games' })
  listGameComingSoon() {
    return this.adminService.listGameComingSoon();
  }

  @Public()
  @Put('game-coming-soon/:gameId')
  @ApiOperation({ summary: 'Set coming-soon lock state for a game' })
  setGameComingSoon(@Param('gameId') gameId: string, @Body() body: { locked?: boolean }) {
    return this.adminService.setGameComingSoon(gameId, Boolean(body?.locked));
  }

  @Public()
  @Get('direct-marketing')
  @ApiOperation({ summary: 'List direct marketing property ad campaigns' })
  listDirectMarketing() {
    return this.adminService.listDirectMarketing();
  }

  @Public()
  @Put('direct-marketing')
  @ApiOperation({ summary: 'Create or update a direct marketing campaign' })
  saveDirectMarketing(@Body() body: Record<string, unknown>) {
    return this.adminService.saveDirectMarketing(body);
  }

  @Public()
  @Delete('direct-marketing/:id')
  @ApiOperation({ summary: 'Delete a direct marketing campaign' })
  deleteDirectMarketing(@Param('id') id: string) {
    return this.adminService.deleteDirectMarketing(id);
  }

  @Public()
  @Post('direct-marketing/fetch-properties')
  @ApiOperation({ summary: 'Fetch property listings from an external URL' })
  fetchDirectMarketingProperties(@Body() body: { url?: string }) {
    return this.adminService.fetchDirectMarketingProperties(String(body?.url ?? ''));
  }

  @Public()
  @Get('email-marketing/subscribers')
  @ApiOperation({ summary: 'List all registered user emails for email marketing' })
  listEmailMarketingSubscribers() {
    return this.adminService.listEmailMarketingSubscribers();
  }

  @Public()
  @Get('email-marketing/campaigns')
  @ApiOperation({ summary: 'List email marketing campaigns' })
  listEmailMarketingCampaigns() {
    return this.adminService.listEmailMarketingCampaigns();
  }

  @Public()
  @Post('email-marketing/campaigns')
  @ApiOperation({ summary: 'Create or send an email marketing campaign' })
  saveEmailMarketingCampaign(@Body() body: Record<string, unknown>) {
    return this.adminService.saveEmailMarketingCampaign(body);
  }

  @Public()
  @Delete('email-marketing/campaigns/:id')
  @ApiOperation({ summary: 'Delete an email marketing campaign' })
  deleteEmailMarketingCampaign(@Param('id') id: string) {
    return this.adminService.deleteEmailMarketingCampaign(id);
  }

  @Public()
  @Get('email-marketing/api-key')
  @ApiOperation({ summary: 'Get email marketing external API key' })
  getEmailMarketingApiKey() {
    return this.adminService.getEmailMarketingApiKey();
  }

  @Public()
  @Post('email-marketing/api-key/regenerate')
  @ApiOperation({ summary: 'Regenerate email marketing external API key' })
  regenerateEmailMarketingApiKey() {
    return this.adminService.regenerateEmailMarketingApiKey();
  }

  @Public()
  @Get('email-marketing/external-export')
  @ApiOperation({ summary: 'Export registered users & emails for external websites using API key' })
  exportEmailMarketingSubscribers(@Query('apiKey') apiKey?: string) {
    return this.adminService.exportEmailMarketingSubscribers(String(apiKey ?? ''));
  }

  @Public()
  @Get('global-space-plans')
  @ApiOperation({ summary: 'Get Knowmili Global Space subscription plans' })
  getGlobalSpacePlans() {
    return this.adminService.getGlobalSpacePlans();
  }

  @Public()
  @Put('global-space-plans')
  @ApiOperation({ summary: 'Save Knowmili Global Space subscription plans' })
  saveGlobalSpacePlans(@Body() body: { plans?: unknown[] }) {
    return this.adminService.saveGlobalSpacePlans(body?.plans ?? []);
  }

  @Public()
  @Get('custom-games')
  @ApiOperation({ summary: 'List custom admin-created games' })
  listCustomGames() {
    return this.adminService.listCustomGames();
  }

  @Public()
  @Post('custom-games')
  @ApiOperation({ summary: 'Create a custom game with code and course binding' })
  createCustomGame(@Body() body: Record<string, unknown>) {
    return this.adminService.createCustomGame(body);
  }

  @Public()
  @Delete('custom-games/:id')
  @ApiOperation({ summary: 'Delete a custom game' })
  deleteCustomGame(@Param('id') id: string) {
    return this.adminService.deleteCustomGame(id);
  }

  @Public()
  @Get('recycle-bin')
  @ApiOperation({ summary: 'List all items in the admin recycle bin' })
  listRecycleBin() {
    return this.adminService.listRecycleBin();
  }

  @Public()
  @Post('recycle-bin/:id/restore')
  @ApiOperation({ summary: 'Restore an item from the recycle bin' })
  restoreFromRecycleBin(@Param('id') id: string) {
    return this.adminService.restoreFromRecycleBin(id);
  }

  @Public()
  @Delete('recycle-bin/:id')
  @ApiOperation({ summary: 'Permanently delete an item from the recycle bin' })
  permanentlyDeleteFromRecycleBin(@Param('id') id: string) {
    return this.adminService.permanentlyDeleteFromRecycleBin(id);
  }

  @Public()
  @Get('learning-path-organizers')
  @ApiOperation({
    summary: 'List Course Category learning path connecting orders across sub-categories',
  })
  listLearningPathOrganizers() {
    return this.adminService.listLearningPathOrganizers();
  }

  @Public()
  @Put('learning-path-organizers')
  @ApiOperation({
    summary: 'Save Course Category sub-category learning path connecting order',
  })
  saveLearningPathOrganizer(@Body() dto: SaveLearningPathOrganizerDto) {
    return this.adminService.saveLearningPathOrganizer(dto);
  }

  @Public()
  @Delete('learning-path-organizers/:id')
  @ApiOperation({ summary: 'Delete a Course Category learning path organizer configuration' })
  deleteLearningPathOrganizer(@Param('id') id: string) {
    return this.adminService.deleteLearningPathOrganizer(id);
  }

  @Public()
  @Get('user-management')
  @ApiOperation({ summary: 'Every account, with OTP status, approval, and progress' })
  listUserManagement() {
    return this.adminService.listUserManagement();
  }

  @Public()
  @Post('user-management/:userId/approve')
  @ApiOperation({ summary: 'Approve a pending user and clear the email OTP' })
  approveUser(@Param('userId') userId: string) {
    return this.adminService.approveUser(userId);
  }

  @Public()
  @Get('users')
  @ApiOperation({ summary: 'List registered students or staff/teacher accounts' })
  listUsers(@Query('group') group?: 'students' | 'staff') {
    return this.adminService.listUsers(group);
  }

  @Public()
  @Post('users')
  @ApiOperation({ summary: 'Create a staff, teacher, or student account' })
  createUser(@Body() dto: CreateAdminUserDto) {
    return this.adminService.createUser(dto);
  }

  @Public()
  @Patch('users/:id')
  @ApiOperation({ summary: 'Update user role, track, locale, or active status' })
  updateUser(@Param('id') id: string, @Body() dto: UpdateAdminUserDto) {
    return this.adminService.updateUser(id, dto);
  }

  @Public()
  @Delete('users/:id')
  @ApiOperation({ summary: 'Delete a user account' })
  deleteUser(@Param('id') id: string) {
    return this.adminService.deleteUser(id);
  }

  @Public()
  @Get('enrollments')
  @ApiOperation({ summary: 'List all student course enrollments and XP progress' })
  listStudentEnrollments() {
    return this.adminService.listStudentEnrollments();
  }

  @Public()
  @Post('enrollments/:id/reset')
  @ApiOperation({ summary: 'Reset a student course enrollment progress to Level 1' })
  resetStudentEnrollment(@Param('id') id: string) {
    return this.adminService.resetStudentEnrollment(id);
  }

  @Public()
  @Get('staff-invitations')
  @ApiOperation({ summary: 'List staff & teacher invitations' })
  listStaffInvitations() {
    return this.adminService.listStaffInvitations();
  }

  @Public()
  @Post('staff-invitations')
  @ApiOperation({ summary: 'Create a time-limited staff/teacher invitation' })
  createStaffInvitation(@Body() dto: CreateStaffInvitationDto) {
    return this.adminService.createStaffInvitation(dto);
  }

  @Public()
  @Patch('staff-invitations/:id/revoke')
  @ApiOperation({ summary: 'Revoke a pending staff invitation' })
  revokeStaffInvitation(@Param('id') id: string) {
    return this.adminService.revokeStaffInvitation(id);
  }

  @Public()
  @Delete('staff-invitations/:id')
  @ApiOperation({ summary: 'Delete a staff invitation record' })
  deleteStaffInvitation(@Param('id') id: string) {
    return this.adminService.deleteStaffInvitation(id);
  }

  @Public()
  @Get('role-policies')
  @ApiOperation({ summary: 'List RBAC roles and permission policies' })
  listRolePolicies() {
    return this.adminService.listRolePolicies();
  }

  @Public()
  @Put('role-policies')
  @ApiOperation({ summary: 'Update or create a role permission policy' })
  saveRolePolicy(@Body() dto: SaveRolePolicyDto) {
    return this.adminService.saveRolePolicy(dto);
  }

  @Public()
  @Get('countries')
  @ApiOperation({ summary: 'List all managed countries' })
  listCountries() {
    return this.adminService.listCountries();
  }

  @Public()
  @Post('countries')
  @ApiOperation({ summary: 'Create a new country' })
  createCountry(@Body() dto: CreateCountryDto) {
    return this.adminService.createCountry(dto);
  }

  @Public()
  @Patch('countries/:id')
  @ApiOperation({ summary: 'Update country details, lock state, or status' })
  updateCountry(@Param('id') id: string, @Body() dto: UpdateCountryDto) {
    return this.adminService.updateCountry(id, dto);
  }

  @Public()
  @Delete('countries/:id')
  @ApiOperation({ summary: 'Delete a country' })
  deleteCountry(@Param('id') id: string) {
    return this.adminService.deleteCountry(id);
  }

  @Public()
  @Get('foundation/alphabet-practice')
  @ApiOperation({ summary: 'List Foundation Level Alphabet Practice sets' })
  listAlphabetPractices(@Query('countryCode') countryCode?: string) {
    return this.adminService.listAlphabetPractices(countryCode);
  }

  @Public()
  @Put('foundation/alphabet-practice')
  @ApiOperation({ summary: 'Create or update a Foundation Level Alphabet Practice set' })
  saveAlphabetPractice(@Body() dto: SaveAlphabetPracticeDto) {
    return this.adminService.saveAlphabetPractice(dto);
  }

  @Public()
  @Put('foundation/alphabet-practice/reorder')
  @ApiOperation({ summary: 'Update the card arrangement order of Foundation Alphabet Practice sets' })
  reorderAlphabetPractices(@Body() dto: ReorderAlphabetPracticesDto) {
    return this.adminService.reorderAlphabetPractices(dto);
  }

  @Public()
  @Delete('foundation/alphabet-practice/:id')
  @ApiOperation({ summary: 'Delete a Foundation Level Alphabet Practice set' })
  deleteAlphabetPractice(@Param('id') id: string) {
    return this.adminService.deleteAlphabetPractice(id);
  }

  @Public()
  @Put('foundation/alphabet-lesson-arranger')
  @ApiOperation({
    summary: 'Save per-character 5-stage interactive lesson arrangements for an Alphabet Practice',
  })
  saveAlphabetLessonArrangements(@Body() dto: SaveAlphabetLessonArrangementDto) {
    return this.adminService.saveAlphabetLessonArrangements(dto);
  }

  @Public()
  @Get('foundation/reading-practice')
  @ApiOperation({ summary: 'List Foundation Level Reading Practice passages' })
  listReadingPractices(@Query('countryCode') countryCode?: string) {
    return this.adminService.listReadingPractices(countryCode);
  }

  @Public()
  @Put('foundation/reading-practice')
  @ApiOperation({ summary: 'Create or update a Foundation Level Reading Practice passage' })
  saveReadingPractice(@Body() dto: SaveReadingPracticeDto) {
    return this.adminService.saveReadingPractice(dto);
  }

  @Public()
  @Delete('foundation/reading-practice/:id')
  @ApiOperation({ summary: 'Delete a Foundation Level Reading Practice passage' })
  deleteReadingPractice(@Param('id') id: string) {
    return this.adminService.deleteReadingPractice(id);
  }

  @Public()
  @Get('vocabulary-banks')
  @ApiOperation({ summary: 'List all Course Category & Sub-Category Vocabulary Banks' })
  listVocabularyBanks() {
    return this.adminService.listVocabularyBanks();
  }

  @Public()
  @Put('vocabulary-banks')
  @ApiOperation({
    summary: 'Create or update a multi-topic, dynamic-grid Vocabulary Bank for a Course / Sub-Category',
  })
  saveVocabularyBank(@Body() dto: SaveVocabularyBankDto) {
    return this.adminService.saveVocabularyBank(dto);
  }

  @Public()
  @Delete('vocabulary-banks/:id')
  @ApiOperation({ summary: 'Delete a Vocabulary Bank' })
  deleteVocabularyBank(@Param('id') id: string) {
    return this.adminService.deleteVocabularyBank(id);
  }

  @Public()
  @Get('kanji-banks')
  @ApiOperation({ summary: 'List all Course Category & Sub-Category Kanji Banks' })
  listKanjiBanks() {
    return this.adminService.listKanjiBanks();
  }

  @Public()
  @Put('kanji-banks')
  @ApiOperation({
    summary: 'Create or update a thematic multi-chapter Kanji Bank for a Course / Sub-Category',
  })
  saveKanjiBank(@Body() dto: SaveKanjiBankDto) {
    return this.adminService.saveKanjiBank(dto);
  }

  @Public()
  @Delete('kanji-banks/:id')
  @ApiOperation({ summary: 'Delete a Kanji Bank' })
  deleteKanjiBank(@Param('id') id: string) {
    return this.adminService.deleteKanjiBank(id);
  }

  @Public()
  @Get('marketing/campaigns')
  @ApiOperation({ summary: 'List email marketing campaigns' })
  listEmailCampaigns() {
    return this.adminService.listEmailCampaigns();
  }

  @Public()
  @Post('marketing/campaigns')
  @ApiOperation({ summary: 'Create or update an email campaign draft' })
  saveEmailCampaign(@Body() dto: SaveEmailCampaignDto) {
    return this.adminService.saveEmailCampaign(dto);
  }

  @Public()
  @Delete('marketing/campaigns/:id')
  @ApiOperation({ summary: 'Delete an email campaign' })
  deleteEmailCampaign(@Param('id') id: string) {
    return this.adminService.deleteEmailCampaign(id);
  }

  @Public()
  @Post('marketing/campaigns/:id/send')
  @ApiOperation({ summary: 'Send a campaign to its audience, or to one test address' })
  sendEmailCampaign(@Param('id') id: string, @Body() dto: SendEmailCampaignDto) {
    return this.adminService.sendEmailCampaign(id, dto.testTo);
  }

  @Public()
  @Get('marketing/social')
  @ApiOperation({ summary: 'Read social profiles and posts for the marketing desk' })
  getSocialConfig() {
    return this.adminService.getSocialConfig();
  }

  @Public()
  @Put('marketing/social')
  @ApiOperation({ summary: 'Save social profiles and posts' })
  saveSocialConfig(@Body() dto: SaveSocialConfigDto) {
    return this.adminService.saveSocialConfig(dto.profiles, dto.posts);
  }

  @Public()
  @Get('system-settings')
  @ApiOperation({ summary: 'Read platform system settings' })
  getSystemSettings() {
    return this.adminService.getSystemSettings();
  }

  @Public()
  @Put('system-settings')
  @ApiOperation({ summary: 'Save platform system settings' })
  saveSystemSettings(@Body() dto: SaveSystemSettingsDto) {
    return this.adminService.saveSystemSettings(dto);
  }

  @Public()
  @Post('system-settings/remove-user')
  @ApiOperation({ summary: 'Permanently remove a user after the email is confirmed' })
  removeSystemUser(@Body() dto: RemoveSystemUserDto) {
    return this.adminService.removeSystemUser(dto.userId, dto.confirmEmail, dto.actorUserId);
  }

  @Public()
  @Get('economy-config')
  @ApiOperation({ summary: 'Get global Hearts, Auto-Refill, and Gems Economy configuration' })
  getEconomyConfig() {
    return this.adminService.getEconomyConfig();
  }

  @Public()
  @Put('economy-config')
  @ApiOperation({ summary: 'Update global Hearts, Auto-Refill, and Gems Economy configuration' })
  saveEconomyConfig(@Body() dto: SaveEconomyConfigDto) {
    return this.adminService.saveEconomyConfig(dto);
  }

  @Public()
  @Get('wrong-answer-config')
  @ApiOperation({ summary: 'Get Mistake Replay & Spaced Repetition rules' })
  getWrongAnswerConfig() {
    return this.adminService.getWrongAnswerConfig();
  }

  @Public()
  @Put('wrong-answer-config')
  @ApiOperation({ summary: 'Save Mistake Replay & Spaced Repetition rules' })
  saveWrongAnswerConfig(@Body() dto: SaveWrongAnswerConfigDto) {
    return this.adminService.saveWrongAnswerConfig(dto);
  }

  @Public()
  @Get('leaderboards')
  @ApiOperation({ summary: 'Get Weekly Leagues config and live 5-league student standings' })
  getAdminLeaderboardsOverview() {
    return this.adminService.getAdminLeaderboardsOverview();
  }

  @Public()
  @Put('leaderboards/config')
  @ApiOperation({ summary: 'Update Weekly Leagues promotion/demotion rules and Gem prizes' })
  saveLeaderboardConfig(@Body() dto: SaveLeaderboardConfigDto) {
    return this.adminService.saveLeaderboardConfig(dto);
  }

  @Public()
  @Put('leaderboards/user-tier')
  @ApiOperation({ summary: 'Manually assign or promote a student into a specific League Tier' })
  updateUserLeagueTier(@Body() dto: UpdateUserLeagueTierDto) {
    return this.adminService.updateUserLeagueTier(dto);
  }

  @Public()
  @Post('leaderboards/settle-week')
  @ApiOperation({
    summary: 'Settle current week standings: promote Top 10, demote bottom zone, and award Gem prizes',
  })
  settleWeeklyLeaguesNow() {
    return this.adminService.settleWeeklyLeaguesNow();
  }

  @Public()
  @Get('notifications/overview')
  @ApiOperation({
    summary:
      'Get global notification channels, automated trigger rules, custom broadcast campaigns, audience targets, and delivery analytics',
  })
  getNotificationsAdminOverview() {
    return this.adminService.getNotificationsAdminOverview();
  }

  @Public()
  @Put('notifications/config')
  @ApiOperation({
    summary: 'Update master notification channels and automated notification rule templates/toggles',
  })
  saveNotificationSystemConfig(@Body() dto: SaveNotificationSystemConfigDto) {
    return this.adminService.saveNotificationSystemConfig(dto);
  }

  @Public()
  @Put('notifications/campaigns')
  @ApiOperation({
    summary: 'Create or update a targeted notification campaign, broadcast, or top dashboard banner',
  })
  saveNotificationCampaign(@Body() dto: SaveNotificationCampaignDto) {
    return this.adminService.saveNotificationCampaign(dto);
  }

  @Public()
  @Patch('notifications/campaigns/:id/status')
  @ApiOperation({
    summary: 'Pause, resume, archive, or re-trigger a notification campaign to all eligible students',
  })
  updateNotificationCampaignStatus(
    @Param('id') id: string,
    @Body() dto: UpdateNotificationCampaignStatusDto,
  ) {
    return this.adminService.updateNotificationCampaignStatus(id, dto);
  }

  @Public()
  @Delete('notifications/campaigns/:id')
  @ApiOperation({ summary: 'Delete a notification campaign and its delivery state records' })
  deleteNotificationCampaign(@Param('id') id: string) {
    return this.adminService.deleteNotificationCampaign(id);
  }

  @Public()
  @Get('subscriptions/overview')
  @ApiOperation({
    summary:
      'Get 4 subscription pricing plans, Diamond question rules, student subscription roster, and ledger',
  })
  getAdminSubscriptionsOverview() {
    return this.adminService.getAdminSubscriptionsOverview();
  }

  @Public()
  @Put('subscriptions/config')
  @ApiOperation({
    summary:
      'Manually configure all 4 pricing plans (Free, Pro, Max, Supreme), starter Diamonds, daily Diamonds, question cost, and welcome free questions',
  })
  saveGlobalSubscriptionConfig(@Body() dto: SaveGlobalSubscriptionConfigDto) {
    return this.adminService.saveGlobalSubscriptionConfig(dto);
  }

  @Public()
  @Post('subscriptions/apply-benefits')
  @ApiOperation({
    summary:
      'Give the arranged plan benefits to every user currently on that plan',
  })
  applySubscriptionBenefits(@Body() dto: ApplySubscriptionBenefitsDto) {
    return this.adminService.applySubscriptionBenefits(dto);
  }

  @Public()
  @Put('subscriptions/user-wallet')
  @ApiOperation({
    summary:
      'Manually assign a student subscription plan, adjust Diamonds balance, or grant welcome/bonus free questions',
  })
  adminManualUpdateUserSubscription(@Body() dto: AdminManualUserSubscriptionDto) {
    return this.adminService.adminManualUpdateUserSubscription(dto);
  }

  @Public()
  @Post('subscriptions/ledger/:id/resolve')
  @ApiOperation({ summary: 'Approve or reject a pending student subscription upgrade request' })
  resolveSubscriptionRequest(
    @Param('id') id: string,
    @Body() dto: ResolveSubscriptionRequestDto,
  ) {
    return this.adminService.resolveSubscriptionRequest(id, dto);
  }
}
