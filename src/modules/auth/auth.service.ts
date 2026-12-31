import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import type { EnvConfig } from '@/config/env.schema';
import {
  AuthRepository,
  DEFAULT_PLATFORM_SETTINGS,
  type PlatformSettings,
  type UserDocument,
} from './auth.repository';
import { EmailService } from './email.service';
import { Role } from '@/common/types/role.enum';
import type { RegisterDto } from './dto/register.dto';
import type { LoginDto } from './dto/login.dto';
import type { GoogleAuthDto } from './dto/google-auth.dto';
import type { AuthResponseDto } from './dto/auth-response.dto';
import type { ChangePasswordDto, UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly emailService: EmailService,
  ) {}

  private async loadPlatformSettings(): Promise<PlatformSettings> {
    try {
      if (typeof this.authRepository.getPlatformSettings !== 'function') {
        return DEFAULT_PLATFORM_SETTINGS;
      }
      return await this.authRepository.getPlatformSettings();
    } catch {
      return DEFAULT_PLATFORM_SETTINGS;
    }
  }

  async register(
    dto: RegisterDto,
    meta?: { userAgent?: string; ipAddress?: string },
  ): Promise<AuthResponseDto> {
    const settings = await this.loadPlatformSettings();
    if (!settings.allowRegistration) {
      throw new ForbiddenException('New registrations are closed.');
    }
    const existing = await this.authRepository.findByEmail(dto.email);
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = this.hashPassword(dto.password);
    const created = await this.authRepository.createUser({
      email: dto.email,
      passwordHash,
      displayName: dto.displayName,
      role: dto.accountType === 'TEACHER' ? Role.TEACHER : Role.STUDENT,
      targetTrack: dto.targetTrack ?? 'JLPT_N5',
      locale: dto.locale ?? settings.defaultLocale,
    });

    const code = this.generateOtpCode();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await this.authRepository.setVerificationCode(created.email, this.hashOtp(code), expiresAt);
    await this.emailService.sendVerificationCode(created.email, created.displayName, code);

    return await this.buildAuthResponse(created, meta);
  }

  async verifyEmail(email: string, code: string) {
    const user = await this.authRepository.findByEmail(email);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    if (user.emailVerified) {
      return { verified: true };
    }
    const settings = await this.loadPlatformSettings();
    if ((user.otpAttempts ?? 0) >= settings.maxOtpAttempts) {
      throw new BadRequestException('Too many failed attempts. Please request a new verification code.');
    }
    if (!user.verificationCode || !this.verifyOtpHash(code.trim(), user.verificationCode)) {
      await this.authRepository.incrementOtpAttempts(user.email);
      throw new BadRequestException('Invalid verification code');
    }
    if (user.verificationCodeExpiresAt && user.verificationCodeExpiresAt < new Date()) {
      throw new BadRequestException('Verification code has expired. Please request a new one.');
    }
    await this.authRepository.markEmailVerified(user.email);
    void this.emailService
      .sendWelcomeEmail(user.email, user.displayName, user.role)
      .catch(() => undefined);
    return { verified: true };
  }

  async resendVerification(email: string) {
    const user = await this.authRepository.findByEmail(email);
    if (!user) {
      return { sent: true };
    }
    if (user.lastOtpSentAt && Date.now() - new Date(user.lastOtpSentAt).getTime() < 15_000) {
      throw new BadRequestException('Please wait 15 seconds before requesting another code.');
    }
    const code = this.generateOtpCode();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await this.authRepository.setVerificationCode(user.email, this.hashOtp(code), expiresAt);
    await this.emailService.sendVerificationCode(user.email, user.displayName, code);
    return { sent: true };
  }

  async forgotPassword(email: string) {
    const user = await this.authRepository.findByEmail(email);
    if (!user) {
      return { sent: true };
    }
    if (user.lastOtpSentAt && Date.now() - new Date(user.lastOtpSentAt).getTime() < 15_000) {
      throw new BadRequestException('Please wait 15 seconds before requesting another code.');
    }
    const code = this.generateOtpCode();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await this.authRepository.setVerificationCode(user.email, this.hashOtp(code), expiresAt);
    await this.emailService.sendPasswordResetCode(user.email, user.displayName, code);
    return { sent: true };
  }

  async resetPassword(email: string, code: string, newPassword: string) {
    const user = await this.authRepository.findByEmail(email);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    const settings = await this.loadPlatformSettings();
    if ((user.otpAttempts ?? 0) >= settings.maxOtpAttempts) {
      throw new BadRequestException('Too many failed attempts. Please request a new reset code.');
    }
    if (!user.verificationCode || !this.verifyOtpHash(code.trim(), user.verificationCode)) {
      await this.authRepository.incrementOtpAttempts(user.email);
      throw new BadRequestException('Invalid reset code');
    }
    if (user.verificationCodeExpiresAt && user.verificationCodeExpiresAt < new Date()) {
      throw new BadRequestException('Reset code has expired. Please request a new one.');
    }
    if (!newPassword || newPassword.length < 8) {
      throw new BadRequestException('New password must be at least 8 characters');
    }
    const userId = user._id?.toHexString();
    if (!userId) {
      throw new NotFoundException('User not found');
    }
    const passwordHash = this.hashPassword(newPassword);
    await this.authRepository.updatePasswordHash(userId, passwordHash);
    await this.authRepository.markEmailVerified(user.email);
    void this.emailService
      .sendSecurityAlertEmail(
        user.email,
        user.displayName,
        'Your Knowmili password was reset',
        'Your Knowmili account password has been successfully reset. You can now sign in with your new password.',
      )
      .catch(() => undefined);
    return { reset: true };
  }

  private generateOtpCode(): string {
    return String(Math.floor(100000 + Math.random() * 900000));
  }

  private hashOtp(code: string): string {
    return createHash('sha256').update(code).digest('hex');
  }

  private verifyOtpHash(code: string, storedHash: string): boolean {
    const candidate = Buffer.from(this.hashOtp(code), 'hex');
    const expected = Buffer.from(storedHash, 'hex');
    if (candidate.length !== expected.length) return false;
    return timingSafeEqual(candidate, expected);
  }

  async login(
    dto: LoginDto,
    meta?: { userAgent?: string; ipAddress?: string },
  ): Promise<AuthResponseDto> {
    const user = await this.authRepository.findByEmail(dto.email);
    if (!user || !this.verifyPassword(dto.password, user.passwordHash)) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Account is inactive');
    }

    const settings = await this.loadPlatformSettings();
    const isOperator = user.role === Role.ADMIN;
    if (settings.maintenanceMode && !isOperator) {
      throw new ForbiddenException('Knowmili is in maintenance. Please try again later.');
    }

    if (settings.requireEmailVerification && user.emailVerified === false) {
      const code = this.generateOtpCode();
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
      await this.authRepository.setVerificationCode(user.email, this.hashOtp(code), expiresAt);
      await this.emailService.sendVerificationCode(user.email, user.displayName, code);
      throw new ForbiddenException({
        message: 'Please verify your email before signing in. A verification code has been sent.',
        code: 'EMAIL_NOT_VERIFIED',
        email: user.email,
      });
    }

    return await this.buildAuthResponse(user, meta);
  }

  private sanitizeGoogleClientId(raw: string | undefined | null): string {
    return String(raw ?? '')
      .trim()
      .replace(/^['"]+|['"]+$/g, '')
      .trim();
  }

  private isValidGoogleClientId(value: string): boolean {
    return (
      value.length > '.apps.googleusercontent.com'.length &&
      value.endsWith('.apps.googleusercontent.com') &&
      !/\s/.test(value)
    );
  }

  async getGoogleOAuthConfig() {
    const rawEnv = this.sanitizeGoogleClientId(
      this.configService.get('GOOGLE_CLIENT_ID', { infer: true }),
    );
    const envClientId = this.isValidGoogleClientId(rawEnv) ? rawEnv : '';
    const rawStored =
      typeof this.authRepository.getStoredGoogleClientId === 'function'
        ? this.sanitizeGoogleClientId(await this.authRepository.getStoredGoogleClientId())
        : '';
    const storedClientId = this.isValidGoogleClientId(rawStored) ? rawStored : '';
    const clientId = storedClientId || envClientId;
    return {
      clientId,
      configured: Boolean(clientId),
      source: storedClientId ? 'database' : envClientId ? 'env' : 'none',
    };
  }

  async saveGoogleOAuthConfig(rawClientId: string) {
    const clean = this.sanitizeGoogleClientId(rawClientId);
    if (clean.length === 0) {
      await this.authRepository.saveStoredGoogleClientId('');
      return this.getGoogleOAuthConfig();
    }
    if (!this.isValidGoogleClientId(clean)) {
      throw new BadRequestException(
        'Please enter a valid Google OAuth 2.0 Web Client ID ending in .apps.googleusercontent.com',
      );
    }
    const saved = await this.authRepository.saveStoredGoogleClientId(clean);
    return {
      clientId: saved,
      configured: true,
      source: 'database',
    };
  }

  async googleAuthenticate(
    dto: GoogleAuthDto,
    meta?: { userAgent?: string; ipAddress?: string },
  ): Promise<AuthResponseDto> {
    if (!dto.accessToken && !dto.idToken) {
      throw new BadRequestException('Google OAuth token is required');
    }

    const rawEnv = this.sanitizeGoogleClientId(
      this.configService.get('GOOGLE_CLIENT_ID', { infer: true }),
    );
    const rawStored =
      typeof this.authRepository.getStoredGoogleClientId === 'function'
        ? this.sanitizeGoogleClientId(await this.authRepository.getStoredGoogleClientId())
        : '';
    const allowedClientIds = new Set(
      [rawStored, rawEnv].filter((id) => this.isValidGoogleClientId(id)),
    );

    let googleId = '';
    let email = '';
    let emailVerified = false;
    let displayName = '';
    let avatarUrl: string | undefined;

    if (dto.accessToken) {
      const token = dto.accessToken.trim();
      let tokenInfoSub = '';
      let tokenInfoEmail = '';
      let tokenInfoVerified = false;

      if (allowedClientIds.size > 0) {
        const tokenInfoRes = await fetch(
          `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`,
        );
        if (!tokenInfoRes.ok) {
          throw new UnauthorizedException('Invalid or expired Google access token');
        }
        const tokenInfo = (await tokenInfoRes.json()) as {
          aud?: string;
          azp?: string;
          sub?: string;
          email?: string;
          email_verified?: string | boolean;
        };
        const aud = String(tokenInfo.aud ?? '').trim();
        const azp = String(tokenInfo.azp ?? '').trim();
        const matchesAudience =
          (!aud && !azp) ||
          (aud && allowedClientIds.has(aud)) ||
          (azp && allowedClientIds.has(azp));
        if (!matchesAudience) {
          throw new UnauthorizedException('Google token audience mismatch');
        }
        tokenInfoSub = String(tokenInfo.sub ?? '').trim();
        tokenInfoEmail = String(tokenInfo.email ?? '').toLowerCase().trim();
        tokenInfoVerified =
          tokenInfo.email_verified === true || String(tokenInfo.email_verified) === 'true';
      }

      const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!userInfoRes.ok) {
        throw new UnauthorizedException('Unable to verify Google account profile');
      }
      const profile = (await userInfoRes.json()) as {
        sub?: string;
        email?: string;
        email_verified?: string | boolean;
        name?: string;
        given_name?: string;
        picture?: string;
      };
      googleId = String(profile.sub ?? tokenInfoSub).trim();
      email = String(profile.email ?? tokenInfoEmail).toLowerCase().trim();
      emailVerified =
        profile.email_verified === true ||
        String(profile.email_verified) === 'true' ||
        tokenInfoVerified;
      displayName =
        String(profile.name ?? profile.given_name ?? email.split('@')[0] ?? 'Learner').trim();
      avatarUrl = profile.picture ? String(profile.picture) : undefined;
    } else if (dto.idToken) {
      const idToken = dto.idToken.trim();
      const verifyRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
      );
      if (!verifyRes.ok) {
        throw new UnauthorizedException('Invalid or expired Google ID credential');
      }
      const payload = (await verifyRes.json()) as {
        sub?: string;
        aud?: string;
        azp?: string;
        email?: string;
        email_verified?: string | boolean;
        name?: string;
        given_name?: string;
        picture?: string;
      };
      if (allowedClientIds.size > 0) {
        const aud = String(payload.aud ?? '').trim();
        const azp = String(payload.azp ?? '').trim();
        const matchesAudience =
          (!aud && !azp) ||
          (aud && allowedClientIds.has(aud)) ||
          (azp && allowedClientIds.has(azp));
        if (!matchesAudience) {
          throw new UnauthorizedException('Google ID credential audience mismatch');
        }
      }
      googleId = String(payload.sub ?? '').trim();
      email = String(payload.email ?? '').toLowerCase().trim();
      emailVerified =
        payload.email_verified === true || String(payload.email_verified) === 'true';
      displayName =
        String(payload.name ?? payload.given_name ?? email.split('@')[0] ?? 'Learner').trim();
      avatarUrl = payload.picture ? String(payload.picture) : undefined;
    }

    if (!email || !googleId) {
      throw new UnauthorizedException('Google account did not return a valid email address');
    }
    if (!emailVerified) {
      throw new UnauthorizedException('Your Google email address must be verified');
    }

    const settings = await this.loadPlatformSettings();
    const requestedRole = dto.accountType === 'TEACHER' ? Role.TEACHER : Role.STUDENT;
    const shouldApplyRequestedRole =
      dto.mode === 'register' || dto.explicitAccountType === true;

    const existing = await this.authRepository.findByEmail(email);
    if (existing) {
      if (!existing.isActive) {
        throw new UnauthorizedException('Account is inactive');
      }
      const existingOperator = existing.role === Role.ADMIN;
      if (settings.maintenanceMode && !existingOperator) {
        throw new ForbiddenException('Knowmili is in maintenance. Please try again later.');
      }

      const isSwitchableRole =
        existing.role === Role.STUDENT || existing.role === Role.TEACHER;
      const targetRole =
        isSwitchableRole && shouldApplyRequestedRole ? requestedRole : existing.role;
      const roleChangedToTeacher =
        existing.role !== Role.TEACHER && targetRole === Role.TEACHER;

      const existingId = existing._id?.toHexString() ?? '';
      const linked =
        (existingId && typeof this.authRepository.linkGoogleAccount === 'function'
          ? await this.authRepository.linkGoogleAccount(
              existingId,
              googleId,
              avatarUrl,
              targetRole !== existing.role ? targetRole : undefined,
            )
          : null) ?? { ...existing, role: targetRole };

      if (existingId) {
        if (typeof this.authRepository.ensureStarterWallet === 'function') {
          await this.authRepository.ensureStarterWallet(existingId);
        }
        if (
          linked.role === Role.TEACHER &&
          typeof this.authRepository.ensureStarterTeacherProfile === 'function'
        ) {
          await this.authRepository.ensureStarterTeacherProfile(existingId, {
            displayName: linked.displayName || displayName,
            email: linked.email,
            avatarUrl: linked.avatarUrl ?? avatarUrl,
          });
        }
      }

      let needsTeacherSetup = false;
      if (linked.role === Role.TEACHER && (roleChangedToTeacher || dto.mode === 'register')) {
        const setupDone =
          existingId &&
          typeof this.authRepository.hasCompletedTeacherSubjectSetup === 'function'
            ? await this.authRepository.hasCompletedTeacherSubjectSetup(existingId)
            : false;
        needsTeacherSetup = !setupDone;
      }

      return {
        ...(await this.buildAuthResponse(linked, meta)),
        isNewUser: false,
        needsTeacherSetup,
      };
    }

    if (!settings.allowRegistration) {
      throw new ForbiddenException('New registrations are closed.');
    }
    if (settings.maintenanceMode) {
      throw new ForbiddenException('Knowmili is in maintenance. Please try again later.');
    }

    const randomPasswordHash = this.hashPassword(randomBytes(32).toString('hex'));
    const created = await this.authRepository.createGoogleUser({
      email,
      displayName,
      passwordHash: randomPasswordHash,
      googleId,
      avatarUrl,
      role: requestedRole,
      locale: settings.defaultLocale,
    });

    void this.emailService
      .sendWelcomeEmail(created.email, created.displayName, created.role)
      .catch(() => undefined);

    return {
      ...(await this.buildAuthResponse(created, meta)),
      isNewUser: true,
      needsTeacherSetup: requestedRole === Role.TEACHER,
    };
  }

  async getProfile(userId: string) {
    const user = await this.authRepository.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return {
      id: user._id?.toHexString() ?? userId,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      targetTrack: user.targetTrack,
      locale: user.locale,
      dailyGoalXp: user.dailyGoalXp ?? 30,
      soundEnabled: user.soundEnabled !== false,
      dailyReminder: user.dailyReminder !== false,
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const updated = await this.authRepository.updateProfile(userId, dto);
    if (!updated) {
      throw new NotFoundException('User not found');
    }
    return {
      id: updated._id?.toHexString() ?? userId,
      email: updated.email,
      displayName: updated.displayName,
      role: updated.role,
      targetTrack: updated.targetTrack,
      locale: updated.locale,
      dailyGoalXp: updated.dailyGoalXp ?? 30,
      soundEnabled: updated.soundEnabled !== false,
      dailyReminder: updated.dailyReminder !== false,
    };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.authRepository.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    if (!this.verifyPassword(dto.currentPassword, user.passwordHash)) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    const newHash = this.hashPassword(dto.newPassword);
    await this.authRepository.updatePasswordHash(userId, newHash);
    void this.emailService
      .sendSecurityAlertEmail(
        user.email,
        user.displayName,
        'Your Knowmili password was changed',
        'Your Knowmili account password was updated from your account settings.',
      )
      .catch(() => undefined);
    return { updated: true };
  }

  private hashPassword(password: string): string {
    const salt = randomBytes(16).toString('hex');
    const derived = scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${derived}`;
  }

  private verifyPassword(password: string, storedHash: string): boolean {
    const [salt, keyHex] = storedHash.split(':');
    if (!salt || !keyHex) {
      return false;
    }
    const keyBuffer = Buffer.from(keyHex, 'hex');
    const derivedBuffer = scryptSync(password, salt, 64);
    if (keyBuffer.length !== derivedBuffer.length) {
      return false;
    }
    return timingSafeEqual(keyBuffer, derivedBuffer);
  }

  async refreshSession(rawRefreshToken: string): Promise<AuthResponseDto> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Refresh token is required');
    }
    const refreshSecret =
      this.configService.get('JWT_REFRESH_SECRET', { infer: true }) ||
      'dev-only-change-me-refresh-secret-key';
    let decoded: { sub?: string; sessionId?: string; tokenType?: string };
    try {
      decoded = jwt.verify(rawRefreshToken, refreshSecret) as {
        sub?: string;
        sessionId?: string;
        tokenType?: string;
      };
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
    if (!decoded?.sub || !decoded?.sessionId || decoded.tokenType !== 'refresh') {
      throw new UnauthorizedException('Invalid refresh token payload');
    }

    const tokenHash = this.hashOtp(rawRefreshToken);
    const session = await this.authRepository.findValidSession(decoded.sessionId, tokenHash);
    if (!session) {
      throw new UnauthorizedException('Session expired or revoked');
    }

    const user = await this.authRepository.findById(decoded.sub);
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Account is inactive or not found');
    }

    return await this.buildAuthResponse(user, undefined, decoded.sessionId);
  }

  async listSessions(userId: string) {
    if (typeof this.authRepository.listActiveSessions !== 'function') {
      return { sessions: [] };
    }
    const sessions = await this.authRepository.listActiveSessions(userId);
    return { sessions };
  }

  async revokeSession(userId: string, sessionId: string) {
    const revoked = await this.authRepository.revokeSession(userId, sessionId);
    return { revoked };
  }

  async logoutSession(userId: string, sessionId?: string) {
    if (sessionId && typeof this.authRepository.revokeSession === 'function') {
      await this.authRepository.revokeSession(userId, sessionId);
    }
    return { loggedOut: true };
  }

  async deactivateAccount(userId: string, reason?: string) {
    const user = await this.authRepository.findById(userId);
    const ok = await this.authRepository.deactivateUser(userId, reason);
    if (!ok) {
      throw new NotFoundException('User not found');
    }
    if (user?.email) {
      void this.emailService
        .sendSecurityAlertEmail(
          user.email,
          user.displayName,
          'Your Knowmili account was deactivated',
          reason
            ? `Your Knowmili account has been deactivated. Reason noted: ${reason}. Contact support if you would like to reactivate it.`
            : 'Your Knowmili account has been deactivated. Contact Knowmili support anytime if you would like to reactivate it.',
        )
        .catch(() => undefined);
    }
    return { deactivated: true };
  }

  private async buildAuthResponse(
    user: UserDocument,
    meta?: { userAgent?: string; ipAddress?: string },
    existingSessionId?: string,
  ): Promise<AuthResponseDto> {
    const id = user._id?.toHexString() ?? '';
    const secret = this.configService.get('JWT_ACCESS_SECRET', { infer: true });
    const expiresIn = this.configService.get('JWT_ACCESS_EXPIRES_IN', { infer: true });
    const refreshSecret =
      this.configService.get('JWT_REFRESH_SECRET', { infer: true }) ||
      'dev-only-change-me-refresh-secret-key';
    const refreshExpiresIn =
      this.configService.get('JWT_REFRESH_EXPIRES_IN', { infer: true }) || '7d';

    let sessionId = existingSessionId;
    let refreshToken: string | undefined;

    if (typeof this.authRepository.createSession === 'function') {
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      if (!sessionId) {
        sessionId = await this.authRepository.createSession({
          userId: id,
          tokenHash: 'pending',
          userAgent: meta?.userAgent,
          ipAddress: meta?.ipAddress,
          expiresAt,
        });
      }
      refreshToken = jwt.sign(
        {
          sub: id,
          sessionId,
          nonce: randomBytes(8).toString('hex'),
          tokenType: 'refresh',
        },
        refreshSecret,
        { expiresIn: refreshExpiresIn as SignOptions['expiresIn'] },
      );
      await this.authRepository.rotateSessionToken(sessionId, this.hashOtp(refreshToken), expiresAt);
    }

    const signOptions: SignOptions = {
      expiresIn: expiresIn as SignOptions['expiresIn'],
    };

    const accessToken = jwt.sign(
      {
        sub: id,
        email: user.email,
        role: user.role,
        ...(sessionId ? { sessionId } : {}),
      },
      secret,
      signOptions,
    );

    return {
      accessToken,
      ...(refreshToken ? { refreshToken } : {}),
      ...(sessionId ? { sessionId } : {}),
      user: {
        id,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        targetTrack: user.targetTrack,
        locale: user.locale,
      },
    };
  }
}
