import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Sse,
  type MessageEvent,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsIn } from 'class-validator';
import type { Observable } from 'rxjs';
import { CurrentUser, type AuthenticatedUser } from '@/common/decorators/current-user.decorator';
import { EcosystemRealtimeService } from '../realtime.service';
import { AiCommsAdminService } from '../services/ai-comms-admin.service';
import { ReportEntityDto, SendMessageDto } from '../dto/teacher-ecosystem.dto';

class TypingIndicatorDto {
  @IsBoolean()
  isTyping!: boolean;
}

class ConversationControlDto {
  @IsIn(['MUTE', 'UNMUTE', 'BLOCK', 'UNBLOCK'])
  action!: 'MUTE' | 'UNMUTE' | 'BLOCK' | 'UNBLOCK';
}

class PresenceUpdateDto {
  @IsIn(['ONLINE', 'AWAY', 'OFFLINE'])
  status!: 'ONLINE' | 'AWAY' | 'OFFLINE';
}

@ApiTags('Real-Time Messaging & Notifications')
@ApiBearerAuth()
@Controller('teacher-ecosystem')
export class CommsRealtimeController {
  constructor(
    private readonly realtime: EcosystemRealtimeService,
    private readonly aiCommsAdmin: AiCommsAdminService,
  ) {}

  @Sse('realtime/stream')
  @ApiOperation({ summary: 'Server-Sent Events stream for real-time messages, typing & notifications' })
  streamEvents(@CurrentUser() user: AuthenticatedUser): Observable<MessageEvent> {
    return this.realtime.subscribeForUser(user.sub);
  }

  @Post('realtime/presence')
  @ApiOperation({ summary: 'Update online availability status' })
  updatePresence(@CurrentUser() user: AuthenticatedUser, @Body() dto: PresenceUpdateDto) {
    this.realtime.setPresence(user.sub, dto.status);
    return { userId: user.sub, status: dto.status };
  }

  @Get('messaging/conversations')
  @ApiOperation({ summary: 'List authorized private course conversations' })
  listConversations(@CurrentUser() user: AuthenticatedUser) {
    return this.aiCommsAdmin.listConversations(user.sub);
  }

  @Get('messaging/conversations/:conversationId/messages')
  @ApiOperation({ summary: 'Get conversation history (marks unread messages as read)' })
  listMessages(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId') conversationId: string,
    @Query('q') q?: string,
  ) {
    return this.aiCommsAdmin.listMessages(conversationId, user.sub, user.role, q);
  }

  @Post('messaging/messages')
  @ApiOperation({ summary: 'Send a text/image/PDF/audio message in an authorized conversation' })
  sendMessage(@CurrentUser() user: AuthenticatedUser, @Body() dto: SendMessageDto) {
    return this.aiCommsAdmin.sendMessage(user.sub, user.role, dto);
  }

  @Post('messaging/conversations/:conversationId/typing')
  @ApiOperation({ summary: 'Emit real-time typing indicator to conversation peer' })
  sendTyping(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId') conversationId: string,
    @Body() dto: TypingIndicatorDto,
  ) {
    return this.aiCommsAdmin.sendTyping(conversationId, user.sub, user.role, dto.isTyping);
  }

  @Patch('messaging/conversations/:conversationId/controls')
  @ApiOperation({ summary: 'Mute, unmute, block, or unblock a conversation' })
  updateControls(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId') conversationId: string,
    @Body() dto: ConversationControlDto,
  ) {
    return this.aiCommsAdmin.toggleConversationControls(
      conversationId,
      user.sub,
      user.role,
      dto.action,
    );
  }

  @Get('notifications')
  @ApiOperation({ summary: 'List in-app notifications and unread counter' })
  listNotifications(@CurrentUser() user: AuthenticatedUser) {
    return this.aiCommsAdmin.listNotifications(user.sub);
  }

  @Post('notifications/read-all')
  @ApiOperation({ summary: 'Mark all notifications as read' })
  markAllRead(@CurrentUser() user: AuthenticatedUser) {
    return this.aiCommsAdmin.markAllNotificationsRead(user.sub);
  }

  @Patch('notifications/:notificationId/read')
  @ApiOperation({ summary: 'Mark a notification as read' })
  markOneRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('notificationId') notificationId: string,
  ) {
    return this.aiCommsAdmin.markNotificationRead(user.sub, notificationId);
  }

  @Post('safety/report')
  @ApiOperation({ summary: 'Report a user, message, review, or contract dispute for moderation' })
  submitSafetyReport(@CurrentUser() user: AuthenticatedUser, @Body() dto: ReportEntityDto) {
    return this.aiCommsAdmin.submitSafetyReport(user.sub, user.role, dto);
  }
}
