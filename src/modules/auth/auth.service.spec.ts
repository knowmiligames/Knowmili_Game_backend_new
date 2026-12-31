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
        role: input.role ?? Role.STUDENT,
        targetTrack: input.targetTrack,
        locale: input.locale,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      users.set(doc.email, doc);
      return Promise.resolve(doc);
    }),
    createGoogleUser: jest.fn(
      (input: {
        email: string;
        displayName: string;
        passwordHash: string;
        googleId: string;
        avatarUrl?: string;
        role: Role;
        locale?: string;
      }) => {
        const doc: UserDocument = {
          _id: new ObjectId(),
          email: input.email.toLowerCase(),
          passwordHash: input.passwordHash,
          displayName: input.displayName,
          role: input.role,
          targetTrack: 'JLPT_N5',
          locale: input.locale ?? 'en',
          isActive: true,
          emailVerified: true,
          googleId: input.googleId,
          avatarUrl: input.avatarUrl,
          authProvider: 'GOOGLE',
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        users.set(doc.email, doc);
        return Promise.resolve(doc);
      },
    ),
    linkGoogleAccount: jest.fn(
      (id: string, googleId: string, avatarUrl?: string, nextRole?: Role) => {
        const found = Array.from(users.values()).find((u) => u._id?.toHexString() === id);
        if (!found) return Promise.resolve(null);
        const updated: UserDocument = {
          ...found,
          googleId,
          emailVerified: true,
          ...(avatarUrl ? { avatarUrl } : {}),
          ...(nextRole ? { role: nextRole } : {}),
          updatedAt: new Date(),
        };
        users.set(updated.email, updated);
        return Promise.resolve(updated);
      },
    ),
    getStoredGoogleClientId: jest.fn().mockResolvedValue('123456-test.apps.googleusercontent.com'),
    ensureStarterWallet: jest.fn().mockResolvedValue(undefined),
    ensureStarterTeacherProfile: jest.fn().mockResolvedValue(undefined),
    hasCompletedTeacherSubjectSetup: jest.fn().mockResolvedValue(false),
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
      sendPasswordResetCode: jest.fn().mockResolvedValue(undefined),
      sendWelcomeEmail: jest.fn().mockResolvedValue(undefined),
      sendSecurityAlertEmail: jest.fn().mockResolvedValue(undefined),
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

  describe('Google Sign-Up and Sign-In for Student and Teacher', () => {
    const origFetch = global.fetch;

    afterEach(() => {
      global.fetch = origFetch;
      jest.clearAllMocks();
    });

    function mockGoogleOAuthEndpoints(email: string, name: string, sub = 'google-sub-1') {
      global.fetch = jest.fn((url: string | URL | Request) => {
        const href = String(url);
        if (href.includes('tokeninfo')) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                aud: '123456-test.apps.googleusercontent.com',
                azp: '123456-test.apps.googleusercontent.com',
                sub,
                email,
                email_verified: 'true',
              }),
          } as Response);
        }
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              sub,
              email,
              email_verified: true,
              name,
              picture: 'https://example.com/avatar.png',
            }),
        } as Response);
      }) as typeof fetch;
    }

    it('creates a new STUDENT on Google Sign-Up and sets needsTeacherSetup=false', async () => {
      mockGoogleOAuthEndpoints('new.student@gmail.com', 'Nimal Perera', 'g-stu-1');

      const res = await service.googleAuthenticate({
        accessToken: 'google-access-token',
        accountType: 'STUDENT',
        mode: 'register',
        explicitAccountType: true,
      });

      expect(res.isNewUser).toBe(true);
      expect(res.needsTeacherSetup).toBe(false);
      expect(res.user.role).toBe(Role.STUDENT);
      expect(res.accessToken).toBeTruthy();
    });

    it('creates a new TEACHER on Google Sign-Up and sets needsTeacherSetup=true', async () => {
      mockGoogleOAuthEndpoints('new.teacher@gmail.com', 'Kenji Sensei', 'g-tch-1');

      const res = await service.googleAuthenticate({
        accessToken: 'google-access-token',
        accountType: 'TEACHER',
        mode: 'register',
        explicitAccountType: true,
      });

      expect(res.isNewUser).toBe(true);
      expect(res.needsTeacherSetup).toBe(true);
      expect(res.user.role).toBe(Role.TEACHER);
    });

    it('preserves existing TEACHER role on default Google Sign-In (/login without toggling role)', async () => {
      mockGoogleOAuthEndpoints('existing.teacher@gmail.com', 'Yuki Sensei', 'g-tch-2');
      await service.googleAuthenticate({
        accessToken: 'tok-1',
        accountType: 'TEACHER',
        mode: 'register',
        explicitAccountType: true,
      });

      const loginRes = await service.googleAuthenticate({
        accessToken: 'tok-2',
        accountType: 'STUDENT',
        mode: 'login',
        explicitAccountType: false,
      });

      expect(loginRes.isNewUser).toBe(false);
      expect(loginRes.user.role).toBe(Role.TEACHER);
      expect(loginRes.needsTeacherSetup).toBe(false);
    });

    it('upgrades an existing STUDENT to TEACHER with needsTeacherSetup=true when signing up with Google as TEACHER', async () => {
      mockGoogleOAuthEndpoints('dual.user@gmail.com', 'Sahan Educator', 'g-dual-1');
      const first = await service.googleAuthenticate({
        accessToken: 'tok-1',
        accountType: 'STUDENT',
        mode: 'login',
        explicitAccountType: false,
      });
      expect(first.user.role).toBe(Role.STUDENT);

      const second = await service.googleAuthenticate({
        accessToken: 'tok-2',
        accountType: 'TEACHER',
        mode: 'register',
        explicitAccountType: true,
      });
      expect(second.isNewUser).toBe(false);
      expect(second.user.role).toBe(Role.TEACHER);
      expect(second.needsTeacherSetup).toBe(true);
    });
  });
});
