import { ConflictException, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { ObjectId } from 'mongodb';
import { AuthService } from './auth.service';
import type { AuthRepository, CreateUserInput, UserDocument } from './auth.repository';
import type { EnvConfig } from '@/config/env.schema';
import { Role } from '@/common/types/role.enum';

describe('AuthService', () => {
  const users = new Map<string, UserDocument>();

  const mockRepo = {
    findByEmail: jest.fn((email: string) =>
      Promise.resolve(users.get(email.toLowerCase()) ?? null),
    ),
    createUser: jest.fn((input: CreateUserInput) => {
      const doc: UserDocument = {
        _id: new ObjectId(),
        email: input.email.toLowerCase(),
        passwordHash: input.passwordHash,
        displayName: input.displayName,
        role: Role.STUDENT,
        targetTrack: input.targetTrack,
        locale: input.locale,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      users.set(doc.email, doc);
      return Promise.resolve(doc);
    }),
    setVerificationCode: jest.fn().mockResolvedValue(undefined),
    markEmailVerified: jest.fn().mockResolvedValue(undefined),
  } as unknown as AuthRepository;

  const mockConfig = {
    get: jest.fn((key: keyof EnvConfig) => {
      if (key === 'JWT_ACCESS_SECRET') return 'test-secret-min-16-chars';
      if (key === 'JWT_ACCESS_EXPIRES_IN') return '15m';
      return '';
    }),
  } as unknown as ConfigService<EnvConfig, true>;

  let service: AuthService;

  beforeEach(() => {
    users.clear();
    const mockEmailService = {
      sendVerificationCode: jest.fn().mockResolvedValue(undefined),
    } as never;
    service = new AuthService(mockRepo, mockConfig, mockEmailService);
  });

  it('registers a user, hashes password, and returns JWT + user', async () => {
    const result = await service.register({
      displayName: 'Sahan Abeysinghe',
      email: 'sahan@example.com',
      password: 'Password123!',
      targetTrack: 'JLPT_N4',
      locale: 'en',
    });

    expect(result.accessToken).toBeTruthy();
    expect(result.user.email).toBe('sahan@example.com');
    expect(result.user.displayName).toBe('Sahan Abeysinghe');
    expect(users.get('sahan@example.com')?.passwordHash).not.toBe('Password123!');
  });

  it('rejects duplicate email registration', async () => {
    await service.register({
      displayName: 'Sahan',
      email: 'dup@example.com',
      password: 'Password123!',
    });

    await expect(
      service.register({
        displayName: 'Sahan 2',
        email: 'dup@example.com',
        password: 'Password123!',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('authenticates valid credentials and rejects invalid password', async () => {
    await service.register({
      displayName: 'Sahan',
      email: 'login@example.com',
      password: 'Password123!',
    });

    const ok = await service.login({ email: 'login@example.com', password: 'Password123!' });
    expect(ok.user.email).toBe('login@example.com');
    expect(ok.accessToken).toBeTruthy();

    await expect(
      service.login({ email: 'login@example.com', password: 'WrongPassword!' }),
    ).rejects.toThrow(UnauthorizedException);
  });
});
