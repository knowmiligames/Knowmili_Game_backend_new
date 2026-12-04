import { Injectable } from '@nestjs/common';
import { AdminRepository, type AdminOverviewStats } from './admin.repository';
import type {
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

@Injectable()
export class AdminService {
  constructor(private readonly adminRepository: AdminRepository) {}

  getOverview(): Promise<AdminOverviewStats> {
    return this.adminRepository.getOverviewStats();
  }

  listCourses() {
    return this.adminRepository.listCourses();
  }

  createCourse(dto: CreateCourseDto) {
    return this.adminRepository.createCourse(dto);
  }

  updateCourse(id: string, dto: UpdateCourseDto) {
    return this.adminRepository.updateCourse(id, dto);
  }

  duplicateCourse(id: string) {
    return this.adminRepository.duplicateCourse(id);
  }

  deleteCourse(id: string) {
    return this.adminRepository.deleteCourse(id);
  }

  listCourseCategories() {
    return this.adminRepository.listCourseCategories();
  }

  createCourseCategory(dto: CreateCourseCategoryDto) {
    return this.adminRepository.createCourseCategory(dto);
  }

  updateCourseCategory(id: string, dto: UpdateCourseCategoryDto) {
    return this.adminRepository.updateCourseCategory(id, dto);
  }

  deleteCourseCategory(id: string) {
    return this.adminRepository.deleteCourseCategory(id);
  }

  listCategoryPages() {
    return this.adminRepository.listCategoryPages();
  }

  saveCategoryPage(dto: SaveCategoryPageDto) {
    return this.adminRepository.saveCategoryPage(dto);
  }

  deleteCategoryPage(id: string) {
    return this.adminRepository.deleteCategoryPage(id);
  }

  listQuestions() {
    return this.adminRepository.listQuestions();
  }

  createQuestion(dto: CreateQuestionDto) {
    return this.adminRepository.createQuestion(dto);
  }

  listTheory() {
    return this.adminRepository.listTheory();
  }

  createTheory(dto: CreateTheoryDto) {
    return this.adminRepository.createTheory(dto);
  }

  listGameSequences() {
    return this.adminRepository.listGameSequences();
  }

  saveGameSequence(dto: SaveGameSequenceDto) {
    return this.adminRepository.saveGameSequence(dto);
  }

  listExamLevels(subCategoryId?: string) {
    return this.adminRepository.listExamLevels(subCategoryId);
  }

  saveExamLevel(dto: SaveExamLevelDto) {
    return this.adminRepository.saveExamLevel(dto);
  }

  deleteExamLevel(id: string) {
    return this.adminRepository.deleteExamLevel(id);
  }

  saveQuestionTheory(dto: SaveQuestionTheoryDto) {
    return this.adminRepository.saveQuestionTheory(dto);
  }

  listLearningPaths() {
    return this.adminRepository.listLearningPaths();
  }

  saveLearningPath(dto: SaveLearningPathDto) {
    return this.adminRepository.saveLearningPath(dto);
  }

  deleteLearningPath(id: string) {
    return this.adminRepository.deleteLearningPath(id);
  }

  listUsers(group?: 'students' | 'staff') {
    return this.adminRepository.listUsers(group);
  }

  createUser(dto: CreateAdminUserDto) {
    return this.adminRepository.createUser(dto);
  }

  updateUser(id: string, dto: UpdateAdminUserDto) {
    return this.adminRepository.updateUser(id, dto);
  }

  deleteUser(id: string) {
    return this.adminRepository.deleteUser(id);
  }

  listStudentEnrollments() {
    return this.adminRepository.listStudentEnrollments();
  }

  resetStudentEnrollment(id: string) {
    return this.adminRepository.resetStudentEnrollment(id);
  }

  listStaffInvitations() {
    return this.adminRepository.listStaffInvitations();
  }

  createStaffInvitation(dto: CreateStaffInvitationDto) {
    return this.adminRepository.createStaffInvitation(dto);
  }

  revokeStaffInvitation(id: string) {
    return this.adminRepository.revokeStaffInvitation(id);
  }

  deleteStaffInvitation(id: string) {
    return this.adminRepository.deleteStaffInvitation(id);
  }

  listRolePolicies() {
    return this.adminRepository.listRolePolicies();
  }

  saveRolePolicy(dto: SaveRolePolicyDto) {
    return this.adminRepository.saveRolePolicy(dto);
  }

  listCountries() {
    return this.adminRepository.listCountries();
  }

  createCountry(dto: CreateCountryDto) {
    return this.adminRepository.createCountry(dto);
  }

  updateCountry(id: string, dto: UpdateCountryDto) {
    return this.adminRepository.updateCountry(id, dto);
  }

  deleteCountry(id: string) {
    return this.adminRepository.deleteCountry(id);
  }
}
