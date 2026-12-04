import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '@/common/decorators/public.decorator';
import { AdminService } from './admin.service';
import {
  CreateAdminUserDto,
  CreateCountryDto,
  CreateCourseCategoryDto,
  CreateCourseDto,
  CreateQuestionDto,
  CreateStaffInvitationDto,
  CreateTheoryDto,
  SaveCategoryPageDto,
  SaveExamLevelDto,
  SaveGameSequenceDto,
  SaveLearningPathDto,
  SaveQuestionTheoryDto,
  SaveRolePolicyDto,
  UpdateAdminUserDto,
  UpdateCountryDto,
  UpdateCourseCategoryDto,
  UpdateCourseDto,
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
  @Put('exam-levels/question-theory')
  @ApiOperation({ summary: 'Save rich theory document (paragraphs, tables) for an exam question' })
  saveQuestionTheory(@Body() dto: SaveQuestionTheoryDto) {
    return this.adminService.saveQuestionTheory(dto);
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
}
