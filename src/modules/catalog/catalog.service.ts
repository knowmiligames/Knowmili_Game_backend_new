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
  }) {
    return this.catalogRepository.upsertUserStartedCourse(payload);
  }

  async listPublishedLearningPaths(subCategoryIds?: string[]) {
    return this.catalogRepository.findPublishedLearningPaths(subCategoryIds);
  }

  async listPublishedCountries() {
    return this.catalogRepository.findPublishedCountries();
  }
}
