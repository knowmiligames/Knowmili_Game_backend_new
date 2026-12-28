import { ConflictException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { ObjectId } from 'mongodb';
import type { EnvConfig } from '@/config/env.schema';
import { Role } from '@/common/types/role.enum';
import { sanitizeNoSqlPayload } from '@/common/security/input-sanitizer';
import { EcosystemRealtimeService } from './realtime.service';
import { ClassesAssessmentsService } from './services/classes-assessments.service';
import { CoursesAndAuditService } from './services/courses-and-audit.service';
import { MarketplaceHiringService } from './services/marketplace-hiring.service';
import { OnboardingProfileService } from './services/onboarding-profile.service';
import { PaymentsFinanceService } from './services/payments-finance.service';
import { WorkspaceLearningService } from './services/workspace-learning.service';

class InMemoryCollection {
  docs: Array<Record<string, unknown>> = [];

  private matches(doc: Record<string, unknown>, filter: Record<string, unknown>): boolean {
    for (const [k, v] of Object.entries(filter)) {
      const actual = doc[k];
      if (v instanceof ObjectId && actual instanceof ObjectId) {
        if (!v.equals(actual)) return false;
      } else if (v && typeof v === 'object' && !(v instanceof Date)) {
        const ops = v as Record<string, unknown>;
        if (
          '$in' in ops &&
          !((ops.$in as unknown[]) ?? []).some((item) =>
            item instanceof ObjectId && actual instanceof ObjectId
              ? item.equals(actual)
              : item === actual,
          )
        )
          return false;
        if ('$ne' in ops && actual === ops.$ne) return false;
        if ('$lt' in ops && !(actual instanceof Date && ops.$lt instanceof Date && actual < ops.$lt))
          return false;
        if ('$gt' in ops && !(actual instanceof Date && ops.$gt instanceof Date && actual > ops.$gt))
          return false;
        if (
          '$gte' in ops &&
          !(actual instanceof Date && ops.$gte instanceof Date && actual >= ops.$gte)
        )
          return false;
      } else if (v instanceof Date && actual instanceof Date) {
        if (v.getTime() !== actual.getTime()) return false;
      } else if (Array.isArray(actual)) {
        if (!actual.includes(v)) return false;
      } else if (actual !== v) {
        return false;
      }
    }
    return true;
  }

  async findOne(filter: Record<string, unknown>) {
    return this.docs.find((d) => this.matches(d, filter)) ?? null;
  }

  find(filter: Record<string, unknown> = {}) {
    const matched = this.docs.filter((d) => this.matches(d, filter));
    const chain = {
      sort: () => chain,
      limit: (n: number) => ({
        toArray: async () => matched.slice(0, n),
      }),
      toArray: async () => matched,
    };
    return chain;
  }

  async insertOne(doc: Record<string, unknown>) {
    const _id = doc._id instanceof ObjectId ? doc._id : new ObjectId();
    const record = { ...doc, _id };
    this.docs.push(record);
    return { insertedId: _id };
  }

  async insertMany(items: Array<Record<string, unknown>>) {
    const insertedIds: Record<number, ObjectId> = {};
    items.forEach((item, idx) => {
      const _id = new ObjectId();
      this.docs.push({ ...item, _id });
      insertedIds[idx] = _id;
    });
    return { insertedIds };
  }

  async updateOne(
    filter: Record<string, unknown>,
    update: Record<string, unknown>,
    opts?: { upsert?: boolean },
  ) {
    let target = this.docs.find((d) => this.matches(d, filter));
    if (!target && opts?.upsert) {
      target = { _id: new ObjectId(), ...filter };
      if (update.$setOnInsert && typeof update.$setOnInsert === 'object') {
        Object.assign(target, update.$setOnInsert);
      }
      this.docs.push(target);
    }
    if (!target) return { matchedCount: 0, modifiedCount: 0 };
    if (update.$set && typeof update.$set === 'object') {
      Object.assign(target, update.$set);
    }
    if (update.$inc && typeof update.$inc === 'object') {
      for (const [ik, iv] of Object.entries(update.$inc as Record<string, number>)) {
        target[ik] = Number(target[ik] ?? 0) + iv;
      }
    }
    if (update.$addToSet && typeof update.$addToSet === 'object') {
      for (const [ak, av] of Object.entries(update.$addToSet as Record<string, unknown>)) {
        const cur = Array.isArray(target[ak]) ? [...(target[ak] as unknown[])] : [];
        if (!cur.includes(av)) cur.push(av);
        target[ak] = cur;
      }
    }
    return { matchedCount: 1, modifiedCount: 1 };
  }

  async updateMany(filter: Record<string, unknown>, update: Record<string, unknown>) {
    const matched = this.docs.filter((d) => this.matches(d, filter));
    for (const doc of matched) {
      if (update.$set && typeof update.$set === 'object') {
        Object.assign(doc, update.$set);
      }
    }
    return { matchedCount: matched.length, modifiedCount: matched.length };
  }

  async deleteOne(filter: Record<string, unknown>) {
    const idx = this.docs.findIndex((d) => this.matches(d, filter));
    if (idx === -1) return { deletedCount: 0 };
    this.docs.splice(idx, 1);
    return { deletedCount: 1 };
  }
}

describe('TeacherEcosystem Security & Functional Business Rules', () => {
  const collections = new Map<string, InMemoryCollection>();
  const getCol = (name: string) => {
    if (!collections.has(name)) collections.set(name, new InMemoryCollection());
    return collections.get(name)!;
  };

  const mockMongo = {
    getDb: async () => ({
      collection: (name: string) => getCol(name),
    }),
  } as never;

  const mockConfig = {
    get: (key: keyof EnvConfig) => {
      if (key === 'PAYMENT_WEBHOOK_SECRET') return 'unit-test-webhook-secret-2026';
      if (key === 'MARKETPLACE_DEFAULT_COMMISSION_PERCENT') return 20;
      return '';
    },
  } as unknown as ConfigService<EnvConfig, true>;

  const mockEmail = {
    sendMarketingEmail: jest.fn().mockResolvedValue(true),
  } as never;

  const mockStorage = {
    createUploadUrl: jest.fn().mockResolvedValue('https://s3.local/presigned'),
  } as never;

  let realtime: EcosystemRealtimeService;
  let coursesAndAudit: CoursesAndAuditService;
  let onboarding: OnboardingProfileService;
  let marketplace: MarketplaceHiringService;
  let payments: PaymentsFinanceService;
  let workspace: WorkspaceLearningService;
  let classesService: ClassesAssessmentsService;

  beforeEach(() => {
    collections.clear();
    realtime = new EcosystemRealtimeService();
    coursesAndAudit = new CoursesAndAuditService(mockMongo, mockEmail, realtime);
    onboarding = new OnboardingProfileService(mockMongo, mockStorage, coursesAndAudit, realtime);
    marketplace = new MarketplaceHiringService(
      mockMongo,
      coursesAndAudit,
      onboarding,
      realtime,
    );
    payments = new PaymentsFinanceService(mockMongo, mockConfig, coursesAndAudit, realtime);
    workspace = new WorkspaceLearningService(mockMongo, coursesAndAudit, onboarding, payments);
    classesService = new ClassesAssessmentsService(mockMongo, coursesAndAudit);
  });

  it('strips NoSQL operator injection and XSS script tags from untrusted input', () => {
    const malicious = {
      email: { $ne: null },
      bio: 'Hello <script>alert("xss")</script> sensei',
    };
    const cleaned = sanitizeNoSqlPayload(malicious) as Record<string, unknown>;
    expect(cleaned.email).toEqual({});
    expect(cleaned.bio).toBe('Hello  sensei');
  });

  it('blocks unverified teachers from publishing paid packages while allowing DRAFT packages', async () => {
    const unverifiedId = new ObjectId().toHexString();
    await onboarding.getOrCreateTeacherProfile(unverifiedId);

    await expect(
      onboarding.upsertPackage(unverifiedId, undefined, {
        name: 'Paid JLPT N5 Coaching',
        description: '4 private sessions',
        packageType: 'MONTHLY_GUIDANCE',
        courseId: 'JLPT_N5',
        price: 10000,
        durationDays: 30,
        liveClassesCount: 4,
        status: 'PUBLISHED',
      }),
    ).rejects.toThrow(ForbiddenException);

    const draft = await onboarding.upsertPackage(unverifiedId, undefined, {
      name: 'Paid JLPT N5 Coaching',
      description: '4 private sessions',
      packageType: 'MONTHLY_GUIDANCE',
      courseId: 'JLPT_N5',
      price: 10000,
      durationDays: 30,
      liveClassesCount: 4,
      status: 'DRAFT',
    });
    expect(draft.status).toBe('DRAFT');
  });

  it('enforces resource-level access control on teaching contracts across teachers and students', async () => {
    const teacherA = new ObjectId().toHexString();
    const teacherB = new ObjectId().toHexString();
    const studentA = new ObjectId().toHexString();
    const studentB = new ObjectId().toHexString();

    const inserted = await getCol('teachingContracts').insertOne({
      teacherId: teacherA,
      studentId: studentA,
      courseId: 'JLPT_N5',
      status: 'ACTIVE',
    });
    const cid = inserted.insertedId.toHexString();

    await expect(
      coursesAndAudit.assertTeacherOwnsContract(cid, teacherB, Role.TEACHER),
    ).rejects.toThrow(ForbiddenException);

    await expect(coursesAndAudit.assertStudentOwnsContract(cid, studentB)).rejects.toThrow(
      ForbiddenException,
    );

    const authorized = await coursesAndAudit.assertTeacherOwnsContract(cid, teacherA, Role.TEACHER);
    expect(String(authorized.teacherId)).toBe(teacherA);
  });

  it('verifies signed webhooks, rejects tampered signatures, prevents duplicate transactions, and splits 20% commission', async () => {
    const teacherId = new ObjectId().toHexString();
    const studentId = new ObjectId().toHexString();

    const hireReq = await getCol('hireRequests').insertOne({
      studentId,
      teacherId,
      courseId: 'JLPT_N5',
      courseTitle: 'JLPT N5',
      packageId: new ObjectId().toHexString(),
      status: 'AWAITING_PAYMENT',
      learningGoals: 'Pass JLPT N5',
      packageSnapshot: {
        name: 'Monthly Guidance',
        price: 10000,
        currency: 'JPY',
        durationDays: 30,
        liveClassesCount: 4,
        assignmentsCount: 4,
      },
    });
    const hireRequestId = hireReq.insertedId.toHexString();

    // Reject forged webhook signature
    const fakePayload = {
      eventId: 'evt_forged',
      eventType: 'payment.succeeded' as const,
      paymentId: new ObjectId().toHexString(),
    };
    await expect(
      payments.processSignedWebhook(
        fakePayload,
        JSON.stringify(fakePayload),
        't=1700000000,v1=deadbeef',
      ),
    ).rejects.toThrow(UnauthorizedException);

    // Failed test card does NOT activate contract
    const failedCheckout = await payments.checkoutMarketplacePayment(studentId, {
      hireRequestId,
      idempotencyKey: 'idem_fail_1',
      cardLast4: '0002',
      simulateFailure: true,
    });
    expect(failedCheckout.status).toBe('FAILED');
    expect(failedCheckout.contractId).toBeNull();

    // Valid checkout activates contract and records 20% commission (¥2,000) + ¥8,000 net teacher earnings
    const okCheckout = await payments.checkoutMarketplacePayment(studentId, {
      hireRequestId,
      idempotencyKey: 'idem_ok_1',
      cardLast4: '4242',
    });
    expect(okCheckout.status).toBe('SUCCEEDED');
    expect(okCheckout.contractId).toBeTruthy();

    // Duplicate idempotency key does NOT create duplicate payment or contract
    const dupCheckout = await payments.checkoutMarketplacePayment(studentId, {
      hireRequestId,
      idempotencyKey: 'idem_ok_1',
      cardLast4: '4242',
    });
    expect(dupCheckout.deduplicated).toBe(true);
    expect(getCol('teachingContracts').docs.length).toBe(1);

    const finance = await payments.getTeacherEarningsDashboard(teacherId);
    expect(finance.summary.grossEarnings).toBe(10000);
    expect(finance.summary.platformCommission).toBe(2000);
    expect(finance.summary.netEarnings).toBe(8000);
    expect(finance.summary.availableBalance).toBe(8000);
  });

  it('creates, updates, patches single dates, syncs summary, and enforces teacher ownership on Availability Schedules', async () => {
    const teacherA = new ObjectId().toHexString();
    const teacherB = new ObjectId().toHexString();

    // 1. Full Month schedule (Mon, Wed, Fri 18:00-21:00 across December 2026)
    const monthRes = await onboarding.upsertAvailabilitySchedule(teacherA, undefined, {
      title: 'JLPT N5 Evening Classes',
      scopeType: 'FULL_MONTH',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      weekdays: [
        { dayOfWeek: 1, enabled: true, windows: [{ startTime: '18:00', endTime: '21:00' }] },
        { dayOfWeek: 3, enabled: true, windows: [{ startTime: '18:00', endTime: '21:00' }] },
        { dayOfWeek: 5, enabled: true, windows: [{ startTime: '18:00', endTime: '21:00' }] },
      ],
      sessionDurationMinutes: 60,
      bufferMinutes: 10,
      timezone: 'Asia/Colombo',
      color: '#16A34A',
    });

    expect(monthRes.activeDateCount).toBeGreaterThanOrEqual(13);
    const monthScheduleId = String(monthRes.schedule.id);
    expect(monthScheduleId).toBeTruthy();

    // 2. Full Year schedule (Sat & Sun 09:00-12:00 across all 12 months of 2027)
    const yearRes = await onboarding.upsertAvailabilitySchedule(teacherA, undefined, {
      title: '2027 Weekend Free Slots',
      scopeType: 'FULL_YEAR',
      startDate: '2027-01-01',
      endDate: '2027-12-31',
      weekdays: [
        { dayOfWeek: 0, enabled: true, windows: [{ startTime: '09:00', endTime: '12:00' }] },
        { dayOfWeek: 6, enabled: true, windows: [{ startTime: '09:00', endTime: '12:00' }] },
      ],
      sessionDurationMinutes: 60,
      bufferMinutes: 15,
      timezone: 'Asia/Colombo',
    });
    expect(yearRes.activeDateCount).toBeGreaterThanOrEqual(104);

    // 3. Specific hand-picked dates in a month
    const specificRes = await onboarding.upsertAvailabilitySchedule(teacherA, undefined, {
      title: 'Holiday Extra Slots',
      scopeType: 'SPECIFIC_DATES',
      startDate: '2026-12-28',
      endDate: '2026-12-30',
      specificDates: ['2026-12-28', '2026-12-30'],
      weekdays: [
        { dayOfWeek: 1, enabled: true, windows: [{ startTime: '10:00', endTime: '13:00' }] },
      ],
    });
    expect(specificRes.activeDateCount).toBe(2);

    // Verify all 3 schedules are saved strictly under teacherA and summary synced
    const listedA = await onboarding.listAvailabilitySchedules(teacherA);
    expect(listedA.schedules.length).toBe(3);
    const listedB = await onboarding.listAvailabilitySchedules(teacherB);
    expect(listedB.schedules.length).toBe(0);

    const summaryA = await onboarding.getTeacherAvailability(teacherA);
    const enabledDays = (
      (summaryA as { weekdays: Array<{ dayOfWeek: number; enabled: boolean }> }).weekdays ?? []
    )
      .filter((w) => w.enabled)
      .map((w) => w.dayOfWeek);
    expect(enabledDays).toEqual(expect.arrayContaining([0, 1, 3, 5, 6]));

    // 4. Cross-teacher tampering blocked
    await expect(onboarding.deleteAvailabilitySchedule(teacherB, monthScheduleId)).rejects.toThrow(
      ForbiddenException,
    );

    // 5. Patch a single date (override hours, then exclude date)
    const patchedOverride = await onboarding.patchAvailabilityScheduleDate(
      teacherA,
      monthScheduleId,
      {
        date: '2026-12-28',
        action: 'OVERRIDE_WINDOWS',
        windows: [{ startTime: '15:00', endTime: '17:00' }],
      },
    );
    expect(
      (patchedOverride.schedule as unknown as { dateOverrides: Record<string, unknown> })
        .dateOverrides['2026-12-28'],
    ).toEqual([{ startTime: '15:00', endTime: '17:00' }]);

    const patchedExclude = await onboarding.patchAvailabilityScheduleDate(
      teacherA,
      monthScheduleId,
      {
        date: '2026-12-30',
        action: 'EXCLUDE_DATE',
      },
    );
    expect(
      (patchedExclude.schedule as unknown as { excludedDates: string[] }).excludedDates,
    ).toContain('2026-12-30');

    // 6. Delete schedule
    await onboarding.deleteAvailabilitySchedule(teacherA, monthScheduleId);
    const afterDelete = await onboarding.listAvailabilitySchedules(teacherA);
    expect(afterDelete.schedules.length).toBe(2);
  });

  it('exposes Individual, Group & Special Session slots on public profile and materializes booking on payment', async () => {
    const teacherId = new ObjectId().toHexString();
    const studentA = new ObjectId().toHexString();
    const studentB = new ObjectId().toHexString();

    await getCol('admin_courses').insertOne({
      code: 'JLPT_N5',
      englishName: 'JLPT N5',
      countryCode: 'JP',
      status: 'PUBLISHED',
    });

    await getCol('teacherProfiles').insertOne({
      userId: teacherId,
      fullName: 'Ishara Sensei',
      timezone: 'Asia/Colombo',
      supportedCourses: ['JLPT_N5'],
      isVerified: true,
      verificationStatus: 'APPROVED',
      acceptingNewStudents: true,
      maxActiveStudents: 20,
      activeStudentsCount: 0,
    });

    const pkgDoc = await getCol('teacherPackages').insertOne({
      teacherId,
      name: 'JLPT N5 One Day Lesson',
      description: 'Single live class booking',
      packageType: 'DAY_HIRE',
      courseId: 'JLPT_N5',
      courseTitle: 'JLPT N5',
      price: 3500,
      currency: 'JPY',
      durationDays: 1,
      liveClassesCount: 1,
      assignmentsCount: 0,
      status: 'PUBLISHED',
      isDeleted: false,
    });
    const packageId = pkgDoc.insertedId.toHexString();

    // Teacher adds an Individual + Group availability schedule in 2027
    const sched = await onboarding.upsertAvailabilitySchedule(teacherId, undefined, {
      title: '2027 Individual & Group Hours',
      scopeType: 'SPECIFIC_DATES',
      startDate: '2027-06-15',
      endDate: '2027-06-15',
      specificDates: ['2027-06-15'],
      weekdays: [
        { dayOfWeek: 2, enabled: true, windows: [{ startTime: '18:00', endTime: '20:00' }] },
      ],
      sessionDurationMinutes: 60,
      bufferMinutes: 0,
      timezone: 'Asia/Colombo',
      classTypes: ['PRIVATE_ONE_TO_ONE', 'GROUP_CLASS'],
    });
    const scheduleId = String((sched.schedule as { id: string }).id);

    // Teacher also arranges an open Special Lecture session on their calendar
    const specialSession = await getCol('liveClasses').insertOne({
      teacherId,
      courseId: 'JLPT_N5',
      courseTitle: 'JLPT N5',
      classType: 'SPECIAL_SESSION',
      title: 'JLPT N5 Exam Strategy Special Lecture',
      startTimeUtc: new Date('2027-06-20T10:00:00.000Z'),
      endTimeUtc: new Date('2027-06-20T11:30:00.000Z'),
      timezone: 'Asia/Colombo',
      studentIds: [],
      contractIds: [],
      maxParticipants: 10,
      status: 'SCHEDULED',
    });
    const specialSessionId = specialSession.insertedId.toHexString();

    // Student inspects Public Teacher Profile
    const pub = await marketplace.getPublicLecturerDetail(teacherId);
    expect(pub.availabilitySchedules.length).toBe(1);
    expect(pub.upcomingSessions.length).toBe(1);
    expect(pub.upcomingSessions[0]?.conductingMode).toBe('SPECIAL');
    expect(pub.upcomingSessions[0]?.seatsLeft).toBe(10);

    // Student A hires teacher & books 1-on-1 Individual slot on 2027-06-15 18:00-19:00
    const hireA = await marketplace.createHireRequest(studentA, {
      teacherId,
      courseId: 'JLPT_N5',
      packageId,
      learningGoals: 'Book 1-on-1 speaking practice on 2027-06-15',
      payNow: true,
      bookingMode: 'INDIVIDUAL',
      bookedDate: '2027-06-15',
      bookedStartTime: '18:00',
      bookedEndTime: '19:00',
      bookedTimezone: 'Asia/Colombo',
      availabilityScheduleId: scheduleId,
      sessionTitle: '1-on-1 Individual Lesson',
    });

    const payA = await payments.checkoutMarketplacePayment(studentA, {
      hireRequestId: hireA.id,
      paymentKind: 'INITIAL_HIRE',
      paymentMethod: 'CARD',
      cardBrand: 'VISA',
      cardLast4: '4242',
      idempotencyKey: 'pay_slot_student_a',
    });

    expect(payA.status).toBe('SUCCEEDED');
    expect((payA as { bookedClass?: { bookedDate: string } }).bookedClass?.bookedDate).toBe(
      '2027-06-15',
    );

    // Student B attempting to book the SAME 1-on-1 Individual slot is blocked with ConflictException
    await expect(
      marketplace.createHireRequest(studentB, {
        teacherId,
        courseId: 'JLPT_N5',
        packageId,
        learningGoals: 'Try booking already-taken 1-on-1 slot',
        payNow: true,
        bookingMode: 'INDIVIDUAL',
        bookedDate: '2027-06-15',
        bookedStartTime: '18:00',
        bookedEndTime: '19:00',
        bookedTimezone: 'Asia/Colombo',
      }),
    ).rejects.toThrow(ConflictException);

    // Student B books into the arranged Special Lecture session instead -> succeeds & decrements seatsLeft
    const hireSpecial = await marketplace.createHireRequest(studentB, {
      teacherId,
      courseId: 'JLPT_N5',
      packageId,
      learningGoals: 'Join Special Lecture session',
      payNow: true,
      bookingMode: 'SPECIAL',
      targetLiveClassId: specialSessionId,
    });
    const paySpecial = await payments.checkoutMarketplacePayment(studentB, {
      hireRequestId: hireSpecial.id,
      paymentKind: 'INITIAL_HIRE',
      paymentMethod: 'CARD',
      cardBrand: 'VISA',
      cardLast4: '4242',
      idempotencyKey: 'pay_special_student_b',
    });
    expect(paySpecial.status).toBe('SUCCEEDED');

    const pubAfter = await marketplace.getPublicLecturerDetail(teacherId);
    const updatedSpecial = pubAfter.upcomingSessions.find((s) => s.id === specialSessionId);
    expect(updatedSpecial?.bookedCount).toBe(1);
    expect(updatedSpecial?.seatsLeft).toBe(9);
  });

  it('saves 1-hour price, 1-day hours, 1-month weekly/daily/total hours, and 1-day vs multi-day level hours on Teaching Packages', async () => {
    const teacherId = new ObjectId().toHexString();
    await getCol('admin_courses').insertOne({
      code: 'JLPT_N5',
      englishName: 'JLPT N5',
      countryCode: 'JP',
      status: 'PUBLISHED',
    });
    await getCol('teacherProfiles').insertOne({
      userId: teacherId,
      fullName: 'Kenji Sensei',
      supportedCourses: ['JLPT_N5'],
      isVerified: true,
      verificationStatus: 'APPROVED',
      pricingCurrency: 'JPY',
    });

    // 1. 1-Hour package
    const hourPkg = await onboarding.upsertPackage(teacherId, undefined, {
      name: 'JLPT N5 · 1 hour',
      description: '1 hour live session',
      packageType: 'HOUR_HIRE',
      courseId: 'JLPT_N5',
      price: 2000,
      durationDays: 1,
      liveClassesCount: 1,
      status: 'PUBLISHED',
    });
    expect(hourPkg.totalHours).toBe(1);
    expect(hourPkg.hourlyRate).toBe(2000);

    // 2. 1-Day package covering 3 teaching hours
    const dayPkg = await onboarding.upsertPackage(teacherId, undefined, {
      name: 'JLPT N5 · One day (3 hrs)',
      description: '1 day 3 hours teaching',
      packageType: 'DAY_HIRE',
      courseId: 'JLPT_N5',
      price: 5500,
      durationDays: 1,
      liveClassesCount: 1,
      hoursPerDay: 3,
      totalHours: 3,
      hourlyRate: 2000,
      status: 'PUBLISHED',
    });
    expect(dayPkg.hoursPerDay).toBe(3);
    expect(dayPkg.totalHours).toBe(3);

    // 3. 1-Month package: 4 weeks * 3 days/week = 12 days/month, 2 hrs/day = 24 total hours
    const monthPkg = await onboarding.upsertPackage(teacherId, undefined, {
      name: 'JLPT N5 · One month (24 hrs)',
      description: 'Monthly guided plan',
      packageType: 'MONTH_HIRE',
      courseId: 'JLPT_N5',
      price: 42000,
      durationDays: 30,
      liveClassesCount: 12,
      weeksPerMonth: 4,
      daysPerWeek: 3,
      teachingDaysCount: 12,
      hoursPerDay: 2,
      totalHours: 24,
      status: 'PUBLISHED',
    });
    expect(monthPkg.teachingDaysCount).toBe(12);
    expect(monthPkg.hoursPerDay).toBe(2);
    expect(monthPkg.totalHours).toBe(24);

    // 4. Level Hire (1 day -> 4 hours on that single day)
    const lvl1Day = await onboarding.upsertPackage(teacherId, undefined, {
      name: 'JLPT N5 · Level 1',
      description: '1-day level crash course',
      packageType: 'LEVEL_HIRE',
      courseId: 'JLPT_N5',
      levelNumber: 1,
      levelTitle: 'Level 1',
      price: 7500,
      durationDays: 1,
      liveClassesCount: 1,
      hoursPerDay: 4,
      status: 'PUBLISHED',
    });
    expect(lvl1Day.teachingDaysCount).toBe(1);
    expect(lvl1Day.totalHours).toBe(4);

    // 5. Level Hire (5 days -> 1.5 hours/day = 7.5 total hours)
    const lvlMultiDay = await onboarding.upsertPackage(teacherId, undefined, {
      name: 'JLPT N5 · Level 2',
      description: 'Multi-day level course',
      packageType: 'LEVEL_HIRE',
      courseId: 'JLPT_N5',
      levelNumber: 2,
      levelTitle: 'Level 2',
      price: 14000,
      durationDays: 5,
      liveClassesCount: 5,
      hoursPerDay: 1.5,
      status: 'PUBLISHED',
    });
    expect(lvlMultiDay.teachingDaysCount).toBe(5);
    expect(lvlMultiDay.hoursPerDay).toBe(1.5);
    expect(lvlMultiDay.totalHours).toBe(7.5);

    const pub = await marketplace.getPublicLecturerDetail(teacherId);
    expect(pub.packages.length).toBe(5);
    const pubMonth = pub.packages.find((p) => p.packageType === 'MONTH_HIRE');
    expect(pubMonth?.totalHours).toBe(24);
    expect(pubMonth?.teachingDaysCount).toBe(12);
  });

  it('books multiple slots across same and different days, charges combined total, and populates My Students and My Teachers with join links & Drive tutes', async () => {
    const teacherObjId = new ObjectId();
    const studentObjId = new ObjectId();
    const teacherId = teacherObjId.toHexString();
    const studentId = studentObjId.toHexString();

    await getCol('users').insertOne({
      _id: studentObjId,
      email: 'student.multi@knowmili.local',
      displayName: 'Nimal Learner',
      role: Role.STUDENT,
    });
    await getCol('admin_courses').insertOne({
      code: 'JLPT_N5',
      englishName: 'JLPT N5',
      countryCode: 'JP',
      status: 'PUBLISHED',
    });
    await getCol('teacherProfiles').insertOne({
      userId: teacherId,
      fullName: 'Kenji Takahashi',
      professionalTitle: 'JLPT N5 Senior Lecturer',
      timezone: 'Asia/Colombo',
      supportedCourses: ['JLPT_N5'],
      isVerified: true,
      verificationStatus: 'APPROVED',
      acceptingNewStudents: true,
      maxActiveStudents: 25,
      activeStudentsCount: 0,
    });
    await getCol('teacher_class_management').insertOne({
      teacherId,
      googleMeetConnected: true,
      personalMeetUrl: 'https://meet.google.com/kenji-live-room',
      documents: [
        {
          id: 'doc-tute-1',
          kind: 'NOTE',
          audience: 'PAID',
          title: 'JLPT N5 Grammar Tute 01',
          driveUrl: 'https://drive.google.com/file/d/tute01',
        },
      ],
    });

    // One Day package (1 hr per day unit) at 2,000 JPY
    const pkg = await onboarding.upsertPackage(teacherId, undefined, {
      name: 'JLPT N5 · One day (1 hr)',
      description: 'One day hire (1 teaching hour)',
      packageType: 'DAY_HIRE',
      courseId: 'JLPT_N5',
      price: 2000,
      durationDays: 1,
      liveClassesCount: 1,
      hoursPerDay: 1,
      totalHours: 1,
      status: 'PUBLISHED',
    });

    // Student books 3 slots at once: 2 slots on 2027-07-10 + 1 slot on 2027-07-12 = 3 hours total -> 6,000 JPY!
    const hire = await marketplace.createHireRequest(studentId, {
      teacherId,
      courseId: 'JLPT_N5',
      packageId: pkg.id,
      learningGoals: 'Book 3 slots across 2 days',
      payNow: true,
      bookingSlots: [
        {
          bookingMode: 'INDIVIDUAL',
          bookedDate: '2027-07-10',
          bookedStartTime: '09:00',
          bookedEndTime: '10:00',
          bookedTimezone: 'Asia/Colombo',
          sessionTitle: 'N5 Session 1',
        },
        {
          bookingMode: 'INDIVIDUAL',
          bookedDate: '2027-07-10',
          bookedStartTime: '11:00',
          bookedEndTime: '12:00',
          bookedTimezone: 'Asia/Colombo',
          sessionTitle: 'N5 Session 2',
        },
        {
          bookingMode: 'INDIVIDUAL',
          bookedDate: '2027-07-12',
          bookedStartTime: '18:00',
          bookedEndTime: '19:00',
          bookedTimezone: 'Asia/Colombo',
          sessionTitle: 'N5 Session 3',
        },
      ],
    });

    const hireSnap = (
      hire as unknown as { packageSnapshot: { price: number; slotCount: number } }
    ).packageSnapshot;
    expect(hireSnap.price).toBe(6000);
    expect(hireSnap.slotCount).toBe(3);

    const payRes = await payments.checkoutMarketplacePayment(studentId, {
      hireRequestId: hire.id,
      paymentKind: 'INITIAL_HIRE',
      paymentMethod: 'CARD',
      cardBrand: 'VISA',
      cardLast4: '4242',
      idempotencyKey: 'pay_multi_3_slots',
    });

    expect(payRes.status).toBe('SUCCEEDED');
    const bookedList = (payRes as { bookedClasses?: Array<{ id: string; meetingLink: string }> })
      .bookedClasses;
    expect(bookedList?.length).toBe(3);
    expect(bookedList?.[0]?.meetingLink).toBe('https://meet.google.com/kenji-live-room');

    // Teacher adds an extra Drive tute link + session note onto the first booked session
    await classesService.updateLiveClass(bookedList![0]!.id, teacherId, Role.TEACHER, {
      classNotes: 'Please review Hiragana chart & Tute 02 before class.',
      tuteLinks: [
        { title: 'JLPT N5 Grammar Tute 01', driveUrl: 'https://drive.google.com/file/d/tute01' },
        { title: 'Extra Kanji Tute 02', driveUrl: 'https://drive.google.com/file/d/tute02' },
      ],
    });

    // 1. Verify Teacher Dashboard -> My Students shows full student details, paid receipt, all 3 booked sessions & join link
    const myStudents = await workspace.listTeacherStudents(teacherId, {});
    expect(myStudents.students.length).toBe(1);
    expect(myStudents.students[0]?.student.displayName).toBe('Nimal Learner');
    expect(myStudents.students[0]?.paymentSummary?.totalPaid).toBe(6000);
    expect(myStudents.students[0]?.bookedClasses.length).toBe(3);
    expect(myStudents.students[0]?.nextClass?.meetingLink).toBe(
      'https://meet.google.com/kenji-live-room',
    );

    // 2. Verify User Dashboard -> My Teachers shows full teacher details, all 3 booked sessions, Join Class links & Drive tute links
    const myTeachers = await marketplace.getStudentTeachersHub(studentId);
    expect(myTeachers.contracts.length).toBe(1);
    const studentContract = myTeachers.contracts[0]!;
    expect(studentContract.paymentSummary?.totalPaid).toBe(6000);
    expect(studentContract.bookedClasses.length).toBe(3);
    expect(studentContract.bookedClasses[0]?.meetingLink).toBe(
      'https://meet.google.com/kenji-live-room',
    );
    expect(studentContract.bookedClasses[0]?.tuteLinks.map((t) => t.title)).toEqual(
      expect.arrayContaining(['JLPT N5 Grammar Tute 01', 'Extra Kanji Tute 02']),
    );
    expect(studentContract.bookedClasses[0]?.classNotes).toContain('Tute 02');
  });

  it('locks custom slot selection for fixed packages and enforces Individual same-week dates for LEVEL_HIRE', async () => {
    const teacherId = new ObjectId().toHexString();
    const studentId = new ObjectId().toHexString();

    await getCol('admin_courses').insertOne({
      code: 'JLPT_N4',
      englishName: 'JLPT N4',
      countryCode: 'JP',
      status: 'PUBLISHED',
    });
    await getCol('teacherProfiles').insertOne({
      userId: teacherId,
      fullName: 'Haruka Sato',
      timezone: 'Asia/Tokyo',
      supportedCourses: ['JLPT_N4'],
      isVerified: true,
      verificationStatus: 'APPROVED',
      acceptingNewStudents: true,
      maxActiveStudents: 25,
      activeStudentsCount: 0,
    });

    // Save One Day package: 4,000 JPY for 2 hrs
    await onboarding.upsertPackage(teacherId, undefined, {
      name: 'JLPT N4 · One day',
      description: 'One day Individual hire',
      packageType: 'DAY_HIRE',
      courseId: 'JLPT_N4',
      price: 4000,
      durationDays: 1,
      liveClassesCount: 1,
      hoursPerDay: 2,
      totalHours: 2,
      status: 'PUBLISHED',
    });

    // Save One Month fixed package
    const monthPkg = await onboarding.upsertPackage(teacherId, undefined, {
      name: 'JLPT N4 · One month',
      description: 'Fixed monthly schedule',
      packageType: 'MONTH_HIRE',
      courseId: 'JLPT_N4',
      price: 28000,
      durationDays: 30,
      liveClassesCount: 8,
      status: 'PUBLISHED',
    });

    // Level hire > 7 days must be rejected (must fit within one week)
    await expect(
      onboarding.upsertPackage(teacherId, undefined, {
        name: 'JLPT N4 · Level 1',
        description: 'Too many days',
        packageType: 'LEVEL_HIRE',
        courseId: 'JLPT_N4',
        levelNumber: 1,
        levelTitle: 'Level 1',
        price: 0,
        durationDays: 10,
        liveClassesCount: 10,
        status: 'PUBLISHED',
      }),
    ).rejects.toThrow(/between 1 and 7 days/i);

    // Level hire with days=2 inherits price (4,000 × 2 = 8,000) & hours (2 × 2 = 4) from One Day rate
    const levelPkg = await onboarding.upsertPackage(teacherId, undefined, {
      name: 'JLPT N4 · Level 1',
      description: 'Level 1 in 2 Individual days',
      packageType: 'LEVEL_HIRE',
      courseId: 'JLPT_N4',
      levelNumber: 1,
      levelTitle: 'Level 1',
      price: 0,
      durationDays: 2,
      liveClassesCount: 2,
      status: 'PUBLISHED',
    });
    expect(levelPkg.price).toBe(8000);
    expect(levelPkg.hoursPerDay).toBe(2);
    expect(levelPkg.totalHours).toBe(4);

    // 1. Fixed package (MONTH_HIRE) rejects custom bookingSlots
    await expect(
      marketplace.createHireRequest(studentId, {
        teacherId,
        courseId: 'JLPT_N4',
        packageId: monthPkg.id,
        learningGoals: 'Try picking custom dates on monthly package',
        payNow: true,
        bookingSlots: [
          {
            bookingMode: 'INDIVIDUAL',
            bookedDate: '2027-08-03',
            bookedStartTime: '10:00',
            bookedEndTime: '11:00',
            bookedTimezone: 'Asia/Tokyo',
          },
        ],
      }),
    ).rejects.toThrow(/only be selected for One Day and Course Level hires/i);

    // 2. LEVEL_HIRE rejects GROUP / non-Individual slots
    await expect(
      marketplace.createHireRequest(studentId, {
        teacherId,
        courseId: 'JLPT_N4',
        packageId: levelPkg.id,
        learningGoals: 'Try Group mode on Level hire',
        payNow: true,
        bookingSlots: [
          {
            bookingMode: 'GROUP',
            bookedDate: '2027-08-03',
            bookedStartTime: '10:00',
            bookedEndTime: '12:00',
            bookedTimezone: 'Asia/Tokyo',
          },
          {
            bookingMode: 'INDIVIDUAL',
            bookedDate: '2027-08-05',
            bookedStartTime: '10:00',
            bookedEndTime: '12:00',
            bookedTimezone: 'Asia/Tokyo',
          },
        ],
      }),
    ).rejects.toThrow(/Individual \(1-on-1\)/i);

    // 3. LEVEL_HIRE rejects dates across different weeks (2027-08-04 Wed vs 2027-08-12 next Thu)
    await expect(
      marketplace.createHireRequest(studentId, {
        teacherId,
        courseId: 'JLPT_N4',
        packageId: levelPkg.id,
        learningGoals: 'Cross-week dates',
        payNow: true,
        bookingSlots: [
          {
            bookingMode: 'INDIVIDUAL',
            bookedDate: '2027-08-04',
            bookedStartTime: '10:00',
            bookedEndTime: '12:00',
            bookedTimezone: 'Asia/Tokyo',
          },
          {
            bookingMode: 'INDIVIDUAL',
            bookedDate: '2027-08-12',
            bookedStartTime: '10:00',
            bookedEndTime: '12:00',
            bookedTimezone: 'Asia/Tokyo',
          },
        ],
      }),
    ).rejects.toThrow(/same week/i);

    // 4. LEVEL_HIRE succeeds when exact 2 Individual dates fall in the same week (Tue 2027-08-03 & Thu 2027-08-05)
    const validLevelHire = await marketplace.createHireRequest(studentId, {
      teacherId,
      courseId: 'JLPT_N4',
      packageId: levelPkg.id,
      learningGoals: 'Complete Level 1 in 2 same-week Individual classes',
      payNow: true,
      bookingSlots: [
        {
          bookingMode: 'INDIVIDUAL',
          bookedDate: '2027-08-03',
          bookedStartTime: '10:00',
          bookedEndTime: '12:00',
          bookedTimezone: 'Asia/Tokyo',
        },
        {
          bookingMode: 'INDIVIDUAL',
          bookedDate: '2027-08-05',
          bookedStartTime: '14:00',
          bookedEndTime: '16:00',
          bookedTimezone: 'Asia/Tokyo',
        },
      ],
    });
    const levelSnap = (
      validLevelHire as unknown as { packageSnapshot: { price: number; slotCount: number } }
    ).packageSnapshot;
    expect(levelSnap.price).toBe(8000);
    expect(levelSnap.slotCount).toBe(2);
  });
});
