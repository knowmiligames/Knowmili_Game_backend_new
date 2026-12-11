import { Injectable } from '@nestjs/common';
import { AdminRepository, type AdminOverviewStats } from './admin.repository';
import type {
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
  SaveExamLevelDto,
  SaveGameSequenceDto,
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
  SaveWrongAnswerConfigDto,
  UpdateAdminUserDto,
  UpdateCountryDto,
  UpdateCourseCategoryDto,
  UpdateCourseDto,
  UpdateNotificationCampaignStatusDto,
  UpdateUserLeagueTierDto,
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

  saveTheory(dto: CreateTheoryDto) {
    return this.adminRepository.saveTheory(dto);
  }

  deleteTheory(id: string) {
    return this.adminRepository.deleteTheory(id);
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

  listLearningPathOrganizers() {
    return this.adminRepository.listLearningPathOrganizers();
  }

  saveLearningPathOrganizer(dto: SaveLearningPathOrganizerDto) {
    return this.adminRepository.saveLearningPathOrganizer(dto);
  }

  deleteLearningPathOrganizer(id: string) {
    return this.adminRepository.deleteLearningPathOrganizer(id);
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

  listAlphabetPractices(countryCode?: string) {
    return this.adminRepository.listAlphabetPractices(countryCode);
  }

  saveAlphabetPractice(dto: SaveAlphabetPracticeDto) {
    return this.adminRepository.saveAlphabetPractice(dto);
  }

  reorderAlphabetPractices(dto: ReorderAlphabetPracticesDto) {
    return this.adminRepository.reorderAlphabetPractices(dto);
  }

  deleteAlphabetPractice(id: string) {
    return this.adminRepository.deleteAlphabetPractice(id);
  }

  saveAlphabetLessonArrangements(dto: SaveAlphabetLessonArrangementDto) {
    return this.adminRepository.saveAlphabetLessonArrangements(dto);
  }

  listReadingPractices(countryCode?: string) {
    return this.adminRepository.listReadingPractices(countryCode);
  }

  saveReadingPractice(dto: SaveReadingPracticeDto) {
    return this.adminRepository.saveReadingPractice(dto);
  }

  deleteReadingPractice(id: string) {
    return this.adminRepository.deleteReadingPractice(id);
  }

  listVocabularyBanks() {
    return this.adminRepository.listVocabularyBanks();
  }

  saveVocabularyBank(dto: SaveVocabularyBankDto) {
    return this.adminRepository.saveVocabularyBank(dto);
  }

  deleteVocabularyBank(id: string) {
    return this.adminRepository.deleteVocabularyBank(id);
  }

  listKanjiBanks() {
    return this.adminRepository.listKanjiBanks();
  }

  saveKanjiBank(dto: SaveKanjiBankDto) {
    return this.adminRepository.saveKanjiBank(dto);
  }

  deleteKanjiBank(id: string) {
    return this.adminRepository.deleteKanjiBank(id);
  }

  getEconomyConfig() {
    return this.adminRepository.getEconomyConfig();
  }

  saveEconomyConfig(dto: SaveEconomyConfigDto) {
    return this.adminRepository.saveEconomyConfig(dto);
  }

  getWrongAnswerConfig() {
    return this.adminRepository.getWrongAnswerConfig();
  }

  saveWrongAnswerConfig(dto: SaveWrongAnswerConfigDto) {
    return this.adminRepository.saveWrongAnswerConfig(dto);
  }

  getAdminLeaderboardsOverview() {
    return this.adminRepository.getAdminLeaderboardsOverview();
  }

  saveLeaderboardConfig(dto: SaveLeaderboardConfigDto) {
    return this.adminRepository.saveLeaderboardConfig(dto);
  }

  updateUserLeagueTier(dto: UpdateUserLeagueTierDto) {
    return this.adminRepository.updateUserLeagueTier(dto);
  }

  settleWeeklyLeaguesNow() {
    return this.adminRepository.settleWeeklyLeaguesNow();
  }

  getNotificationsAdminOverview() {
    return this.adminRepository.getNotificationsAdminOverview();
  }

  saveNotificationSystemConfig(dto: SaveNotificationSystemConfigDto) {
    return this.adminRepository.saveNotificationSystemConfig(dto);
  }

  saveNotificationCampaign(dto: SaveNotificationCampaignDto) {
    return this.adminRepository.saveNotificationCampaign(dto);
  }

  updateNotificationCampaignStatus(id: string, dto: UpdateNotificationCampaignStatusDto) {
    return this.adminRepository.updateNotificationCampaignStatus(id, dto);
  }

  deleteNotificationCampaign(id: string) {
    return this.adminRepository.deleteNotificationCampaign(id);
  }

  getAdminSubscriptionsOverview() {
    return this.adminRepository.getAdminSubscriptionsOverview();
  }

  saveGlobalSubscriptionConfig(dto: SaveGlobalSubscriptionConfigDto) {
    return this.adminRepository.saveGlobalSubscriptionConfig(dto);
  }

  adminManualUpdateUserSubscription(dto: AdminManualUserSubscriptionDto) {
    return this.adminRepository.adminManualUpdateUserSubscription(dto);
  }

  resolveSubscriptionRequest(id: string, dto: ResolveSubscriptionRequestDto) {
    return this.adminRepository.resolveSubscriptionRequest(id, dto);
  }
}
