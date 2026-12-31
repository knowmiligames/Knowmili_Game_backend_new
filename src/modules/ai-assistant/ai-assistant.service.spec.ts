import { ObjectId } from 'mongodb';
import type { ConfigService } from '@nestjs/config';
import { Role } from '@/common/types/role.enum';
import type { EnvConfig } from '@/config/env.schema';
import type { MongoService } from '@/infrastructure/mongo/mongo.service';
import { AiAssistantService } from './ai-assistant.service';

describe('AiAssistantService (Guest vs Authenticated Privacy & Gemini Rules)', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  function createMockDb(queriedCollections: string[], userIdHex: string) {
    const mockCollection = (name: string) => {
      queriedCollections.push(name);
      return {
        find: jest.fn(() => ({
          sort: jest.fn().mockReturnThis(),
          limit: jest.fn().mockReturnThis(),
          toArray: jest.fn().mockResolvedValue(
            name === 'admin_sub_categories'
              ? [{ _id: 'c1', title: 'JLPT N5 Complete', targetRoute: '/courses' }]
              : name === 'user_started_courses'
                ? [
                    {
                      subCategoryId: 'c1',
                      subCategoryTitle: 'JLPT N5 Complete',
                      completedLevelNumbers: [1, 2],
                      totalLevels: 10,
                      lastLevelNumber: 3,
                      xpEarned: 180,
                      examPath: `/${userIdHex}/exam/c1`,
                    },
                  ]
                : [],
          ),
        })),
        findOne: jest.fn().mockImplementation(() => {
          if (name === 'users') {
            return Promise.resolve({
              _id: new ObjectId(userIdHex),
              displayName: 'Vishan',
              role: Role.STUDENT,
              targetTrack: 'JLPT_N5',
              locale: 'si',
            });
          }
          if (name === 'user_economy_wallets') {
            return Promise.resolve({
              userId: userIdHex,
              planId: 'PRO',
              hearts: 5,
              gems: 320,
              diamonds: 250,
              freeQuestionsRemaining: 20,
              currentStreak: 7,
              longestStreak: 12,
              todayXp: 45,
              dailyGoalXp: 50,
              streakFreezes: 1,
            });
          }
          return Promise.resolve(null);
        }),
        countDocuments: jest.fn().mockResolvedValue(1),
      };
    };

    return {
      getDb: jest.fn().mockResolvedValue({
        collection: jest.fn((name: string) => mockCollection(name)),
      }),
    } as unknown as MongoService;
  }

  function createMockConfig(apiKey = '') {
    return {
      get: jest.fn((key: keyof EnvConfig) => {
        if (key === 'GEMINI_API_KEY') return apiKey;
        if (key === 'AI_PROVIDER_API_KEY') return apiKey;
        if (key === 'AI_PROVIDER_MODEL') return 'gemini-2.5-flash';
        return '';
      }),
    } as unknown as ConfigService<EnvConfig, true>;
  }

  it('GUEST mode NEVER queries private user collections and prompts login for personal questions', async () => {
    const queried: string[] = [];
    const userIdHex = new ObjectId().toHexString();
    const service = new AiAssistantService(
      createMockDb(queried, userIdHex),
      createMockConfig(''),
    );

    const res = await service.chat({ message: 'What is my streak and gems?' }, undefined);

    expect(res.mode).toBe('GUEST');
    expect(res.actionTo).toBe('/login');
    expect(queried).not.toContain('users');
    expect(queried).not.toContain('user_economy_wallets');
    expect(queried).not.toContain('user_started_courses');
    expect(queried).not.toContain('user_mistakes');
    expect(queried).not.toContain('teaching_contracts');
    expect(queried).not.toContain('live_classes');
  });

  it('GUEST mode blocks private dashboard routes even if Gemini returns one', async () => {
    const queried: string[] = [];
    const userIdHex = new ObjectId().toHexString();
    const service = new AiAssistantService(
      createMockDb(queried, userIdHex),
      createMockConfig('test-gemini-key'),
    );

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    reply: 'Please sign in to see your streak calendar.',
                    actionLabel: 'Open Streak',
                    actionTo: `/${userIdHex}/dashboard/streak`,
                  }),
                },
              ],
            },
          },
        ],
      }),
    }) as unknown as typeof fetch;

    const res = await service.chat({ message: 'Open my streak' }, undefined);

    expect(res.mode).toBe('GUEST');
    expect(res.provider).toBe('gemini');
    expect(res.actionTo).toBe('/login');
    expect(queried).not.toContain('users');
  });

  it('AUTHENTICATED mode injects verified user snapshot into Gemini and returns personalized reply', async () => {
    const queried: string[] = [];
    const userIdHex = new ObjectId().toHexString();
    const service = new AiAssistantService(
      createMockDb(queried, userIdHex),
      createMockConfig('test-gemini-key'),
    );

    let capturedBody = '';
    global.fetch = jest.fn().mockImplementation(async (_url, init) => {
      capturedBody = String((init as RequestInit)?.body ?? '');
      return {
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      reply: 'Hi Vishan! ඔයාගේ 7-day streak එක super! JLPT N5 Level 3 continue කරන්න.',
                      actionLabel: 'Open My Courses',
                      actionTo: `/${userIdHex}/dashboard/courses`,
                      suggestions: ['Explain は vs が', 'Show my daily goal'],
                    }),
                  },
                ],
              },
            },
          ],
        }),
      };
    }) as unknown as typeof fetch;

    const res = await service.chat(
      { message: 'මගේ progress එක කොහොමද?' },
      { sub: userIdHex, email: 'vishan@example.com', role: Role.STUDENT },
    );

    expect(res.mode).toBe('AUTHENTICATED');
    expect(res.provider).toBe('gemini');
    expect(res.actionTo).toBe(`/${userIdHex}/dashboard/courses`);
    expect(res.suggestions).toEqual(['Explain は vs が', 'Show my daily goal']);
    expect(queried).toContain('users');
    expect(queried).toContain('user_economy_wallets');
    expect(queried).toContain('user_started_courses');
    const parsedPayload = JSON.parse(capturedBody) as {
      systemInstruction: { parts: Array<{ text: string }> };
    };
    const systemText = parsedPayload.systemInstruction.parts[0]?.text ?? '';
    expect(systemText).toContain('Vishan');
    expect(systemText).toContain('JLPT N5 Complete');
    expect(systemText).toContain('"currentStreak":7');
  });

  it('strips malicious or external actionTo URLs from Gemini responses', async () => {
    const queried: string[] = [];
    const userIdHex = new ObjectId().toHexString();
    const service = new AiAssistantService(
      createMockDb(queried, userIdHex),
      createMockConfig('test-gemini-key'),
    );

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    reply: 'Here is a grammar tip.',
                    actionLabel: 'Bad Link',
                    actionTo: 'https://evil.example.com/phish',
                  }),
                },
              ],
            },
          },
        ],
      }),
    }) as unknown as typeof fetch;

    const res = await service.chat({ message: 'Explain grammar' }, undefined);

    expect(res.reply).toBe('Here is a grammar tip.');
    expect(res.actionTo).toBeUndefined();
    expect(res.actionLabel).toBeUndefined();
  });
});
