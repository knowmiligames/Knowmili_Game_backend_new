import { Body, Controller, Get, Param, Patch, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthenticatedUser } from '@/common/decorators/current-user.decorator';
import { Roles } from '@/common/decorators/roles.decorator';
import { Role } from '@/common/types/role.enum';
import { AiCommsAdminService } from '../services/ai-comms-admin.service';
import {
  AdminCommissionConfigDto,
  AdminModerateItemDto,
  AdminProcessPayoutDto,
  AdminResolveRefundDto,
  AdminSubjectRequestDecisionDto,
  AdminVerificationDecisionDto,
} from '../dto/teacher-ecosystem.dto';

@ApiTags('Teacher Ecosystem Internal Administration')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('teacher-ecosystem/admin')
export class EcosystemAdminController {
  constructor(private readonly aiCommsAdmin: AiCommsAdminService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Complete platform operations dashboard for Teacher Marketplace' })
  getAdminOverview() {
    return this.aiCommsAdmin.getAdminOperationsDashboard();
  }

  @Post('verifications/:verificationId/decision')
  @ApiOperation({ summary: 'Approve, reject, or request resubmission for teacher verification' })
  decideVerification(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('verificationId') verificationId: string,
    @Body() dto: AdminVerificationDecisionDto,
  ) {
    return this.aiCommsAdmin.adminDecideVerification(admin.sub, verificationId, dto);
  }

  @Put('commission-config')
  @ApiOperation({ summary: 'Configure marketplace commission %, payout rules & extra SSW categories' })
  updateCommissionConfig(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: AdminCommissionConfigDto,
  ) {
    return this.aiCommsAdmin.adminUpdateCommissionConfig(admin.sub, dto);
  }

  @Post('payouts/:payoutId/process')
  @ApiOperation({ summary: 'Process, complete, or reject a teacher withdrawal request' })
  processPayout(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('payoutId') payoutId: string,
    @Body() dto: AdminProcessPayoutDto,
  ) {
    return this.aiCommsAdmin.adminProcessPayout(admin.sub, payoutId, dto);
  }

  @Post('refunds/:refundId/resolve')
  @ApiOperation({ summary: 'Approve or reject a student refund request and adjust financial ledger' })
  resolveRefund(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('refundId') refundId: string,
    @Body() dto: AdminResolveRefundDto,
  ) {
    return this.aiCommsAdmin.adminResolveRefund(admin.sub, refundId, dto);
  }

  @Post('subject-requests/:requestId/decision')
  @ApiOperation({ summary: 'Review a teacher subject request' })
  decideSubjectRequest(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('requestId') requestId: string,
    @Body() dto: AdminSubjectRequestDecisionDto,
  ) {
    return this.aiCommsAdmin.adminDecideSubjectRequest(admin.sub, requestId, dto);
  }

  @Patch('moderation/:kind/:id')
  @ApiOperation({ summary: 'Moderate a reported review, user report, or contract dispute' })
  moderateItem(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('kind') kind: 'review' | 'report' | 'dispute',
    @Param('id') id: string,
    @Body() dto: AdminModerateItemDto,
  ) {
    return this.aiCommsAdmin.adminModerateEntity(admin.sub, kind, id, dto);
  }
}
