import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Ip,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { CurrentUser, type AuthenticatedUser } from '@/common/decorators/current-user.decorator';
import { Public } from '@/common/decorators/public.decorator';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { GoogleAuthDto, SaveGoogleClientConfigDto } from './dto/google-auth.dto';
import { AuthResponseDto } from './dto/auth-response.dto';
import { ChangePasswordDto, UpdateProfileDto } from './dto/update-profile.dto';

class RefreshSessionBodyDto {
  @IsString()
  refreshToken!: string;
}

class DeactivateAccountBodyDto {
  @IsOptional()
  @IsString()
  reason?: string;
}

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Register a new student or teacher account and persist to MongoDB' })
  @ApiCreatedResponse({ type: AuthResponseDto })
  async register(
    @Body() dto: RegisterDto,
    @Headers('user-agent') userAgent?: string,
    @Ip() ipAddress?: string,
  ): Promise<AuthResponseDto> {
    return this.authService.register(dto, { userAgent, ipAddress });
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Authenticate an existing user and return access token' })
  @ApiOkResponse({ type: AuthResponseDto })
  async login(
    @Body() dto: LoginDto,
    @Headers('user-agent') userAgent?: string,
    @Ip() ipAddress?: string,
  ): Promise<AuthResponseDto> {
    return this.authService.login(dto, { userAgent, ipAddress });
  }

  @Public()
  @Get('google/config')
  @ApiOperation({ summary: 'Get active Google OAuth 2.0 Web Client ID for frontend sign-in/sign-up' })
  async getGoogleConfig() {
    return this.authService.getGoogleOAuthConfig();
  }

  @Public()
  @Put('google/config')
  @ApiOperation({ summary: 'Configure Google OAuth 2.0 Web Client ID in MongoDB' })
  async saveGoogleConfig(@Body() dto: SaveGoogleClientConfigDto) {
    return this.authService.saveGoogleOAuthConfig(dto.clientId);
  }

  @Public()
  @Post('google')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Sign in or sign up with a verified Google OAuth 2.0 token and return JWT session',
  })
  @ApiOkResponse({ type: AuthResponseDto })
  async googleAuth(
    @Body() dto: GoogleAuthDto,
    @Headers('user-agent') userAgent?: string,
    @Ip() ipAddress?: string,
  ): Promise<AuthResponseDto> {
    return this.authService.googleAuthenticate(dto, { userAgent, ipAddress });
  }

  @Public()
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify user email with 6-digit OTP code' })
  async verifyEmail(@Body() body: { email: string; code: string }) {
    return this.authService.verifyEmail(body.email, body.code);
  }

  @Public()
  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resend 6-digit email verification code' })
  async resendVerification(@Body() body: { email: string }) {
    return this.authService.resendVerification(body.email);
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send 6-digit password reset code to user email' })
  async forgotPassword(@Body() body: { email: string }) {
    return this.authService.forgotPassword(body.email);
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset user password using 6-digit email code' })
  async resetPassword(@Body() body: { email: string; code: string; newPassword: string }) {
    return this.authService.resetPassword(body.email, body.code, body.newPassword);
  }

  @Public()
  @Get('profile/:userId')
  @ApiOperation({ summary: 'Get user profile and learning preferences' })
  async getProfile(@Param('userId') userId: string) {
    return this.authService.getProfile(userId);
  }

  @Public()
  @Patch('profile/:userId')
  @ApiOperation({ summary: 'Update user profile and learning preferences' })
  async updateProfile(@Param('userId') userId: string, @Body() dto: UpdateProfileDto) {
    return this.authService.updateProfile(userId, dto);
  }

  @Public()
  @Post('change-password/:userId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Change account password after verifying current password' })
  async changePassword(@Param('userId') userId: string, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(userId, dto);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate refresh token and issue a fresh JWT access token' })
  @ApiOkResponse({ type: AuthResponseDto })
  async refresh(@Body() body: RefreshSessionBodyDto): Promise<AuthResponseDto> {
    return this.authService.refreshSession(body.refreshToken);
  }

  @ApiBearerAuth()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke current active session' })
  async logout(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.logoutSession(user.sub, user.sessionId);
  }

  @ApiBearerAuth()
  @Get('sessions')
  @ApiOperation({ summary: 'List active login sessions for the authenticated user' })
  async listSessions(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.listSessions(user.sub);
  }

  @ApiBearerAuth()
  @Delete('sessions/:sessionId')
  @ApiOperation({ summary: 'Revoke a specific active login session' })
  async revokeSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId') sessionId: string,
  ) {
    return this.authService.revokeSession(user.sub, sessionId);
  }

  @ApiBearerAuth()
  @Post('deactivate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Deactivate own account and revoke all active sessions' })
  async deactivate(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: DeactivateAccountBodyDto,
  ) {
    return this.authService.deactivateAccount(user.sub, body?.reason);
  }
}
