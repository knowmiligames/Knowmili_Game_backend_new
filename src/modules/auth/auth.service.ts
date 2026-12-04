import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import type { EnvConfig } from '@/config/env.schema';
import { AuthRepository, type UserDocument } from './auth.repository';
import type { RegisterDto } from './dto/register.dto';
import type { LoginDto } from './dto/login.dto';
import type { AuthResponseDto } from './dto/auth-response.dto';
import type { ChangePasswordDto, UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly configService: ConfigService<EnvConfig, true>,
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
      targetTrack: dto.targetTrack ?? 'JLPT_N5',
      locale: dto.locale ?? 'en',
    });

    return this.buildAuthResponse(created);
  }

  async login(dto: LoginDto): Promise<AuthResponseDto> {
    const user = await this.authRepository.findByEmail(dto.email);
    if (!user || !this.verifyPassword(dto.password, user.passwordHash)) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Account is inactive');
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
