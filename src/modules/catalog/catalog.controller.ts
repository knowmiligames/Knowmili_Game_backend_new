import { Body, Controller, Get, Put, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Public } from '@/common/decorators/public.decorator';
import { CatalogService } from './catalog.service';
import { CourseSummaryDto } from './dto/course-summary.dto';
import { UpsertUserCourseDto } from './dto/user-course.dto';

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
  @Put('user-courses')
  @ApiOperation({ summary: 'Record or update a started course for a user' })
  async saveUserCourse(@Body() body: UpsertUserCourseDto) {
    return this.catalogService.saveUserStartedCourse(body);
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
  @Get('countries')
  @ApiOperation({ summary: 'List published destination countries and their lock state' })
  async listCountries() {
    return this.catalogService.listPublishedCountries();
  }
}
