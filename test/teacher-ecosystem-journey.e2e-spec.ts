import { Test, type TestingModule } from '@nestjs/testing';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { ObjectId } from 'mongodb';
import request from 'supertest';
import { AppModule } from '@/app.module';
import { MongoService } from '@/infrastructure/mongo/mongo.service';
import { RedisService } from '@/infrastructure/redis/redis.service';
import { EmailService } from '@/modules/auth/email.service';
import { Role } from '@/common/types/role.enum';

class RichInMemoryCollection {
  docs: Array<Record<string, unknown>> = [];

  async createIndex() {
    return 'idx_ok';
  }

  async countDocuments(filter: Record<string, unknown> = {}) {
    return this.docs.filter((d) => this.matches(d, filter)).length;
  }

  private matches(doc: Record<string, unknown>, filter: Record<string, unknown>): boolean {
    for (const [k, v] of Object.entries(filter)) {
      if (k === '$or' && Array.isArray(v)) {
        if (!v.some((sub) => this.matches(doc, sub as Record<string, unknown>))) return false;
        continue;
      }
      if (k === '$and' && Array.isArray(v)) {
        if (!v.every((sub) => this.matches(doc, sub as Record<string, unknown>))) return false;
        continue;
      }
      const actual = doc[k];
      if (v instanceof ObjectId) {
        if (!(actual instanceof ObjectId) || !v.equals(actual)) return false;
      } else if (v instanceof RegExp) {
        if (Array.isArray(actual)) {
          if (!actual.some((item) => v.test(String(item)))) return false;
        } else if (!v.test(String(actual ?? ''))) {
          return false;
        }
      } else if (v && typeof v === 'object' && !(v instanceof Date)) {
        const ops = v as Record<string, unknown>;
        if ('$in' in ops) {
          const list = ops.$in as unknown[];
          if (Array.isArray(actual)) {
            if (!actual.some((a) => list.some((l) => String(l) === String(a)))) return false;
          } else if (
            !list.some((l) =>
              l instanceof ObjectId && actual instanceof ObjectId
                ? l.equals(actual)
                : l === actual,
            )
          ) {
            return false;
          }
        }
        if ('$ne' in ops && actual === ops.$ne) return false;
        if ('$gt' in ops) {
          if (ops.$gt instanceof Date) {
            if (!(actual instanceof Date) || actual <= ops.$gt) return false;
          } else if (Number(actual) <= Number(ops.$gt)) {
            return false;
          }
        }
        if ('$gte' in ops) {
          if (ops.$gte instanceof Date) {
            if (!(actual instanceof Date) || actual < ops.$gte) return false;
          } else if (Number(actual) < Number(ops.$gte)) {
            return false;
          }
        }
        if ('$lt' in ops) {
          if (ops.$lt instanceof Date) {
            if (!(actual instanceof Date) || actual >= ops.$lt) return false;
          } else if (Number(actual) >= Number(ops.$lt)) {
            return false;
          }
        }
        if ('$lte' in ops) {
          if (ops.$lte instanceof Date) {
            if (!(actual instanceof Date) || actual > ops.$lte) return false;
          } else if (Number(actual) > Number(ops.$lte)) {
            return false;
          }
        }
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

  async findOneAndUpdate(
    filter: Record<string, unknown>,
    update: Record<string, unknown>,
  ) {
    const doc = this.docs.find((d) => this.matches(d, filter));
    if (!doc) return null;
    this.applyUpdate(doc, update);
    return doc;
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
    this.docs.push({ ...doc, _id });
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

  private applyUpdate(target: Record<string, unknown>, update: Record<string, unknown>) {
    if (update.$set && typeof update.$set === 'object') {
      Object.assign(target, update.$set);
    }
    if (update.$inc && typeof update.$inc === 'object') {
      for (const [k, v] of Object.entries(update.$inc as Record<string, number>)) {
        target[k] = Number(target[k] ?? 0) + v;
      }
    }
    if (update.$push && typeof update.$push === 'object') {
      for (const [k, v] of Object.entries(update.$push as Record<string, unknown>)) {
        const arr = Array.isArray(target[k]) ? (target[k] as unknown[]) : [];
        arr.push(v);
        target[k] = arr;
      }
    }
    if (update.$addToSet && typeof update.$addToSet === 'object') {
      for (const [k, v] of Object.entries(update.$addToSet as Record<string, unknown>)) {
        const arr = Array.isArray(target[k]) ? (target[k] as unknown[]) : [];
        if (!arr.includes(v)) arr.push(v);
        target[k] = arr;
      }
    }
    if (update.$pull && typeof update.$pull === 'object') {
      for (const [k, v] of Object.entries(update.$pull as Record<string, unknown>)) {
        const arr = Array.isArray(target[k]) ? (target[k] as unknown[]) : [];
        target[k] = arr.filter((x) => x !== v);
      }
    }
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
    this.applyUpdate(target, update);
    return { matchedCount: 1, modifiedCount: 1 };
  }

  async updateMany(filter: Record<string, unknown>, update: Record<string, unknown>) {
    let count = 0;
    for (const d of this.docs) {
      if (this.matches(d, filter)) {
        this.applyUpdate(d, update);
        count += 1;
      }
    }
    return { matchedCount: count, modifiedCount: count };
  }

  async deleteOne(filter: Record<string, unknown>) {
    const idx = this.docs.findIndex((d) => this.matches(d, filter));
    if (idx >= 0) {
      this.docs.splice(idx, 1);
      return { deletedCount: 1 };
    }
    return { deletedCount: 0 };
  }
}

describe('Teacher Ecosystem Complete End-to-End Journey & Security (e2e)', () => {
  let app: INestApplication;
  const cols = new Map<string, RichInMemoryCollection>();
  const getCol = (name: string) => {
    if (!cols.has(name)) cols.set(name, new RichInMemoryCollection());
    return cols.get(name)!;
  };

  beforeAll(async () => {
    process.env.SKIP_DB_CONNECT = 'true';
    // Disable email OTP verification gate during automated E2E login
    await getCol('admin_system_settings').insertOne({
      key: 'GLOBAL',
      allowRegistration: true,
      requireEmailVerification: false,
      maintenanceMode: false,
    });

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(MongoService)
      .useValue({
        isHealthy: jest.fn().mockResolvedValue(true),
        getDb: jest.fn().mockResolvedValue({
          collection: (name: string) => getCol(name),
        }),
      })
      .overrideProvider(RedisService)
      .useValue({
        isHealthy: jest.fn().mockResolvedValue(true),
      })
      .overrideProvider(EmailService)
      .useValue({
        sendVerificationCode: jest.fn().mockResolvedValue(undefined),
        sendMarketingEmail: jest.fn().mockResolvedValue(true),
      })
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('executes the complete 5-account journey from onboarding -> approval -> hiring -> payment -> plan -> class -> assignment -> exam -> report -> review -> payout -> completion', async () => {
    const server = app.getHttpServer();

    // 1. Register 4 accounts + create 1 authorized admin
    const regApprovedTeacher = await request(server)
      .post('/api/v1/auth/register')
      .send({
        displayName: 'Yuki Sato Sensei',
        email: 'yuki.sensei@knowmili.test',
        password: 'Password123!',
        accountType: 'TEACHER',
      })
      .expect(201);
    const teacherToken = regApprovedTeacher.body.accessToken as string;
    const teacherId = regApprovedTeacher.body.user.id as string;

    const regUnverifiedTeacher = await request(server)
      .post('/api/v1/auth/register')
      .send({
        displayName: 'Unverified Educator',
        email: 'unverified.teacher@knowmili.test',
        password: 'Password123!',
        accountType: 'TEACHER',
      })
      .expect(201);
    const unverifiedToken = regUnverifiedTeacher.body.accessToken as string;

    const regActiveStudent = await request(server)
      .post('/api/v1/auth/register')
      .send({
        displayName: 'Kasun Perera',
        email: 'kasun.student@knowmili.test',
        password: 'Password123!',
        accountType: 'STUDENT',
      })
      .expect(201);
    const studentToken = regActiveStudent.body.accessToken as string;

    const regSelfStudent = await request(server)
      .post('/api/v1/auth/register')
      .send({
        displayName: 'Nimal SelfLearner',
        email: 'nimal.self@knowmili.test',
        password: 'Password123!',
        accountType: 'STUDENT',
      })
      .expect(201);
    const selfStudentToken = regSelfStudent.body.accessToken as string;

    await request(server)
      .post('/api/v1/auth/register')
      .send({
        displayName: 'Platform Admin',
        email: 'ops.admin@knowmili.test',
        password: 'Password123!',
      })
      .expect(201);
    // Elevate admin role in DB (admin registration is never exposed publicly!)
    await getCol('users').updateOne(
      { email: 'ops.admin@knowmili.test' },
      { $set: { role: Role.ADMIN, emailVerified: true } },
    );
    const adminLogin = await request(server)
      .post('/api/v1/auth/login')
      .send({ email: 'ops.admin@knowmili.test', password: 'Password123!' })
      .expect(200);
    const adminToken = adminLogin.body.accessToken as string;

    // Security check: Student cannot access Admin Operations or Teacher endpoints
    await request(server)
      .get('/api/v1/teacher-ecosystem/admin/overview')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(403);
    await request(server)
      .get('/api/v1/teacher-ecosystem/teacher/overview')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(403);

    // Security check: Unverified teacher CANNOT publish a paid package
    await request(server)
      .post('/api/v1/teacher-ecosystem/teacher/packages')
      .set('Authorization', `Bearer ${unverifiedToken}`)
      .send({
        name: 'Paid Package Attempt',
        description: 'Should be blocked',
        packageType: 'MONTHLY_GUIDANCE',
        courseId: 'JLPT_N5',
        price: 9000,
        durationDays: 30,
        liveClassesCount: 4,
        status: 'PUBLISHED',
      })
      .expect(403);

    // 2. Teacher Onboarding & Verification Submission
    await request(server)
      .post('/api/v1/teacher-ecosystem/teacher/onboarding/step')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        step: 1,
        payload: {
          fullName: 'Yuki Sato Sensei',
          country: 'Japan',
          timezone: 'Asia/Tokyo',
          languages: ['Japanese', 'English'],
          phone: '+81-80-9999-8888',
        },
      })
      .expect(201);

    await request(server)
      .post('/api/v1/teacher-ecosystem/teacher/onboarding/step')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        step: 3,
        payload: { supportedCourses: ['JLPT_N5', 'JFT_BASIC'] },
      })
      .expect(201);

    await request(server)
      .post('/api/v1/teacher-ecosystem/teacher/onboarding/step')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        step: 7,
        completeOnboarding: true,
        payload: {
          payoutMethod: 'STRIPE_CONNECT_SANDBOX',
          payoutCurrency: 'JPY',
          accountHolderName: 'YUKI SATO',
          bankName: 'MUFG',
          maskedAccountLast4: '4242',
        },
      })
      .expect(201);

    const verifRes = await request(server)
      .post('/api/v1/teacher-ecosystem/teacher/verification')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        identityDocuments: [{ name: 'Passport', url: 's3://private/id.pdf' }],
        qualificationDocuments: [{ name: 'Teaching License', url: 's3://private/cert.pdf' }],
      })
      .expect(201);
    const verificationId = verifRes.body.id as string;

    // 3. Admin approves Teacher Verification
    await request(server)
      .post(`/api/v1/teacher-ecosystem/admin/verifications/${verificationId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' })
      .expect(201);

    // 4. Approved Teacher publishes Paid Teaching Package (¥10,000)
    const pkgRes = await request(server)
      .post('/api/v1/teacher-ecosystem/teacher/packages')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        name: 'JLPT N5 Complete Monthly Guidance',
        description: '4 private live classes, daily roadmap, assignments & mock exams',
        packageType: 'MONTHLY_GUIDANCE',
        courseId: 'JLPT_N5',
        price: 10000,
        currency: 'JPY',
        durationDays: 30,
        liveClassesCount: 4,
        assignmentsCount: 4,
        mockExamAccess: true,
        status: 'PUBLISHED',
      })
      .expect(201);
    const packageId = pkgRes.body.id as string;

    // 5. Public Marketplace check: verified teacher appears, private phone/verification docs stripped!
    const publicProf = await request(server)
      .get(`/api/v1/teacher-ecosystem/marketplace/teachers/${teacherId}`)
      .expect(200);
    expect(publicProf.body.teacher.fullName).toBe('Yuki Sato Sensei');
    expect(publicProf.body.teacher.phone).toBeUndefined();
    expect(publicProf.body.teacher.accountHolderName).toBeUndefined();

    // 6. Self-learning student selects SELF_LEARNING mode cleanly
    await request(server)
      .post('/api/v1/teacher-ecosystem/student/enrollments/mode')
      .set('Authorization', `Bearer ${selfStudentToken}`)
      .send({ courseId: 'JLPT_N5', learningMode: 'SELF_LEARNING' })
      .expect(201);

    // 7. Active student submits Hire Request -> Teacher accepts -> Failed & Succeeded Test Payments
    const hireRes = await request(server)
      .post('/api/v1/teacher-ecosystem/student/hire-requests')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        teacherId,
        courseId: 'JLPT_N5',
        packageId,
        learningGoals: 'Pass JLPT N5 with 140+ score in December',
        preferredExamDate: '2027-07-04',
      })
      .expect(201);
    const hireRequestId = hireRes.body.id as string;

    // Security check: student cannot checkout before teacher accepts!
    await request(server)
      .post('/api/v1/teacher-ecosystem/student/payments/checkout')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ hireRequestId, idempotencyKey: 'early_pay_attempt' })
      .expect(400);

    await request(server)
      .post(`/api/v1/teacher-ecosystem/teacher/hire-requests/${hireRequestId}/respond`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ decision: 'ACCEPT', note: 'Welcome aboard!' })
      .expect(201);

    // Failed test card 0002 does NOT activate contract
    const failPay = await request(server)
      .post('/api/v1/teacher-ecosystem/student/payments/checkout')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        hireRequestId,
        idempotencyKey: 'pay_fail_e2e',
        cardLast4: '0002',
        simulateFailure: true,
      })
      .expect(201);
    expect(failPay.body.status).toBe('FAILED');
    expect(failPay.body.contractId).toBeNull();

    // Successful test card 4242 activates contract & creates workspace
    const okPay = await request(server)
      .post('/api/v1/teacher-ecosystem/student/payments/checkout')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        hireRequestId,
        idempotencyKey: 'pay_ok_e2e',
        cardLast4: '4242',
      })
      .expect(201);
    expect(okPay.body.status).toBe('SUCCEEDED');
    const contractId = okPay.body.contractId as string;
    expect(contractId).toBeTruthy();

    // Security check: Unassigned teacher or other student CANNOT access Kasun's workspace!
    await request(server)
      .get(`/api/v1/teacher-ecosystem/teacher/students/${contractId}/workspace`)
      .set('Authorization', `Bearer ${unverifiedToken}`)
      .expect(403);
    await request(server)
      .get(`/api/v1/teacher-ecosystem/student/contracts/${contractId}/workspace`)
      .set('Authorization', `Bearer ${selfStudentToken}`)
      .expect(403);

    // 8. Personalized Learning Plan & Task Completion
    const planRes = await request(server)
      .post('/api/v1/teacher-ecosystem/teacher/learning-plans')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        contractId,
        courseId: 'JLPT_N5',
        title: 'JLPT N5 30-Day Core Roadmap',
        objectives: ['Master particles', '100 essential kanji'],
      })
      .expect(201);
    const planId = planRes.body.id as string;

    const taskRes = await request(server)
      .post('/api/v1/teacher-ecosystem/teacher/learning-tasks')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        planId,
        contractId,
        title: 'Memorize 25 N5 Verbs',
        taskType: 'VOCABULARY_PRACTICE',
        scheduledDate: '2026-12-25',
      })
      .expect(201);
    const taskId = taskRes.body.ids[0] as string;

    await request(server)
      .patch(`/api/v1/teacher-ecosystem/student/tasks/${taskId}`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ status: 'COMPLETED' })
      .expect(200);

    // 9. Live Class Scheduling + Conflict Detection + Attendance
    const clsRes = await request(server)
      .post('/api/v1/teacher-ecosystem/teacher/live-classes')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        title: 'Session 1: N5 Grammar Foundations',
        courseId: 'JLPT_N5',
        classType: 'PRIVATE_ONE_TO_ONE',
        contractIds: [contractId],
        startTimeUtc: '2026-12-28T09:00:00.000Z',
        endTimeUtc: '2026-12-28T10:00:00.000Z',
        meetingProvider: 'ZOOM',
        meetingLink: 'https://zoom.us/j/123456789',
      })
      .expect(201);
    const classId = clsRes.body.classIds[0] as string;

    // Duplicate overlapping booking must return 409 Conflict!
    await request(server)
      .post('/api/v1/teacher-ecosystem/teacher/live-classes')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        title: 'Overlapping Class',
        courseId: 'JLPT_N5',
        classType: 'PRIVATE_ONE_TO_ONE',
        contractIds: [contractId],
        startTimeUtc: '2026-12-28T09:30:00.000Z',
        endTimeUtc: '2026-12-28T10:30:00.000Z',
        meetingProvider: 'ZOOM',
      })
      .expect(409);

    await request(server)
      .post(`/api/v1/teacher-ecosystem/teacher/live-classes/${classId}/attendance`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        records: [{ studentId: regActiveStudent.body.user.id, status: 'PRESENT' }],
      })
      .expect(201);

    // 10. Private Study Material Protection + Assignment Submission & Grading
    const privateMat = await request(server)
      .post('/api/v1/teacher-ecosystem/teacher/materials')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        courseId: 'JLPT_N5',
        title: 'Teacher Private Answer Key',
        materialType: 'TEXT_NOTE',
        visibility: 'PRIVATE',
        textContent: 'Confidential notes',
      })
      .expect(201);

    await request(server)
      .get(`/api/v1/teacher-ecosystem/student/materials/${privateMat.body.id}`)
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(403);

    const asgnRes = await request(server)
      .post('/api/v1/teacher-ecosystem/teacher/assignments')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        courseId: 'JLPT_N5',
        title: 'Write 5 Te-Form Sentences',
        instructions: 'Submit 5 polite Japanese sentences.',
        contractIds: [contractId],
        deadlineUtc: '2026-12-30T23:59:00.000Z',
        maxMarks: 100,
      })
      .expect(201);
    const assignmentId = asgnRes.body.id as string;

    await request(server)
      .post(`/api/v1/teacher-ecosystem/student/assignments/${assignmentId}/submit`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ textAnswer: 'まいにち日本語をべんきょうしています。' })
      .expect(201);

    const asgnList = await request(server)
      .get('/api/v1/teacher-ecosystem/teacher/assignments')
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(200);
    const submissionId = asgnList.body.assignments[0].submissions[0].id as string;

    await request(server)
      .post(`/api/v1/teacher-ecosystem/teacher/assignments/submissions/${submissionId}/grade`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        action: 'GRADED',
        marksAwarded: 95,
        teacherFeedback: 'Excellent particle usage and natural rhythm!',
      })
      .expect(201);

    // 11. Question Bank -> Exam Creation -> Student Exam Submission -> Teacher Evaluation
    const qRes = await request(server)
      .post('/api/v1/teacher-ecosystem/teacher/questions')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        courseId: 'JLPT_N5',
        subject: 'GRAMMAR',
        topic: 'Particles',
        difficulty: 'EASY',
        questionType: 'MULTIPLE_CHOICE',
        prompt: '東京（　　）行きます。',
        options: [
          { key: 'A', text: 'へ' },
          { key: 'B', text: 'を' },
        ],
        correctAnswer: 'A',
        marks: 10,
      })
      .expect(201);

    const examRes = await request(server)
      .post('/api/v1/teacher-ecosystem/teacher/exams')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        courseId: 'JLPT_N5',
        title: 'N5 Mini Mock Exam',
        durationMinutes: 20,
        passingScorePercent: 60,
        contractIds: [contractId],
        status: 'PUBLISHED',
        sections: [{ id: 's1', title: 'Grammar', questionIds: [qRes.body.id] }],
      })
      .expect(201);

    const attemptRes = await request(server)
      .post(`/api/v1/teacher-ecosystem/student/exams/${examRes.body.id}/submit`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ answers: [{ questionId: qRes.body.id, answer: 'A' }] })
      .expect(201);
    expect(attemptRes.body.percentage).toBe(100);
    expect(attemptRes.body.diamondDeducted).toBe(false);

    await request(server)
      .post(`/api/v1/teacher-ecosystem/teacher/exams/attempts/${attemptRes.body.id}/review`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ teacherFeedback: '100% score! Ready for N5 grammar section.', publishResult: true })
      .expect(201);

    // 12. Progress Report + Messaging + Verified Review + Earnings/Payout + Contract Completion
    await request(server)
      .post(`/api/v1/teacher-ecosystem/teacher/students/${contractId}/reports`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        title: 'Month 1 Final Readiness Report',
        summary: 'Kasun achieved 95% on homework and 100% on the mock exam.',
        estimatedReadinessPercent: 96,
      })
      .expect(201);

    const convos = await request(server)
      .get('/api/v1/teacher-ecosystem/messaging/conversations')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);
    const conversationId = convos.body.conversations[0].id as string;

    await request(server)
      .post('/api/v1/teacher-ecosystem/messaging/messages')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ conversationId, content: 'Thank you so much Yuki-sensei!' })
      .expect(201);

    await request(server)
      .post('/api/v1/teacher-ecosystem/student/reviews')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        contractId,
        overallRating: 5,
        teachingQualityRating: 5,
        communicationRating: 5,
        organizationRating: 5,
        comment: 'Yuki-sensei helped me master JLPT N5 particles effortlessly!',
      })
      .expect(201);

    // Duplicate review blocked (409)
    await request(server)
      .post('/api/v1/teacher-ecosystem/student/reviews')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        contractId,
        overallRating: 5,
        teachingQualityRating: 5,
        communicationRating: 5,
        organizationRating: 5,
        comment: 'Duplicate attempt',
      })
      .expect(409);

    // Teacher requests ¥5,000 payout from ¥8,000 net available balance -> Admin settles it
    const payoutReq = await request(server)
      .post('/api/v1/teacher-ecosystem/teacher/finance/payouts')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ amount: 5000, currency: 'JPY' })
      .expect(201);

    await request(server)
      .post(`/api/v1/teacher-ecosystem/admin/payouts/${payoutReq.body.id}/process`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'COMPLETED', adminNote: 'Settled via sandbox transfer' })
      .expect(201);

    const financeAfter = await request(server)
      .get('/api/v1/teacher-ecosystem/teacher/finance')
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(200);
    expect(financeAfter.body.summary.grossEarnings).toBe(10000);
    expect(financeAfter.body.summary.platformCommission).toBe(2000);
    expect(financeAfter.body.summary.completedPayouts).toBe(5000);
    expect(financeAfter.body.summary.availableBalance).toBe(3000);

    // Complete contract & verify workspace state persists
    await request(server)
      .patch(`/api/v1/teacher-ecosystem/teacher/students/${contractId}/status`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ status: 'COMPLETED' })
      .expect(200);

    const finalWs = await request(server)
      .get(`/api/v1/teacher-ecosystem/teacher/students/${contractId}/workspace`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(200);
    expect(finalWs.body.header.status).toBe('COMPLETED');
    expect(finalWs.body.analytics.overallPerformance).toBe(98);
  }, 60_000);
});
