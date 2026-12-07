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
import { AuthRepository, type UserDocument } from './auth.repository';
import { EmailService } from './email.service';
import { Role } from '@/common/types/role.enum';
import type { RegisterDto } from './dto/register.dto';
import type { LoginDto } from './dto/login.dto';
import type { AuthResponseDto } from './dto/auth-response.dto';
import type { ChangePasswordDto, UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly emailService: EmailService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponseDto> {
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
      locale: dto.locale ?? 'en',
    });

    const code = this.generateOtpCode();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await this.authRepository.setVerificationCode(created.email, this.hashOtp(code), expiresAt);
    await this.emailService.sendVerificationCode(created.email, created.displayName, code);

    return this.buildAuthResponse(created);
  }

  async verifyEmail(email: string, code: string) {
    const user = await this.authRepository.findByEmail(email);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    if (user.emailVerified) {
      return { verified: true };
    }
    if ((user.otpAttempts ?? 0) >= 5) {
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
    return { verified: true };
  }

  async resendVerification(email: string) {
    const user = await this.authRepository.findByEmail(email);
    if (!user) {
      return { sent: true };
    }
    if (user.lastOtpSentAt && Date.now() - new Date(user.lastOtpSentAt).getTime() < 60_000) {
      throw new BadRequestException('Please wait 60 seconds before requesting another code.');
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
    if (user.lastOtpSentAt && Date.now() - new Date(user.lastOtpSentAt).getTime() < 60_000) {
      throw new BadRequestException('Please wait 60 seconds before requesting another code.');
    }
    const code = this.generateOtpCode();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await this.authRepository.setVerificationCode(user.email, this.hashOtp(code), expiresAt);
    await this.emailService.sendVerificationCode(user.email, user.displayName, code);
    return { sent: true };
  }

  async resetPassword(email: string, code: string, newPassword: string) {
    const user = await this.authRepository.findByEmail(email);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    if ((user.otpAttempts ?? 0) >= 5) {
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

  async login(dto: LoginDto): Promise<AuthResponseDto> {
    const user = await this.authRepository.findByEmail(dto.email);
    if (!user || !this.verifyPassword(dto.password, user.passwordHash)) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Account is inactive');
    }

    if (user.emailVerified === false) {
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

    return this.buildAuthResponse(user);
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

  private buildAuthResponse(user: UserDocument): AuthResponseDto {
    const id = user._id?.toHexString() ?? '';
    const secret = this.configService.get('JWT_ACCESS_SECRET', { infer: true });
    const expiresIn = this.configService.get('JWT_ACCESS_EXPIRES_IN', { infer: true });
    const signOptions: SignOptions = {
      expiresIn: expiresIn as SignOptions['expiresIn'],
    };

    const accessToken = jwt.sign(
      {
        sub: id,
        email: user.email,
        role: user.role,
      },
      secret,
      signOptions,
    );

    return {
      accessToken,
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
