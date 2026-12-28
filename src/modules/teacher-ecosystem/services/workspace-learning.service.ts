import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { MongoService } from '@/infrastructure/mongo/mongo.service';
import { Role } from '@/common/types/role.enum';
import { ECOSYSTEM_COLLECTIONS } from '../teacher-ecosystem.types';
import { CoursesAndAuditService } from './courses-and-audit.service';
import { OnboardingProfileService } from './onboarding-profile.service';
import { PaymentsFinanceService } from './payments-finance.service';
import type {
  AddWorkspaceNoteDto,
  CreateProgressReportDto,
  UpdateTaskStatusDto,
  UpsertLearningPlanDto,
  UpsertLearningTaskDto,
} from '../dto/teacher-ecosystem.dto';

@Injectable()
export class WorkspaceLearningService {
  constructor(
    private readonly mongo: MongoService,
    private readonly coursesAndAudit: CoursesAndAuditService,
    private readonly onboardingProfile: OnboardingProfileService,
    private readonly paymentsFinance: PaymentsFinanceService,
  ) {}

  async getTeacherOverviewDashboard(teacherId: string) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const now = new Date();
    const startOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const endOfDay = new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000);
    const endOfWeek = new Date(startOfDay.getTime() + 7 * 24 * 60 * 60 * 1000);

    const [
      profileBundle,
      contracts,
      hireRequests,
      liveClasses,
      submissions,
      examAttempts,
      conversations,
      finance,
      auditItems,
    ] = await Promise.all([
      this.onboardingProfile.getOrCreateTeacherProfile(teacherId),
      db.collection(C.TEACHING_CONTRACTS).find({ teacherId }).sort({ createdAt: -1 }).toArray(),
      db.collection(C.HIRE_REQUESTS).find({ teacherId }).sort({ createdAt: -1 }).toArray(),
      db
        .collection(C.LIVE_CLASSES)
        .find({ teacherId, status: { $ne: 'CANCELLED' } })
        .sort({ startTimeUtc: 1 })
        .toArray(),
      db.collection(C.ASSIGNMENT_SUBMISSIONS).find({ teacherId }).toArray(),
      db.collection(C.EXAM_ATTEMPTS).find({ teacherId }).toArray(),
      db
        .collection(C.CONVERSATIONS)
        .find({ teacherId })
        .sort({ lastMessageAt: -1 })
        .limit(6)
        .toArray(),
      this.paymentsFinance.getTeacherEarningsDashboard(teacherId),
      db
        .collection(C.AUDIT_LOGS)
        .find({ actorId: teacherId })
        .sort({ createdAt: -1 })
        .limit(10)
        .toArray(),
    ]);

    const studentIds = Array.from(
      new Set([
        ...contracts.map((c) => String(c.studentId)),
        ...hireRequests.map((r) => String(r.studentId)),
        ...conversations.map((cv) => String(cv.studentId)),
      ]),
    );
    const studentMap = await this.coursesAndAudit.getUserSummaryMap(studentIds);

    const totalAssignedStudents = contracts.length;
    const activeStudents = contracts.filter((c) =>
      ['ACTIVE', 'NEEDS_ATTENTION'].includes(String(c.status)),
    ).length;
    const completedStudents = contracts.filter((c) => c.status === 'COMPLETED').length;
    const pendingHireList = hireRequests.filter((r) => r.status === 'PENDING');
    const todaysClasses = liveClasses.filter(
      (cls) =>
        cls.startTimeUtc instanceof Date &&
        cls.startTimeUtc >= startOfDay &&
        cls.startTimeUtc < endOfDay,
    );
    const upcomingClasses = liveClasses
      .filter((cls) => cls.startTimeUtc instanceof Date && cls.startTimeUtc >= now)
      .slice(0, 8);
    const weeklyCalendarClasses = liveClasses.filter(
      (cls) =>
        cls.startTimeUtc instanceof Date &&
        cls.startTimeUtc >= startOfDay &&
        cls.startTimeUtc < endOfWeek,
    );

    const pendingSubmissions = submissions.filter((s) =>
      ['SUBMITTED', 'UNDER_REVIEW'].includes(String(s.status)),
    );
    const gradedScores = [
      ...submissions
        .filter((s) => typeof s.gradePercentage === 'number')
        .map((s) => Number(s.gradePercentage)),
      ...examAttempts
        .filter((e) => typeof e.percentage === 'number')
        .map((e) => Number(e.percentage)),
    ];
    const averageStudentPerformance =
      gradedScores.length > 0
        ? Math.round(gradedScores.reduce((acc, v) => acc + v, 0) / gradedScores.length)
        : 0;

    // Enrollment trends by month from real contracts
    const trendMap = new Map<string, number>();
    for (const c of contracts) {
      const dt = c.createdAt instanceof Date ? c.createdAt : now;
      const mk = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
      trendMap.set(mk, (trendMap.get(mk) ?? 0) + 1);
    }

    // Per-contract performance & students needing attention
    const studentPerfList = contracts.map((c) => {
      const cid = c._id.toHexString();
      const sid = String(c.studentId);
      const cSubs = submissions.filter((s) => String(s.contractId) === cid);
      const cExams = examAttempts.filter((e) => String(e.contractId) === cid);
      const scores = [
        ...cSubs
          .filter((s) => typeof s.gradePercentage === 'number')
          .map((s) => Number(s.gradePercentage)),
        ...cExams
          .filter((e) => typeof e.percentage === 'number')
          .map((e) => Number(e.percentage)),
      ];
      const avgScore =
        scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
      const overdueCount = cSubs.filter((s) => s.status === 'OVERDUE').length;
      return {
        contractId: cid,
        studentId: sid,
        studentName: studentMap.get(sid)?.displayName ?? 'Student',
        courseTitle: String(c.courseTitle ?? c.courseId),
        status: String(c.status ?? 'ACTIVE'),
        averageScore: avgScore,
        overdueCount,
        targetExamDate:
          c.targetExamDate instanceof Date ? c.targetExamDate.toISOString() : null,
      };
    });

    const studentsNeedingAttention = studentPerfList.filter(
      (s) =>
        s.status === 'NEEDS_ATTENTION' ||
        s.overdueCount > 0 ||
        (s.averageScore !== null && s.averageScore < 60),
    );

    const upcomingExamDates = studentPerfList
      .filter((s) => s.targetExamDate !== null)
      .sort((a, b) => String(a.targetExamDate).localeCompare(String(b.targetExamDate)))
      .slice(0, 6);

    const recommendations: Array<{ title: string; detail: string; actionUrl: string }> = [];
    if (!profileBundle.profile.isVerified) {
      recommendations.push({
        title: 'Complete Teacher Verification',
        detail:
          'Submit your identity and teaching certificates to unlock paid teaching package publication in the Marketplace.',
        actionUrl: `/teacher/${teacherId}/verification`,
      });
    }
    if (
      profileBundle.packages.filter((p) => (p as Record<string, unknown>).status === 'PUBLISHED')
        .length === 0
    ) {
      recommendations.push({
        title: 'Configure Teaching Packages',
        detail:
          'Create trial, monthly guidance, or exam preparation packages so students can hire you.',
        actionUrl: `/teacher/${teacherId}/packages`,
      });
    }
    if (pendingHireList.length > 0) {
      recommendations.push({
        title: `Respond to ${pendingHireList.length} Pending Hire Request(s)`,
        detail: 'Fast responses improve student conversion and marketplace visibility.',
        actionUrl: `/teacher/${teacherId}/hire-requests`,
      });
    }
    if (pendingSubmissions.length > 0) {
      recommendations.push({
        title: `Grade ${pendingSubmissions.length} Submitted Assignment(s)`,
        detail: 'Students are awaiting written feedback on their latest homework.',
        actionUrl: `/teacher/${teacherId}/assignments`,
      });
    }

    return {
      profile: profileBundle.profile,
      kpis: {
        totalAssignedStudents,
        activeStudents,
        completedStudents,
        newHireRequests: pendingHireList.length,
        todaysClasses: todaysClasses.length,
        pendingAssignments: pendingSubmissions.length,
        monthlyEarnings: finance.summary.monthlyEarnings,
        availableBalance: finance.summary.availableBalance,
        currency: finance.currency,
        averageStudentPerformance,
        teacherRating: profileBundle.profile.ratingAverage,
        ratingCount: profileBundle.profile.ratingCount,
      },
      widgets: {
        earningsChart: finance.monthlyChart,
        enrollmentTrends: Array.from(trendMap.entries())
          .map(([month, enrollments]) => ({ month, enrollments }))
          .sort((a, b) => a.month.localeCompare(b.month)),
        upcomingClasses: upcomingClasses.map((cls) => ({
          id: cls._id.toHexString(),
          title: String(cls.title ?? ''),
          courseTitle: String(cls.courseTitle ?? cls.courseId),
          classType: String(cls.classType ?? ''),
          startTimeUtc:
            cls.startTimeUtc instanceof Date ? cls.startTimeUtc.toISOString() : '',
          endTimeUtc: cls.endTimeUtc instanceof Date ? cls.endTimeUtc.toISOString() : '',
          meetingProvider: String(cls.meetingProvider ?? ''),
          meetingLink: String(cls.meetingLink ?? ''),
          studentCount: Array.isArray(cls.studentIds) ? cls.studentIds.length : 0,
        })),
        weeklyTeachingCalendar: weeklyCalendarClasses.map((cls) => ({
          id: cls._id.toHexString(),
          title: String(cls.title ?? ''),
          startTimeUtc:
            cls.startTimeUtc instanceof Date ? cls.startTimeUtc.toISOString() : '',
          endTimeUtc: cls.endTimeUtc instanceof Date ? cls.endTimeUtc.toISOString() : '',
          classType: String(cls.classType ?? ''),
        })),
        recentMessages: conversations.map((cv) => ({
          conversationId: cv._id.toHexString(),
          contractId: String(cv.contractId ?? ''),
          studentName: studentMap.get(String(cv.studentId))?.displayName ?? 'Student',
          courseTitle: String(cv.courseTitle ?? ''),
          lastMessageText: String(cv.lastMessageText ?? ''),
          unreadCount: Number(cv.unreadByTeacher ?? 0),
          lastMessageAt:
            cv.lastMessageAt instanceof Date ? cv.lastMessageAt.toISOString() : '',
        })),
        pendingHireRequests: pendingHireList.slice(0, 5).map((r) => ({
          id: r._id.toHexString(),
          studentName: studentMap.get(String(r.studentId))?.displayName ?? 'Student',
          courseTitle: String(r.courseTitle ?? r.courseId),
          packageName: String(
            (r.packageSnapshot as Record<string, unknown> | undefined)?.name ?? 'Package',
          ),
          learningGoals: String(r.learningGoals ?? ''),
          createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : '',
        })),
        studentPerformanceOverview: studentPerfList.slice(0, 8),
        studentsNeedingAttention,
        upcomingExamDates,
        assignmentSubmissionSummary: {
          totalAssigned: submissions.length,
          submittedAwaitingReview: pendingSubmissions.length,
          graded: submissions.filter((s) => ['GRADED', 'COMPLETED'].includes(String(s.status)))
            .length,
          returnedForCorrection: submissions.filter((s) => s.status === 'RETURNED').length,
          overdue: submissions.filter((s) => s.status === 'OVERDUE').length,
        },
        recentActivityFeed: auditItems.map((a) => ({
          id: a._id.toHexString(),
          action: String(a.action ?? ''),
          label: String(a.label ?? a.action ?? ''),
          createdAt: a.createdAt instanceof Date ? a.createdAt.toISOString() : '',
        })),
        recommendations,
      },
    };
  }

  async listTeacherStudents(
    teacherId: string,
    query: {
      q?: string;
      courseId?: string;
      status?: string;
      packageId?: string;
      performanceBand?: 'HIGH' | 'MEDIUM' | 'LOW';
      examBefore?: string;
      sort?: string;
    },
  ) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const filter: Record<string, unknown> = { teacherId };
    if (query.courseId && query.courseId !== 'ALL') filter.courseId = query.courseId;
    if (query.status && query.status !== 'ALL') filter.status = query.status;
    if (query.packageId && query.packageId !== 'ALL') filter.packageId = query.packageId;

    const contracts = await db
      .collection(C.TEACHING_CONTRACTS)
      .find(filter)
      .sort({ createdAt: -1 })
      .toArray();
    const contractIds = contracts.map((c) => c._id.toHexString());
    const studentIds = contracts.map((c) => String(c.studentId));

    const [studentMap, tasks, attendance, submissions, exams, convos, liveClasses, payments] =
      await Promise.all([
        this.coursesAndAudit.getUserSummaryMap(studentIds),
        db.collection(C.LEARNING_TASKS).find({ contractId: { $in: contractIds } }).toArray(),
        db.collection(C.CLASS_ATTENDANCE).find({ contractId: { $in: contractIds } }).toArray(),
        db.collection(C.ASSIGNMENT_SUBMISSIONS).find({ contractId: { $in: contractIds } }).toArray(),
        db.collection(C.EXAM_ATTEMPTS).find({ contractId: { $in: contractIds } }).toArray(),
        db.collection(C.CONVERSATIONS).find({ contractId: { $in: contractIds } }).toArray(),
        contractIds.length > 0
          ? db
              .collection(C.LIVE_CLASSES)
              .find({ teacherId, status: { $ne: 'CANCELLED' } })
              .sort({ startTimeUtc: 1 })
              .toArray()
          : Promise.resolve([]),
        contractIds.length > 0
          ? db
              .collection(C.PAYMENTS)
              .find({ teacherId, contractId: { $in: contractIds }, status: 'SUCCEEDED' })
              .sort({ createdAt: -1 })
              .toArray()
          : Promise.resolve([]),
      ]);

    const convoMap = new Map(convos.map((cv) => [String(cv.contractId), cv._id.toHexString()]));
    const nowMs = Date.now();

    let rows = contracts.map((c) => {
      const cid = c._id.toHexString();
      const sid = String(c.studentId);
      const cCourseId = String(c.courseId ?? '');
      const student = studentMap.get(sid) ?? {
        id: sid,
        displayName: 'Student',
        email: '',
        avatarUrl: '',
        locale: 'en',
      };

      const cTasks = tasks.filter((t) => String(t.contractId) === cid);
      const completedTasks = cTasks.filter((t) => t.status === 'COMPLETED').length;
      const progressPercent =
        cTasks.length > 0 ? Math.round((completedTasks / cTasks.length) * 100) : 0;

      const cAtt = attendance.filter((a) => String(a.contractId) === cid);
      const presentCount = cAtt.filter((a) =>
        ['PRESENT', 'LATE'].includes(String(a.status)),
      ).length;
      const attendancePercent =
        cAtt.length > 0 ? Math.round((presentCount / cAtt.length) * 100) : 100;

      const cSubs = submissions.filter((s) => String(s.contractId) === cid);
      const cExams = exams.filter((e) => String(e.contractId) === cid);
      const scores = [
        ...cSubs
          .filter((s) => typeof s.gradePercentage === 'number')
          .map((s) => Number(s.gradePercentage)),
        ...cExams
          .filter((e) => typeof e.percentage === 'number')
          .map((e) => Number(e.percentage)),
      ];
      const performanceScore =
        scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;

      const snap = (c.packageSnapshot as Record<string, unknown>) ?? {};

      const contractClasses = liveClasses
        .filter((cls) => {
          const cIds = Array.isArray(cls.contractIds) ? cls.contractIds.map(String) : [];
          if (cIds.includes(cid)) return true;
          const sIds = Array.isArray(cls.studentIds) ? cls.studentIds.map(String) : [];
          return sIds.includes(sid) && String(cls.courseId) === cCourseId;
        })
        .map((cls) => ({
          id: cls._id.toHexString(),
          title: String(cls.title ?? 'Live Class'),
          classType: String(cls.classType ?? 'PRIVATE_ONE_TO_ONE'),
          status: String(cls.status ?? 'SCHEDULED'),
          startTimeUtc:
            cls.startTimeUtc instanceof Date ? cls.startTimeUtc.toISOString() : '',
          endTimeUtc: cls.endTimeUtc instanceof Date ? cls.endTimeUtc.toISOString() : '',
          timezone: String(cls.timezone ?? 'Asia/Tokyo'),
          meetingProvider: String(cls.meetingProvider ?? ''),
          meetingLink: String(cls.meetingLink ?? ''),
          presentationDriveUrl: String(cls.presentationDriveUrl ?? ''),
          presentationTitle: String(cls.presentationTitle ?? ''),
          tuteLinks: Array.isArray(cls.tuteLinks) ? cls.tuteLinks : [],
          sentDocuments: Array.isArray(cls.sentDocuments) ? cls.sentDocuments : [],
        }));

      const nextClass =
        contractClasses.find(
          (cls) =>
            cls.status !== 'COMPLETED' &&
            cls.endTimeUtc &&
            new Date(cls.endTimeUtc).getTime() >= nowMs - 30 * 60 * 1000,
        ) ??
        contractClasses[0] ??
        null;

      const contractPayments = payments.filter((p) => String(p.contractId) === cid);
      const totalPaid = contractPayments.reduce((sum, p) => sum + Number(p.grossAmount ?? 0), 0);
      const latestPay = contractPayments[0];

      return {
        contractId: cid,
        contractNumber: String(c.contractNumber ?? ''),
        student,
        courseId: cCourseId,
        courseTitle: String(c.courseTitle ?? c.courseId),
        packageId: String(c.packageId ?? ''),
        packageName: String(snap.name ?? 'Teaching Package'),
        packageSnapshot: snap,
        learningGoals: String(c.learningGoals ?? ''),
        status: String(c.status ?? 'ACTIVE'),
        startDate: c.startDate instanceof Date ? c.startDate.toISOString() : '',
        endDate: c.endDate instanceof Date ? c.endDate.toISOString() : '',
        targetExamDate:
          c.targetExamDate instanceof Date ? c.targetExamDate.toISOString() : null,
        progressPercent,
        attendancePercent,
        attendanceSummary: { present: presentCount, total: cAtt.length },
        performanceScore,
        classesIncluded: Math.max(Number(c.classesIncluded ?? 0), contractClasses.length),
        classesCompleted: Number(c.classesCompleted ?? 0),
        bookedClasses: contractClasses,
        nextClass,
        paymentSummary: latestPay
          ? {
              totalPaid,
              currency: String(latestPay.currency ?? snap.currency ?? 'JPY'),
              latestReceiptNumber: String(latestPay.receiptNumber ?? ''),
              paidAt:
                latestPay.paidAt instanceof Date
                  ? latestPay.paidAt.toISOString()
                  : String(latestPay.createdAt ?? ''),
            }
          : null,
        conversationId: convoMap.get(cid) ?? null,
      };
    });

    if (query.q && query.q.trim()) {
      const qLower = query.q.trim().toLowerCase();
      rows = rows.filter(
        (r) =>
          r.student.displayName.toLowerCase().includes(qLower) ||
          r.courseTitle.toLowerCase().includes(qLower) ||
          r.packageName.toLowerCase().includes(qLower),
      );
    }

    if (query.examBefore) {
      const cutoff = new Date(query.examBefore).getTime();
      if (!Number.isNaN(cutoff)) {
        rows = rows.filter(
          (r) => r.targetExamDate && new Date(r.targetExamDate).getTime() <= cutoff,
        );
      }
    }

    if (query.performanceBand) {
      rows = rows.filter((r) => {
        if (r.performanceScore === null) return false;
        if (query.performanceBand === 'HIGH') return r.performanceScore >= 80;
        if (query.performanceBand === 'MEDIUM') {
          return r.performanceScore >= 60 && r.performanceScore < 80;
        }
        return r.performanceScore < 60;
      });
    }

    if (query.sort === 'progress') {
      rows.sort((a, b) => b.progressPercent - a.progressPercent);
    } else if (query.sort === 'performance') {
      rows.sort((a, b) => (b.performanceScore ?? -1) - (a.performanceScore ?? -1));
    } else if (query.sort === 'exam_date') {
      rows.sort((a, b) =>
        String(a.targetExamDate ?? '9999').localeCompare(String(b.targetExamDate ?? '9999')),
      );
    }

    return { students: rows };
  }

  /**
   * Individual Student Workspace (Section 11):
   * Complete 13-tab relationship dossier + real skill analytics combining contract activities
   * with Knowmili self-study course clocks, wallet streaks, and mistakes SRS inbox.
   */
  async getIndividualStudentWorkspace(
    contractId: string,
    actorId: string,
    actorRole: string,
  ) {
    const contract = await this.coursesAndAudit.assertContractParticipant(
      contractId,
      actorId,
      actorRole,
    );
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const studentId = String(contract.studentId);
    const teacherId = String(contract.teacherId);
    const courseId = String(contract.courseId);

    const [
      userMap,
      teacherProfileDoc,
      plans,
      tasks,
      liveClasses,
      attendance,
      assignments,
      submissions,
      exams,
      examAttempts,
      materials,
      conversation,
      startedCourses,
      courseTimes,
      walletDoc,
      mistakes,
    ] = await Promise.all([
      this.coursesAndAudit.getUserSummaryMap([studentId, teacherId]),
      db.collection(C.TEACHER_PROFILES).findOne({ userId: teacherId }),
      db.collection(C.LEARNING_PLANS).find({ contractId }).sort({ createdAt: -1 }).toArray(),
      db.collection(C.LEARNING_TASKS).find({ contractId }).sort({ scheduledDate: 1 }).toArray(),
      db
        .collection(C.LIVE_CLASSES)
        .find({
          $or: [{ contractIds: contractId }, { teacherId, studentIds: studentId, courseId }],
        })
        .sort({ startTimeUtc: 1 })
        .toArray(),
      db.collection(C.CLASS_ATTENDANCE).find({ contractId }).sort({ updatedAt: -1 }).toArray(),
      db
        .collection(C.ASSIGNMENTS)
        .find({ $or: [{ contractIds: contractId }, { teacherId, assignedStudentIds: studentId, courseId }] })
        .sort({ createdAt: -1 })
        .toArray(),
      db.collection(C.ASSIGNMENT_SUBMISSIONS).find({ contractId }).toArray(),
      db
        .collection(C.EXAMS)
        .find({ $or: [{ contractIds: contractId }, { teacherId, assignedStudentIds: studentId, courseId }] })
        .sort({ createdAt: -1 })
        .toArray(),
      db
        .collection(C.EXAM_ATTEMPTS)
        .find({ studentId, teacherId })
        .sort({ submittedAt: -1 })
        .toArray(),
      db
        .collection(C.STUDY_MATERIALS)
        .find({
          teacherId,
          isDeleted: { $ne: true },
          $or: [
            { visibility: 'ALL_MY_STUDENTS', courseId },
            { assignedStudentIds: studentId },
          ],
        })
        .sort({ createdAt: -1 })
        .toArray(),
      db.collection(C.CONVERSATIONS).findOne({ contractId }),
      db.collection('user_started_courses').find({ userId: studentId }).toArray(),
      db.collection('user_course_time').find({ userId: studentId }).toArray(),
      db.collection('user_economy_wallets').findOne({ userId: studentId }),
      db
        .collection('user_mistake_questions')
        .find({ userId: studentId })
        .sort({ wrongCount: -1 })
        .limit(12)
        .toArray(),
    ]);

    const completedTasks = tasks.filter((t) => t.status === 'COMPLETED').length;
    const taskCompletionPercent =
      tasks.length > 0 ? Math.round((completedTasks / tasks.length) * 100) : 0;

    // Self-study course progress if linked
    const matchingStartedCourse = startedCourses.find((sc) =>
      String(sc.subCategoryTitle ?? sc.subCategoryId ?? '')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .includes(courseId.toUpperCase()),
    );
    const selfStudyPercent =
      matchingStartedCourse && Number(matchingStartedCourse.totalLevels ?? 0) > 0
        ? Math.round(
            ((Array.isArray(matchingStartedCourse.completedLevelNumbers)
              ? matchingStartedCourse.completedLevelNumbers.length
              : 0) /
              Number(matchingStartedCourse.totalLevels)) *
              100,
          )
        : null;

    const courseCompletionPercentage =
      tasks.length > 0 && selfStudyPercent !== null
        ? Math.round((taskCompletionPercent + selfStudyPercent) / 2)
        : tasks.length > 0
          ? taskCompletionPercent
          : selfStudyPercent ?? 0;

    // Compute real skill-category accuracies from examAttempt answers & tasks
    const skillBuckets: Record<string, number[]> = {
      VOCABULARY: [],
      GRAMMAR: [],
      KANJI: [],
      LISTENING: [],
      READING: [],
      TECHNICAL_SSW: [],
    };
    const topicStats = new Map<string, { total: number; wrong: number }>();

    for (const attempt of examAttempts) {
      const ansList = Array.isArray(attempt.answers)
        ? (attempt.answers as Array<Record<string, unknown>>)
        : [];
      for (const ans of ansList) {
        const subj = String(ans.skillCategory ?? 'GRAMMAR').toUpperCase();
        const pct = ans.isCorrect === true ? 100 : 0;
        if (skillBuckets[subj]) {
          skillBuckets[subj]!.push(pct);
        }
        const topic = String(ans.topic ?? '').trim();
        if (topic) {
          const cur = topicStats.get(topic) ?? { total: 0, wrong: 0 };
          cur.total += 1;
          if (!ans.isCorrect) cur.wrong += 1;
          topicStats.set(topic, cur);
        }
      }
    }

    const avgOrNull = (arr: number[]) =>
      arr.length > 0 ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null;

    const allGrades = [
      ...submissions
        .filter((s) => typeof s.gradePercentage === 'number')
        .map((s) => Number(s.gradePercentage)),
      ...examAttempts
        .filter((e) => typeof e.percentage === 'number')
        .map((e) => Number(e.percentage)),
    ];
    const overallPerformance = avgOrNull(allGrades);

    // Daily study time from user_course_time
    const dailyTimeMap = new Map<string, number>();
    for (const ct of courseTimes) {
      const days = Array.isArray(ct.days) ? (ct.days as Array<Record<string, unknown>>) : [];
      for (const d of days) {
        const dayKey = String(d.day ?? '');
        if (!dayKey) continue;
        const mins = Math.round(Number(d.activeMs ?? 0) / 60000);
        dailyTimeMap.set(dayKey, (dailyTimeMap.get(dayKey) ?? 0) + mins);
      }
    }
    const dailyStudyTime = Array.from(dailyTimeMap.entries())
      .map(([day, minutes]) => ({ day, minutes }))
      .sort((a, b) => a.day.localeCompare(b.day))
      .slice(-14);

    const presentAtt = attendance.filter((a) =>
      ['PRESENT', 'LATE'].includes(String(a.status)),
    ).length;
    const attendancePercentage =
      attendance.length > 0 ? Math.round((presentAtt / attendance.length) * 100) : null;

    const gradedOrCompletedSubs = submissions.filter((s) =>
      ['SUBMITTED', 'UNDER_REVIEW', 'GRADED', 'COMPLETED'].includes(String(s.status)),
    ).length;
    const assignmentCompletionPercentage =
      assignments.length > 0
        ? Math.round((gradedOrCompletedSubs / assignments.length) * 100)
        : null;

    const weakTopicsFromExams = Array.from(topicStats.entries())
      .filter(([, v]) => v.wrong > 0)
      .map(([topic, v]) => ({
        topic,
        errorRatePercent: Math.round((v.wrong / v.total) * 100),
        wrongCount: v.wrong,
      }))
      .sort((a, b) => b.errorRatePercent - a.errorRatePercent);

    const weakTopicsFromSrs = mistakes
      .filter((m) => m.weakTerm || m.prompt)
      .map((m) => ({
        topic: String(m.weakTerm || m.prompt).slice(0, 60),
        errorRatePercent: Math.min(100, Number(m.wrongCount ?? 1) * 25),
        wrongCount: Number(m.wrongCount ?? 1),
      }));

    const weakTopics = [...weakTopicsFromExams, ...weakTopicsFromSrs].slice(0, 8);

    // Clearly labeled Estimated Exam Readiness (weighted real signals only)
    const readinessSignals: number[] = [];
    if (overallPerformance !== null) readinessSignals.push(overallPerformance);
    if (tasks.length > 0) readinessSignals.push(taskCompletionPercent);
    if (attendancePercentage !== null) readinessSignals.push(attendancePercentage);
    if (assignmentCompletionPercentage !== null) {
      readinessSignals.push(assignmentCompletionPercentage);
    }
    const estimatedExamReadiness =
      readinessSignals.length > 0
        ? Math.round(readinessSignals.reduce((a, b) => a + b, 0) / readinessSignals.length)
        : null;

    const targetExamDate =
      contract.targetExamDate instanceof Date ? contract.targetExamDate : null;
    const remainingDays = targetExamDate
      ? Math.max(0, Math.ceil((targetExamDate.getTime() - Date.now()) / (24 * 60 * 60 * 1000)))
      : null;

    const rawNotes = Array.isArray(contract.teacherNotes)
      ? (contract.teacherNotes as Array<Record<string, unknown>>)
      : [];
    const visibleNotes =
      actorRole === Role.STUDENT
        ? rawNotes.filter((n) => n.visibleToStudent === true)
        : rawNotes;

    const submissionByAssignment = new Map(
      submissions.map((s) => [String(s.assignmentId), s]),
    );

    return {
      header: {
        contractId,
        contractNumber: String(contract.contractNumber ?? ''),
        student: userMap.get(studentId) ?? {
          id: studentId,
          displayName: 'Student',
          email: '',
          avatarUrl: '',
        },
        teacher: teacherProfileDoc
          ? this.onboardingProfile.serializeProfile(teacherProfileDoc, false)
          : null,
        courseId,
        courseTitle: String(contract.courseTitle ?? courseId),
        packageSnapshot: contract.packageSnapshot ?? {},
        status: String(contract.status ?? 'ACTIVE'),
        learningGoals: String(contract.learningGoals ?? ''),
        startDate:
          contract.startDate instanceof Date ? contract.startDate.toISOString() : '',
        endDate: contract.endDate instanceof Date ? contract.endDate.toISOString() : '',
        targetExamDate: targetExamDate ? targetExamDate.toISOString() : null,
        remainingDays,
        courseCompletionPercentage,
        conversationId: conversation ? conversation._id.toHexString() : null,
      },
      analytics: {
        overallPerformance,
        skills: {
          vocabulary: avgOrNull(skillBuckets.VOCABULARY ?? []),
          grammar: avgOrNull(skillBuckets.GRAMMAR ?? []),
          kanji: avgOrNull(skillBuckets.KANJI ?? []),
          listening: avgOrNull(skillBuckets.LISTENING ?? []),
          reading: avgOrNull(skillBuckets.READING ?? []),
          courseSpecific: avgOrNull(skillBuckets.TECHNICAL_SSW ?? []),
        },
        dailyStudyTime,
        learningStreak: Number(walletDoc?.currentStreak ?? 0),
        longestStreak: Number(walletDoc?.longestStreak ?? 0),
        attendancePercentage,
        assignmentCompletionPercentage,
        taskCompletionPercent,
        examinationHistory: examAttempts.map((ea) => ({
          id: ea._id.toHexString(),
          examId: String(ea.examId ?? ''),
          score: Number(ea.score ?? 0),
          maxScore: Number(ea.maxScore ?? 0),
          percentage: Number(ea.percentage ?? 0),
          passed: Boolean(ea.passed),
          status: String(ea.status ?? ''),
          teacherFeedback: String(ea.teacherFeedback ?? ''),
          submittedAt:
            ea.submittedAt instanceof Date ? ea.submittedAt.toISOString() : '',
        })),
        frequentlyIncorrectQuestions: mistakes.map((m) => ({
          id: m._id.toHexString(),
          prompt: String(m.prompt ?? ''),
          weakTerm: String(m.weakTerm ?? ''),
          wrongCount: Number(m.wrongCount ?? 1),
          srsBox: Number(m.srsBox ?? 0),
        })),
        weakTopics,
        improvementTrend: examAttempts
          .slice()
          .reverse()
          .map((ea, idx) => ({
            attemptNumber: idx + 1,
            percentage: Number(ea.percentage ?? 0),
            date: ea.submittedAt instanceof Date ? ea.submittedAt.toISOString() : '',
          })),
        estimatedExamReadiness,
        estimatedReadinessDisclaimer:
          'Estimated Readiness is an analytical estimate calculated from recorded assessments, assignments, attendance, and task completion — not a guaranteed official exam result.',
      },
      tabs: {
        learningPlans: plans.map((p) => ({ id: p._id.toHexString(), ...p })),
        learningTasks: tasks.map((t) => ({ id: t._id.toHexString(), ...t })),
        lessons: tasks
          .filter((t) => ['WATCH_LESSON', 'READ_MATERIAL'].includes(String(t.taskType)))
          .map((t) => ({ id: t._id.toHexString(), ...t })),
        liveClasses: liveClasses.map((cls) => ({ id: cls._id.toHexString(), ...cls })),
        assignments: assignments.map((a) => {
          const aid = a._id.toHexString();
          const sub = submissionByAssignment.get(aid);
          return {
            id: aid,
            ...a,
            submission: sub ? { id: sub._id.toHexString(), ...sub } : null,
          };
        }),
        exams: exams.map((ex) => {
          const exId = ex._id.toHexString();
          const attempts = examAttempts
            .filter((ea) => String(ea.examId) === exId)
            .map((ea) => ({ id: ea._id.toHexString(), ...ea }));
          // Hide raw correctAnswer from student view before attempt publication
          const safeSections =
            actorRole === Role.STUDENT
              ? ((ex.sections as Array<Record<string, unknown>> | undefined) ?? []).map((sec) => ({
                  ...sec,
                  questionsSnapshot: (
                    (sec.questionsSnapshot as Array<Record<string, unknown>> | undefined) ?? []
                  ).map(({ correctAnswer: _ca, ...qRest }) => qRest),
                }))
              : ex.sections;
          return {
            id: exId,
            ...ex,
            sections: safeSections,
            attempts,
          };
        }),
        studyMaterials: materials.map((m) => ({
          id: m._id.toHexString(),
          ...m,
          isCompletedByStudent: Array.isArray(m.completedByStudentIds)
            ? m.completedByStudentIds.includes(studentId)
            : false,
        })),
        teacherNotes: visibleNotes,
        attendance: attendance.map((att) => ({ id: att._id.toHexString(), ...att })),
        progressReports: Array.isArray(contract.progressReports)
          ? contract.progressReports
          : [],
        contractDetails: {
          contractId,
          contractNumber: String(contract.contractNumber ?? ''),
          status: String(contract.status ?? ''),
          startDate:
            contract.startDate instanceof Date ? contract.startDate.toISOString() : '',
          endDate: contract.endDate instanceof Date ? contract.endDate.toISOString() : '',
          classesIncluded: Number(contract.classesIncluded ?? 0),
          classesCompleted: Number(contract.classesCompleted ?? 0),
          assignmentsIncluded: Number(contract.assignmentsIncluded ?? 0),
          assignmentsCompleted: Number(contract.assignmentsCompleted ?? 0),
          renewalCount: Number(contract.renewalCount ?? 0),
          packageSnapshot: contract.packageSnapshot ?? {},
        },
      },
    };
  }

  async addWorkspaceNote(
    contractId: string,
    teacherId: string,
    actorRole: string,
    dto: AddWorkspaceNoteDto,
  ) {
    const contract = await this.coursesAndAudit.assertTeacherOwnsContract(
      contractId,
      teacherId,
      actorRole,
    );
    const db = await this.mongo.getDb();
    const note = {
      id: `note_${Date.now()}_${randomBytes(3).toString('hex')}`,
      authorId: teacherId,
      content: dto.content.trim(),
      visibleToStudent: Boolean(dto.visibleToStudent),
      tag: dto.tag ?? 'General',
      createdAt: new Date().toISOString(),
    };
    await db.collection(ECOSYSTEM_COLLECTIONS.TEACHING_CONTRACTS).updateOne(
      { _id: contract._id },
      {
        $push: { teacherNotes: note } as never,
        $set: { updatedAt: new Date() },
      },
    );
    return note;
  }

  async createProgressReport(
    contractId: string,
    teacherId: string,
    actorRole: string,
    dto: CreateProgressReportDto,
  ) {
    const contract = await this.coursesAndAudit.assertTeacherOwnsContract(
      contractId,
      teacherId,
      actorRole,
    );
    const db = await this.mongo.getDb();
    const report = {
      id: `rep_${Date.now()}_${randomBytes(3).toString('hex')}`,
      authorId: teacherId,
      title: dto.title.trim(),
      summary: dto.summary.trim(),
      strengths: (dto.strengths ?? []).map(String),
      areasToImprove: (dto.areasToImprove ?? []).map(String),
      nextSteps: (dto.nextSteps ?? []).map(String),
      estimatedReadinessPercent: dto.estimatedReadinessPercent ?? null,
      createdAt: new Date().toISOString(),
    };

    await db.collection(ECOSYSTEM_COLLECTIONS.TEACHING_CONTRACTS).updateOne(
      { _id: contract._id },
      {
        $push: { progressReports: report } as never,
        $set: { updatedAt: new Date() },
      },
    );

    await this.coursesAndAudit.sendNotification({
      userId: String(contract.studentId),
      actorId: teacherId,
      category: 'LEARNING_PLAN_UPDATE',
      title: `New Progress Report: ${report.title}`,
      body: `Your teacher published a new academic progress report for ${String(contract.courseTitle)}.`,
      actionUrl: `/${String(contract.studentId)}/dashboard/my-teachers/${contractId}`,
      sendEmail: true,
    });

    return report;
  }

  async listTeacherProgressReports(teacherId: string) {
    const db = await this.mongo.getDb();
    const contracts = await db
      .collection(ECOSYSTEM_COLLECTIONS.TEACHING_CONTRACTS)
      .find({ teacherId })
      .toArray();
    const studentMap = await this.coursesAndAudit.getUserSummaryMap(
      contracts.map((c) => String(c.studentId)),
    );
    const items = [];
    for (const c of contracts) {
      const cid = c._id.toHexString();
      const reports = Array.isArray(c.progressReports)
        ? (c.progressReports as Array<Record<string, unknown>>)
        : [];
      for (const r of reports) {
        items.push({
          ...r,
          contractId: cid,
          courseTitle: String(c.courseTitle ?? c.courseId),
          studentName: studentMap.get(String(c.studentId))?.displayName ?? 'Student',
        });
      }
    }
    items.sort((a, b) =>
      String((b as Record<string, unknown>).createdAt ?? '').localeCompare(
        String((a as Record<string, unknown>).createdAt ?? ''),
      ),
    );
    return { reports: items };
  }

  async listLearningPlans(teacherId: string, query?: { contractId?: string; templatesOnly?: boolean }) {
    const db = await this.mongo.getDb();
    const filter: Record<string, unknown> = { teacherId };
    if (query?.contractId) filter.contractId = query.contractId;
    if (query?.templatesOnly) filter.isTemplate = true;

    const plans = await db
      .collection(ECOSYSTEM_COLLECTIONS.LEARNING_PLANS)
      .find(filter)
      .sort({ updatedAt: -1 })
      .toArray();
    const planIds = plans.map((p) => p._id.toHexString());
    const tasks = await db
      .collection(ECOSYSTEM_COLLECTIONS.LEARNING_TASKS)
      .find({ planId: { $in: planIds } })
      .sort({ scheduledDate: 1 })
      .toArray();

    return {
      plans: plans.map((p) => {
        const pid = p._id.toHexString();
        const pTasks = tasks
          .filter((t) => String(t.planId) === pid)
          .map((t) => ({ id: t._id.toHexString(), ...t }));
        return {
          id: pid,
          ...p,
          tasks: pTasks,
        };
      }),
    };
  }

  async upsertLearningPlan(
    teacherId: string,
    actorRole: string,
    planId: string | undefined,
    dto: UpsertLearningPlanDto,
  ) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    let studentId: string | null = null;

    if (!dto.isTemplate && dto.contractId) {
      const contract = await this.coursesAndAudit.assertTeacherOwnsContract(
        dto.contractId,
        teacherId,
        actorRole,
      );
      studentId = String(contract.studentId);
    }

    const courseTitle = await this.coursesAndAudit.resolveCourseTitle(dto.courseId);
    const now = new Date();
    const doc = {
      teacherId,
      studentId,
      contractId: dto.isTemplate ? null : dto.contractId ?? null,
      isTemplate: Boolean(dto.isTemplate),
      courseId: dto.courseId,
      courseTitle,
      title: dto.title.trim(),
      description: dto.description ?? '',
      objectives: (dto.objectives ?? []).map(String),
      startDate: dto.startDate ? new Date(dto.startDate) : now,
      endDate: dto.endDate ? new Date(dto.endDate) : null,
      targetExamDate: dto.targetExamDate ? new Date(dto.targetExamDate) : null,
      milestones: dto.milestones ?? [],
      weeklyGoals: dto.weeklyGoals ?? [],
      revisionPeriods: dto.revisionPeriods ?? [],
      status: dto.status ?? 'ACTIVE',
      approvedByTeacher: true,
      updatedAt: now,
    };

    if (planId) {
      if (!ObjectId.isValid(planId)) throw new NotFoundException('Learning plan not found');
      const existing = await db
        .collection(C.LEARNING_PLANS)
        .findOne({ _id: new ObjectId(planId), teacherId });
      if (!existing) throw new NotFoundException('Learning plan not found');
      await db.collection(C.LEARNING_PLANS).updateOne({ _id: existing._id }, { $set: doc });

      if (studentId && doc.status === 'ACTIVE') {
        await this.coursesAndAudit.sendNotification({
          userId: studentId,
          actorId: teacherId,
          category: 'LEARNING_PLAN_UPDATE',
          title: `Learning Plan Updated: ${doc.title}`,
          body: `Your teacher updated your ${courseTitle} roadmap.`,
          actionUrl: `/${studentId}/dashboard/my-teachers/${dto.contractId}`,
        });
      }
      return { id: planId, ...doc };
    }

    const res = await db
      .collection(C.LEARNING_PLANS)
      .insertOne({ ...doc, completionPercentage: 0, createdAt: now });
    const createdId = res.insertedId.toHexString();

    if (studentId && doc.status === 'ACTIVE') {
      await this.coursesAndAudit.sendNotification({
        userId: studentId,
        actorId: teacherId,
        category: 'LEARNING_PLAN_UPDATE',
        title: `Personalized Learning Plan Ready: ${doc.title}`,
        body: `Your teacher published your personalized ${courseTitle} study roadmap.`,
        actionUrl: `/${studentId}/dashboard/my-teachers/${dto.contractId}`,
        sendEmail: true,
      });
    }

    return { id: createdId, ...doc };
  }

  async createLearningTasks(
    teacherId: string,
    actorRole: string,
    dto: UpsertLearningTaskDto,
  ) {
    const contract = await this.coursesAndAudit.assertTeacherOwnsContract(
      dto.contractId,
      teacherId,
      actorRole,
    );
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const baseDate = new Date(dto.scheduledDate);
    if (Number.isNaN(baseDate.getTime())) {
      throw new BadRequestException('Invalid scheduledDate format');
    }

    const recurrence = dto.recurrence ?? 'NONE';
    const occurrences = recurrence === 'NONE' ? 1 : Math.min(30, dto.recurrenceOccurrences ?? 5);
    const docsToInsert = [];
    const now = new Date();

    let cursor = new Date(baseDate);
    let added = 0;
    let safety = 0;
    while (added < occurrences && safety < 90) {
      safety += 1;
      const dow = cursor.getUTCDay();
      if (recurrence === 'WEEKDAYS' && (dow === 0 || dow === 6)) {
        cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000);
        continue;
      }

      const dayKey = cursor.toISOString().slice(0, 10);
      docsToInsert.push({
        planId: dto.planId,
        contractId: dto.contractId,
        teacherId,
        studentId: String(contract.studentId),
        courseId: String(contract.courseId),
        courseTitle: String(contract.courseTitle ?? contract.courseId),
        title: dto.title.trim(),
        description: dto.description ?? '',
        taskType: dto.taskType,
        scheduledDate: new Date(`${dayKey}T00:00:00.000Z`),
        dayKey,
        estimatedMinutes: dto.estimatedMinutes ?? 30,
        recurrence,
        linkedMaterialId: dto.linkedMaterialId ?? null,
        linkedAssignmentId: dto.linkedAssignmentId ?? null,
        linkedExamId: dto.linkedExamId ?? null,
        status: 'PENDING',
        completedAt: null,
        studentNote: '',
        teacherFeedback: '',
        createdAt: now,
        updatedAt: now,
      });
      added += 1;

      const stepDays = recurrence === 'WEEKLY' ? 7 : 1;
      cursor = new Date(cursor.getTime() + stepDays * 24 * 60 * 60 * 1000);
    }

    const res = await db.collection(C.LEARNING_TASKS).insertMany(docsToInsert);
    return {
      createdCount: docsToInsert.length,
      ids: Object.values(res.insertedIds).map((id) => id.toHexString()),
    };
  }

  async updateLearningTask(
    taskId: string,
    actorId: string,
    actorRole: string,
    dto: UpdateTaskStatusDto,
  ) {
    if (!ObjectId.isValid(taskId)) {
      throw new NotFoundException('Learning task not found');
    }
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const task = await db.collection(C.LEARNING_TASKS).findOne({ _id: new ObjectId(taskId) });
    if (!task) {
      throw new NotFoundException('Learning task not found');
    }

    await this.coursesAndAudit.assertContractParticipant(
      String(task.contractId),
      actorId,
      actorRole,
    );

    const now = new Date();
    const patch: Record<string, unknown> = { updatedAt: now };

    if (dto.status) {
      patch.status = dto.status;
      if (dto.status === 'COMPLETED') {
        patch.completedAt = now;
      }
    }
    if (dto.scheduledDate) {
      const dt = new Date(dto.scheduledDate);
      if (!Number.isNaN(dt.getTime())) {
        const dayKey = dt.toISOString().slice(0, 10);
        patch.scheduledDate = new Date(`${dayKey}T00:00:00.000Z`);
        patch.dayKey = dayKey;
        if (!dto.status) patch.status = 'RESCHEDULED';
      }
    }
    if (dto.note !== undefined) {
      if (actorRole === Role.STUDENT) {
        patch.studentNote = dto.note;
      } else {
        patch.teacherFeedback = dto.note;
      }
    }

    await db.collection(C.LEARNING_TASKS).updateOne({ _id: task._id }, { $set: patch });

    // Recompute plan completion percentage
    if (task.planId && ObjectId.isValid(String(task.planId))) {
      const planTasks = await db
        .collection(C.LEARNING_TASKS)
        .find({ planId: String(task.planId) })
        .toArray();
      const done = planTasks.filter((t) => t.status === 'COMPLETED').length;
      const pct = planTasks.length > 0 ? Math.round((done / planTasks.length) * 100) : 0;
      await db
        .collection(C.LEARNING_PLANS)
        .updateOne(
          { _id: new ObjectId(String(task.planId)) },
          { $set: { completionPercentage: pct, updatedAt: now } },
        );
    }

    return { id: taskId, ...task, ...patch };
  }

  /**
   * Student Dashboard Integration feed:
   * Returns Today's Teacher-Assigned Tasks, Upcoming Live Classes, Active Contracts,
   * Pending Homework, and Unread Teacher Messages for a student.
   */
  async getStudentGuidedLearningFeed(studentId: string) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const now = new Date();
    const todayKey = now.toISOString().slice(0, 10);

    const [activeContracts, tasks, upcomingClasses, pendingSubs, conversations] =
      await Promise.all([
        db
          .collection(C.TEACHING_CONTRACTS)
          .find({ studentId, status: { $in: ['ACTIVE', 'NEEDS_ATTENTION'] } })
          .toArray(),
        db
          .collection(C.LEARNING_TASKS)
          .find({
            studentId,
            $or: [{ dayKey: todayKey }, { status: { $in: ['PENDING', 'IN_PROGRESS', 'RESCHEDULED'] } }],
          })
          .sort({ scheduledDate: 1 })
          .limit(20)
          .toArray(),
        db
          .collection(C.LIVE_CLASSES)
          .find({
            studentIds: studentId,
            status: { $in: ['SCHEDULED', 'LIVE', 'RESCHEDULED'] },
            endTimeUtc: { $gte: now },
          })
          .sort({ startTimeUtc: 1 })
          .limit(8)
          .toArray(),
        db
          .collection(C.ASSIGNMENT_SUBMISSIONS)
          .find({
            studentId,
            status: { $in: ['PENDING', 'RETURNED', 'OVERDUE'] },
          })
          .limit(10)
          .toArray(),
        db.collection(C.CONVERSATIONS).find({ studentId }).toArray(),
      ]);

    const teacherIds = Array.from(new Set(activeContracts.map((c) => String(c.teacherId))));
    const teacherProfiles = await db
      .collection(C.TEACHER_PROFILES)
      .find({ userId: { $in: teacherIds } })
      .toArray();
    const teacherMap = new Map(
      teacherProfiles.map((p) => [
        String(p.userId),
        this.onboardingProfile.serializeProfile(p, false),
      ]),
    );

    const unreadMessagesCount = conversations.reduce(
      (sum, cv) => sum + Number(cv.unreadByStudent ?? 0),
      0,
    );

    return {
      hasActiveTeacher: activeContracts.length > 0,
      unreadMessagesCount,
      activeContracts: activeContracts.map((c) => ({
        id: c._id.toHexString(),
        courseId: String(c.courseId ?? ''),
        courseTitle: String(c.courseTitle ?? c.courseId),
        status: String(c.status ?? 'ACTIVE'),
        targetExamDate:
          c.targetExamDate instanceof Date ? c.targetExamDate.toISOString() : null,
        teacher: teacherMap.get(String(c.teacherId)) ?? null,
      })),
      todaysTasks: tasks.map((t) => ({ id: t._id.toHexString(), ...t })),
      upcomingClasses: upcomingClasses.map((cls) => ({ id: cls._id.toHexString(), ...cls })),
      pendingHomeworkCount: pendingSubs.length,
    };
  }
}
