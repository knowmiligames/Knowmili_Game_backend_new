import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvConfig } from '@/config/env.schema';
import { MongoService } from '@/infrastructure/mongo/mongo.service';
import { Role } from '@/common/types/role.enum';
import {
  DEFAULT_RELEASE_COURSES,
  ECOSYSTEM_COLLECTIONS,
  type PlatformMarketplaceConfigDoc,
} from './teacher-ecosystem.types';

@Injectable()
export class TeacherEcosystemIndexService implements OnModuleInit {
  private readonly logger = new Logger(TeacherEcosystemIndexService.name);

  constructor(
    private readonly mongo: MongoService,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  async onModuleInit(): Promise<void> {
    if (process.env.SKIP_DB_CONNECT === 'true') {
      return;
    }

    try {
      const db = await this.mongo.getDb();
      const C = ECOSYSTEM_COLLECTIONS;

      await Promise.all([
        db.collection(C.USER_SESSIONS).createIndex({ userId: 1, revokedAt: 1 }),
        db.collection(C.USER_SESSIONS).createIndex({ expiresAt: 1 }),

        db.collection(C.TEACHER_PROFILES).createIndex({ userId: 1 }, { unique: true }),
        db
          .collection(C.TEACHER_PROFILES)
          .createIndex({ isVerified: 1, onboardingCompleted: 1, ratingAverage: -1 }),

        db.collection(C.TEACHER_VERIFICATIONS).createIndex({ teacherId: 1, submittedAt: -1 }),
        db.collection(C.TEACHER_VERIFICATIONS).createIndex({ status: 1 }),

        db
          .collection(C.TEACHER_SERVICES)
          .createIndex({ teacherId: 1, courseId: 1 }, { unique: true }),

        db.collection(C.TEACHER_SUBJECT_REQUESTS).createIndex({ teacherId: 1, createdAt: -1 }),
        db.collection(C.TEACHER_SUBJECT_REQUESTS).createIndex({ status: 1, createdAt: -1 }),

        db.collection(C.TEACHER_PACKAGES).createIndex({ teacherId: 1, status: 1 }),
        db.collection(C.TEACHER_PACKAGES).createIndex({ courseId: 1, status: 1, price: 1 }),

        db.collection(C.TEACHER_AVAILABILITY).createIndex({ teacherId: 1 }, { unique: true }),
        db
          .collection(C.TEACHER_AVAILABILITY_SCHEDULES)
          .createIndex({ teacherId: 1, startDate: 1, endDate: 1 }),

        db
          .collection(C.COURSE_ENROLLMENTS)
          .createIndex({ studentId: 1, courseId: 1 }, { unique: true }),
        db.collection(C.COURSE_ENROLLMENTS).createIndex({ activeTeacherId: 1 }),

        db
          .collection(C.TEACHER_FAVORITES)
          .createIndex({ studentId: 1, teacherId: 1 }, { unique: true }),

        db.collection(C.HIRE_REQUESTS).createIndex({ teacherId: 1, status: 1, createdAt: -1 }),
        db.collection(C.HIRE_REQUESTS).createIndex({ studentId: 1, courseId: 1, status: 1 }),
        db
          .collection(C.HIRE_REQUESTS)
          .createIndex({ idempotencyKey: 1 }, { unique: true, sparse: true }),

        db.collection(C.TEACHING_CONTRACTS).createIndex({ teacherId: 1, status: 1 }),
        db.collection(C.TEACHING_CONTRACTS).createIndex({ studentId: 1, courseId: 1, status: 1 }),
        db.collection(C.TEACHING_CONTRACTS).createIndex(
          { studentId: 1, courseId: 1 },
          {
            unique: true,
            partialFilterExpression: { status: 'ACTIVE' },
            name: 'uniq_active_contract_per_student_course',
          },
        ),

        db.collection(C.LEARNING_PLANS).createIndex({ contractId: 1 }),
        db.collection(C.LEARNING_PLANS).createIndex({ teacherId: 1, isTemplate: 1 }),

        db.collection(C.LEARNING_TASKS).createIndex({ studentId: 1, dayKey: 1, status: 1 }),
        db.collection(C.LEARNING_TASKS).createIndex({ contractId: 1, scheduledDate: 1 }),

        db.collection(C.LIVE_CLASSES).createIndex({ teacherId: 1, startTimeUtc: 1, endTimeUtc: 1 }),
        db.collection(C.LIVE_CLASSES).createIndex({ studentIds: 1, startTimeUtc: 1 }),

        db
          .collection(C.CLASS_ATTENDANCE)
          .createIndex({ classId: 1, studentId: 1 }, { unique: true }),
        db.collection(C.CLASS_ATTENDANCE).createIndex({ contractId: 1 }),

        db.collection(C.ASSIGNMENTS).createIndex({ teacherId: 1, courseId: 1, createdAt: -1 }),
        db.collection(C.ASSIGNMENTS).createIndex({ assignedStudentIds: 1 }),

        db
          .collection(C.ASSIGNMENT_SUBMISSIONS)
          .createIndex({ assignmentId: 1, studentId: 1 }, { unique: true }),
        db.collection(C.ASSIGNMENT_SUBMISSIONS).createIndex({ contractId: 1, status: 1 }),

        db.collection(C.STUDY_MATERIALS).createIndex({ teacherId: 1, courseId: 1, folderName: 1 }),
        db.collection(C.STUDY_MATERIALS).createIndex({ assignedStudentIds: 1 }),

        db
          .collection(C.QUESTIONS)
          .createIndex({ teacherId: 1, courseId: 1, topic: 1, difficulty: 1 }),

        db.collection(C.EXAMS).createIndex({ teacherId: 1, courseId: 1, status: 1 }),
        db.collection(C.EXAMS).createIndex({ assignedStudentIds: 1 }),

        db.collection(C.EXAM_ATTEMPTS).createIndex({ examId: 1, studentId: 1, submittedAt: -1 }),
        db.collection(C.EXAM_ATTEMPTS).createIndex({ contractId: 1 }),

        db
          .collection(C.CONVERSATIONS)
          .createIndex({ contractId: 1 }, { unique: true, sparse: true }),
        db.collection(C.CONVERSATIONS).createIndex({ teacherId: 1, studentId: 1, courseId: 1 }),
        db.collection(C.CONVERSATIONS).createIndex({ participantIds: 1, lastMessageAt: -1 }),

        db.collection(C.MESSAGES).createIndex({ conversationId: 1, createdAt: 1 }),

        db.collection(C.NOTIFICATIONS).createIndex({ userId: 1, isRead: 1, createdAt: -1 }),
        db
          .collection(C.NOTIFICATIONS)
          .createIndex({ dedupeKey: 1 }, { unique: true, sparse: true }),

        db.collection(C.TEACHER_ANNOUNCEMENTS).createIndex({ teacherId: 1, createdAt: -1 }),

        db.collection(C.PAYMENTS).createIndex({ idempotencyKey: 1 }, { unique: true }),
        db
          .collection(C.PAYMENTS)
          .createIndex({ webhookEventId: 1 }, { unique: true, sparse: true }),
        db.collection(C.PAYMENTS).createIndex({ teacherId: 1, status: 1, createdAt: -1 }),
        db.collection(C.PAYMENTS).createIndex({ studentId: 1, createdAt: -1 }),

        db.collection(C.FINANCIAL_LEDGER).createIndex({ teacherId: 1, createdAt: -1 }),
        db.collection(C.FINANCIAL_LEDGER).createIndex({ paymentId: 1 }),

        db.collection(C.TEACHER_PAYOUTS).createIndex({ teacherId: 1, createdAt: -1 }),
        db.collection(C.TEACHER_PAYOUTS).createIndex({ status: 1 }),

        db.collection(C.REFUND_REQUESTS).createIndex({ paymentId: 1 }),
        db.collection(C.REFUND_REQUESTS).createIndex({ status: 1, createdAt: -1 }),

        db
          .collection(C.TEACHER_REVIEWS)
          .createIndex({ contractId: 1, studentId: 1 }, { unique: true }),
        db.collection(C.TEACHER_REVIEWS).createIndex({ teacherId: 1, status: 1, createdAt: -1 }),

        db.collection(C.AUDIT_LOGS).createIndex({ createdAt: -1 }),
        db.collection(C.AUDIT_LOGS).createIndex({ actorId: 1, createdAt: -1 }),

        db.collection(C.USER_REPORTS).createIndex({ status: 1, createdAt: -1 }),
        db.collection(C.DISPUTES).createIndex({ status: 1, createdAt: -1 }),
      ]);

      const defaultCommission = this.configService.get('MARKETPLACE_DEFAULT_COMMISSION_PERCENT', {
        infer: true,
      });

      await db.collection<PlatformMarketplaceConfigDoc>(C.PLATFORM_CONFIG).updateOne(
        { key: 'GLOBAL' },
        {
          $setOnInsert: {
            key: 'GLOBAL',
            defaultCommissionPercent: defaultCommission ?? 20,
            payoutHoldDays: 0,
            minWithdrawalJpy: 3000,
            minWithdrawalUsd: 25,
            defaultCurrency: 'JPY',
            extraSswCategories: [],
            paymentSandboxMode: true,
            updatedAt: new Date(),
          },
        },
        { upsert: true },
      );

      // Ensure the default seeded teacher@knowmili.local has an initialized verified profile & sample package in development
      if (this.configService.get('NODE_ENV', { infer: true }) !== 'production') {
        await this.ensureDevSeedTeacherProfile();
      }

      this.logger.log('Teacher Ecosystem collections & indexes verified.');
    } catch (error) {
      this.logger.warn(`Teacher Ecosystem index setup deferred: ${(error as Error).message}`);
    }
  }

  private async ensureDevSeedTeacherProfile(): Promise<void> {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const teacherUser = await db
      .collection('users')
      .findOne({ email: 'teacher@knowmili.local', role: Role.TEACHER });
    if (!teacherUser) return;

    const teacherId = teacherUser._id.toHexString();
    const now = new Date();

    const existing = await db.collection(C.TEACHER_PROFILES).findOne({ userId: teacherId });
    if (!existing) {
      await db.collection(C.TEACHER_PROFILES).insertOne({
        userId: teacherId,
        fullName: String(teacherUser.displayName ?? 'Kenji Takahashi Sensei'),
        avatarUrl: '/images_hero/Graduation Dog Reading Mascot.png',
        country: 'Japan',
        timezone: 'Asia/Tokyo',
        languages: ['Japanese', 'English'],
        teachingLanguages: ['Japanese', 'English'],
        contactEmail: 'teacher@knowmili.local',
        phone: '+81-90-0000-0000',
        professionalTitle: 'Certified JLPT & JFT-Basic Specialist (DEMO)',
        bio: 'Certified Japanese language educator with 8+ years preparing international students for JLPT N5–N2, JFT-Basic, and SSW Kaigo technical interviews.',
        yearsOfExperience: 8,
        qualifications: [
          {
            degree: 'B.A. in Japanese Language Education',
            institution: 'Waseda University',
            year: 2017,
          },
        ],
        certificates: [
          {
            name: 'Japanese Language Teaching Competency Test',
            issuer: 'JEES Japan',
            year: 2018,
          },
        ],
        introVideoUrl: '',
        teachingMethods: [
          'Structured JLPT grammar & reading drills',
          'Interactive speaking & pitch-accent coaching',
          'Weekly mock test diagnostics & personalized study roadmaps',
        ],
        faqs: [
          {
            question: 'How do weekly learning plans work?',
            answer:
              'Every Sunday I update your daily vocabulary, kanji, and grammar tasks tailored to your target exam date.',
          },
        ],
        supportedCourses: ['JP_BASIC', 'JLPT_N5', 'JLPT_N4', 'JLPT_N3', 'JFT_BASIC', 'SSW_KAIGO'],
        maxActiveStudents: 25,
        defaultSessionMinutes: 60,
        acceptingNewStudents: true,
        onlineStatus: 'ONLINE',
        onboardingStep: 7,
        onboardingCompleted: true,
        isVerified: true,
        verificationStatus: 'APPROVED',
        payoutMethod: 'STRIPE_CONNECT_SANDBOX',
        payoutCurrency: 'JPY',
        accountHolderName: 'KENJI TAKAHASHI',
        bankName: 'MUFG Bank (Sandbox)',
        maskedAccountLast4: '4242',
        payoutVerified: true,
        ratingAverage: 0,
        ratingCount: 0,
        teachingQualityAvg: 0,
        communicationAvg: 0,
        organizationAvg: 0,
        activeStudentsCount: 0,
        completedStudentsCount: 0,
        notificationPreferences: {
          inApp: true,
          email: true,
          hireRequests: true,
          classReminders: true,
          assignmentSubmissions: true,
          messages: true,
          payoutUpdates: true,
        },
        privacySettings: {
          showAvailabilityPublicly: true,
          allowDirectComparison: true,
          showCompletedStudentCount: true,
        },
        isDeactivated: false,
        isDemoSeed: true,
        createdAt: now,
        updatedAt: now,
      });

      const defaultWeekdays = [1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
        dayOfWeek,
        enabled: true,
        windows: [
          { startTime: '09:00', endTime: '12:00' },
          { startTime: '18:00', endTime: '21:00' },
        ],
      }));
      defaultWeekdays.unshift({ dayOfWeek: 0, enabled: false, windows: [] });

      await db.collection(C.TEACHER_AVAILABILITY).updateOne(
        { teacherId },
        {
          $setOnInsert: {
            teacherId,
            timezone: 'Asia/Tokyo',
            sessionDurationMinutes: 60,
            bufferMinutes: 15,
            weekdays: defaultWeekdays,
            unavailableDates: [],
            holidays: [],
            updatedAt: now,
          },
        },
        { upsert: true },
      );

      for (const courseCode of ['JLPT_N5', 'JLPT_N4', 'JFT_BASIC', 'SSW_KAIGO']) {
        const meta = DEFAULT_RELEASE_COURSES.find((c) => c.courseId === courseCode);
        await db.collection(C.TEACHER_SERVICES).updateOne(
          { teacherId, courseId: courseCode },
          {
            $setOnInsert: {
              teacherId,
              courseId: courseCode,
              courseCode,
              courseTitle: meta?.title ?? courseCode,
              category: meta?.category ?? 'JLPT',
              supportsPrivate: true,
              supportsGroup: true,
              teachingMethodology: 'Exam-focused personalized roadmap + live speaking drills',
              isActive: true,
              createdAt: now,
              updatedAt: now,
            },
          },
          { upsert: true },
        );
      }

      const existingPackages = await db
        .collection(C.TEACHER_PACKAGES)
        .countDocuments({ teacherId });
      if (existingPackages === 0) {
        await db.collection(C.TEACHER_PACKAGES).insertMany([
          {
            teacherId,
            name: 'JLPT N5 Trial & Study Roadmap Consultation (DEMO)',
            description: '30-minute 1-on-1 diagnostic assessment and personalized exam study plan.',
            packageType: 'TRIAL_LESSON',
            courseId: 'JLPT_N5',
            courseTitle: 'JLPT N5',
            price: 1500,
            currency: 'JPY',
            durationDays: 7,
            liveClassesCount: 1,
            classDurationMinutes: 30,
            assignmentsCount: 1,
            messagingSupport: true,
            progressReviewFrequency: 'ONCE',
            mockExamAccess: false,
            maxStudents: 1,
            isGroup: false,
            cancellationPolicy: 'Free cancellation up to 24 hours before class.',
            autoRenewEligible: false,
            features: ['Diagnostic assessment', 'Custom study plan', '7-day teacher chat'],
            status: 'PUBLISHED',
            isDeleted: false,
            isDemoSeed: true,
            createdAt: now,
            updatedAt: now,
          },
          {
            teacherId,
            name: 'Monthly Personal JLPT N5 Guidance (DEMO)',
            description:
              'Complete monthly mentorship: 4 private live classes, weekly assignments, mock exams, and daily learning plan.',
            packageType: 'MONTHLY_GUIDANCE',
            courseId: 'JLPT_N5',
            courseTitle: 'JLPT N5',
            price: 10000,
            currency: 'JPY',
            durationDays: 30,
            liveClassesCount: 4,
            classDurationMinutes: 60,
            assignmentsCount: 8,
            messagingSupport: true,
            progressReviewFrequency: 'WEEKLY',
            mockExamAccess: true,
            maxStudents: 1,
            isGroup: false,
            cancellationPolicy: 'Pro-rated refund within first 7 days before 2nd class.',
            autoRenewEligible: true,
            features: [
              '4x 60-min private live classes',
              'Daily & weekly personalized tasks',
              '8 graded homework assignments',
              'Full mock exam & readiness tracking',
              'Unlimited course chat support',
            ],
            status: 'PUBLISHED',
            isDeleted: false,
            isDemoSeed: true,
            createdAt: now,
            updatedAt: now,
          },
          {
            teacherId,
            name: 'JFT-Basic & SSW Exam Accelerator (DEMO)',
            description:
              'Intensive 60-day exam preparation with 8 live classes, mock tests, and daily task supervision.',
            packageType: 'FULL_EXAM_PREP',
            courseId: 'JFT_BASIC',
            courseTitle: 'JFT-Basic',
            price: 18000,
            currency: 'JPY',
            durationDays: 60,
            liveClassesCount: 8,
            classDurationMinutes: 60,
            assignmentsCount: 12,
            messagingSupport: true,
            progressReviewFrequency: 'WEEKLY',
            mockExamAccess: true,
            maxStudents: 1,
            isGroup: false,
            cancellationPolicy: 'Flexible reschedule with 12h notice.',
            autoRenewEligible: true,
            features: [
              '8x 60-min private exam prep sessions',
              'Full CBT mock simulations',
              'Daily vocabulary & reading tasks',
            ],
            status: 'PUBLISHED',
            isDeleted: false,
            isDemoSeed: true,
            createdAt: now,
            updatedAt: now,
          },
        ]);
      }
    }

    await this.ensureDevGlobalLecturersSeed();
  }

  private async ensureDevGlobalLecturersSeed(): Promise<void> {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const now = new Date();

    const demoLecturers = [
      {
        email: 'aoi.yamamoto.demo@knowmili.local',
        fullName: 'Aoi Yamamoto',
        country: 'Japan',
        timezone: 'Asia/Tokyo',
        languages: ['Japanese', 'English'],
        professionalTitle: 'JLPT N2/N1 & Academic Reading Lecturer (DEMO)',
        bio: 'Tokyo-based Japanese linguistics lecturer specializing in JLPT N2–N1 reading comprehension, keigo business communication, and university entrance preparation.',
        yearsOfExperience: 10,
        degree: 'M.A. in Applied Japanese Linguistics',
        institution: 'Keio University',
        gradYear: 2016,
        certName: 'JEES Certified Senior Japanese Instructor',
        supportedCourses: ['JLPT_N3', 'JLPT_N2', 'JLPT_N1', 'JFT_BASIC'],
        primaryCourseId: 'JLPT_N2',
        primaryCourseTitle: 'JLPT N2',
        packageName: 'JLPT N2 Reading & Grammar Mastery (DEMO)',
        price: 14000,
        ratingAverage: 4.9,
        ratingCount: 18,
      },
      {
        email: 'ishara.perera.demo@knowmili.local',
        fullName: 'Ishara Perera',
        country: 'Sri Lanka',
        timezone: 'Asia/Colombo',
        languages: ['Japanese', 'Sinhala', 'English'],
        professionalTitle: 'JLPT N5–N3 & JFT-Basic Bilingual Lecturer (DEMO)',
        bio: 'Colombo & Osaka trained lecturer guiding South Asian students from Hiragana foundations through JFT-Basic and SSW visa interviews with clear trilingual explanations.',
        yearsOfExperience: 6,
        degree: 'B.A. in Foreign Languages (Japanese Studies)',
        institution: 'University of Kelaniya',
        gradYear: 2019,
        certName: 'JLPT N1 Certified Educator',
        supportedCourses: ['JP_BASIC', 'JLPT_N5', 'JLPT_N4', 'JLPT_N3', 'JFT_BASIC'],
        primaryCourseId: 'JLPT_N5',
        primaryCourseTitle: 'JLPT N5',
        packageName: 'Complete JLPT N5 Bilingual Coaching (DEMO)',
        price: 6500,
        ratingAverage: 4.9,
        ratingCount: 24,
      },
      {
        email: 'minjun.park.demo@knowmili.local',
        fullName: 'Min-jun Park',
        country: 'South Korea',
        timezone: 'Asia/Seoul',
        languages: ['Japanese', 'Korean', 'English'],
        professionalTitle: 'Kanji Systems & JLPT Grammar Lecturer (DEMO)',
        bio: 'Comparative East Asian language specialist helping international learners master 1,000+ Kanji radicals, pitch accent, and timed JLPT listening sections.',
        yearsOfExperience: 7,
        degree: 'B.A. in Japanese Interpretation & Literature',
        institution: 'Hankuk University of Foreign Studies',
        gradYear: 2018,
        certName: 'JFT & JLPT Curriculum Designer',
        supportedCourses: ['JLPT_N4', 'JLPT_N3', 'JLPT_N2'],
        primaryCourseId: 'JLPT_N3',
        primaryCourseTitle: 'JLPT N3',
        packageName: 'JLPT N3 Kanji & Listening Accelerator (DEMO)',
        price: 11000,
        ratingAverage: 4.8,
        ratingCount: 15,
      },
      {
        email: 'hannah.weber.demo@knowmili.local',
        fullName: 'Hannah Weber',
        country: 'Germany',
        timezone: 'Europe/Berlin',
        languages: ['Japanese', 'German', 'English'],
        professionalTitle: 'Japanese Basic & Spoken Fluency Lecturer (DEMO)',
        bio: 'European timezone Japanese educator teaching structured beginner grammar, conversational confidence, and daily game-integrated study habits for busy professionals.',
        yearsOfExperience: 5,
        degree: 'M.A. in Japanese Studies',
        institution: 'Freie Universität Berlin',
        gradYear: 2020,
        certName: 'JLPT N1 & CEFR Language Pedagogy Certificate',
        supportedCourses: ['JP_BASIC', 'JLPT_N5', 'JLPT_N4'],
        primaryCourseId: 'JP_BASIC',
        primaryCourseTitle: 'Japanese Basic',
        packageName: 'Japanese Basic Live Speaking Kickstart (DEMO)',
        price: 8500,
        ratingAverage: 4.8,
        ratingCount: 11,
      },
      {
        email: 'oliver.bennett.demo@knowmili.local',
        fullName: 'Oliver Bennett',
        country: 'United Kingdom',
        timezone: 'Europe/London',
        languages: ['Japanese', 'English'],
        professionalTitle: 'JFT-Basic & Workplace Japanese Lecturer (DEMO)',
        bio: 'Former Yokohama corporate trainer preparing global candidates for CBT JFT-Basic exams, workplace situational dialogues, and technical interview etiquette.',
        yearsOfExperience: 9,
        degree: 'B.A. (Hons) Japanese & Applied Linguistics',
        institution: 'SOAS University of London',
        gradYear: 2016,
        certName: 'Business Japanese Proficiency BJT J1+',
        supportedCourses: ['JLPT_N4', 'JLPT_N3', 'JFT_BASIC', 'SSW_CLEANING'],
        primaryCourseId: 'JFT_BASIC',
        primaryCourseTitle: 'JFT-Basic',
        packageName: 'JFT-Basic CBT Mock & Live Coaching (DEMO)',
        price: 12000,
        ratingAverage: 4.9,
        ratingCount: 19,
      },
      {
        email: 'linh.nguyen.demo@knowmili.local',
        fullName: 'Linh Nguyen',
        country: 'Vietnam',
        timezone: 'Asia/Ho_Chi_Minh',
        languages: ['Japanese', 'Vietnamese', 'English'],
        professionalTitle: 'SSW Kaigo Nursing Care & JFT Lecturer (DEMO)',
        bio: 'Specialized SSW Kaigo instructor with hands-on clinical caregiving vocabulary training in Fukuoka, guiding care-worker candidates to pass both Japanese and skill exams.',
        yearsOfExperience: 6,
        degree: 'B.Sc. in Nursing & Japanese Caregiving',
        institution: 'Kyushu International Care Institute',
        gradYear: 2019,
        certName: 'Certified Care Worker (Kaigo Fukushishi) Mentor',
        supportedCourses: ['JLPT_N4', 'JFT_BASIC', 'SSW_KAIGO'],
        primaryCourseId: 'SSW_KAIGO',
        primaryCourseTitle: 'SSW Kaigo (Nursing Care)',
        packageName: 'SSW Kaigo Complete Exam Preparation (DEMO)',
        price: 9500,
        ratingAverage: 5.0,
        ratingCount: 21,
      },
      {
        email: 'liam.oconnor.demo@knowmili.local',
        fullName: "Liam O'Connor",
        country: 'Australia',
        timezone: 'Australia/Sydney',
        languages: ['Japanese', 'English'],
        professionalTitle: 'SSW Logistics & Practical JLPT N4 Lecturer (DEMO)',
        bio: 'Asia-Pacific vocational Japanese educator coaching SSW Logistics Warehouse safety terminology, practical workplace listening, and step-by-step JLPT N4 mastery.',
        yearsOfExperience: 5,
        degree: 'B.A. in International & Japanese Studies',
        institution: 'University of Sydney',
        gradYear: 2020,
        certName: 'Vocational Language Assessment Specialist',
        supportedCourses: ['JP_BASIC', 'JLPT_N5', 'JLPT_N4', 'SSW_LOGISTICS'],
        primaryCourseId: 'SSW_LOGISTICS',
        primaryCourseTitle: 'SSW Logistics Warehouse',
        packageName: 'SSW Logistics & Workplace Japanese Pack (DEMO)',
        price: 9000,
        ratingAverage: 4.7,
        ratingCount: 9,
      },
    ];

    for (const item of demoLecturers) {
      await db.collection('users').updateOne(
        { email: item.email },
        {
          $setOnInsert: {
            email: item.email,
            passwordHash: 'demo_disabled_direct_password',
            displayName: item.fullName,
            role: Role.TEACHER,
            targetTrack: item.primaryCourseId,
            locale: 'en',
            isActive: true,
            status: 'active',
            emailVerified: true,
            isDemoSeed: true,
            createdAt: now,
            updatedAt: now,
          },
        },
        { upsert: true },
      );

      const userDoc = await db.collection('users').findOne({ email: item.email });
      if (!userDoc) continue;
      const tid = userDoc._id.toHexString();

      await db.collection(C.TEACHER_PROFILES).updateOne(
        { userId: tid },
        {
          $setOnInsert: {
            userId: tid,
            fullName: item.fullName,
            avatarUrl: '/images_hero/Graduation Dog Reading Mascot.png',
            country: item.country,
            timezone: item.timezone,
            languages: item.languages,
            teachingLanguages: item.languages,
            contactEmail: item.email,
            phone: '',
            professionalTitle: item.professionalTitle,
            bio: item.bio,
            yearsOfExperience: item.yearsOfExperience,
            qualifications: [
              {
                degree: item.degree,
                institution: item.institution,
                year: item.gradYear,
              },
            ],
            certificates: [
              {
                name: item.certName,
                issuer: 'Knowmili Academic Board (DEMO)',
                year: item.gradYear + 1,
              },
            ],
            introVideoUrl: '',
            teachingMethods: [
              'Interactive live lectures connected to Knowmili game levels',
              'Weekly personalized study roadmaps & mock exam diagnostics',
              'Bilingual concept breakdowns & real exam question drills',
            ],
            faqs: [
              {
                question: 'Can students join from any time zone?',
                answer:
                  'Yes! All session times convert automatically to your local time zone with recorded study notes.',
              },
            ],
            supportedCourses: item.supportedCourses,
            maxActiveStudents: 20,
            defaultSessionMinutes: 60,
            acceptingNewStudents: true,
            onlineStatus: 'ONLINE',
            onboardingStep: 7,
            onboardingCompleted: true,
            isVerified: true,
            verificationStatus: 'APPROVED',
            payoutMethod: 'STRIPE_CONNECT_SANDBOX',
            payoutCurrency: 'JPY',
            accountHolderName: item.fullName.toUpperCase(),
            bankName: 'Sandbox Global Bank',
            maskedAccountLast4: '4242',
            payoutVerified: true,
            ratingAverage: item.ratingAverage,
            ratingCount: item.ratingCount,
            teachingQualityAvg: item.ratingAverage,
            communicationAvg: item.ratingAverage,
            organizationAvg: item.ratingAverage,
            activeStudentsCount: 3,
            completedStudentsCount: 14,
            notificationPreferences: {
              inApp: true,
              email: true,
              hireRequests: true,
              classReminders: true,
              assignmentSubmissions: true,
              messages: true,
              payoutUpdates: true,
            },
            privacySettings: {
              showAvailabilityPublicly: true,
              allowDirectComparison: true,
              showCompletedStudentCount: true,
            },
            isDeactivated: false,
            isDemoSeed: true,
            createdAt: now,
            updatedAt: now,
          },
        },
        { upsert: true },
      );

      const weekdays = [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
        dayOfWeek,
        enabled: dayOfWeek >= 1 && dayOfWeek <= 6,
        windows:
          dayOfWeek >= 1 && dayOfWeek <= 6
            ? [
                { startTime: '10:00', endTime: '13:00' },
                { startTime: '17:00', endTime: '20:00' },
              ]
            : [],
      }));

      await db.collection(C.TEACHER_AVAILABILITY).updateOne(
        { teacherId: tid },
        {
          $setOnInsert: {
            teacherId: tid,
            timezone: item.timezone,
            sessionDurationMinutes: 60,
            bufferMinutes: 15,
            weekdays,
            unavailableDates: [],
            holidays: [],
            updatedAt: now,
          },
        },
        { upsert: true },
      );

      const pkgCount = await db.collection(C.TEACHER_PACKAGES).countDocuments({ teacherId: tid });
      if (pkgCount === 0) {
        await db.collection(C.TEACHER_PACKAGES).insertOne({
          teacherId: tid,
          name: item.packageName,
          description: `4 private live classes, personalized daily learning roadmap, and graded exam practice for ${item.primaryCourseTitle}.`,
          packageType: 'MONTHLY_GUIDANCE',
          courseId: item.primaryCourseId,
          courseTitle: item.primaryCourseTitle,
          price: item.price,
          currency: 'JPY',
          durationDays: 30,
          liveClassesCount: 4,
          classDurationMinutes: 60,
          assignmentsCount: 6,
          messagingSupport: true,
          progressReviewFrequency: 'WEEKLY',
          mockExamAccess: true,
          maxStudents: 1,
          isGroup: false,
          cancellationPolicy: 'Free rescheduling up to 24 hours before class.',
          autoRenewEligible: true,
          features: [
            '4x 60-min live 1-on-1 lectures',
            'Personalized weekly study roadmap',
            '6 graded assignments & mock test feedback',
          ],
          status: 'PUBLISHED',
          isDeleted: false,
          isDemoSeed: true,
          createdAt: now,
          updatedAt: now,
        });
      }
    }
  }
}
