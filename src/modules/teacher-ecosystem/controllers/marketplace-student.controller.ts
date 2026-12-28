import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthenticatedUser } from '@/common/decorators/current-user.decorator';
import { Public } from '@/common/decorators/public.decorator';
import { CoursesAndAuditService } from '../services/courses-and-audit.service';
import { MarketplaceHiringService } from '../services/marketplace-hiring.service';
import { PaymentsFinanceService } from '../services/payments-finance.service';
import { WorkspaceLearningService } from '../services/workspace-learning.service';
import { ClassesAssessmentsService } from '../services/classes-assessments.service';
import { AiCommsAdminService } from '../services/ai-comms-admin.service';
import {
  CreateHireRequestDto,
  MarketplaceCheckoutDto,
  PaymentWebhookDto,
  RequestRefundDto,
  SelectEnrollmentModeDto,
  SubmitAssignmentDto,
  SubmitExamAttemptDto,
  SubmitTeacherReviewDto,
  UpdateContractStatusDto,
  UpdateTaskStatusDto,
  BookTeacherClassDto,
} from '../dto/teacher-ecosystem.dto';

@ApiTags('Teacher Marketplace & Student Guided Learning')
@Controller('teacher-ecosystem')
export class MarketplaceStudentController {
  constructor(
    private readonly coursesAndAudit: CoursesAndAuditService,
    private readonly marketplaceHiring: MarketplaceHiringService,
    private readonly paymentsFinance: PaymentsFinanceService,
    private readonly workspaceLearning: WorkspaceLearningService,
    private readonly classesAssessments: ClassesAssessmentsService,
    private readonly aiCommsAdmin: AiCommsAdminService,
  ) {}

  // =========================================================================
  // PUBLIC MARKETPLACE BROWSING (No private PII or verification docs exposed)
  // =========================================================================

  @Public()
  @Get('courses')
  @ApiOperation({ summary: 'List all enabled release courses for teacher marketplace & onboarding' })
  listEnabledCourses() {
    return this.coursesAndAudit.listEnabledReleaseCourses();
  }

  @Public()
  @Get('lecturers')
  @ApiOperation({ summary: 'List all active Knowmili lecturers around the world from the system' })
  listSystemLecturers(
    @Query('q') q?: string,
    @Query('country') country?: string,
    @Query('courseId') courseId?: string,
    @Query('courseIds') courseIds?: string,
    @Query('categoryId') categoryId?: string,
    @Query('language') language?: string,
    @Query('verifiedOnly') verifiedOnly?: string,
    @Query('realOnly') realOnly?: string,
    @Query('sort') sort?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.marketplaceHiring.listSystemLecturers({
      q,
      country,
      courseId,
      courseIds,
      categoryId,
      language,
      verifiedOnly: verifiedOnly === 'true' || verifiedOnly === '1',
      realOnly: realOnly === 'true' || realOnly === '1',
      sort,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 24,
    });
  }

  @Public()
  @Get('lecturers/:teacherId')
  @ApiOperation({ summary: 'Get full public lecturer details for any active system teacher' })
  getPublicLecturerDetail(@Param('teacherId') teacherId: string) {
    return this.marketplaceHiring.getPublicLecturerDetail(teacherId);
  }

  @Public()
  @Get('marketplace/teachers')
  @ApiOperation({ summary: 'Search, filter, and sort verified teachers in the Marketplace' })
  browseTeachers(
    @CurrentUser() viewer: AuthenticatedUser | undefined,
    @Query('q') q?: string,
    @Query('courseId') courseId?: string,
    @Query('courseIds') courseIds?: string,
    @Query('language') language?: string,
    @Query('minPrice') minPrice?: string,
    @Query('maxPrice') maxPrice?: string,
    @Query('weekday') weekday?: string,
    @Query('qualification') qualification?: string,
    @Query('minRating') minRating?: string,
    @Query('minExperience') minExperience?: string,
    @Query('classType') classType?: 'private' | 'group',
    @Query('sort') sort?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.marketplaceHiring.browseMarketplace(
      {
        q,
        courseId,
        courseIds,
        language,
        minPrice: minPrice !== undefined && minPrice !== '' ? Number(minPrice) : undefined,
        maxPrice: maxPrice !== undefined && maxPrice !== '' ? Number(maxPrice) : undefined,
        weekday: weekday !== undefined && weekday !== '' ? Number(weekday) : undefined,
        qualification,
        minRating: minRating !== undefined && minRating !== '' ? Number(minRating) : undefined,
        minExperience:
          minExperience !== undefined && minExperience !== '' ? Number(minExperience) : undefined,
        classType,
        sort,
        page: page ? Number(page) : 1,
        limit: limit ? Number(limit) : 12,
      },
      viewer?.sub,
    );
  }

  @Public()
  @Get('marketplace/compare')
  @ApiOperation({ summary: 'Compare up to 4 verified teachers and packages side-by-side' })
  compareTeachers(@Query('teacherIds') teacherIds?: string) {
    const list = (teacherIds ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return this.marketplaceHiring.compareTeachers(list);
  }

  @Public()
  @Get('marketplace/teachers/:teacherId')
  @ApiOperation({ summary: 'Get public teacher profile, schedule, packages, reviews, and FAQs' })
  getPublicTeacher(
    @Param('teacherId') teacherId: string,
    @CurrentUser() viewer?: AuthenticatedUser,
  ) {
    return this.marketplaceHiring.getPublicTeacherProfile(teacherId, viewer?.sub);
  }

  // =========================================================================
  // SIGNED SERVER-SIDE PAYMENT WEBHOOK
  // =========================================================================

  @Public()
  @Post('payments/webhook')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify HMAC-SHA256 signed payment webhook and reconcile transaction' })
  handlePaymentWebhook(
    @Body() dto: PaymentWebhookDto,
    @Headers('x-knowmili-signature') signature?: string,
  ) {
    return this.paymentsFinance.processSignedWebhook(
      dto,
      JSON.stringify(dto),
      signature ?? '',
    );
  }

  // =========================================================================
  // AUTHENTICATED STUDENT TEACHER-GUIDED LEARNING ENDPOINTS
  // =========================================================================

  @ApiBearerAuth()
  @Get('student/favorites')
  @ApiOperation({ summary: 'List student favorite teachers' })
  listFavorites(@CurrentUser() user: AuthenticatedUser) {
    return this.marketplaceHiring.listFavoriteTeachers(user.sub);
  }

  @ApiBearerAuth()
  @Post('student/favorites/:teacherId')
  @ApiOperation({ summary: 'Toggle favorite teacher' })
  toggleFavorite(
    @CurrentUser() user: AuthenticatedUser,
    @Param('teacherId') teacherId: string,
  ) {
    return this.marketplaceHiring.toggleFavoriteTeacher(user.sub, teacherId);
  }

  @ApiBearerAuth()
  @Post('student/enrollments/mode')
  @ApiOperation({ summary: 'Select self-learning or teacher-guided mode for a course enrollment' })
  selectEnrollmentMode(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SelectEnrollmentModeDto,
  ) {
    return this.marketplaceHiring.selectCourseEnrollmentMode(user.sub, dto);
  }

  @ApiBearerAuth()
  @Get('student/my-teachers')
  @ApiOperation({ summary: 'Get student enrollments, hire requests, active teachers & payments' })
  getMyTeachersHub(@CurrentUser() user: AuthenticatedUser) {
    return this.marketplaceHiring.getStudentTeachersHub(user.sub);
  }

  @ApiBearerAuth()
  @Get('student/dashboard-feed')
  @ApiOperation({ summary: 'Get today teacher-assigned tasks, upcoming live classes & unread messages' })
  getStudentDashboardFeed(@CurrentUser() user: AuthenticatedUser) {
    return this.workspaceLearning.getStudentGuidedLearningFeed(user.sub);
  }

  @ApiBearerAuth()
  @Post('student/hire-requests')
  @ApiOperation({ summary: 'Submit a hiring request to a verified teacher for a specific course' })
  createHireRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateHireRequestDto,
  ) {
    return this.marketplaceHiring.createHireRequest(user.sub, dto);
  }

  @ApiBearerAuth()
  @Post('student/hire-requests/:requestId/cancel')
  @ApiOperation({ summary: 'Cancel an open hire request' })
  cancelHireRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Param('requestId') requestId: string,
  ) {
    return this.marketplaceHiring.cancelHireRequest(user.sub, requestId);
  }

  @ApiBearerAuth()
  @Post('student/payments/checkout')
  @ApiOperation({ summary: 'Process sandbox marketplace checkout (initial hire, renewal, upgrade)' })
  checkoutPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: MarketplaceCheckoutDto,
  ) {
    return this.paymentsFinance.checkoutMarketplacePayment(user.sub, dto);
  }

  @ApiBearerAuth()
  @Post('student/payments/refunds')
  @ApiOperation({ summary: 'Submit a refund request for a marketplace payment' })
  requestRefund(@CurrentUser() user: AuthenticatedUser, @Body() dto: RequestRefundDto) {
    return this.paymentsFinance.requestStudentRefund(user.sub, dto);
  }

  @ApiBearerAuth()
  @Post('student/class-bookings')
  @ApiOperation({ summary: 'Book a teacher class date and receive Meet link plus matching Drive documents' })
  bookTeacherClass(@CurrentUser() user: AuthenticatedUser, @Body() dto: BookTeacherClassDto) {
    return this.classesAssessments.bookStudentClass(user.sub, dto);
  }

  @ApiBearerAuth()
  @Get('student/class-bookings')
  @ApiOperation({ summary: 'List the student booked classes, Meet links, and sent documents' })
  listStudentClassBookings(@CurrentUser() user: AuthenticatedUser) {
    return this.classesAssessments.listStudentClassBookings(user.sub);
  }

  @ApiBearerAuth()
  @Get('student/contracts/:contractId/workspace')
  @ApiOperation({ summary: 'Access student personal learning workspace for an active/past contract' })
  getStudentWorkspace(
    @CurrentUser() user: AuthenticatedUser,
    @Param('contractId') contractId: string,
  ) {
    return this.workspaceLearning.getIndividualStudentWorkspace(
      contractId,
      user.sub,
      user.role,
    );
  }

  @ApiBearerAuth()
  @Patch('student/contracts/:contractId/status')
  @ApiOperation({ summary: 'Cancel own teaching contract' })
  cancelContract(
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

  @ApiBearerAuth()
  @Patch('student/tasks/:taskId')
  @ApiOperation({ summary: 'Complete or add a note to an assigned daily learning task' })
  updateStudentTask(
    @CurrentUser() user: AuthenticatedUser,
    @Param('taskId') taskId: string,
    @Body() dto: UpdateTaskStatusDto,
  ) {
    return this.workspaceLearning.updateLearningTask(taskId, user.sub, user.role, dto);
  }

  @ApiBearerAuth()
  @Post('student/assignments/:assignmentId/submit')
  @ApiOperation({ summary: 'Submit or resubmit an assigned homework assignment' })
  submitAssignment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('assignmentId') assignmentId: string,
    @Body() dto: SubmitAssignmentDto,
  ) {
    return this.classesAssessments.submitAssignment(assignmentId, user.sub, dto);
  }

  @ApiBearerAuth()
  @Get('student/materials/:materialId')
  @ApiOperation({ summary: 'Access a protected study material item (enforces contract permissions)' })
  getProtectedMaterial(
    @CurrentUser() user: AuthenticatedUser,
    @Param('materialId') materialId: string,
  ) {
    return this.classesAssessments.getAuthorizedMaterialById(materialId, user.sub, user.role);
  }

  @ApiBearerAuth()
  @Post('student/materials/:materialId/complete')
  @ApiOperation({ summary: 'Toggle study material completion status' })
  toggleMaterialCompletion(
    @CurrentUser() user: AuthenticatedUser,
    @Param('materialId') materialId: string,
  ) {
    return this.classesAssessments.toggleMaterialCompletion(materialId, user.sub);
  }

  @ApiBearerAuth()
  @Post('student/exams/:examId/submit')
  @ApiOperation({ summary: 'Submit answers for an assigned teacher mock/practice exam' })
  submitExamAttempt(
    @CurrentUser() user: AuthenticatedUser,
    @Param('examId') examId: string,
    @Body() dto: SubmitExamAttemptDto,
  ) {
    return this.classesAssessments.submitExamAttempt(examId, user.sub, dto);
  }

  @ApiBearerAuth()
  @Post('student/reviews')
  @ApiOperation({ summary: 'Submit a teacher review from a registered user or verified engagement' })
  submitReview(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SubmitTeacherReviewDto,
  ) {
    return this.aiCommsAdmin.submitVerifiedReview(user.sub, dto);
  }
}
