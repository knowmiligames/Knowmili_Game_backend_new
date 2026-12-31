import { Body, Controller, Get, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, type AuthenticatedUser } from '@/common/decorators/current-user.decorator';
import { Public } from '@/common/decorators/public.decorator';
import { AiAssistantService } from './ai-assistant.service';
import { AiChatRequestDto } from './dto/ai-chat.dto';

@Controller('ai-assistant')
export class AiAssistantController {
  constructor(private readonly aiAssistantService: AiAssistantService) {}

  @Public()
  @Get('status')
  getStatus(@CurrentUser() user?: AuthenticatedUser) {
    return this.aiAssistantService.getStatus(user);
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Post('chat')
  chat(@Body() dto: AiChatRequestDto, @CurrentUser() user?: AuthenticatedUser) {
    return this.aiAssistantService.chat(dto, user);
  }
}
