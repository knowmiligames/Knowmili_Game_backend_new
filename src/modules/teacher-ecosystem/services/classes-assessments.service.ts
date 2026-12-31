import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { MongoService } from '@/infrastructure/mongo/mongo.service';
import { escapeRegex } from '@/common/security/input-sanitizer';
import { Role } from '@/common/types/role.enum';
import { ECOSYSTEM_COLLECTIONS } from '../teacher-ecosystem.types';
import { CoursesAndAuditService } from './courses-and-audit.service';
import type { SavePublicExamPaperDto } from '@/modules/admin/dto/admin.dto';
import type {
  BookTeacherClassDto,
  SaveTeacherClassDocumentDto,
  SaveTeacherClassManagementDto,
  SaveTeacherTheoryDto,
} from '../dto/teacher-ecosystem.dto';
import type {
  CreateLiveClassDto,
  GradeAssignmentDto,
  MarkAttendanceDto,
  ReviewExamAttemptDto,
  SubmitAssignmentDto,
  SubmitExamAttemptDto,
  UpdateLiveClassDto,
  UpsertAssignmentDto,
  UpsertQuestionBankItemDto,
  UpsertStudyMaterialDto,
  UpsertTeacherExamDto,
} from '../dto/teacher-ecosystem.dto';

@Injectable()
export class ClassesAssessmentsService {
  constructor(
    private readonly mongo: MongoService,
    private readonly coursesAndAudit: CoursesAndAuditService,
  ) {}

  // =========================================================================
  // 13 & 14. LIVE CLASSROOM MANAGEMENT & INTERACTIVE CALENDAR / SCHEDULING
  // =========================================================================

  async listLiveClasses(
    actorId: string,
    actorRole: string,
    query?: { view?: 'upcoming' | 'today' | 'history' | 'all'; courseId?: string },
  ) {
    const db = await this.mongo.getDb();
    const filter: Record<string, unknown> =
      actorRole === Role.STUDENT ? { studentIds: actorId } : { teacherId: actorId };
    if (query?.courseId && query.courseId !== 'ALL') {
      filter.courseId = query.courseId;
    }

    const now = new Date();
    const startOfDay = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const endOfDay = new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000);

    if (query?.view === 'today') {
      filter.startTimeUtc = { $gte: startOfDay, $lt: endOfDay };
    } else if (query?.view === 'upcoming') {
      filter.endTimeUtc = { $gte: now };
      filter.status = { $ne: 'CANCELLED' };
    } else if (query?.view === 'history') {
      filter.$or = [{ endTimeUtc: { $lt: now } }, { status: { $in: ['COMPLETED', 'CANCELLED'] } }];
    }

    const docs = await db
      .collection(ECOSYSTEM_COLLECTIONS.LIVE_CLASSES)
      .find(filter)
      .sort({ startTimeUtc: 1 })
      .toArray();

    const allStudentIds = Array.from(
      new Set(docs.flatMap((d) => (Array.isArray(d.studentIds) ? d.studentIds.map(String) : []))),
    );
    const studentMap = await this.coursesAndAudit.getUserSummaryMap(allStudentIds);

    return {
      classes: docs.map((d) => ({
        id: d._id.toHexString(),
        ...d,
        students: (Array.isArray(d.studentIds) ? d.studentIds.map(String) : []).map(
          (sid) =>
            studentMap.get(sid) ?? {
              id: sid,
              displayName: 'Student',
              email: '',
              avatarUrl: '',
            },
        ),
      })),
    };
  }

  async createLiveClass(teacherId: string, actorRole: string, dto: CreateLiveClassDto) {
    const start = new Date(dto.startTimeUtc);
    const end = new Date(dto.endTimeUtc);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      throw new BadRequestException('Invalid class start/end UTC timestamps');
    }

    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;

    // Validate contract ownership and collect authorized studentIds
    const studentIds: string[] = [];
    for (const cid of dto.contractIds) {
      const contract = await this.coursesAndAudit.assertTeacherOwnsContract(
        cid,
        teacherId,
        actorRole,
      );
      studentIds.push(String(contract.studentId));
    }
    const uniqueStudents = Array.from(new Set(studentIds));

    const weeks = dto.recurrence === 'WEEKLY' ? Math.min(12, dto.recurrenceWeeks ?? 4) : 1;
    const courseTitle = await this.coursesAndAudit.resolveCourseTitle(dto.courseId);
    const createdIds: string[] = [];

    for (let w = 0; w < weeks; w += 1) {
      const slotStart = new Date(start.getTime() + w * 7 * 24 * 60 * 60 * 1000);
      const slotEnd = new Date(end.getTime() + w * 7 * 24 * 60 * 60 * 1000);

      // Conflict detection: prevent overlapping bookings for teacher or enrolled students
      const conflict = await db.collection(C.LIVE_CLASSES).findOne({
        status: { $in: ['SCHEDULED', 'LIVE', 'RESCHEDULED'] },
        startTimeUtc: { $lt: slotEnd },
        endTimeUtc: { $gt: slotStart },
        $or: [
          { teacherId },
          ...(uniqueStudents.length > 0 ? [{ studentIds: { $in: uniqueStudents } }] : []),
        ],
      });
      if (conflict) {
        throw new ConflictException(
          `Scheduling conflict detected with "${String(conflict.title)}" at ${slotStart.toISOString()}`,
        );
      }

      const roomId = `km-room-${Date.now()}-${randomBytes(3).toString('hex')}`;
      const autoMeet = await this.resolveClassMeetLink(teacherId, dto.meetingLink);
      const classDate = slotStart.toISOString().slice(0, 10);
      const presentation = await this.findClassPresentation(teacherId, classDate, '');
      const doc = {
        teacherId,
        courseId: dto.courseId,
        courseTitle,
        contractIds: dto.contractIds,
        studentIds: uniqueStudents,
        title: weeks > 1 ? `${dto.title.trim()} (Session ${w + 1})` : dto.title.trim(),
        description: dto.description ?? '',
        classType: dto.classType,
        startTimeUtc: slotStart,
        endTimeUtc: slotEnd,
        timezone: dto.timezone ?? 'Asia/Tokyo',
        meetingProvider: autoMeet ? 'GOOGLE_MEET' : dto.meetingProvider,
        meetingLink:
          autoMeet ||
          dto.meetingLink?.trim() ||
          (dto.meetingProvider === 'WEBRTC_READY' ? `/classroom/webrtc/${roomId}` : ''),
        presentationDriveUrl: presentation?.driveUrl ?? '',
        presentationTitle: presentation?.title ?? '',
        sentDocuments: [] as Array<Record<string, unknown>>,
        webrtcRoomConfig: {
          roomId,
          architectureVersion: 'webrtc-v1-ready',
          recordingSupported: true,
        },
        maxParticipants: dto.maxParticipants ?? Math.max(1, uniqueStudents.length),
        recurrenceRule: dto.recurrence ?? 'NONE',
        attachedMaterialIds: dto.attachedMaterialIds ?? [],
        instructions: dto.instructions ?? '',
        status: 'SCHEDULED',
        classNotes: '',
        recordingUrl: '',
        postClassSummary: '',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const res = await db.collection(C.LIVE_CLASSES).insertOne(doc);
      const clsId = res.insertedId.toHexString();
      createdIds.push(clsId);

      for (const sid of uniqueStudents) {
        const sentDocuments = await this.deliverClassDocuments({
          teacherId,
          studentId: sid,
          classId: clsId,
          classDate,
          sectionTitle: '',
          contractId: dto.contractIds[0] ?? '',
        });
        if (sentDocuments.length > 0) {
          await db
            .collection(C.LIVE_CLASSES)
            .updateOne({ _id: res.insertedId }, { $set: { sentDocuments, updatedAt: new Date() } });
        }
        await this.coursesAndAudit.sendNotification({
          userId: sid,
          actorId: teacherId,
          category: 'UPCOMING_CLASS',
          title: `Class scheduled: ${doc.title}`,
          body: `${courseTitle} session scheduled for ${slotStart.toUTCString()}.${
            doc.meetingLink ? ` Google Meet: ${doc.meetingLink}` : ''
          }`,
          actionUrl: `/${sid}/dashboard/my-teachers`,
          dedupeKey: `cls_sched_${clsId}_${sid}`,
          sendEmail: w === 0,
        });
      }
      if (doc.meetingLink) {
        await this.coursesAndAudit.sendNotification({
          userId: teacherId,
          actorId: teacherId,
          category: 'UPCOMING_CLASS',
          title: `Google Meet ready: ${doc.title}`,
          body: `Meet link: ${doc.meetingLink}`,
          actionUrl: `/teacher/${teacherId}/live-classes`,
          dedupeKey: `cls_meet_teacher_${clsId}`,
        });
      }
    }

    return { createdCount: createdIds.length, classIds: createdIds };
  }

  async updateLiveClass(
    classId: string,
    teacherId: string,
    actorRole: string,
    dto: UpdateLiveClassDto,
  ) {
    if (!ObjectId.isValid(classId)) throw new NotFoundException('Live class not found');
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const cls = await db.collection(C.LIVE_CLASSES).findOne({ _id: new ObjectId(classId) });
    if (!cls) throw new NotFoundException('Live class not found');
    if (actorRole !== Role.ADMIN && String(cls.teacherId) !== teacherId) {
      throw new ForbiddenException('Not authorized to modify this class');
    }

    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (dto.title !== undefined) patch.title = dto.title.trim();
    if (dto.meetingLink !== undefined) patch.meetingLink = dto.meetingLink.trim();
    if (dto.classNotes !== undefined) patch.classNotes = dto.classNotes;
    if (dto.recordingUrl !== undefined) patch.recordingUrl = dto.recordingUrl.trim();
    if (dto.postClassSummary !== undefined) patch.postClassSummary = dto.postClassSummary;
    if (dto.presentationDriveUrl !== undefined) {
      patch.presentationDriveUrl = dto.presentationDriveUrl.trim();
    }
    if (dto.presentationTitle !== undefined) {
      patch.presentationTitle = dto.presentationTitle.trim();
    }
    if (dto.instructions !== undefined) {
      patch.instructions = dto.instructions;
    }
    if (Array.isArray(dto.tuteLinks)) {
      patch.tuteLinks = dto.tuteLinks
        .map((item, idx) => ({
          id: String(item.id ?? `tute-${Date.now()}-${idx}`),
          title: String(item.title ?? 'Session Tute / Drive Note').trim(),
          driveUrl: String(item.driveUrl ?? item.url ?? '').trim(),
        }))
        .filter((item) => item.driveUrl.length > 0);
    }

    if (dto.startTimeUtc && dto.endTimeUtc) {
      const nextStart = new Date(dto.startTimeUtc);
      const nextEnd = new Date(dto.endTimeUtc);
      if (Number.isNaN(nextStart.getTime()) || nextEnd <= nextStart) {
        throw new BadRequestException('Invalid rescheduled timestamps');
      }
      const conflict = await db.collection(C.LIVE_CLASSES).findOne({
        _id: { $ne: cls._id },
        teacherId: cls.teacherId,
        status: { $in: ['SCHEDULED', 'LIVE', 'RESCHEDULED'] },
        startTimeUtc: { $lt: nextEnd },
        endTimeUtc: { $gt: nextStart },
      });
      if (conflict) {
        throw new ConflictException(
          `Reschedule conflicts with existing class "${String(conflict.title)}"`,
        );
      }
      patch.startTimeUtc = nextStart;
      patch.endTimeUtc = nextEnd;
      patch.status = dto.status ?? 'RESCHEDULED';
    } else if (dto.status) {
      patch.status = dto.status;
    }

    await db.collection(C.LIVE_CLASSES).updateOne({ _id: cls._id }, { $set: patch });

    if (patch.status === 'COMPLETED' && cls.status !== 'COMPLETED') {
      const cIds = Array.isArray(cls.contractIds)
        ? cls.contractIds.filter((id: unknown) => ObjectId.isValid(String(id)))
        : [];
      if (cIds.length > 0) {
        await db
          .collection(C.TEACHING_CONTRACTS)
          .updateMany(
            { _id: { $in: cIds.map((id: unknown) => new ObjectId(String(id))) } },
            { $inc: { classesCompleted: 1 } },
          );
      }
    }

    if (patch.status === 'CANCELLED') {
      const sIds = Array.isArray(cls.studentIds) ? cls.studentIds.map(String) : [];
      for (const sid of sIds) {
        await this.coursesAndAudit.sendNotification({
          userId: sid,
          actorId: teacherId,
          category: 'CLASS_CANCELLED',
          title: `Class Cancelled: ${String(cls.title)}`,
          body: `Your teacher cancelled "${String(cls.title)}". Check your workspace for rescheduling details.`,
          actionUrl: `/${sid}/dashboard/my-teachers`,
          sendEmail: true,
        });
      }
    }

    return { id: classId, ...cls, ...patch };
  }

  async markClassAttendance(
    classId: string,
    teacherId: string,
    actorRole: string,
    dto: MarkAttendanceDto,
  ) {
    if (!ObjectId.isValid(classId)) throw new NotFoundException('Live class not found');
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const cls = await db.collection(C.LIVE_CLASSES).findOne({ _id: new ObjectId(classId) });
    if (!cls) throw new NotFoundException('Live class not found');
    if (actorRole !== Role.ADMIN && String(cls.teacherId) !== teacherId) {
      throw new ForbiddenException('Not authorized to mark attendance for this class');
    }

    const now = new Date();
    const contractDocs = await db
      .collection(C.TEACHING_CONTRACTS)
      .find({ teacherId: cls.teacherId, courseId: cls.courseId })
      .toArray();
    const contractByStudent = new Map(
      contractDocs.map((c) => [String(c.studentId), c._id.toHexString()]),
    );

    for (const rec of dto.records) {
      await db.collection(C.CLASS_ATTENDANCE).updateOne(
        { classId, studentId: rec.studentId },
        {
          $set: {
            classId,
            contractId: contractByStudent.get(rec.studentId) ?? '',
            teacherId: String(cls.teacherId),
            studentId: rec.studentId,
            courseId: String(cls.courseId),
            status: rec.status,
            durationMinutes: rec.durationMinutes ?? 60,
            teacherRemark: rec.teacherRemark ?? '',
            markedBy: teacherId,
            updatedAt: now,
          },
        },
        { upsert: true },
      );
    }

    return { classId, updatedCount: dto.records.length };
  }

  async getUnifiedCalendar(teacherId: string, fromIso?: string, toIso?: string) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const from = fromIso ? new Date(fromIso) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const to = toIso ? new Date(toIso) : new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);

    const [availability, availabilityScheduleDocs, classes, assignments, exams, plans, contracts] =
      await Promise.all([
        db.collection(C.TEACHER_AVAILABILITY).findOne({ teacherId }),
        db
          .collection(C.TEACHER_AVAILABILITY_SCHEDULES)
          .find({ teacherId })
          .sort({ startDate: 1, createdAt: -1 })
          .toArray(),
        db
          .collection(C.LIVE_CLASSES)
          .find({ teacherId, startTimeUtc: { $gte: from, $lte: to } })
          .toArray(),
        db
          .collection(C.ASSIGNMENTS)
          .find({ teacherId, deadlineUtc: { $gte: from, $lte: to } })
          .toArray(),
        db.collection(C.EXAMS).find({ teacherId }).toArray(),
        db
          .collection(C.LEARNING_PLANS)
          .find({ teacherId, isTemplate: { $ne: true } })
          .toArray(),
        db
          .collection(C.TEACHING_CONTRACTS)
          .find({ teacherId, targetExamDate: { $ne: null } })
          .toArray(),
      ]);

    const events: Array<Record<string, unknown>> = [];

    for (const cls of classes) {
      const cType = String(cls.classType ?? 'PRIVATE_ONE_TO_ONE');
      const isSpecial = ['SPECIAL_SESSION', 'REVISION_CLASS', 'MOCK_EXAM_DISCUSSION'].includes(cType);
      const isGroup = cType === 'GROUP_CLASS';
      events.push({
        id: cls._id.toHexString(),
        eventType: isGroup ? 'GROUP_CLASS' : isSpecial ? 'GROUP_CLASS' : 'PRIVATE_CLASS',
        classType: cType,
        color: isSpecial ? '#7C3AED' : isGroup ? '#10B981' : '#ADFF2F',
        title: String(cls.title ?? ''),
        courseTitle: String(cls.courseTitle ?? ''),
        startUtc: cls.startTimeUtc instanceof Date ? cls.startTimeUtc.toISOString() : '',
        endUtc: cls.endTimeUtc instanceof Date ? cls.endTimeUtc.toISOString() : '',
        status: String(cls.status ?? ''),
        meetingLink: String(cls.meetingLink ?? ''),
        presentationDriveUrl: String(cls.presentationDriveUrl ?? ''),
        presentationTitle: String(cls.presentationTitle ?? ''),
        maxParticipants: Number(cls.maxParticipants ?? 1),
        bookedCount: Array.isArray(cls.studentIds) ? cls.studentIds.length : 0,
        canDragReschedule: true,
      });
    }

    for (const a of assignments) {
      events.push({
        id: a._id.toHexString(),
        eventType: 'ASSIGNMENT_DEADLINE',
        color: '#F59E0B',
        title: `Due: ${String(a.title ?? '')}`,
        courseTitle: String(a.courseTitle ?? ''),
        startUtc: a.deadlineUtc instanceof Date ? a.deadlineUtc.toISOString() : '',
        endUtc: a.deadlineUtc instanceof Date ? a.deadlineUtc.toISOString() : '',
        canDragReschedule: false,
      });
    }

    for (const ex of exams) {
      if (ex.scheduledStartUtc instanceof Date) {
        events.push({
          id: ex._id.toHexString(),
          eventType: 'EXAM_SCHEDULE',
          color: '#8B5CF6',
          title: `Exam: ${String(ex.title ?? '')}`,
          courseTitle: String(ex.courseTitle ?? ''),
          startUtc: ex.scheduledStartUtc.toISOString(),
          endUtc:
            ex.scheduledEndUtc instanceof Date
              ? ex.scheduledEndUtc.toISOString()
              : ex.scheduledStartUtc.toISOString(),
          canDragReschedule: false,
        });
      }
    }

    for (const c of contracts) {
      if (c.targetExamDate instanceof Date) {
        events.push({
          id: `exam_target_${c._id.toHexString()}`,
          eventType: 'TARGET_EXAM_DATE',
          color: '#EF4444',
          title: `Target Exam (${String(c.courseTitle ?? c.courseId)})`,
          courseTitle: String(c.courseTitle ?? ''),
          startUtc: c.targetExamDate.toISOString(),
          endUtc: c.targetExamDate.toISOString(),
          canDragReschedule: false,
        });
      }
    }

    for (const p of plans) {
      const milestones = Array.isArray(p.milestones)
        ? (p.milestones as Array<Record<string, unknown>>)
        : [];
      for (const m of milestones) {
        if (m.targetDate) {
          events.push({
            id: `ms_${p._id.toHexString()}_${String(m.id ?? m.title ?? '')}`,
            eventType: 'MILESTONE',
            color: '#0EA5E9',
            title: `Milestone: ${String(m.title ?? '')}`,
            courseTitle: String(p.courseTitle ?? ''),
            startUtc: new Date(String(m.targetDate)).toISOString(),
            endUtc: new Date(String(m.targetDate)).toISOString(),
            canDragReschedule: false,
          });
        }
      }
    }

    const availabilitySchedules = availabilityScheduleDocs
      .filter((doc) => doc.isActive !== false)
      .map(({ _id, ...rest }) => ({
        id:
          _id instanceof ObjectId ? _id.toHexString() : String((rest as { id?: string }).id ?? ''),
        ...rest,
      }));

    return {
      availability: availability ?? null,
      availabilitySchedules,
      events: events.sort((a, b) => String(a.startUtc).localeCompare(String(b.startUtc))),
    };
  }

  async exportCalendarIcs(teacherId: string): Promise<string> {
    const cal = await this.getUnifiedCalendar(teacherId);
    const fmt = (iso: string) =>
      new Date(iso)
        .toISOString()
        .replace(/[-:]/g, '')
        .replace(/\.\d{3}Z$/, 'Z');
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Knowmili//Teacher Schedule//EN',
      'CALSCALE:GREGORIAN',
    ];
    for (const ev of cal.events) {
      if (!ev.startUtc) continue;
      lines.push(
        'BEGIN:VEVENT',
        `UID:${String(ev.id)}@knowmili.com`,
        `DTSTAMP:${fmt(new Date().toISOString())}`,
        `DTSTART:${fmt(String(ev.startUtc))}`,
        `DTEND:${fmt(String(ev.endUtc || ev.startUtc))}`,
        `SUMMARY:${String(ev.title).replace(/[\r\n]+/g, ' ')}`,
        `DESCRIPTION:${String(ev.courseTitle ?? '')} (${String(ev.eventType)})`,
        'END:VEVENT',
      );
    }
    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
  }

  // =========================================================================
  // 15. ASSIGNMENT MANAGEMENT
  // =========================================================================

  async listAssignments(teacherId: string, courseId?: string) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const filter: Record<string, unknown> = { teacherId };
    if (courseId && courseId !== 'ALL') filter.courseId = courseId;

    const assignments = await db
      .collection(C.ASSIGNMENTS)
      .find(filter)
      .sort({ createdAt: -1 })
      .toArray();
    const aIds = assignments.map((a) => a._id.toHexString());
    const submissions = await db
      .collection(C.ASSIGNMENT_SUBMISSIONS)
      .find({ assignmentId: { $in: aIds } })
      .toArray();

    const studentMap = await this.coursesAndAudit.getUserSummaryMap(
      submissions.map((s) => String(s.studentId)),
    );

    const now = new Date();
    return {
      assignments: assignments.map((a) => {
        const aid = a._id.toHexString();
        const subs = submissions
          .filter((s) => String(s.assignmentId) === aid)
          .map((s) => {
            let effectiveStatus = String(s.status ?? 'PENDING');
            if (
              effectiveStatus === 'PENDING' &&
              a.deadlineUtc instanceof Date &&
              a.deadlineUtc < now
            ) {
              effectiveStatus = 'OVERDUE';
            }
            return {
              id: s._id.toHexString(),
              ...s,
              status: effectiveStatus,
              student: studentMap.get(String(s.studentId)) ?? {
                id: String(s.studentId),
                displayName: 'Student',
                email: '',
                avatarUrl: '',
              },
            };
          });
        return {
          id: aid,
          ...a,
          submissions: subs,
        };
      }),
    };
  }

  async upsertAssignment(
    teacherId: string,
    actorRole: string,
    assignmentId: string | undefined,
    dto: UpsertAssignmentDto,
  ) {
    const deadline = new Date(dto.deadlineUtc);
    if (Number.isNaN(deadline.getTime())) {
      throw new BadRequestException('Invalid assignment deadline timestamp');
    }

    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const studentByContract = new Map<string, string>();
    for (const cid of dto.contractIds) {
      const contract = await this.coursesAndAudit.assertTeacherOwnsContract(
        cid,
        teacherId,
        actorRole,
      );
      studentByContract.set(cid, String(contract.studentId));
    }

    const assignedStudentIds = Array.from(new Set(studentByContract.values()));
    const courseTitle = await this.coursesAndAudit.resolveCourseTitle(dto.courseId);
    const now = new Date();

    const doc = {
      teacherId,
      courseId: dto.courseId,
      courseTitle,
      title: dto.title.trim(),
      instructions: dto.instructions.trim(),
      contractIds: dto.contractIds,
      assignedStudentIds,
      attachments: dto.attachments ?? [],
      questionIds: dto.questionIds ?? [],
      deadlineUtc: deadline,
      maxMarks: dto.maxMarks,
      allowResubmission: dto.allowResubmission !== false,
      status: dto.status ?? 'PUBLISHED',
      updatedAt: now,
    };

    let targetId = assignmentId ?? '';
    if (assignmentId) {
      if (!ObjectId.isValid(assignmentId)) throw new NotFoundException('Assignment not found');
      const existing = await db
        .collection(C.ASSIGNMENTS)
        .findOne({ _id: new ObjectId(assignmentId), teacherId });
      if (!existing) throw new NotFoundException('Assignment not found');
      await db.collection(C.ASSIGNMENTS).updateOne({ _id: existing._id }, { $set: doc });
    } else {
      const res = await db.collection(C.ASSIGNMENTS).insertOne({ ...doc, createdAt: now });
      targetId = res.insertedId.toHexString();
    }

    if (doc.status === 'PUBLISHED') {
      for (const [cid, sid] of studentByContract.entries()) {
        await db.collection(C.ASSIGNMENT_SUBMISSIONS).updateOne(
          { assignmentId: targetId, studentId: sid },
          {
            $setOnInsert: {
              assignmentId: targetId,
              contractId: cid,
              teacherId,
              studentId: sid,
              courseId: dto.courseId,
              status: 'PENDING',
              textAnswer: '',
              questionAnswers: [],
              attachments: [],
              marksAwarded: null,
              maxMarks: dto.maxMarks,
              gradePercentage: null,
              teacherFeedback: '',
              submissionCount: 0,
              submittedAt: null,
              gradedAt: null,
              createdAt: now,
            },
            $set: { maxMarks: dto.maxMarks, updatedAt: now },
          },
          { upsert: true },
        );

        await this.coursesAndAudit.sendNotification({
          userId: sid,
          actorId: teacherId,
          category: 'NEW_ASSIGNMENT',
          title: `New Assignment: ${doc.title}`,
          body: `Due ${deadline.toUTCString()} for ${courseTitle}.`,
          actionUrl: `/${sid}/dashboard/my-teachers/${cid}`,
          dedupeKey: `asgn_pub_${targetId}_${sid}`,
          sendEmail: true,
        });
      }
    }

    return { id: targetId, ...doc };
  }

  async submitAssignment(assignmentId: string, studentId: string, dto: SubmitAssignmentDto) {
    if (!ObjectId.isValid(assignmentId)) throw new NotFoundException('Assignment not found');
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const assignment = await db
      .collection(C.ASSIGNMENTS)
      .findOne({ _id: new ObjectId(assignmentId) });
    if (!assignment) throw new NotFoundException('Assignment not found');

    const sub = await db.collection(C.ASSIGNMENT_SUBMISSIONS).findOne({ assignmentId, studentId });
    if (!sub) {
      throw new ForbiddenException('This assignment is not assigned to your learning workspace');
    }
    if (
      Number(sub.submissionCount ?? 0) > 0 &&
      assignment.allowResubmission === false &&
      sub.status !== 'RETURNED'
    ) {
      throw new BadRequestException('Resubmission is disabled for this assignment');
    }

    const now = new Date();
    await db.collection(C.ASSIGNMENT_SUBMISSIONS).updateOne(
      { _id: sub._id },
      {
        $set: {
          status: 'SUBMITTED',
          textAnswer: dto.textAnswer ?? '',
          questionAnswers: dto.questionAnswers ?? [],
          attachments: dto.attachments ?? [],
          submittedAt: now,
          updatedAt: now,
        },
        $inc: { submissionCount: 1 },
      },
    );

    await this.coursesAndAudit.sendNotification({
      userId: String(assignment.teacherId),
      actorId: studentId,
      category: 'NEW_ASSIGNMENT',
      title: `Assignment Submitted: ${String(assignment.title)}`,
      body: `A student submitted their work for grading.`,
      actionUrl: `/teacher/${String(assignment.teacherId)}/assignments`,
    });

    return { assignmentId, status: 'SUBMITTED', submittedAt: now.toISOString() };
  }

  async gradeSubmission(
    submissionId: string,
    teacherId: string,
    actorRole: string,
    dto: GradeAssignmentDto,
  ) {
    if (!ObjectId.isValid(submissionId)) throw new NotFoundException('Submission not found');
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const sub = await db
      .collection(C.ASSIGNMENT_SUBMISSIONS)
      .findOne({ _id: new ObjectId(submissionId) });
    if (!sub) throw new NotFoundException('Submission not found');
    if (actorRole !== Role.ADMIN && String(sub.teacherId) !== teacherId) {
      throw new ForbiddenException('Not authorized to grade this submission');
    }

    const maxMarks = Math.max(1, Number(sub.maxMarks ?? 100));
    const awarded =
      dto.marksAwarded !== undefined ? Math.min(maxMarks, Math.max(0, dto.marksAwarded)) : null;
    const gradePercentage = awarded !== null ? Math.round((awarded / maxMarks) * 100) : null;
    const now = new Date();

    await db.collection(C.ASSIGNMENT_SUBMISSIONS).updateOne(
      { _id: sub._id },
      {
        $set: {
          status: dto.action,
          ...(awarded !== null ? { marksAwarded: awarded, gradePercentage } : {}),
          teacherFeedback: dto.teacherFeedback.trim(),
          ...(dto.action === 'GRADED' || dto.action === 'COMPLETED' ? { gradedAt: now } : {}),
          ...(dto.action === 'RETURNED' ? { returnedAt: now } : {}),
          updatedAt: now,
        },
      },
    );

    if (
      (dto.action === 'GRADED' || dto.action === 'COMPLETED') &&
      sub.status !== 'GRADED' &&
      sub.status !== 'COMPLETED' &&
      ObjectId.isValid(String(sub.contractId))
    ) {
      await db
        .collection(C.TEACHING_CONTRACTS)
        .updateOne(
          { _id: new ObjectId(String(sub.contractId)) },
          { $inc: { assignmentsCompleted: 1 } },
        );
    }

    await this.coursesAndAudit.sendNotification({
      userId: String(sub.studentId),
      actorId: teacherId,
      category: 'NEW_ASSIGNMENT',
      title:
        dto.action === 'RETURNED'
          ? 'Assignment Returned for Revision'
          : 'Assignment Graded by Teacher',
      body: dto.teacherFeedback.slice(0, 140),
      actionUrl: `/${String(sub.studentId)}/dashboard/my-teachers/${String(sub.contractId)}`,
      sendEmail: true,
    });

    return { id: submissionId, status: dto.action, marksAwarded: awarded, gradePercentage };
  }

  async exportAssignmentResultsCsv(teacherId: string): Promise<string> {
    const data = await this.listAssignments(teacherId);
    const header = 'Assignment,Course,Student,Status,MarksAwarded,MaxMarks,Percentage,SubmittedAt';
    const rows: string[] = [];
    for (const a of data.assignments) {
      for (const s of a.submissions) {
        const rec = s as Record<string, unknown>;
        const st = (rec.student as { displayName?: string } | undefined)?.displayName ?? 'Student';
        rows.push(
          [
            `"${String((a as Record<string, unknown>).title ?? '').replace(/"/g, '""')}"`,
            `"${String((a as Record<string, unknown>).courseTitle ?? '').replace(/"/g, '""')}"`,
            `"${st.replace(/"/g, '""')}"`,
            String(rec.status ?? ''),
            rec.marksAwarded ?? '',
            rec.maxMarks ?? '',
            rec.gradePercentage ?? '',
            rec.submittedAt instanceof Date ? rec.submittedAt.toISOString() : '',
          ].join(','),
        );
      }
    }
    return [header, ...rows].join('\n');
  }

  // =========================================================================
  // 16. STUDY MATERIALS LIBRARY (WITH AUTHORIZED FILE ACCESS PROTECTION)
  // =========================================================================

  async listStudyMaterials(
    teacherId: string,
    query?: { q?: string; courseId?: string; folderName?: string; materialType?: string },
  ) {
    const db = await this.mongo.getDb();
    const filter: Record<string, unknown> = { teacherId, isDeleted: { $ne: true } };
    if (query?.courseId && query.courseId !== 'ALL') filter.courseId = query.courseId;
    if (query?.folderName && query.folderName !== 'ALL') filter.folderName = query.folderName;
    if (query?.materialType && query.materialType !== 'ALL') {
      filter.materialType = query.materialType;
    }
    if (query?.q && query.q.trim()) {
      const rx = new RegExp(escapeRegex(query.q.trim()), 'i');
      filter.$or = [{ title: rx }, { description: rx }, { lessonTag: rx }, { tags: rx }];
    }

    const docs = await db
      .collection(ECOSYSTEM_COLLECTIONS.STUDY_MATERIALS)
      .find(filter)
      .sort({ updatedAt: -1 })
      .toArray();
    const folders = Array.from(new Set(docs.map((d) => String(d.folderName ?? 'General'))));

    return {
      folders,
      materials: docs.map((d) => ({
        id: d._id.toHexString(),
        ...d,
        completedCount: Array.isArray(d.completedByStudentIds) ? d.completedByStudentIds.length : 0,
      })),
    };
  }

  async upsertStudyMaterial(
    teacherId: string,
    materialId: string | undefined,
    dto: UpsertStudyMaterialDto,
  ) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const courseTitle = await this.coursesAndAudit.resolveCourseTitle(dto.courseId);
    const now = new Date();

    const payload = {
      teacherId,
      courseId: dto.courseId,
      courseTitle,
      folderName: (dto.folderName ?? 'General').trim() || 'General',
      lessonTag: dto.lessonTag ?? '',
      title: dto.title.trim(),
      description: dto.description ?? '',
      materialType: dto.materialType,
      fileUrl: dto.fileUrl ?? '',
      mimeType: dto.mimeType ?? '',
      fileSizeBytes: dto.fileSizeBytes ?? 0,
      externalUrl: dto.externalUrl ?? '',
      textContent: dto.textContent ?? '',
      visibility: dto.visibility ?? 'ALL_MY_STUDENTS',
      assignedStudentIds: (dto.assignedStudentIds ?? []).map(String),
      tags: (dto.tags ?? []).map(String),
      isDeleted: false,
      updatedAt: now,
    };

    if (materialId) {
      if (!ObjectId.isValid(materialId)) throw new NotFoundException('Material not found');
      const existing = await db
        .collection(C.STUDY_MATERIALS)
        .findOne({ _id: new ObjectId(materialId), teacherId });
      if (!existing) throw new NotFoundException('Material not found');
      await db.collection(C.STUDY_MATERIALS).updateOne({ _id: existing._id }, { $set: payload });
      return { id: materialId, ...payload };
    }

    const res = await db
      .collection(C.STUDY_MATERIALS)
      .insertOne({ ...payload, completedByStudentIds: [], createdAt: now });
    return { id: res.insertedId.toHexString(), ...payload };
  }

  async getAuthorizedMaterialById(materialId: string, actorId: string, actorRole: string) {
    if (!ObjectId.isValid(materialId)) throw new NotFoundException('Study material not found');
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const mat = await db
      .collection(C.STUDY_MATERIALS)
      .findOne({ _id: new ObjectId(materialId), isDeleted: { $ne: true } });
    if (!mat) throw new NotFoundException('Study material not found');

    if (actorRole === Role.ADMIN || String(mat.teacherId) === actorId) {
      return { id: mat._id.toHexString(), ...mat };
    }

    // Security check: student must either be explicitly assigned OR hold an active contract with the teacher for this course when visibility === 'ALL_MY_STUDENTS'
    if (mat.visibility === 'PRIVATE') {
      throw new ForbiddenException('This study material is private');
    }
    const isDirectlyAssigned =
      Array.isArray(mat.assignedStudentIds) && mat.assignedStudentIds.includes(actorId);
    if (!isDirectlyAssigned) {
      const contract = await db.collection(C.TEACHING_CONTRACTS).findOne({
        teacherId: mat.teacherId,
        studentId: actorId,
        courseId: mat.courseId,
        status: { $in: ['ACTIVE', 'NEEDS_ATTENTION', 'COMPLETED'] },
      });
      if (!contract || mat.visibility !== 'ALL_MY_STUDENTS') {
        throw new ForbiddenException(
          'You are not authorized to access this private study material',
        );
      }
    }

    return { id: mat._id.toHexString(), ...mat };
  }

  async toggleMaterialCompletion(materialId: string, studentId: string) {
    const mat = await this.getAuthorizedMaterialById(materialId, studentId, Role.STUDENT);
    const db = await this.mongo.getDb();
    const completedList = Array.isArray((mat as Record<string, unknown>).completedByStudentIds)
      ? ((mat as Record<string, unknown>).completedByStudentIds as string[])
      : [];
    const already = completedList.includes(studentId);

    await db
      .collection(ECOSYSTEM_COLLECTIONS.STUDY_MATERIALS)
      .updateOne(
        { _id: new ObjectId(materialId) },
        already
          ? ({ $pull: { completedByStudentIds: studentId } } as never)
          : { $addToSet: { completedByStudentIds: studentId } },
      );
    return { materialId, completed: !already };
  }

  async deleteStudyMaterial(teacherId: string, materialId: string) {
    if (!ObjectId.isValid(materialId)) throw new NotFoundException('Material not found');
    const db = await this.mongo.getDb();
    const res = await db
      .collection(ECOSYSTEM_COLLECTIONS.STUDY_MATERIALS)
      .updateOne(
        { _id: new ObjectId(materialId), teacherId },
        { $set: { isDeleted: true, updatedAt: new Date() } },
      );
    if (res.matchedCount === 0) throw new NotFoundException('Material not found');
    return { deleted: true, id: materialId };
  }

  // =========================================================================
  // 17. QUESTION BANK & EXAM BUILDER (EXTENDING EXISTING EXAM SYSTEM)
  // =========================================================================

  async listQuestionBank(
    teacherId: string,
    query?: {
      courseId?: string;
      subject?: string;
      difficulty?: string;
      questionType?: string;
      q?: string;
    },
  ) {
    const db = await this.mongo.getDb();
    const filter: Record<string, unknown> = {
      isDeleted: { $ne: true },
      $or: [{ teacherId }, { isSharedWithPlatform: true }],
    };
    if (query?.courseId && query.courseId !== 'ALL') filter.courseId = query.courseId;
    if (query?.subject && query.subject !== 'ALL') filter.subject = query.subject;
    if (query?.difficulty && query.difficulty !== 'ALL') filter.difficulty = query.difficulty;
    if (query?.questionType && query.questionType !== 'ALL') {
      filter.questionType = query.questionType;
    }
    if (query?.q && query.q.trim()) {
      const rx = new RegExp(escapeRegex(query.q.trim()), 'i');
      filter.$and = [{ $or: [{ prompt: rx }, { topic: rx }, { tags: rx }] }];
    }

    const [teacherQuestions, platformQuestions] = await Promise.all([
      db.collection(ECOSYSTEM_COLLECTIONS.QUESTIONS).find(filter).sort({ updatedAt: -1 }).toArray(),
      db.collection('admin_questions').find({ status: 'PUBLISHED' }).limit(50).toArray(),
    ]);

    const mappedPlatform = platformQuestions.map((pq) => ({
      id: `platform_${pq._id.toHexString()}`,
      source: 'PLATFORM_BANK',
      courseId: String(pq.courseCode ?? 'JLPT_N5'),
      subject: 'GRAMMAR',
      topic: String(pq.code ?? 'Platform Question'),
      difficulty: String(pq.difficulty ?? 'MEDIUM').toUpperCase(),
      questionType: String(pq.questionType ?? 'MULTIPLE_CHOICE'),
      prompt: String(pq.instruction ?? ''),
      options: [],
      correctAnswer: pq.answerKeyJson ?? '',
      explanation: JSON.stringify(pq.explanationJson ?? ''),
      marks: 1,
      tags: ['platform'],
    }));

    return {
      questions: [
        ...teacherQuestions.map((q) => ({
          id: q._id.toHexString(),
          source: 'TEACHER_BANK',
          ...q,
        })),
        ...mappedPlatform,
      ],
    };
  }

  async upsertQuestion(
    teacherId: string,
    questionId: string | undefined,
    dto: UpsertQuestionBankItemDto,
  ) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const now = new Date();
    const doc = {
      teacherId,
      courseId: dto.courseId,
      subject: dto.subject,
      topic: dto.topic.trim(),
      difficulty: dto.difficulty,
      questionType: dto.questionType,
      prompt: dto.prompt.trim(),
      readingPassage: dto.readingPassage ?? '',
      options: dto.options ?? [],
      correctAnswer: dto.correctAnswer,
      explanation: dto.explanation ?? '',
      translation: dto.translation ?? '',
      imageUrl: dto.imageUrl ?? '',
      audioUrl: dto.audioUrl ?? '',
      marks: dto.marks ?? 1,
      tags: (dto.tags ?? []).map(String),
      isDeleted: false,
      updatedAt: now,
    };

    if (questionId) {
      if (!ObjectId.isValid(questionId)) throw new NotFoundException('Question not found');
      const existing = await db
        .collection(C.QUESTIONS)
        .findOne({ _id: new ObjectId(questionId), teacherId });
      if (!existing) throw new NotFoundException('Question not found');
      await db.collection(C.QUESTIONS).updateOne({ _id: existing._id }, { $set: doc });
      return { id: questionId, ...doc };
    }

    const res = await db.collection(C.QUESTIONS).insertOne({ ...doc, createdAt: now });
    return { id: res.insertedId.toHexString(), ...doc };
  }

  async importQuestionsBulk(teacherId: string, items: UpsertQuestionBankItemDto[]) {
    const created: string[] = [];
    for (const item of items.slice(0, 100)) {
      const saved = await this.upsertQuestion(teacherId, undefined, item);
      created.push(saved.id);
    }
    return { importedCount: created.length, ids: created };
  }

  async deleteQuestion(teacherId: string, questionId: string) {
    if (!ObjectId.isValid(questionId)) throw new NotFoundException('Question not found');
    const db = await this.mongo.getDb();
    const res = await db
      .collection(ECOSYSTEM_COLLECTIONS.QUESTIONS)
      .updateOne(
        { _id: new ObjectId(questionId), teacherId },
        { $set: { isDeleted: true, updatedAt: new Date() } },
      );
    if (res.matchedCount === 0) throw new NotFoundException('Question not found');
    return { deleted: true, id: questionId };
  }

  async listExams(teacherId: string) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const [exams, attempts] = await Promise.all([
      db.collection(C.EXAMS).find({ teacherId }).sort({ updatedAt: -1 }).toArray(),
      db.collection(C.EXAM_ATTEMPTS).find({ teacherId }).sort({ submittedAt: -1 }).toArray(),
    ]);
    const studentMap = await this.coursesAndAudit.getUserSummaryMap(
      attempts.map((a) => String(a.studentId)),
    );

    return {
      exams: exams.map((ex) => {
        const eid = ex._id.toHexString();
        return {
          id: eid,
          ...ex,
          attemptCount: attempts.filter((a) => String(a.examId) === eid).length,
        };
      }),
      attempts: attempts.map((a) => ({
        id: a._id.toHexString(),
        ...a,
        student: studentMap.get(String(a.studentId)) ?? {
          id: String(a.studentId),
          displayName: 'Student',
          email: '',
          avatarUrl: '',
        },
      })),
    };
  }

  async upsertExam(
    teacherId: string,
    actorRole: string,
    examId: string | undefined,
    dto: UpsertTeacherExamDto,
  ) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;

    const assignedStudentIds: string[] = [];
    for (const cid of dto.contractIds ?? []) {
      const contract = await this.coursesAndAudit.assertTeacherOwnsContract(
        cid,
        teacherId,
        actorRole,
      );
      assignedStudentIds.push(String(contract.studentId));
    }

    // Hydrate questions snapshot per section from teacher Question Bank
    const allQIds = dto.sections
      .flatMap((s) => (Array.isArray(s.questionIds) ? s.questionIds.map(String) : []))
      .filter((id) => ObjectId.isValid(id));
    const qDocs =
      allQIds.length > 0
        ? await db
            .collection(C.QUESTIONS)
            .find({ _id: { $in: allQIds.map((id) => new ObjectId(id)) } })
            .toArray()
        : [];
    const qMap = new Map(qDocs.map((q) => [q._id.toHexString(), q]));

    let totalMarks = 0;
    const normalizedSections = dto.sections.map((sec, idx) => {
      const qIds = Array.isArray(sec.questionIds) ? sec.questionIds.map(String) : [];
      const inlineSnap = Array.isArray(sec.questionsSnapshot)
        ? (sec.questionsSnapshot as Array<Record<string, unknown>>)
        : [];
      const snapshot =
        qIds.length > 0
          ? qIds
              .map((qid) => {
                const q = qMap.get(qid);
                if (!q) return null;
                totalMarks += Number(q.marks ?? 1);
                return {
                  id: qid,
                  questionType: q.questionType,
                  subject: q.subject,
                  topic: q.topic,
                  prompt: q.prompt,
                  readingPassage: q.readingPassage,
                  options: q.options,
                  correctAnswer: q.correctAnswer,
                  explanation: q.explanation,
                  imageUrl: q.imageUrl,
                  audioUrl: q.audioUrl,
                  marks: Number(q.marks ?? 1),
                };
              })
              .filter(Boolean)
          : inlineSnap.map((iq) => {
              const m = Number(iq.marks ?? 1);
              totalMarks += m;
              return {
                id: String(iq.id ?? `q_${randomBytes(4).toString('hex')}`),
                ...iq,
                marks: m,
              };
            });

      return {
        id: String(sec.id ?? `sec_${idx + 1}`),
        title: String(sec.title ?? `Section ${idx + 1}`),
        instructions: String(sec.instructions ?? ''),
        questionIds: qIds,
        questionsSnapshot: snapshot,
      };
    });

    const courseTitle = await this.coursesAndAudit.resolveCourseTitle(dto.courseId);
    const now = new Date();
    const payload = {
      teacherId,
      courseId: dto.courseId,
      courseTitle,
      title: dto.title.trim(),
      description: dto.description ?? '',
      examType: dto.examType ?? 'MOCK_EXAM',
      sections: normalizedSections,
      durationMinutes: dto.durationMinutes,
      totalMarks: Math.max(1, totalMarks),
      passingScorePercent: dto.passingScorePercent,
      randomizeQuestions: Boolean(dto.randomizeQuestions),
      randomizeOptions: Boolean(dto.randomizeOptions),
      contractIds: dto.contractIds ?? [],
      assignedStudentIds: Array.from(new Set(assignedStudentIds)),
      scheduledStartUtc: dto.scheduledStartUtc ? new Date(dto.scheduledStartUtc) : null,
      scheduledEndUtc: dto.scheduledEndUtc ? new Date(dto.scheduledEndUtc) : null,
      // Contract-assigned teacher exams never charge extra Knowmili diamonds!
      exemptFromDiamonds: true,
      status: dto.status ?? 'DRAFT',
      updatedAt: now,
    };

    if (examId) {
      if (!ObjectId.isValid(examId)) throw new NotFoundException('Exam not found');
      await db
        .collection(C.EXAMS)
        .updateOne({ _id: new ObjectId(examId), teacherId }, { $set: payload });
      return { id: examId, ...payload };
    }

    const res = await db.collection(C.EXAMS).insertOne({ ...payload, createdAt: now });
    return { id: res.insertedId.toHexString(), ...payload };
  }

  async duplicateExam(teacherId: string, examId: string) {
    if (!ObjectId.isValid(examId)) throw new NotFoundException('Exam not found');
    const db = await this.mongo.getDb();
    const existing = await db
      .collection(ECOSYSTEM_COLLECTIONS.EXAMS)
      .findOne({ _id: new ObjectId(examId), teacherId });
    if (!existing) throw new NotFoundException('Exam not found');
    const { _id: _omit, ...rest } = existing;
    const now = new Date();
    const copy = {
      ...rest,
      title: `${String(existing.title)} (Copy)`,
      status: 'DRAFT',
      createdAt: now,
      updatedAt: now,
    };
    const res = await db.collection(ECOSYSTEM_COLLECTIONS.EXAMS).insertOne(copy);
    return { id: res.insertedId.toHexString(), ...copy };
  }

  async submitExamAttempt(examId: string, studentId: string, dto: SubmitExamAttemptDto) {
    if (!ObjectId.isValid(examId)) throw new NotFoundException('Exam not found');
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const exam = await db.collection(C.EXAMS).findOne({ _id: new ObjectId(examId) });
    if (!exam) throw new NotFoundException('Exam not found');

    const assigned = Array.isArray(exam.assignedStudentIds)
      ? exam.assignedStudentIds.includes(studentId)
      : false;
    if (!assigned) {
      throw new ForbiddenException('You are not assigned to this teacher examination');
    }

    const contract = await db.collection(C.TEACHING_CONTRACTS).findOne({
      teacherId: exam.teacherId,
      studentId,
      courseId: exam.courseId,
    });

    const answerMap = new Map(dto.answers.map((a) => [a.questionId, a.answer]));
    const sections = Array.isArray(exam.sections)
      ? (exam.sections as Array<Record<string, unknown>>)
      : [];

    let score = 0;
    let maxScore = 0;
    const gradedAnswers: Array<Record<string, unknown>> = [];

    for (const sec of sections) {
      const questions = Array.isArray(sec.questionsSnapshot)
        ? (sec.questionsSnapshot as Array<Record<string, unknown>>)
        : [];
      for (const q of questions) {
        const qid = String(q.id);
        const qMarks = Number(q.marks ?? 1);
        maxScore += qMarks;
        const submitted = answerMap.get(qid);
        const isCorrect = this.evaluateObjectiveAnswer(
          String(q.questionType ?? 'MULTIPLE_CHOICE'),
          q.correctAnswer,
          submitted,
        );
        const marksAwarded = isCorrect ? qMarks : 0;
        score += marksAwarded;
        gradedAnswers.push({
          questionId: qid,
          topic: String(q.topic ?? ''),
          skillCategory: String(q.subject ?? 'GRAMMAR'),
          answer: submitted ?? null,
          isCorrect,
          marksAwarded,
          maxMarks: qMarks,
        });
      }
    }

    const safeMax = Math.max(1, maxScore);
    const percentage = Math.round((score / safeMax) * 100);
    const passed = percentage >= Number(exam.passingScorePercent ?? 60);
    const now = new Date();

    const attemptDoc = {
      examId,
      contractId: contract ? contract._id.toHexString() : '',
      teacherId: String(exam.teacherId),
      studentId,
      courseId: String(exam.courseId),
      answers: gradedAnswers,
      score,
      maxScore: safeMax,
      percentage,
      passed,
      timeSpentSeconds: dto.timeSpentSeconds ?? 0,
      status: 'GRADED',
      teacherFeedback: '',
      // Teacher contract exams respect active contract & never charge duplicate Knowmili diamonds
      diamondDeducted: false,
      submittedAt: now,
      createdAt: now,
    };

    const res = await db.collection(C.EXAM_ATTEMPTS).insertOne(attemptDoc);
    await this.coursesAndAudit.sendNotification({
      userId: String(exam.teacherId),
      actorId: studentId,
      category: 'EXAM_RESULT',
      title: `Exam Completed: ${String(exam.title)} (${percentage}%)`,
      body: `Review results and add personalized feedback.`,
      actionUrl: `/teacher/${String(exam.teacherId)}/exam-results`,
    });

    return { id: res.insertedId.toHexString(), ...attemptDoc };
  }

  private evaluateObjectiveAnswer(
    questionType: string,
    expected: unknown,
    submitted: unknown,
  ): boolean {
    if (submitted === undefined || submitted === null) return false;
    if (questionType === 'MULTIPLE_SELECTION' || questionType === 'SENTENCE_ORDERING') {
      if (!Array.isArray(expected) || !Array.isArray(submitted)) return false;
      if (expected.length !== submitted.length) return false;
      if (questionType === 'MULTIPLE_SELECTION') {
        const a = [...expected].map(String).sort();
        const b = [...submitted].map(String).sort();
        return a.every((v, i) => v === b[i]);
      }
      return expected.every((v, i) => String(v).trim() === String(submitted[i]).trim());
    }
    if (questionType === 'MATCHING') {
      return JSON.stringify(expected) === JSON.stringify(submitted);
    }
    return (
      String(expected ?? '')
        .trim()
        .toLowerCase() ===
      String(submitted ?? '')
        .trim()
        .toLowerCase()
    );
  }

  async reviewExamAttempt(
    attemptId: string,
    teacherId: string,
    actorRole: string,
    dto: ReviewExamAttemptDto,
  ) {
    if (!ObjectId.isValid(attemptId)) throw new NotFoundException('Exam attempt not found');
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const attempt = await db.collection(C.EXAM_ATTEMPTS).findOne({ _id: new ObjectId(attemptId) });
    if (!attempt) throw new NotFoundException('Exam attempt not found');
    if (actorRole !== Role.ADMIN && String(attempt.teacherId) !== teacherId) {
      throw new ForbiddenException('Not authorized to review this exam attempt');
    }

    const maxScore = Math.max(1, Number(attempt.maxScore ?? 100));
    const nextScore =
      dto.adjustedScore !== undefined
        ? Math.min(maxScore, Math.max(0, dto.adjustedScore))
        : Number(attempt.score ?? 0);
    const percentage = Math.round((nextScore / maxScore) * 100);
    const nextStatus = dto.publishResult !== false ? 'PUBLISHED' : 'GRADED';

    await db.collection(C.EXAM_ATTEMPTS).updateOne(
      { _id: attempt._id },
      {
        $set: {
          score: nextScore,
          percentage,
          teacherFeedback: dto.teacherFeedback.trim(),
          status: nextStatus,
          updatedAt: new Date(),
        },
      },
    );

    if (nextStatus === 'PUBLISHED') {
      await this.coursesAndAudit.sendNotification({
        userId: String(attempt.studentId),
        actorId: teacherId,
        category: 'EXAM_RESULT',
        title: `Exam Feedback Published (${percentage}%)`,
        body: dto.teacherFeedback.slice(0, 140),
        actionUrl: `/${String(attempt.studentId)}/dashboard/my-teachers/${String(attempt.contractId)}`,
        sendEmail: true,
      });
    }

    return { id: attemptId, score: nextScore, percentage, status: nextStatus };
  }

  // =========================================================================
  // 18. STUDENT PERFORMANCE & ADVANCED REAL-DATA ANALYTICS
  // =========================================================================

  async getTeacherAnalytics(
    teacherId: string,
    query?: { courseId?: string; studentId?: string; from?: string; to?: string },
  ) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const contractFilter: Record<string, unknown> = { teacherId };
    if (query?.courseId && query.courseId !== 'ALL') contractFilter.courseId = query.courseId;
    if (query?.studentId && query.studentId !== 'ALL') contractFilter.studentId = query.studentId;

    const fromDate = query?.from ? new Date(query.from) : null;
    const toDate = query?.to ? new Date(query.to) : null;
    const inDateWindow = (d: unknown) => {
      if (!(d instanceof Date)) return true;
      if (fromDate && !Number.isNaN(fromDate.getTime()) && d < fromDate) return false;
      if (toDate && !Number.isNaN(toDate.getTime()) && d > toDate) return false;
      return true;
    };

    const [contracts, allAttempts, allSubmissions, allAttendance, allTasks, allClasses] =
      await Promise.all([
        db.collection(C.TEACHING_CONTRACTS).find(contractFilter).toArray(),
        db.collection(C.EXAM_ATTEMPTS).find({ teacherId }).toArray(),
        db.collection(C.ASSIGNMENT_SUBMISSIONS).find({ teacherId }).toArray(),
        db.collection(C.CLASS_ATTENDANCE).find({ teacherId }).toArray(),
        db.collection(C.LEARNING_TASKS).find({ teacherId }).toArray(),
        db.collection(C.LIVE_CLASSES).find({ teacherId }).toArray(),
      ]);

    const contractIds = new Set(contracts.map((c) => c._id.toHexString()));
    const attempts = allAttempts.filter(
      (a) =>
        (!a.contractId || contractIds.has(String(a.contractId))) && inDateWindow(a.submittedAt),
    );
    const submissions = allSubmissions.filter(
      (s) => contractIds.has(String(s.contractId)) && inDateWindow(s.submittedAt ?? s.createdAt),
    );
    const attendance = allAttendance.filter(
      (att) => contractIds.has(String(att.contractId)) && inDateWindow(att.updatedAt),
    );
    const tasks = allTasks.filter((t) => contractIds.has(String(t.contractId)));

    const studentMap = await this.coursesAndAudit.getUserSummaryMap(
      contracts.map((c) => String(c.studentId)),
    );

    // 1. Student Comparison
    const studentComparison = contracts.map((c) => {
      const cid = c._id.toHexString();
      const sid = String(c.studentId);
      const sExams = attempts.filter((a) => String(a.contractId) === cid);
      const sSubs = submissions.filter(
        (s) => String(s.contractId) === cid && typeof s.gradePercentage === 'number',
      );
      const sAtt = attendance.filter((a) => String(a.contractId) === cid);
      const examAvg =
        sExams.length > 0
          ? Math.round(
              sExams.reduce((acc, v) => acc + Number(v.percentage ?? 0), 0) / sExams.length,
            )
          : null;
      const assignAvg =
        sSubs.length > 0
          ? Math.round(
              sSubs.reduce((acc, v) => acc + Number(v.gradePercentage ?? 0), 0) / sSubs.length,
            )
          : null;
      const attPct =
        sAtt.length > 0
          ? Math.round(
              (sAtt.filter((a) => ['PRESENT', 'LATE'].includes(String(a.status))).length /
                sAtt.length) *
                100,
            )
          : null;

      return {
        contractId: cid,
        studentId: sid,
        studentName: studentMap.get(sid)?.displayName ?? 'Student',
        courseId: String(c.courseId),
        courseTitle: String(c.courseTitle ?? c.courseId),
        examAverage: examAvg,
        assignmentAverage: assignAvg,
        attendanceRate: attPct,
        status: String(c.status ?? 'ACTIVE'),
      };
    });

    // 2. Course Performance
    const courseBuckets = new Map<
      string,
      { courseId: string; courseTitle: string; studentCount: number; scores: number[] }
    >();
    for (const row of studentComparison) {
      const cur = courseBuckets.get(row.courseId) ?? {
        courseId: row.courseId,
        courseTitle: row.courseTitle,
        studentCount: 0,
        scores: [],
      };
      cur.studentCount += 1;
      if (row.examAverage !== null) cur.scores.push(row.examAverage);
      if (row.assignmentAverage !== null) cur.scores.push(row.assignmentAverage);
      courseBuckets.set(row.courseId, cur);
    }
    const coursePerformance = Array.from(courseBuckets.values()).map((cb) => ({
      courseId: cb.courseId,
      courseTitle: cb.courseTitle,
      studentCount: cb.studentCount,
      averageScore:
        cb.scores.length > 0
          ? Math.round(cb.scores.reduce((a, b) => a + b, 0) / cb.scores.length)
          : null,
    }));

    // 3. Examination Score Trends
    const examScoreTrends = attempts
      .slice()
      .sort((a, b) => {
        const da = a.submittedAt instanceof Date ? a.submittedAt.getTime() : 0;
        const dbTime = b.submittedAt instanceof Date ? b.submittedAt.getTime() : 0;
        return da - dbTime;
      })
      .map((a) => ({
        attemptId: a._id.toHexString(),
        studentName: studentMap.get(String(a.studentId))?.displayName ?? 'Student',
        courseId: String(a.courseId ?? ''),
        percentage: Number(a.percentage ?? 0),
        date: a.submittedAt instanceof Date ? a.submittedAt.toISOString().slice(0, 10) : '',
      }));

    // 4. Weak Topics & Question-Level Analysis
    const topicAgg = new Map<string, { attempts: number; wrong: number }>();
    const questionAgg = new Map<
      string,
      { questionId: string; topic: string; attempts: number; correct: number }
    >();
    for (const att of attempts) {
      const ans = Array.isArray(att.answers) ? (att.answers as Array<Record<string, unknown>>) : [];
      for (const item of ans) {
        const qid = String(item.questionId ?? '');
        const topic = String(item.topic || item.skillCategory || 'General');
        const t = topicAgg.get(topic) ?? { attempts: 0, wrong: 0 };
        t.attempts += 1;
        if (!item.isCorrect) t.wrong += 1;
        topicAgg.set(topic, t);

        if (qid) {
          const q = questionAgg.get(qid) ?? {
            questionId: qid,
            topic,
            attempts: 0,
            correct: 0,
          };
          q.attempts += 1;
          if (item.isCorrect) q.correct += 1;
          questionAgg.set(qid, q);
        }
      }
    }

    // 5. Real Learning Activity Heatmap (dayKey counts from tasks, submissions, exams, attendance)
    const heatmapMap = new Map<string, number>();
    const bumpDay = (d: unknown) => {
      if (d instanceof Date) {
        const key = d.toISOString().slice(0, 10);
        heatmapMap.set(key, (heatmapMap.get(key) ?? 0) + 1);
      }
    };
    tasks.filter((t) => t.completedAt).forEach((t) => bumpDay(t.completedAt));
    submissions.filter((s) => s.submittedAt).forEach((s) => bumpDay(s.submittedAt));
    attempts.forEach((a) => bumpDay(a.submittedAt));
    attendance.forEach((att) => bumpDay(att.updatedAt));

    const totalContracts = contracts.length;
    const retainedContracts = contracts.filter((c) =>
      ['ACTIVE', 'COMPLETED'].includes(String(c.status)),
    ).length;
    const completedContracts = contracts.filter((c) => c.status === 'COMPLETED').length;

    return {
      hasData: totalContracts > 0,
      summary: {
        totalContracts,
        studentRetentionRate:
          totalContracts > 0 ? Math.round((retainedContracts / totalContracts) * 100) : null,
        courseCompletionRate:
          totalContracts > 0 ? Math.round((completedContracts / totalContracts) * 100) : null,
        attendanceRate:
          attendance.length > 0
            ? Math.round(
                (attendance.filter((a) => ['PRESENT', 'LATE'].includes(String(a.status))).length /
                  attendance.length) *
                  100,
              )
            : null,
        assignmentCompletionRate:
          submissions.length > 0
            ? Math.round(
                (submissions.filter((s) =>
                  ['SUBMITTED', 'UNDER_REVIEW', 'GRADED', 'COMPLETED'].includes(String(s.status)),
                ).length /
                  submissions.length) *
                  100,
              )
            : null,
        teacherWorkload: {
          scheduledClassesCount: allClasses.filter((c) => c.status === 'SCHEDULED').length,
          completedClassesCount: allClasses.filter((c) => c.status === 'COMPLETED').length,
          pendingGradingCount: submissions.filter((s) => s.status === 'SUBMITTED').length,
          activePlansCount: tasks.length,
        },
      },
      studentComparison,
      coursePerformance,
      examScoreTrends,
      weakTopics: Array.from(topicAgg.entries())
        .map(([topic, v]) => ({
          topic,
          attempts: v.attempts,
          wrongCount: v.wrong,
          errorRatePercent: Math.round((v.wrong / v.attempts) * 100),
        }))
        .sort((a, b) => b.errorRatePercent - a.errorRatePercent),
      questionLevelAnalysis: Array.from(questionAgg.values())
        .map((q) => ({
          ...q,
          accuracyPercent: Math.round((q.correct / q.attempts) * 100),
        }))
        .sort((a, b) => a.accuracyPercent - b.accuracyPercent),
      activityHeatmap: Array.from(heatmapMap.entries())
        .map(([day, count]) => ({ day, count }))
        .sort((a, b) => a.day.localeCompare(b.day)),
    };
  }

  async listFullExamPapers(
    teacherId: string,
    paperType?: string,
    countryCode?: string,
    categoryId?: string,
    subCategoryId?: string,
  ) {
    const db = await this.mongo.getDb();
    const filter: Record<string, string> = { teacherId, examKind: 'FULL' };
    if (paperType) filter.paperType = paperType;
    if (countryCode) filter.countryCode = countryCode.trim().toUpperCase();
    if (categoryId) filter.categoryId = categoryId.trim();
    if (subCategoryId) filter.subCategoryId = subCategoryId.trim();
    const docs = await db
      .collection('teacher_full_exam_papers')
      .find(filter)
      .sort({ paperNumber: 1, updatedAt: -1 })
      .toArray();
    return docs.map((doc) =>
      this.mapFullExamPaper(
        doc as Record<string, unknown> & { _id?: { toHexString: () => string } },
      ),
    );
  }

  async saveFullExamPaper(teacherId: string, dto: SavePublicExamPaperDto) {
    const countryCode = dto.countryCode.trim().toUpperCase();
    const categoryId = dto.categoryId.trim();
    const subCategoryId = dto.subCategoryId.trim();
    const paperNumber = Math.max(1, Number(dto.paperNumber) || 1);
    if (!countryCode) throw new BadRequestException('Country is required.');
    if (!categoryId) throw new BadRequestException('Course is required.');
    if (!subCategoryId) throw new BadRequestException('Course sub-category is required.');
    const title = (dto.title ?? '').trim() || `Paper ${paperNumber}`;
    const questions = Array.isArray(dto.questions) ? dto.questions : [];
    if (questions.length === 0) {
      throw new BadRequestException('Add at least one question before saving this paper.');
    }
    for (const [index, question] of questions.entries()) {
      const prompt = String(question.prompt ?? '').trim();
      if (!prompt) throw new BadRequestException(`Question ${index + 1} is required.`);
    }
    const db = await this.mongo.getDb();
    const issuedByName = await this.resolveTeacherName(teacherId);
    const now = new Date();
    const filter = {
      teacherId,
      examKind: 'FULL',
      paperType: dto.paperType,
      countryCode,
      categoryId,
      subCategoryId,
      paperNumber,
    };
    const doc = {
      ...filter,
      issuedByName,
      categoryTitle: (dto.categoryTitle ?? '').trim(),
      subCategoryTitle: (dto.subCategoryTitle ?? '').trim(),
      title,
      instructions: (dto.instructions ?? '').trim(),
      durationMinutes: Math.min(300, Math.max(1, Number(dto.durationMinutes) || 30)),
      passingScore: Math.min(100, Math.max(1, Number(dto.passingScore) || 60)),
      xpReward: Math.max(1, Number(dto.xpReward) || 15),
      status: dto.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
      shuffleQuestions: Boolean(dto.shuffleQuestions),
      showAnswersAfterSubmit: dto.showAnswersAfterSubmit !== false,
      questions,
      updatedAt: now,
    };
    const updated = await db
      .collection('teacher_full_exam_papers')
      .findOneAndUpdate(
        filter,
        { $set: doc, $setOnInsert: { createdAt: now } },
        { upsert: true, returnDocument: 'after' },
      );
    return updated
      ? this.mapFullExamPaper(updated)
      : { ...doc, id: '', createdAt: now.toISOString() };
  }

  async deleteFullExamPaper(teacherId: string, id: string) {
    if (!ObjectId.isValid(id)) throw new NotFoundException('Paper not found.');
    const db = await this.mongo.getDb();
    const result = await db.collection('teacher_full_exam_papers').deleteOne({
      _id: new ObjectId(id),
      teacherId,
    });
    if (result.deletedCount === 0) throw new NotFoundException('Paper not found.');
    return { ok: true };
  }

  private async resolveTeacherName(teacherId: string) {
    const db = await this.mongo.getDb();
    const userDoc = ObjectId.isValid(teacherId)
      ? await db.collection('users').findOne({ _id: new ObjectId(teacherId) })
      : null;
    const profile = await db.collection('teacherProfiles').findOne({ teacherId });
    return (
      String(profile?.fullName ?? profile?.displayName ?? userDoc?.displayName ?? '').trim() ||
      'Teacher'
    );
  }

  private mapFullExamPaper(doc: Record<string, unknown> & { _id?: { toHexString: () => string } }) {
    const paperNumber = Math.max(1, Number(doc.paperNumber) || 1);
    return {
      id: doc._id ? doc._id.toHexString() : '',
      teacherId: String(doc.teacherId ?? ''),
      issuedByName: String(doc.issuedByName ?? 'Teacher'),
      examKind: 'FULL',
      paperType: String(doc.paperType ?? ''),
      countryCode: String(doc.countryCode ?? ''),
      categoryId: String(doc.categoryId ?? ''),
      categoryTitle: String(doc.categoryTitle ?? ''),
      subCategoryId: String(doc.subCategoryId ?? ''),
      subCategoryTitle: String(doc.subCategoryTitle ?? ''),
      paperNumber,
      title: String(doc.title ?? `Paper ${paperNumber}`),
      instructions: String(doc.instructions ?? ''),
      durationMinutes: Math.min(300, Math.max(1, Number(doc.durationMinutes) || 30)),
      passingScore: Math.min(100, Math.max(1, Number(doc.passingScore) || 60)),
      xpReward: Math.max(1, Number(doc.xpReward) || 15),
      status: String(doc.status ?? 'PUBLISHED') === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
      shuffleQuestions: Boolean(doc.shuffleQuestions),
      showAnswersAfterSubmit: doc.showAnswersAfterSubmit !== false,
      questions: Array.isArray(doc.questions) ? doc.questions : [],
      createdAt: doc.createdAt ? new Date(doc.createdAt as string | Date).toISOString() : '',
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt as string | Date).toISOString() : '',
    };
  }

  private isDriveUrl(url: string) {
    return /^https:\/\/(drive|docs)\.google\.com\//i.test(url.trim());
  }

  private isMeetUrl(url: string) {
    return /^https:\/\/meet\.google\.com\//i.test(url.trim());
  }

  private async getClassManagementDoc(teacherId: string) {
    const db = await this.mongo.getDb();
    const existing = await db.collection('teacher_class_management').findOne({ teacherId });
    if (existing) return existing;
    const now = new Date();
    const doc = {
      teacherId,
      googleMeetConnected: false,
      googleAccountEmail: '',
      personalMeetUrl: '',
      documents: [] as Array<Record<string, unknown>>,
      createdAt: now,
      updatedAt: now,
    };
    await db.collection('teacher_class_management').insertOne(doc);
    return doc;
  }

  async getClassManagement(teacherId: string) {
    const doc = await this.getClassManagementDoc(teacherId);
    return {
      teacherId,
      googleMeetConnected: Boolean(doc.googleMeetConnected),
      googleAccountEmail: String(doc.googleAccountEmail ?? ''),
      personalMeetUrl: String(doc.personalMeetUrl ?? ''),
      documents: Array.isArray(doc.documents) ? doc.documents : [],
    };
  }

  async saveClassManagement(teacherId: string, dto: SaveTeacherClassManagementDto) {
    const personalMeetUrl = String(dto.personalMeetUrl ?? '').trim();
    const googleAccountEmail = String(dto.googleAccountEmail ?? '').trim();
    if (personalMeetUrl && !this.isMeetUrl(personalMeetUrl)) {
      throw new BadRequestException(
        'Connect a Google Meet link that starts with https://meet.google.com/',
      );
    }
    const googleMeetConnected = Boolean(
      dto.googleMeetConnected ?? (personalMeetUrl || googleAccountEmail),
    );
    if (googleMeetConnected && !personalMeetUrl) {
      throw new BadRequestException('Connect your personal Google Meet link.');
    }
    const db = await this.mongo.getDb();
    await this.getClassManagementDoc(teacherId);
    await db.collection('teacher_class_management').updateOne(
      { teacherId },
      {
        $set: {
          googleMeetConnected,
          googleAccountEmail,
          personalMeetUrl,
          updatedAt: new Date(),
        },
      },
    );
    return this.getClassManagement(teacherId);
  }

  async saveClassDocument(teacherId: string, dto: SaveTeacherClassDocumentDto) {
    const driveUrl = String(dto.driveUrl ?? '').trim();
    if (!this.isDriveUrl(driveUrl)) {
      throw new BadRequestException('Use a Google Drive or Docs link.');
    }
    const db = await this.mongo.getDb();
    const current = await this.getClassManagementDoc(teacherId);
    const documents = Array.isArray(current.documents) ? [...current.documents] : [];
    const id = dto.id?.trim() || `doc-${Date.now()}-${randomBytes(3).toString('hex')}`;
    const next = {
      id,
      title: dto.title.trim(),
      driveUrl,
      kind: dto.kind,
      audience: dto.audience,
      classDate: String(dto.classDate ?? '').trim(),
      sectionTitle: String(dto.sectionTitle ?? '').trim(),
      updatedAt: new Date().toISOString(),
    };
    const index = documents.findIndex((item) => String((item as { id?: string }).id) === id);
    if (index >= 0) documents[index] = next;
    else documents.unshift(next);
    await db
      .collection('teacher_class_management')
      .updateOne({ teacherId }, { $set: { documents, updatedAt: new Date() } });
    return this.getClassManagement(teacherId);
  }

  async deleteClassDocument(teacherId: string, id: string) {
    const db = await this.mongo.getDb();
    const current = await this.getClassManagementDoc(teacherId);
    const documents = (Array.isArray(current.documents) ? current.documents : []).filter(
      (item) => String((item as { id?: string }).id) !== id,
    );
    await db
      .collection('teacher_class_management')
      .updateOne({ teacherId }, { $set: { documents, updatedAt: new Date() } });
    return this.getClassManagement(teacherId);
  }

  private async resolveClassMeetLink(teacherId: string, providedLink?: string) {
    const trimmed = String(providedLink ?? '').trim();
    if (trimmed) return trimmed;
    const settings = await this.getClassManagementDoc(teacherId);
    if (!settings.googleMeetConnected) return '';
    const token = process.env.GOOGLE_MEET_ACCESS_TOKEN?.trim();
    if (token) {
      try {
        const res = await fetch('https://meet.googleapis.com/v2/spaces', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });
        if (res.ok) {
          const body = (await res.json()) as { meetingUri?: string };
          if (body.meetingUri) return body.meetingUri;
        }
      } catch {
        // Fall back to the teacher's connected personal Meet room.
      }
    }
    return String(settings.personalMeetUrl ?? '').trim();
  }

  private async findClassPresentation(teacherId: string, classDate: string, sectionTitle: string) {
    const settings = await this.getClassManagementDoc(teacherId);
    const documents = Array.isArray(settings.documents) ? settings.documents : [];
    return documents.find((item) => {
      const doc = item as { kind?: string; classDate?: string; sectionTitle?: string };
      if (doc.kind !== 'PRESENTATION') return false;
      if (doc.classDate && doc.classDate !== classDate) return false;
      if (doc.sectionTitle && sectionTitle && doc.sectionTitle !== sectionTitle) return false;
      return true;
    }) as { title?: string; driveUrl?: string } | undefined;
  }

  private async resolveStudentAudience(studentId: string, contract: Record<string, unknown>) {
    const db = await this.mongo.getDb();
    const wallet = await db.collection('user_economy_wallets').findOne({ userId: studentId });
    const planId = String(wallet?.planId ?? wallet?.subscription?.planId ?? 'FREE').toUpperCase();
    const paidHire = Boolean(contract.hireRequestId) && String(contract.status ?? '') === 'ACTIVE';
    if (planId !== 'FREE' || paidHire) return 'PAID';
    return 'FREE';
  }

  private async deliverClassDocuments(input: {
    teacherId: string;
    studentId: string;
    classId: string;
    classDate: string;
    sectionTitle: string;
    contractId: string;
  }) {
    const db = await this.mongo.getDb();
    const settings = await this.getClassManagementDoc(input.teacherId);
    const contract =
      input.contractId && ObjectId.isValid(input.contractId)
        ? await db.collection(ECOSYSTEM_COLLECTIONS.TEACHING_CONTRACTS).findOne({
            _id: new ObjectId(input.contractId),
          })
        : await db.collection(ECOSYSTEM_COLLECTIONS.TEACHING_CONTRACTS).findOne({
            teacherId: input.teacherId,
            studentId: input.studentId,
            status: 'ACTIVE',
          });
    const audience = await this.resolveStudentAudience(input.studentId, contract ?? {});
    const documents = (Array.isArray(settings.documents) ? settings.documents : []).filter(
      (item) => {
        const doc = item as {
          kind?: string;
          audience?: string;
          classDate?: string;
          sectionTitle?: string;
        };
        if (doc.kind !== 'NOTE') return false;
        if (doc.audience && doc.audience !== 'BOTH' && doc.audience !== audience) return false;
        if (doc.classDate && doc.classDate !== input.classDate) return false;
        if (doc.sectionTitle && input.sectionTitle && doc.sectionTitle !== input.sectionTitle)
          return false;
        return true;
      },
    ) as Array<{ id: string; title: string; driveUrl: string; audience: string }>;

    const sent = documents.map((doc) => ({
      id: doc.id,
      title: doc.title,
      driveUrl: doc.driveUrl,
      audience: doc.audience,
      sentAt: new Date().toISOString(),
    }));

    for (const doc of sent) {
      await db.collection('student_class_documents').updateOne(
        { studentId: input.studentId, classId: input.classId, documentId: doc.id },
        {
          $set: {
            studentId: input.studentId,
            teacherId: input.teacherId,
            classId: input.classId,
            documentId: doc.id,
            title: doc.title,
            driveUrl: doc.driveUrl,
            audience: doc.audience,
            classDate: input.classDate,
            updatedAt: new Date(),
          },
          $setOnInsert: { createdAt: new Date() },
        },
        { upsert: true },
      );
      await this.coursesAndAudit.sendNotification({
        userId: input.studentId,
        actorId: input.teacherId,
        category: 'STUDY_MATERIAL',
        title: `Class note: ${doc.title}`,
        body: `Your teacher sent a Drive note for this class: ${doc.driveUrl}`,
        actionUrl: `/${input.studentId}/dashboard/my-teachers`,
        dedupeKey: `cls_doc_${input.classId}_${input.studentId}_${doc.id}`,
      });
    }
    return sent;
  }

  async bookStudentClass(studentId: string, dto: BookTeacherClassDto) {
    if (!ObjectId.isValid(dto.contractId))
      throw new BadRequestException('Choose an active teacher first.');
    const db = await this.mongo.getDb();
    const contract = await db.collection(ECOSYSTEM_COLLECTIONS.TEACHING_CONTRACTS).findOne({
      _id: new ObjectId(dto.contractId),
      studentId,
      status: 'ACTIVE',
    });
    if (!contract) throw new NotFoundException('Active teacher contract not found.');
    const teacherId = String(contract.teacherId);
    const settings = await this.getClassManagementDoc(teacherId);
    if (!settings.googleMeetConnected) {
      throw new BadRequestException('This teacher has not connected Google Meet yet.');
    }
    const start = new Date(`${dto.classDate}T${dto.startTime}:00`);
    const end = new Date(`${dto.classDate}T${dto.endTime}:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      throw new BadRequestException('Choose a valid class date and time.');
    }
    const created = await this.createLiveClass(teacherId, Role.TEACHER, {
      title: dto.title?.trim() || `${String(contract.courseTitle ?? 'Class')} booking`,
      courseId: String(contract.courseId),
      classType: 'PRIVATE_ONE_TO_ONE',
      contractIds: [dto.contractId],
      startTimeUtc: start.toISOString(),
      endTimeUtc: end.toISOString(),
      meetingProvider: 'GOOGLE_MEET',
      meetingLink: '',
      recurrence: 'NONE',
      recurrenceWeeks: 1,
      instructions: dto.sectionTitle?.trim() || '',
    });
    const classId = created.classIds[0];
    if (classId && dto.sectionTitle?.trim()) {
      const presentation = await this.findClassPresentation(
        teacherId,
        dto.classDate,
        dto.sectionTitle.trim(),
      );
      if (presentation?.driveUrl) {
        await db.collection(ECOSYSTEM_COLLECTIONS.LIVE_CLASSES).updateOne(
          { _id: new ObjectId(classId) },
          {
            $set: {
              presentationDriveUrl: presentation.driveUrl,
              presentationTitle: presentation.title ?? '',
              sectionTitle: dto.sectionTitle.trim(),
              updatedAt: new Date(),
            },
          },
        );
      }
      const cls = await db
        .collection(ECOSYSTEM_COLLECTIONS.LIVE_CLASSES)
        .findOne({ _id: new ObjectId(classId) });
      const sentDocuments = await this.deliverClassDocuments({
        teacherId,
        studentId,
        classId,
        classDate: dto.classDate,
        sectionTitle: dto.sectionTitle.trim(),
        contractId: dto.contractId,
      });
      await db
        .collection(ECOSYSTEM_COLLECTIONS.LIVE_CLASSES)
        .updateOne(
          { _id: new ObjectId(classId) },
          { $set: { sentDocuments, sectionTitle: dto.sectionTitle.trim(), updatedAt: new Date() } },
        );
      const meetingLink = String(cls?.meetingLink ?? '');
      await Promise.all([
        this.coursesAndAudit.sendNotification({
          userId: studentId,
          actorId: teacherId,
          category: 'BOOKING',
          title: `Live class booked: ${dto.sectionTitle.trim()}`,
          body: `Your live class on ${dto.classDate} (${dto.startTime}–${dto.endTime}) is confirmed.${meetingLink ? ` Meeting link: ${meetingLink}` : ''}`,
          actionUrl: `/${studentId}/dashboard/my-teachers/${dto.contractId}`,
          sendEmail: true,
        }),
        this.coursesAndAudit.sendNotification({
          userId: teacherId,
          actorId: studentId,
          category: 'BOOKING',
          title: `New class booking: ${dto.sectionTitle.trim()}`,
          body: `A student booked "${dto.sectionTitle.trim()}" on ${dto.classDate} (${dto.startTime}–${dto.endTime}).`,
          actionUrl: `/teacher/${teacherId}/calendar`,
          sendEmail: true,
        }),
      ]);
      return {
        ...created,
        meetingLink,
        sentDocuments,
      };
    }
    const cls = classId
      ? await db
          .collection(ECOSYSTEM_COLLECTIONS.LIVE_CLASSES)
          .findOne({ _id: new ObjectId(classId) })
      : null;
    return {
      ...created,
      meetingLink: String(cls?.meetingLink ?? ''),
      sentDocuments: Array.isArray(cls?.sentDocuments) ? cls?.sentDocuments : [],
    };
  }

  async listStudentClassBookings(studentId: string) {
    const db = await this.mongo.getDb();
    const classes = await db
      .collection(ECOSYSTEM_COLLECTIONS.LIVE_CLASSES)
      .find({ studentIds: studentId, status: { $ne: 'CANCELLED' } })
      .sort({ startTimeUtc: 1 })
      .toArray();
    const documents = await db
      .collection('student_class_documents')
      .find({ studentId })
      .sort({ createdAt: -1 })
      .toArray();
    return {
      classes: classes.map((cls) => ({
        id: cls._id.toHexString(),
        title: String(cls.title ?? ''),
        courseTitle: String(cls.courseTitle ?? ''),
        startTimeUtc: cls.startTimeUtc instanceof Date ? cls.startTimeUtc.toISOString() : '',
        endTimeUtc: cls.endTimeUtc instanceof Date ? cls.endTimeUtc.toISOString() : '',
        meetingLink: String(cls.meetingLink ?? ''),
        presentationDriveUrl: String(cls.presentationDriveUrl ?? ''),
        presentationTitle: String(cls.presentationTitle ?? ''),
        sentDocuments: Array.isArray(cls.sentDocuments) ? cls.sentDocuments : [],
        status: String(cls.status ?? ''),
      })),
      documents: documents.map((doc) => ({
        id: doc._id.toHexString(),
        classId: String(doc.classId ?? ''),
        title: String(doc.title ?? ''),
        driveUrl: String(doc.driveUrl ?? ''),
        classDate: String(doc.classDate ?? ''),
      })),
    };
  }

  private mapTeacherTheory(doc: Record<string, unknown> & { _id?: { toHexString: () => string } }) {
    return {
      id: doc._id ? doc._id.toHexString() : String(doc.id ?? ''),
      teacherId: String(doc.teacherId ?? ''),
      title: String(doc.title ?? ''),
      summary: String(doc.summary ?? ''),
      documentHtml: String(doc.documentHtml ?? ''),
      countryCode: String(doc.countryCode ?? ''),
      categoryId: String(doc.categoryId ?? ''),
      categoryTitle: String(doc.categoryTitle ?? ''),
      subCategoryId: String(doc.subCategoryId ?? ''),
      subCategoryTitle: String(doc.subCategoryTitle ?? ''),
      questionId: String(doc.questionId ?? ''),
      paperTitle: String(doc.paperTitle ?? ''),
      paperType: String(doc.paperType ?? ''),
      status: String(doc.status ?? 'PUBLISHED') === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
      createdAt: doc.createdAt ? new Date(doc.createdAt as string | Date).toISOString() : '',
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt as string | Date).toISOString() : '',
    };
  }

  async listTeacherTheories(teacherId: string) {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('teacher_theory')
      .find({ teacherId })
      .sort({ updatedAt: -1 })
      .toArray();
    return docs.map((doc) =>
      this.mapTeacherTheory(
        doc as Record<string, unknown> & { _id?: { toHexString: () => string } },
      ),
    );
  }

  async getTeacherTheory(teacherId: string, id: string) {
    if (!ObjectId.isValid(id)) throw new NotFoundException('Theory not found.');
    const db = await this.mongo.getDb();
    const doc = await db.collection('teacher_theory').findOne({ _id: new ObjectId(id), teacherId });
    if (!doc) throw new NotFoundException('Theory not found.');
    return this.mapTeacherTheory(doc);
  }

  async saveTeacherTheory(teacherId: string, dto: SaveTeacherTheoryDto) {
    const title = String(dto.title ?? '').trim();
    if (!title) throw new BadRequestException('Theory title is required.');
    const db = await this.mongo.getDb();
    const now = new Date();
    const payload = {
      teacherId,
      title,
      summary: String(dto.summary ?? '').trim(),
      documentHtml: String(dto.documentHtml ?? ''),
      countryCode: String(dto.countryCode ?? '')
        .trim()
        .toUpperCase(),
      categoryId: String(dto.categoryId ?? '').trim(),
      categoryTitle: String(dto.categoryTitle ?? '').trim(),
      subCategoryId: String(dto.subCategoryId ?? '').trim(),
      subCategoryTitle: String(dto.subCategoryTitle ?? '').trim(),
      questionId: String(dto.questionId ?? '').trim(),
      paperTitle: String(dto.paperTitle ?? '').trim(),
      paperType: String(dto.paperType ?? '').trim(),
      status: dto.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
      updatedAt: now,
    };
    if (dto.id && ObjectId.isValid(dto.id)) {
      const existing = await db.collection('teacher_theory').findOne({
        _id: new ObjectId(dto.id),
        teacherId,
      });
      if (!existing) throw new NotFoundException('Theory not found.');
      await db.collection('teacher_theory').updateOne({ _id: existing._id }, { $set: payload });
      const saved = await db.collection('teacher_theory').findOne({ _id: existing._id });
      return this.mapTeacherTheory(saved ?? { ...payload, _id: existing._id });
    }
    const inserted = await db
      .collection('teacher_theory')
      .insertOne({ ...payload, createdAt: now });
    return this.mapTeacherTheory({ ...payload, createdAt: now, _id: inserted.insertedId });
  }

  async deleteTeacherTheory(teacherId: string, id: string) {
    if (!ObjectId.isValid(id)) throw new NotFoundException('Theory not found.');
    const db = await this.mongo.getDb();
    const result = await db
      .collection('teacher_theory')
      .deleteOne({ _id: new ObjectId(id), teacherId });
    if (result.deletedCount === 0) throw new NotFoundException('Theory not found.');
    return { ok: true, id };
  }
}
