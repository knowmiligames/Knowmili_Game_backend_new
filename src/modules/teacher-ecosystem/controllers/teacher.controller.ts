import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthenticatedUser } from '@/common/decorators/current-user.decorator';
import { Roles } from '@/common/decorators/roles.decorator';
import { Role } from '@/common/types/role.enum';
import { OnboardingProfileService } from '../services/onboarding-profile.service';
import { MarketplaceHiringService } from '../services/marketplace-hiring.service';
import { PaymentsFinanceService } from '../services/payments-finance.service';
import { WorkspaceLearningService } from '../services/workspace-learning.service';
import { ClassesAssessmentsService } from '../services/classes-assessments.service';
import { AiCommsAdminService } from '../services/ai-comms-admin.service';
import {
  AddWorkspaceNoteDto,
  AiAssistantRequestDto,
  CreateAnnouncementDto,
  CreateLiveClassDto,
  CreateProgressReportDto,
  GradeAssignmentDto,
  MarkAttendanceDto,
  PatchAvailabilityScheduleDateDto,
  RequestPayoutDto,
  RespondHireRequestDto,
  RespondTeacherReviewDto,
  ReviewExamAttemptDto,
  SaveOnboardingStepDto,
  SaveTeacherSubjectsDto,
  SaveTeacherTeachingScopeDto,
  SubmitTeacherSubjectRequestDto,
  SubmitVerificationDto,
  UpdateContractStatusDto,
  UpdateLiveClassDto,
  UpdateTaskStatusDto,
  UpdateTeacherAvailabilityDto,
  UpdateTeacherProfileDto,
  UpsertAssignmentDto,
  UpsertLearningPlanDto,
  UpsertLearningTaskDto,
  UpsertQuestionBankItemDto,
  UpsertStudyMaterialDto,
  UpsertTeacherAvailabilityScheduleDto,
  UpsertTeacherExamDto,
  UpsertTeacherServiceDto,
  UpsertTeachingPackageDto,
  SaveTeacherTheoryDto,
  SaveTeacherClassManagementDto,
  SaveTeacherClassDocumentDto,
} from '../dto/teacher-ecosystem.dto';
import { SavePublicExamPaperDto } from '@/modules/admin/dto/admin.dto';

@ApiTags('Teacher Workspace')
@ApiBearerAuth()
@Roles(Role.TEACHER, Role.ADMIN)
@Controller('teacher-ecosystem/teacher')
export class TeacherWorkspaceController {
  constructor(
    private readonly onboardingProfile: OnboardingProfileService,
    private readonly marketplaceHiring: MarketplaceHiringService,
    private readonly paymentsFinance: PaymentsFinanceService,
    private readonly workspaceLearning: WorkspaceLearningService,
    private readonly classesAssessments: ClassesAssessmentsService,
    private readonly aiCommsAdmin: AiCommsAdminService,
  ) {}

  @Get('overview')
  @ApiOperation({ summary: 'Teacher Overview Dashboard with live KPIs and widgets' })
  getOverview(@CurrentUser() user: AuthenticatedUser) {
    return this.workspaceLearning.getTeacherOverviewDashboard(user.sub);
  }

  @Get('profile')
  @ApiOperation({
    summary: 'Get complete teacher profile, onboarding state, services, and packages',
  })
  getProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.onboardingProfile.getOrCreateTeacherProfile(user.sub);
  }

  @Post('onboarding/step')
  @ApiOperation({ summary: 'Save & resume 7-step teacher onboarding progress' })
  saveOnboardingStep(@CurrentUser() user: AuthenticatedUser, @Body() dto: SaveOnboardingStepDto) {
    return this.onboardingProfile.saveOnboardingStep(user.sub, dto);
  }

  @Patch('profile')
  @ApiOperation({
    summary: 'Update teacher personal/professional profile, payout, or online status',
  })
  updateProfile(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateTeacherProfileDto) {
    return this.onboardingProfile.updateProfile(user.sub, dto);
  }

  @Get('availability')
  @ApiOperation({ summary: 'Get teacher weekly schedule, buffer, holidays, and unavailable dates' })
  getAvailability(@CurrentUser() user: AuthenticatedUser) {
    return this.onboardingProfile.getTeacherAvailability(user.sub);
  }

  @Put('availability')
  @ApiOperation({ summary: 'Update teacher weekly availability and holidays' })
  updateAvailability(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateTeacherAvailabilityDto,
  ) {
    return this.onboardingProfile.updateAvailability(user.sub, dto);
  }

  @Get('availability-schedules')
  @ApiOperation({ summary: 'List all saved calendar availability schedules for this teacher' })
  listAvailabilitySchedules(@CurrentUser() user: AuthenticatedUser) {
    return this.onboardingProfile.listAvailabilitySchedules(user.sub);
  }

  @Post('availability-schedules')
  @ApiOperation({
    summary:
      'Create an availability schedule (specific dates, this week, full month, full year, or custom range)',
  })
  createAvailabilitySchedule(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpsertTeacherAvailabilityScheduleDto,
  ) {
    return this.onboardingProfile.upsertAvailabilitySchedule(user.sub, undefined, dto);
  }

  @Put('availability-schedules/:scheduleId')
  @ApiOperation({ summary: 'Update an existing calendar availability schedule' })
  updateAvailabilitySchedule(
    @CurrentUser() user: AuthenticatedUser,
    @Param('scheduleId') scheduleId: string,
    @Body() dto: UpsertTeacherAvailabilityScheduleDto,
  ) {
    return this.onboardingProfile.upsertAvailabilitySchedule(user.sub, scheduleId, dto);
  }

  @Patch('availability-schedules/:scheduleId/date')
  @ApiOperation({
    summary:
      'Exclude, restore, or override time windows for a single date in an availability schedule',
  })
  patchAvailabilityScheduleDate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('scheduleId') scheduleId: string,
    @Body() dto: PatchAvailabilityScheduleDateDto,
  ) {
    return this.onboardingProfile.patchAvailabilityScheduleDate(user.sub, scheduleId, dto);
  }

  @Delete('availability-schedules/:scheduleId')
  @ApiOperation({ summary: 'Delete an availability schedule owned by this teacher' })
  deleteAvailabilitySchedule(
    @CurrentUser() user: AuthenticatedUser,
    @Param('scheduleId') scheduleId: string,
  ) {
    return this.onboardingProfile.deleteAvailabilitySchedule(user.sub, scheduleId);
  }

  @Post('verification')
  @ApiOperation({ summary: 'Submit or resubmit identity and qualification verification documents' })
  submitVerification(@CurrentUser() user: AuthenticatedUser, @Body() dto: SubmitVerificationDto) {
    return this.onboardingProfile.submitVerification(user.sub, dto);
  }

  @Get('courses')
  @ApiOperation({ summary: 'List teacher enabled courses and all release courses' })
  listCourses(@CurrentUser() user: AuthenticatedUser) {
    return this.onboardingProfile.listTeacherServices(user.sub);
  }

  @Get('teaching-catalog')
  @ApiOperation({
    summary:
      'Published languages, countries, categories, and sub-categories for teacher course setup',
  })
  getTeachingCatalog(@CurrentUser() user: AuthenticatedUser) {
    return this.onboardingProfile.getTeacherTeachingCatalog(user.sub);
  }

  @Put('teaching-scope')
  @ApiOperation({ summary: 'Save the languages and countries a teacher wants to teach' })
  saveTeachingScope(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SaveTeacherTeachingScopeDto,
  ) {
    return this.onboardingProfile.saveTeacherTeachingScope(user.sub, dto);
  }

  @Put('courses')
  @ApiOperation({ summary: 'Enable or update a teaching course configuration' })
  upsertCourse(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpsertTeacherServiceDto) {
    return this.onboardingProfile.upsertTeacherService(user.sub, dto);
  }

  @Get('subject-setup')
  @ApiOperation({ summary: 'List Knowmili subjects, selected courses, and subject requests' })
  getSubjectSetup(@CurrentUser() user: AuthenticatedUser) {
    return this.onboardingProfile.getTeacherSubjectSetup(user.sub);
  }

  @Post('subjects')
  @ApiOperation({ summary: 'Save one or more subjects the teacher will offer' })
  saveSubjects(@CurrentUser() user: AuthenticatedUser, @Body() dto: SaveTeacherSubjectsDto) {
    return this.onboardingProfile.saveTeacherSubjects(user.sub, dto);
  }

  @Post('subject-setup/skip')
  @ApiOperation({ summary: 'Skip subject selection and continue to the teacher dashboard' })
  skipSubjectSetup(@CurrentUser() user: AuthenticatedUser) {
    return this.onboardingProfile.skipTeacherSubjectSetup(user.sub);
  }

  @Post('subject-requests')
  @ApiOperation({ summary: 'Request a missing subject and submit teaching qualifications' })
  submitSubjectRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SubmitTeacherSubjectRequestDto,
  ) {
    return this.onboardingProfile.submitTeacherSubjectRequest(user.sub, dto);
  }

  @Get('packages')
  @ApiOperation({ summary: 'List customizable teaching packages' })
  listPackages(@CurrentUser() user: AuthenticatedUser) {
    return this.onboardingProfile.listTeacherPackages(user.sub);
  }

  @Post('packages')
  @ApiOperation({ summary: 'Create a teaching package (paid publication gated on verification)' })
  createPackage(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpsertTeachingPackageDto) {
    return this.onboardingProfile.upsertPackage(user.sub, undefined, dto);
  }

  @Put('packages/:packageId')
  @ApiOperation({ summary: 'Update a teaching package' })
  updatePackage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('packageId') packageId: string,
    @Body() dto: UpsertTeachingPackageDto,
  ) {
    return this.onboardingProfile.upsertPackage(user.sub, packageId, dto);
  }

  @Delete('packages/:packageId')
  @ApiOperation({ summary: 'Soft-delete and unpublish a teaching package' })
  deletePackage(@CurrentUser() user: AuthenticatedUser, @Param('packageId') packageId: string) {
    return this.onboardingProfile.deletePackage(user.sub, packageId);
  }

  @Get('hire-requests')
  @ApiOperation({ summary: 'List incoming student hire requests' })
  listHireRequests(@CurrentUser() user: AuthenticatedUser, @Query('status') status?: string) {
    return this.marketplaceHiring.listTeacherHireRequests(user.sub, status);
  }

  @Post('hire-requests/:requestId/respond')
  @ApiOperation({ summary: 'Accept or reject a pending student hire request' })
  respondHireRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Param('requestId') requestId: string,
    @Body() dto: RespondHireRequestDto,
  ) {
    return this.marketplaceHiring.respondToHireRequest(user.sub, requestId, dto);
  }

  @Get('students')
  @ApiOperation({
    summary: 'List assigned students with search, course/status/exam filters & sorting',
  })
  listStudents(
    @CurrentUser() user: AuthenticatedUser,
    @Query('q') q?: string,
    @Query('courseId') courseId?: string,
    @Query('status') status?: string,
    @Query('packageId') packageId?: string,
    @Query('performanceBand') performanceBand?: 'HIGH' | 'MEDIUM' | 'LOW',
    @Query('examBefore') examBefore?: string,
    @Query('sort') sort?: string,
  ) {
    return this.workspaceLearning.listTeacherStudents(user.sub, {
      q,
      courseId,
      status,
      packageId,
      performanceBand,
      examBefore,
      sort,
    });
  }

  @Get('students/:contractId/workspace')
  @ApiOperation({ summary: 'Get complete 13-tab Individual Student Workspace & real analytics' })
  getStudentWorkspace(
    @CurrentUser() user: AuthenticatedUser,
    @Param('contractId') contractId: string,
  ) {
    return this.workspaceLearning.getIndividualStudentWorkspace(contractId, user.sub, user.role);
  }

  @Patch('students/:contractId/status')
  @ApiOperation({ summary: 'Update student contract learning status' })
  updateContractStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('contractId') contractId: string,
    @Body() dto: UpdateContractStatusDto,
  ) {
    return this.marketplaceHiring.updateContractStatus(
      contractId,
      user.sub,
      user.role,
      dto.status,
      dto.reason,
    );
  }

  @Post('students/:contractId/notes')
  @ApiOperation({ summary: 'Add private or student-visible teacher note to workspace' })
  addWorkspaceNote(
    @CurrentUser() user: AuthenticatedUser,
    @Param('contractId') contractId: string,
    @Body() dto: AddWorkspaceNoteDto,
  ) {
    return this.workspaceLearning.addWorkspaceNote(contractId, user.sub, user.role, dto);
  }

  @Post('students/:contractId/reports')
  @ApiOperation({ summary: 'Publish a personalized progress report for a student contract' })
  createProgressReport(
    @CurrentUser() user: AuthenticatedUser,
    @Param('contractId') contractId: string,
    @Body() dto: CreateProgressReportDto,
  ) {
    return this.workspaceLearning.createProgressReport(contractId, user.sub, user.role, dto);
  }

  @Get('reports')
  @ApiOperation({ summary: 'List all published student progress reports' })
  listProgressReports(@CurrentUser() user: AuthenticatedUser) {
    return this.workspaceLearning.listTeacherProgressReports(user.sub);
  }

  @Get('learning-plans')
  @ApiOperation({ summary: 'List personalized learning plans and reusable templates' })
  listLearningPlans(
    @CurrentUser() user: AuthenticatedUser,
    @Query('contractId') contractId?: string,
    @Query('templatesOnly') templatesOnly?: string,
  ) {
    return this.workspaceLearning.listLearningPlans(user.sub, {
      contractId,
      templatesOnly: templatesOnly === 'true',
    });
  }

  @Post('learning-plans')
  @ApiOperation({ summary: 'Create a personalized learning plan or reusable template' })
  createLearningPlan(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpsertLearningPlanDto) {
    return this.workspaceLearning.upsertLearningPlan(user.sub, user.role, undefined, dto);
  }

  @Put('learning-plans/:planId')
  @ApiOperation({ summary: 'Update a learning plan or template' })
  updateLearningPlan(
    @CurrentUser() user: AuthenticatedUser,
    @Param('planId') planId: string,
    @Body() dto: UpsertLearningPlanDto,
  ) {
    return this.workspaceLearning.upsertLearningPlan(user.sub, user.role, planId, dto);
  }

  @Post('learning-tasks')
  @ApiOperation({ summary: 'Schedule daily or recurring learning tasks for a student plan' })
  createLearningTasks(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpsertLearningTaskDto) {
    return this.workspaceLearning.createLearningTasks(user.sub, user.role, dto);
  }

  @Patch('learning-tasks/:taskId')
  @ApiOperation({ summary: 'Reschedule (drag-and-drop), update status, or add feedback to a task' })
  updateLearningTask(
    @CurrentUser() user: AuthenticatedUser,
    @Param('taskId') taskId: string,
    @Body() dto: UpdateTaskStatusDto,
  ) {
    return this.workspaceLearning.updateLearningTask(taskId, user.sub, user.role, dto);
  }

  @Get('class-management')
  @ApiOperation({ summary: 'Load Class Management Meet connection and Drive documents' })
  getClassManagement(@CurrentUser() user: AuthenticatedUser) {
    return this.classesAssessments.getClassManagement(user.sub);
  }

  @Put('class-management')
  @ApiOperation({ summary: 'Connect the teacher personal Google Meet' })
  saveClassManagement(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SaveTeacherClassManagementDto,
  ) {
    return this.classesAssessments.saveClassManagement(user.sub, dto);
  }

  @Put('class-management/documents')
  @ApiOperation({ summary: 'Add or update a Drive presentation or student note' })
  saveClassDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SaveTeacherClassDocumentDto,
  ) {
    return this.classesAssessments.saveClassDocument(user.sub, dto);
  }

  @Delete('class-management/documents/:id')
  @ApiOperation({ summary: 'Remove a Class Management Drive document' })
  deleteClassDocument(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.classesAssessments.deleteClassDocument(user.sub, id);
  }

  @Get('live-classes')
  @ApiOperation({ summary: 'List upcoming, today, or historical live classes' })
  listLiveClasses(
    @CurrentUser() user: AuthenticatedUser,
    @Query('view') view?: 'upcoming' | 'today' | 'history' | 'all',
    @Query('courseId') courseId?: string,
  ) {
    return this.classesAssessments.listLiveClasses(user.sub, user.role, { view, courseId });
  }

  @Post('live-classes')
  @ApiOperation({ summary: 'Schedule a live class with automatic conflict detection' })
  createLiveClass(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateLiveClassDto) {
    return this.classesAssessments.createLiveClass(user.sub, user.role, dto);
  }

  @Patch('live-classes/:classId')
  @ApiOperation({ summary: 'Start, reschedule, cancel, or attach notes/recording to a class' })
  updateLiveClass(
    @CurrentUser() user: AuthenticatedUser,
    @Param('classId') classId: string,
    @Body() dto: UpdateLiveClassDto,
  ) {
    return this.classesAssessments.updateLiveClass(classId, user.sub, user.role, dto);
  }

  @Post('live-classes/:classId/attendance')
  @ApiOperation({ summary: 'Mark class attendance and post-class remarks' })
  markAttendance(
    @CurrentUser() user: AuthenticatedUser,
    @Param('classId') classId: string,
    @Body() dto: MarkAttendanceDto,
  ) {
    return this.classesAssessments.markClassAttendance(classId, user.sub, user.role, dto);
  }

  @Get('calendar')
  @ApiOperation({ summary: 'Get unified interactive calendar feed (UTC timestamps)' })
  getCalendar(
    @CurrentUser() user: AuthenticatedUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.classesAssessments.getUnifiedCalendar(user.sub, from, to);
  }

  @Get('calendar/export.ics')
  @Header('Content-Type', 'text/calendar; charset=utf-8')
  @ApiOperation({ summary: 'Export teacher calendar schedule as iCalendar (.ics)' })
  exportCalendarIcs(@CurrentUser() user: AuthenticatedUser) {
    return this.classesAssessments.exportCalendarIcs(user.sub);
  }

  @Get('assignments')
  @ApiOperation({ summary: 'List assignments and student submissions' })
  listAssignments(@CurrentUser() user: AuthenticatedUser, @Query('courseId') courseId?: string) {
    return this.classesAssessments.listAssignments(user.sub, courseId);
  }

  @Post('assignments')
  @ApiOperation({ summary: 'Create and assign homework to one or multiple student contracts' })
  createAssignment(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpsertAssignmentDto) {
    return this.classesAssessments.upsertAssignment(user.sub, user.role, undefined, dto);
  }

  @Put('assignments/:assignmentId')
  @ApiOperation({ summary: 'Update an assignment' })
  updateAssignment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('assignmentId') assignmentId: string,
    @Body() dto: UpsertAssignmentDto,
  ) {
    return this.classesAssessments.upsertAssignment(user.sub, user.role, assignmentId, dto);
  }

  @Post('assignments/submissions/:submissionId/grade')
  @ApiOperation({ summary: 'Grade, comment on, or return an assignment submission for correction' })
  gradeSubmission(
    @CurrentUser() user: AuthenticatedUser,
    @Param('submissionId') submissionId: string,
    @Body() dto: GradeAssignmentDto,
  ) {
    return this.classesAssessments.gradeSubmission(submissionId, user.sub, user.role, dto);
  }

  @Get('assignments/export.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @ApiOperation({ summary: 'Export assignment grading results as CSV' })
  exportAssignmentsCsv(@CurrentUser() user: AuthenticatedUser) {
    return this.classesAssessments.exportAssignmentResultsCsv(user.sub);
  }

  @Get('materials')
  @ApiOperation({ summary: 'Search and filter organized study material library' })
  listMaterials(
    @CurrentUser() user: AuthenticatedUser,
    @Query('q') q?: string,
    @Query('courseId') courseId?: string,
    @Query('folderName') folderName?: string,
    @Query('materialType') materialType?: string,
  ) {
    return this.classesAssessments.listStudyMaterials(user.sub, {
      q,
      courseId,
      folderName,
      materialType,
    });
  }

  @Post('materials')
  @ApiOperation({ summary: 'Upload/create a study material item and set access permissions' })
  createMaterial(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpsertStudyMaterialDto) {
    return this.classesAssessments.upsertStudyMaterial(user.sub, undefined, dto);
  }

  @Put('materials/:materialId')
  @ApiOperation({ summary: 'Update a study material item' })
  updateMaterial(
    @CurrentUser() user: AuthenticatedUser,
    @Param('materialId') materialId: string,
    @Body() dto: UpsertStudyMaterialDto,
  ) {
    return this.classesAssessments.upsertStudyMaterial(user.sub, materialId, dto);
  }

  @Delete('materials/:materialId')
  @ApiOperation({ summary: 'Delete a study material item' })
  deleteMaterial(@CurrentUser() user: AuthenticatedUser, @Param('materialId') materialId: string) {
    return this.classesAssessments.deleteStudyMaterial(user.sub, materialId);
  }

  @Post('files/presign')
  @ApiOperation({ summary: 'Validate file type/size and generate authorized upload metadata' })
  presignUpload(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: { fileName: string; contentType: string; sizeBytes: number; folder?: string },
  ) {
    return this.onboardingProfile.createAuthorizedUploadUrl(user.sub, body);
  }

  @Get('questions')
  @ApiOperation({ summary: 'List teacher & shared platform Question Bank items' })
  listQuestions(
    @CurrentUser() user: AuthenticatedUser,
    @Query('courseId') courseId?: string,
    @Query('subject') subject?: string,
    @Query('difficulty') difficulty?: string,
    @Query('questionType') questionType?: string,
    @Query('q') q?: string,
  ) {
    return this.classesAssessments.listQuestionBank(user.sub, {
      courseId,
      subject,
      difficulty,
      questionType,
      q,
    });
  }

  @Post('questions')
  @ApiOperation({ summary: 'Create a question in the Question Bank (10 supported types)' })
  createQuestion(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpsertQuestionBankItemDto) {
    return this.classesAssessments.upsertQuestion(user.sub, undefined, dto);
  }

  @Put('questions/:questionId')
  @ApiOperation({ summary: 'Update a question in the Question Bank' })
  updateQuestion(
    @CurrentUser() user: AuthenticatedUser,
    @Param('questionId') questionId: string,
    @Body() dto: UpsertQuestionBankItemDto,
  ) {
    return this.classesAssessments.upsertQuestion(user.sub, questionId, dto);
  }

  @Post('questions/import')
  @ApiOperation({ summary: 'Bulk import validated questions into Question Bank' })
  importQuestions(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { questions: UpsertQuestionBankItemDto[] },
  ) {
    return this.classesAssessments.importQuestionsBulk(user.sub, body?.questions ?? []);
  }

  @Delete('questions/:questionId')
  @ApiOperation({ summary: 'Soft-delete a question from the Question Bank' })
  deleteQuestion(@CurrentUser() user: AuthenticatedUser, @Param('questionId') questionId: string) {
    return this.classesAssessments.deleteQuestion(user.sub, questionId);
  }

  @Get('full-exam-papers')
  @ApiOperation({ summary: 'List this teacher Full Exam papers' })
  listFullExamPapers(
    @CurrentUser() user: AuthenticatedUser,
    @Query('paperType') paperType?: string,
    @Query('countryCode') countryCode?: string,
    @Query('categoryId') categoryId?: string,
    @Query('subCategoryId') subCategoryId?: string,
  ) {
    return this.classesAssessments.listFullExamPapers(
      user.sub,
      paperType,
      countryCode,
      categoryId,
      subCategoryId,
    );
  }

  @Post('full-exam-papers')
  @ApiOperation({ summary: 'Save a Full Exam paper issued by this teacher' })
  saveFullExamPaper(@CurrentUser() user: AuthenticatedUser, @Body() dto: SavePublicExamPaperDto) {
    return this.classesAssessments.saveFullExamPaper(user.sub, dto);
  }

  @Delete('full-exam-papers/:id')
  @ApiOperation({ summary: 'Delete a Full Exam paper issued by this teacher' })
  deleteFullExamPaper(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.classesAssessments.deleteFullExamPaper(user.sub, id);
  }

  @Get('theory')
  @ApiOperation({ summary: 'List theory documents saved by this teacher' })
  listTeacherTheories(@CurrentUser() user: AuthenticatedUser) {
    return this.classesAssessments.listTeacherTheories(user.sub);
  }

  @Get('theory/:id')
  @ApiOperation({ summary: 'Load one teacher theory document' })
  getTeacherTheory(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.classesAssessments.getTeacherTheory(user.sub, id);
  }

  @Put('theory')
  @ApiOperation({ summary: 'Create or update a teacher theory document' })
  saveTeacherTheory(@CurrentUser() user: AuthenticatedUser, @Body() dto: SaveTeacherTheoryDto) {
    return this.classesAssessments.saveTeacherTheory(user.sub, dto);
  }

  @Delete('theory/:id')
  @ApiOperation({ summary: 'Delete a teacher theory document' })
  deleteTeacherTheory(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.classesAssessments.deleteTeacherTheory(user.sub, id);
  }

  @Get('exams')
  @ApiOperation({ summary: 'List teacher exams and student exam attempts' })
  listExams(@CurrentUser() user: AuthenticatedUser) {
    return this.classesAssessments.listExams(user.sub);
  }

  @Post('exams')
  @ApiOperation({ summary: 'Create an exam with sections, passing score, and assigned contracts' })
  createExam(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpsertTeacherExamDto) {
    return this.classesAssessments.upsertExam(user.sub, user.role, undefined, dto);
  }

  @Put('exams/:examId')
  @ApiOperation({ summary: 'Update an exam' })
  updateExam(
    @CurrentUser() user: AuthenticatedUser,
    @Param('examId') examId: string,
    @Body() dto: UpsertTeacherExamDto,
  ) {
    return this.classesAssessments.upsertExam(user.sub, user.role, examId, dto);
  }

  @Post('exams/:examId/duplicate')
  @ApiOperation({ summary: 'Duplicate an existing exam as a draft' })
  duplicateExam(@CurrentUser() user: AuthenticatedUser, @Param('examId') examId: string) {
    return this.classesAssessments.duplicateExam(user.sub, examId);
  }

  @Post('exams/attempts/:attemptId/review')
  @ApiOperation({ summary: 'Review, adjust score, add feedback, and publish exam attempt result' })
  reviewExamAttempt(
    @CurrentUser() user: AuthenticatedUser,
    @Param('attemptId') attemptId: string,
    @Body() dto: ReviewExamAttemptDto,
  ) {
    return this.classesAssessments.reviewExamAttempt(attemptId, user.sub, user.role, dto);
  }

  @Get('analytics')
  @ApiOperation({ summary: 'Real-data student performance, trends, weak topics, and heatmaps' })
  getAnalytics(
    @CurrentUser() user: AuthenticatedUser,
    @Query('courseId') courseId?: string,
    @Query('studentId') studentId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.classesAssessments.getTeacherAnalytics(user.sub, {
      courseId,
      studentId,
      from,
      to,
    });
  }

  @Get('ai/status')
  @ApiOperation({ summary: 'Check AI Learning Assistant integration mode and privacy status' })
  getAiStatus() {
    return this.aiCommsAdmin.getAiStatus();
  }

  @Post('ai/assist')
  @ApiOperation({ summary: 'Generate teacher-editable AI drafts (plans, questions, summaries)' })
  generateAiAssistance(@CurrentUser() user: AuthenticatedUser, @Body() dto: AiAssistantRequestDto) {
    return this.aiCommsAdmin.generateAiRecommendation(user.sub, user.role, dto);
  }

  @Get('announcements')
  @ApiOperation({ summary: 'List teacher announcements sent to assigned students' })
  listAnnouncements(@CurrentUser() user: AuthenticatedUser) {
    return this.aiCommsAdmin.listTeacherAnnouncements(user.sub);
  }

  @Post('announcements')
  @ApiOperation({ summary: 'Broadcast an announcement to active students' })
  createAnnouncement(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateAnnouncementDto) {
    return this.aiCommsAdmin.createTeacherAnnouncement(user.sub, dto);
  }

  @Get('finance')
  @ApiOperation({
    summary: 'Teacher earnings dashboard, commission ledger, transactions & payouts',
  })
  getFinanceDashboard(@CurrentUser() user: AuthenticatedUser) {
    return this.paymentsFinance.getTeacherEarningsDashboard(user.sub);
  }

  @Post('finance/payouts')
  @ApiOperation({ summary: 'Request a payout withdrawal from available balance' })
  requestPayout(@CurrentUser() user: AuthenticatedUser, @Body() dto: RequestPayoutDto) {
    return this.paymentsFinance.requestPayout(user.sub, dto);
  }

  @Get('finance/statement.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @ApiOperation({ summary: 'Download teacher financial statement as CSV' })
  downloadStatementCsv(@CurrentUser() user: AuthenticatedUser) {
    return this.paymentsFinance.exportTeacherStatementCsv(user.sub);
  }

  @Get('reviews')
  @ApiOperation({ summary: 'List verified student reviews for this teacher' })
  listReviews(@CurrentUser() user: AuthenticatedUser) {
    return this.aiCommsAdmin.listTeacherReviews(user.sub);
  }

  @Post('reviews/:reviewId/respond')
  @ApiOperation({ summary: 'Post an official teacher response to a verified student review' })
  respondToReview(
    @CurrentUser() user: AuthenticatedUser,
    @Param('reviewId') reviewId: string,
    @Body() dto: RespondTeacherReviewDto,
  ) {
    return this.aiCommsAdmin.respondToTeacherReview(user.sub, reviewId, dto);
  }
}
