import { Module } from '@nestjs/common';
import { AuthModule } from '@/modules/auth/auth.module';
import { TeacherEcosystemIndexService } from './teacher-ecosystem.indexes';
import { EcosystemRealtimeService } from './realtime.service';
import { CoursesAndAuditService } from './services/courses-and-audit.service';
import { OnboardingProfileService } from './services/onboarding-profile.service';
import { MarketplaceHiringService } from './services/marketplace-hiring.service';
import { PaymentsFinanceService } from './services/payments-finance.service';
import { WorkspaceLearningService } from './services/workspace-learning.service';
import { ClassesAssessmentsService } from './services/classes-assessments.service';
import { AiCommsAdminService } from './services/ai-comms-admin.service';
import { TeacherWorkspaceController } from './controllers/teacher.controller';
import { MarketplaceStudentController } from './controllers/marketplace-student.controller';
import { CommsRealtimeController } from './controllers/comms-realtime.controller';
import { EcosystemAdminController } from './controllers/ecosystem-admin.controller';

@Module({
  imports: [AuthModule],
  controllers: [
    TeacherWorkspaceController,
    MarketplaceStudentController,
    CommsRealtimeController,
    EcosystemAdminController,
  ],
  providers: [
    TeacherEcosystemIndexService,
    EcosystemRealtimeService,
    CoursesAndAuditService,
    OnboardingProfileService,
    MarketplaceHiringService,
    PaymentsFinanceService,
    WorkspaceLearningService,
    ClassesAssessmentsService,
    AiCommsAdminService,
  ],
  exports: [
    CoursesAndAuditService,
    OnboardingProfileService,
    MarketplaceHiringService,
    PaymentsFinanceService,
  ],
})
export class TeacherEcosystemModule {}
