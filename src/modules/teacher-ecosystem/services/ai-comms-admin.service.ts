import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ObjectId } from 'mongodb';
import type { EnvConfig } from '@/config/env.schema';
import { MongoService } from '@/infrastructure/mongo/mongo.service';
import { escapeRegex } from '@/common/security/input-sanitizer';
import { Role } from '@/common/types/role.enum';
import { ECOSYSTEM_COLLECTIONS, type ReleaseCourseItem } from '../teacher-ecosystem.types';
import { EcosystemRealtimeService } from '../realtime.service';
import { CoursesAndAuditService } from './courses-and-audit.service';
import { WorkspaceLearningService } from './workspace-learning.service';
import type {
  AdminCommissionConfigDto,
  AdminModerateItemDto,
  AdminProcessPayoutDto,
  AdminResolveRefundDto,
  AdminSubjectRequestDecisionDto,
  AdminVerificationDecisionDto,
  AiAssistantRequestDto,
  CreateAnnouncementDto,
  ReportEntityDto,
  RespondTeacherReviewDto,
  SendMessageDto,
  SubmitTeacherReviewDto,
} from '../dto/teacher-ecosystem.dto';

@Injectable()
export class AiCommsAdminService {
  constructor(
    private readonly mongo: MongoService,
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly coursesAndAudit: CoursesAndAuditService,
    private readonly workspaceService: WorkspaceLearningService,
    private readonly realtime: EcosystemRealtimeService,
  ) {}

  // =========================================================================
  // 19. AI LEARNING ASSISTANT (PRIVACY-SAFE + RULE-BASED FALLBACK)
  // =========================================================================

  getAiStatus() {
    const apiKey = (this.configService.get('AI_PROVIDER_API_KEY', { infer: true }) || '').trim();
    const model = this.configService.get('AI_PROVIDER_MODEL', { infer: true }) || 'gemini-2.5-flash';
    return {
      providerConfigured: Boolean(apiKey),
      mode: apiKey ? 'LIVE_AI_PROVIDER' : 'RULE_BASED_PEDAGOGICAL_ENGINE',
      model: apiKey ? model : 'knowmili-pedagogical-rules-v1',
      requiresTeacherApproval: true,
      privacyProtection: 'Student PII (email, phone, identity) is stripped before any AI prompt.',
    };
  }

  async generateAiRecommendation(
    teacherId: string,
    actorRole: string,
    dto: AiAssistantRequestDto,
  ) {
    const aiStatus = this.getAiStatus();
    let workspaceSummary: Record<string, unknown> | null = null;
    let courseId = dto.courseId ?? 'JLPT_N5';
    let courseTitle = await this.coursesAndAudit.resolveCourseTitle(courseId);

    if (dto.contractId) {
      const ws = await this.workspaceService.getIndividualStudentWorkspace(
        dto.contractId,
        teacherId,
        actorRole,
      );
      courseId = ws.header.courseId;
      courseTitle = ws.header.courseTitle;
      // Privacy rule: strip PII — never include student name, email, or avatar in AI context!
      workspaceSummary = {
        courseId,
        courseTitle,
        remainingDays: ws.header.remainingDays,
        completionPercentage: ws.header.courseCompletionPercentage,
        overallPerformance: ws.analytics.overallPerformance,
        skills: ws.analytics.skills,
        attendancePercentage: ws.analytics.attendancePercentage,
        assignmentCompletionPercentage: ws.analytics.assignmentCompletionPercentage,
        weakTopics: ws.analytics.weakTopics,
        learningStreak: ws.analytics.learningStreak,
      };
    }

    const ruleBased = this.buildRuleBasedDraft(dto, courseId, courseTitle, workspaceSummary);

    const apiKey = (this.configService.get('AI_PROVIDER_API_KEY', { infer: true }) || '').trim();
    if (apiKey) {
      try {
        const model =
          this.configService.get('AI_PROVIDER_MODEL', { infer: true }) || 'gemini-2.5-flash';
        const prompt = `You are a Japanese language & SSW curriculum teaching assistant. Task: ${dto.task}. Course: ${courseTitle}. Topic: ${dto.topic ?? 'General'}. Anonymized metrics: ${JSON.stringify(workspaceSummary ?? {})}. Teacher notes: ${dto.teacherContext ?? ''}. Provide concise, actionable pedagogical guidance.`;
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
            }),
          },
        );
        if (res.ok) {
          const json = (await res.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const aiText = json.candidates?.[0]?.content?.parts?.[0]?.text;
          if (aiText) {
            return {
              ...ruleBased,
              aiStatus,
              narrativeSummary: aiText,
              generatedBy: 'LIVE_AI_PROVIDER',
            };
          }
        }
      } catch {
        // Fallback gracefully to rule-based engine
      }
    }

    return {
      ...ruleBased,
      aiStatus,
      generatedBy: 'RULE_BASED_PEDAGOGICAL_ENGINE',
    };
  }

  private buildRuleBasedDraft(
    dto: AiAssistantRequestDto,
    courseId: string,
    courseTitle: string,
    metrics: Record<string, unknown> | null,
  ) {
    const weakList = Array.isArray(metrics?.weakTopics)
      ? (metrics.weakTopics as Array<{ topic: string; errorRatePercent: number }>)
      : [];
    const topWeak = weakList.slice(0, 3).map((w) => w.topic);
    const focusTopic = dto.topic?.trim() || topWeak[0] || `${courseTitle} Core Grammar & Vocabulary`;
    const overall = typeof metrics?.overallPerformance === 'number' ? metrics.overallPerformance : null;
    const remDays = typeof metrics?.remainingDays === 'number' ? metrics.remainingDays : 45;

    return {
      requiresTeacherApproval: true,
      editableDraft: true,
      task: dto.task,
      courseId,
      courseTitle,
      narrativeSummary:
        overall !== null
          ? `Recorded performance for ${courseTitle} is ${overall}% with ${remDays} days remaining before the target exam. Priority revision topics: ${topWeak.length > 0 ? topWeak.join(', ') : focusTopic}.`
          : `Initial ${courseTitle} diagnostic stage (${remDays} days to target exam). Focus on structured daily drills across ${focusTopic}.`,
      identifiedWeaknesses:
        topWeak.length > 0
          ? topWeak
          : [`${courseTitle} particle & context usage`, 'Listening speed comprehension'],
      suggestedRevisionTopics: [
        focusTopic,
        `${courseTitle} high-frequency vocabulary review`,
        `${courseTitle} timed reading & listening comprehension`,
      ],
      recommendedTeacherActions: [
        `Schedule a 30-minute targeted revision drill on "${focusTopic}"`,
        'Assign 5 targeted practice questions with written grammar explanation',
        'Review daily study task completion pace before next live class',
      ],
      draftLearningPlan: {
        title: `${courseTitle} Personalized Exam Roadmap (Draft)`,
        description: `Teacher-editable 4-week structured study roadmap focused on ${focusTopic}.`,
        objectives: [
          `Master ${focusTopic} with >= 80% accuracy`,
          `Complete weekly ${courseTitle} timed practice sets`,
          'Build consistent daily vocabulary & kanji retention streak',
        ],
        dailyTasksDraft: [
          {
            title: `${courseTitle} Core Vocabulary Drill (25 words)`,
            taskType: 'VOCABULARY_PRACTICE',
            estimatedMinutes: 25,
          },
          {
            title: `Grammar Pattern Practice: ${focusTopic}`,
            taskType: 'GRAMMAR_PRACTICE',
            estimatedMinutes: 30,
          },
          {
            title: `${courseTitle} Listening Shadowing Exercise`,
            taskType: 'LISTENING_EXERCISE',
            estimatedMinutes: 20,
          },
        ],
      },
      draftQuestions: [
        {
          courseId,
          subject: 'GRAMMAR',
          topic: focusTopic,
          difficulty: 'MEDIUM',
          questionType: 'MULTIPLE_CHOICE',
          prompt: `[Draft — ${courseTitle}] Choose the most natural expression for "${focusTopic}": 明日の試験に（　　）、毎日復習しています。`,
          options: [
            { key: 'A', text: 'むけて (mukete)' },
            { key: 'B', text: 'かわりに (kawari ni)' },
            { key: 'C', text: 'せいで (sei de)' },
            { key: 'D', text: 'あまり (amari)' },
          ],
          correctAnswer: 'A',
          explanation: '〜に向けて expresses working actively toward a goal or upcoming event.',
          marks: 2,
        },
        {
          courseId,
          subject: 'VOCABULARY',
          topic: focusTopic,
          difficulty: 'EASY',
          questionType: 'TRUE_OR_FALSE',
          prompt: `[Draft — ${courseTitle}] 「復習（ふくしゅう）」means reviewing material you have already studied.`,
          correctAnswer: 'true',
          explanation: '予習 is preparation beforehand; 復習 is reviewing previously learned lessons.',
          marks: 1,
        },
      ],
      draftProgressReport: {
        title: `${courseTitle} Bi-Weekly Progress Review (Draft)`,
        summary:
          overall !== null
            ? `Student maintains a ${overall}% assessment average in ${courseTitle}. Focus next week on reinforcing ${focusTopic}.`
            : `Student has begun guided preparation in ${courseTitle}. Next milestone focuses on ${focusTopic}.`,
        strengths: ['Consistent engagement with assigned coursework', 'Positive participation in classes'],
        areasToImprove: topWeak.length > 0 ? topWeak : [focusTopic],
        nextSteps: [
          `Complete targeted revision exercises on ${focusTopic}`,
          'Attempt upcoming scheduled practice mock section',
        ],
      },
    };
  }

  // =========================================================================
  // 20. REAL-TIME MESSAGING (AUTHORIZED PARTICIPANTS + SAFETY CONTROLS)
  // =========================================================================

  async listConversations(actorId: string) {
    const db = await this.mongo.getDb();
    const convos = await db
      .collection(ECOSYSTEM_COLLECTIONS.CONVERSATIONS)
      .find({ participantIds: actorId })
      .sort({ lastMessageAt: -1 })
      .toArray();

    const peerIds = convos.map((c) =>
      String(c.teacherId) === actorId ? String(c.studentId) : String(c.teacherId),
    );
    const userMap = await this.coursesAndAudit.getUserSummaryMap(peerIds);

    return {
      conversations: convos.map((c) => {
        const isTeacher = String(c.teacherId) === actorId;
        const peerId = isTeacher ? String(c.studentId) : String(c.teacherId);
        return {
          id: c._id.toHexString(),
          contractId: String(c.contractId ?? ''),
          courseId: String(c.courseId ?? ''),
          courseTitle: String(c.courseTitle ?? ''),
          peer: userMap.get(peerId) ?? {
            id: peerId,
            displayName: isTeacher ? 'Student' : 'Teacher',
            email: '',
            avatarUrl: '',
          },
          peerPresence: this.realtime.getPresence(peerId),
          lastMessageText: String(c.lastMessageText ?? ''),
          lastMessageAt: c.lastMessageAt instanceof Date ? c.lastMessageAt.toISOString() : '',
          unreadCount: isTeacher
            ? Number(c.unreadByTeacher ?? 0)
            : Number(c.unreadByStudent ?? 0),
          isMuted: isTeacher ? Boolean(c.mutedByTeacher) : Boolean(c.mutedByStudent),
          blockedBy: c.blockedBy ?? null,
        };
      }),
    };
  }

  private async assertConversationParticipant(conversationId: string, actorId: string, actorRole: string) {
    if (!ObjectId.isValid(conversationId)) {
      throw new NotFoundException('Conversation not found');
    }
    const db = await this.mongo.getDb();
    const convo = await db
      .collection(ECOSYSTEM_COLLECTIONS.CONVERSATIONS)
      .findOne({ _id: new ObjectId(conversationId) });
    if (!convo) {
      throw new NotFoundException('Conversation not found');
    }
    const participants = Array.isArray(convo.participantIds)
      ? convo.participantIds.map(String)
      : [];
    if (actorRole !== Role.ADMIN && !participants.includes(actorId)) {
      throw new ForbiddenException('You are not a participant in this conversation');
    }
    return convo;
  }

  async listMessages(conversationId: string, actorId: string, actorRole: string, q?: string) {
    const convo = await this.assertConversationParticipant(conversationId, actorId, actorRole);
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const filter: Record<string, unknown> = { conversationId, isDeleted: { $ne: true } };
    if (q && q.trim()) {
      filter.content = new RegExp(escapeRegex(q.trim()), 'i');
    }

    const messages = await db
      .collection(C.MESSAGES)
      .find(filter)
      .sort({ createdAt: 1 })
      .limit(250)
      .toArray();

    // Mark unread messages addressed to actorId as read
    const now = new Date();
    const unreadRes = await db
      .collection(C.MESSAGES)
      .updateMany(
        { conversationId, recipientId: actorId, readAt: null },
        { $set: { readAt: now } },
      );

    const isTeacher = String(convo.teacherId) === actorId;
    await db.collection(C.CONVERSATIONS).updateOne(
      { _id: convo._id },
      { $set: isTeacher ? { unreadByTeacher: 0 } : { unreadByStudent: 0 } },
    );

    if (unreadRes.modifiedCount > 0) {
      const peerId = isTeacher ? String(convo.studentId) : String(convo.teacherId);
      this.realtime.emitToUsers([peerId], 'message.read', {
        conversationId,
        readerId: actorId,
        readAt: now.toISOString(),
      });
    }

    return {
      conversation: { id: convo._id.toHexString(), ...convo },
      messages: messages.map((m) => ({
        id: m._id.toHexString(),
        ...m,
        createdAt: m.createdAt instanceof Date ? m.createdAt.toISOString() : '',
        readAt: m.readAt instanceof Date ? m.readAt.toISOString() : null,
      })),
    };
  }

  async sendMessage(actorId: string, actorRole: string, dto: SendMessageDto) {
    const convo = await this.assertConversationParticipant(
      dto.conversationId,
      actorId,
      actorRole,
    );
    if (convo.blockedBy) {
      throw new ForbiddenException(
        'Messaging in this conversation has been paused due to a safety block.',
      );
    }

    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const isTeacher = String(convo.teacherId) === actorId;
    const recipientId = isTeacher ? String(convo.studentId) : String(convo.teacherId);
    const now = new Date();

    let replyPreview: Record<string, unknown> | null = null;
    if (dto.replyToMessageId && ObjectId.isValid(dto.replyToMessageId)) {
      const parent = await db
        .collection(C.MESSAGES)
        .findOne({ _id: new ObjectId(dto.replyToMessageId), conversationId: dto.conversationId });
      if (parent) {
        replyPreview = {
          id: parent._id.toHexString(),
          content: String(parent.content ?? '').slice(0, 120),
          senderId: String(parent.senderId ?? ''),
        };
      }
    }

    const msgDoc = {
      conversationId: dto.conversationId,
      senderId: actorId,
      senderRole: actorRole,
      recipientId,
      messageType: dto.messageType ?? 'TEXT',
      content: dto.content.trim(),
      attachments: dto.attachments ?? [],
      replyToMessageId: dto.replyToMessageId ?? null,
      replyPreview,
      readAt: null,
      isDeleted: false,
      createdAt: now,
    };

    const res = await db.collection(C.MESSAGES).insertOne(msgDoc);
    const messageId = res.insertedId.toHexString();

    await db.collection(C.CONVERSATIONS).updateOne(
      { _id: convo._id },
      {
        $set: {
          lastMessageText: msgDoc.content.slice(0, 140) || `[${msgDoc.messageType}]`,
          lastMessageAt: now,
          updatedAt: now,
        },
        $inc: isTeacher ? { unreadByStudent: 1 } : { unreadByTeacher: 1 },
      },
    );

    const payloadMsg = {
      id: messageId,
      ...msgDoc,
      createdAt: now.toISOString(),
    };

    this.realtime.emitToUsers([recipientId, actorId], 'message.new', {
      conversationId: dto.conversationId,
      message: payloadMsg,
    });

    const recipientMuted = isTeacher
      ? Boolean(convo.mutedByStudent)
      : Boolean(convo.mutedByTeacher);
    if (!recipientMuted) {
      await this.coursesAndAudit.sendNotification({
        userId: recipientId,
        actorId,
        category: 'NEW_MESSAGE',
        title: `New Message in ${String(convo.courseTitle ?? 'Course')}`,
        body: msgDoc.content.slice(0, 120),
        actionUrl:
          isTeacher
            ? `/${recipientId}/dashboard/my-teachers/${String(convo.contractId)}`
            : `/teacher/${recipientId}/messages?c=${dto.conversationId}`,
      });
    }

    return payloadMsg;
  }

  async sendTyping(conversationId: string, actorId: string, actorRole: string, isTyping: boolean) {
    const convo = await this.assertConversationParticipant(conversationId, actorId, actorRole);
    const peerId =
      String(convo.teacherId) === actorId ? String(convo.studentId) : String(convo.teacherId);
    this.realtime.emitToUsers([peerId], 'conversation.typing', {
      conversationId,
      userId: actorId,
      isTyping,
    });
    return { sent: true };
  }

  async toggleConversationControls(
    conversationId: string,
    actorId: string,
    actorRole: string,
    action: 'MUTE' | 'UNMUTE' | 'BLOCK' | 'UNBLOCK',
  ) {
    const convo = await this.assertConversationParticipant(conversationId, actorId, actorRole);
    const db = await this.mongo.getDb();
    const isTeacher = String(convo.teacherId) === actorId;
    const patch: Record<string, unknown> = { updatedAt: new Date() };

    if (action === 'MUTE' || action === 'UNMUTE') {
      patch[isTeacher ? 'mutedByTeacher' : 'mutedByStudent'] = action === 'MUTE';
    } else if (action === 'BLOCK') {
      patch.blockedBy = actorId;
    } else if (action === 'UNBLOCK' && convo.blockedBy === actorId) {
      patch.blockedBy = null;
    }

    await db
      .collection(ECOSYSTEM_COLLECTIONS.CONVERSATIONS)
      .updateOne({ _id: convo._id }, { $set: patch });
    return { conversationId, ...patch };
  }

  // =========================================================================
  // 21. ANNOUNCEMENTS & NOTIFICATIONS
  // =========================================================================

  async listTeacherAnnouncements(teacherId: string) {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection(ECOSYSTEM_COLLECTIONS.TEACHER_ANNOUNCEMENTS)
      .find({ teacherId })
      .sort({ createdAt: -1 })
      .toArray();
    return { announcements: docs.map((d) => ({ id: d._id.toHexString(), ...d })) };
  }

  async createTeacherAnnouncement(teacherId: string, dto: CreateAnnouncementDto) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const contractFilter: Record<string, unknown> = {
      teacherId,
      status: { $in: ['ACTIVE', 'NEEDS_ATTENTION'] },
    };
    if (dto.courseId && dto.courseId !== 'ALL') {
      contractFilter.courseId = dto.courseId;
    }
    const contracts = await db.collection(C.TEACHING_CONTRACTS).find(contractFilter).toArray();
    const studentIds = Array.from(new Set(contracts.map((c) => String(c.studentId))));

    const now = new Date();
    const doc = {
      teacherId,
      courseId: dto.courseId ?? 'ALL',
      title: dto.title.trim(),
      body: dto.body.trim(),
      recipientCount: studentIds.length,
      createdAt: now,
    };
    const res = await db.collection(C.TEACHER_ANNOUNCEMENTS).insertOne(doc);
    const annId = res.insertedId.toHexString();

    for (const sid of studentIds) {
      await this.coursesAndAudit.sendNotification({
        userId: sid,
        actorId: teacherId,
        category: 'ANNOUNCEMENT',
        title: `Teacher Announcement: ${doc.title}`,
        body: doc.body.slice(0, 180),
        actionUrl: `/${sid}/dashboard/my-teachers`,
        dedupeKey: `t_ann_${annId}_${sid}`,
        sendEmail: true,
      });
    }

    return { id: annId, ...doc };
  }

  async listNotifications(userId: string) {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection(ECOSYSTEM_COLLECTIONS.NOTIFICATIONS)
      .find({ userId })
      .sort({ createdAt: -1 })
      .limit(80)
      .toArray();
    const unreadCount = docs.filter((d) => !d.isRead).length;
    return {
      unreadCount,
      notifications: docs.map((d) => ({
        id: d._id.toHexString(),
        ...d,
        createdAt: d.createdAt instanceof Date ? d.createdAt.toISOString() : '',
      })),
    };
  }

  async markNotificationRead(userId: string, notificationId: string) {
    if (!ObjectId.isValid(notificationId)) return { updated: false };
    const db = await this.mongo.getDb();
    await db
      .collection(ECOSYSTEM_COLLECTIONS.NOTIFICATIONS)
      .updateOne(
        { _id: new ObjectId(notificationId), userId },
        { $set: { isRead: true, readAt: new Date() } },
      );
    return { updated: true };
  }

  async markAllNotificationsRead(userId: string) {
    const db = await this.mongo.getDb();
    const res = await db
      .collection(ECOSYSTEM_COLLECTIONS.NOTIFICATIONS)
      .updateMany({ userId, isRead: false }, { $set: { isRead: true, readAt: new Date() } });
    return { markedReadCount: res.modifiedCount };
  }

  // =========================================================================
  // 24. VERIFIED TEACHER REVIEWS & RATINGS
  // =========================================================================

  async submitVerifiedReview(studentId: string, dto: SubmitTeacherReviewDto) {
    if (!dto.contractId) {
      return this.submitProfileReview(studentId, dto);
    }
    const contract = await this.coursesAndAudit.assertStudentOwnsContract(
      dto.contractId,
      studentId,
    );
    if (!['ACTIVE', 'COMPLETED'].includes(String(contract.status))) {
      throw new BadRequestException(
        'Reviews can only be submitted for active or completed verified teaching contracts.',
      );
    }

    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const dup = await db
      .collection(C.TEACHER_REVIEWS)
      .findOne({ contractId: dto.contractId, studentId });
    if (dup) {
      throw new ConflictException('You have already submitted a verified review for this contract');
    }

    const teacherId = String(contract.teacherId);
    const now = new Date();
    const reviewDoc = {
      contractId: dto.contractId,
      studentId,
      teacherId,
      courseId: String(contract.courseId),
      courseTitle: String(contract.courseTitle ?? contract.courseId),
      overallRating: dto.overallRating,
      teachingQualityRating: dto.teachingQualityRating,
      communicationRating: dto.communicationRating,
      organizationRating: dto.organizationRating,
      comment: dto.comment.trim(),
      teacherResponse: '',
      teacherRespondedAt: null,
      status: 'PUBLISHED',
      isVerifiedEngagement: true,
      createdAt: now,
      updatedAt: now,
    };

    const res = await db.collection(C.TEACHER_REVIEWS).insertOne(reviewDoc);
    await this.recalculateTeacherRatingStats(teacherId);

    await this.coursesAndAudit.sendNotification({
      userId: teacherId,
      actorId: studentId,
      category: 'REVIEWS',
      title: `New ${dto.overallRating}-star review received`,
      body: `A student left a verified review on your Knowmili teacher profile: "${dto.comment.trim().slice(0, 140)}"`,
      actionUrl: `/teacher/${teacherId}/reviews`,
      sendEmail: true,
    });

    return { id: res.insertedId.toHexString(), ...reviewDoc };
  }

  private async submitProfileReview(studentId: string, dto: SubmitTeacherReviewDto) {
    const teacherId = String(dto.teacherId ?? '').trim();
    if (!teacherId) {
      throw new BadRequestException('Choose a teacher before leaving a review');
    }
    if (teacherId === studentId) {
      throw new ForbiddenException('You cannot review your own teacher profile');
    }
    if (dto.comment.trim().length < 10) {
      throw new BadRequestException('Write at least 10 characters about this teacher');
    }

    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const profile = await db.collection(C.TEACHER_PROFILES).findOne({
      userId: teacherId,
      isDeactivated: { $ne: true },
    });
    if (!profile) {
      throw new NotFoundException('Teacher profile not found');
    }

    const contractId = `profile:${teacherId}`;
    const dup = await db.collection(C.TEACHER_REVIEWS).findOne({ contractId, studentId });
    if (dup) {
      throw new ConflictException('You have already reviewed this teacher');
    }

    const now = new Date();
    const reviewDoc = {
      contractId,
      studentId,
      teacherId,
      courseId: '',
      courseTitle: 'Teacher profile',
      overallRating: dto.overallRating,
      teachingQualityRating: dto.teachingQualityRating,
      communicationRating: dto.communicationRating,
      organizationRating: dto.organizationRating,
      comment: dto.comment.trim(),
      teacherResponse: '',
      teacherRespondedAt: null,
      status: 'PUBLISHED',
      isVerifiedEngagement: false,
      createdAt: now,
      updatedAt: now,
    };

    const res = await db.collection(C.TEACHER_REVIEWS).insertOne(reviewDoc);
    await this.recalculateTeacherRatingStats(teacherId);
    await this.coursesAndAudit.sendNotification({
      userId: teacherId,
      actorId: studentId,
      category: 'REVIEWS',
      title: `New ${dto.overallRating}-star profile review`,
      body: `A learner reviewed your Knowmili teacher profile: "${dto.comment.trim().slice(0, 140)}"`,
      actionUrl: `/teacher/${teacherId}/reviews`,
      sendEmail: true,
    });
    return { id: res.insertedId.toHexString(), ...reviewDoc };
  }

  async respondToTeacherReview(
    teacherId: string,
    reviewId: string,
    dto: RespondTeacherReviewDto,
  ) {
    if (!ObjectId.isValid(reviewId)) throw new NotFoundException('Review not found');
    const db = await this.mongo.getDb();
    const rev = await db
      .collection(ECOSYSTEM_COLLECTIONS.TEACHER_REVIEWS)
      .findOne({ _id: new ObjectId(reviewId), teacherId });
    if (!rev) throw new NotFoundException('Review not found');

    const now = new Date();
    await db.collection(ECOSYSTEM_COLLECTIONS.TEACHER_REVIEWS).updateOne(
      { _id: rev._id },
      {
        $set: {
          teacherResponse: dto.response.trim(),
          teacherRespondedAt: now,
          updatedAt: now,
        },
      },
    );
    if (rev.studentId) {
      await this.coursesAndAudit.sendNotification({
        userId: String(rev.studentId),
        actorId: teacherId,
        category: 'REVIEWS',
        title: 'Your teacher replied to your review',
        body: `Your teacher responded to your review: "${dto.response.trim().slice(0, 140)}"`,
        actionUrl: `/teachers/${teacherId}`,
        sendEmail: true,
      });
    }
    return { id: reviewId, teacherResponse: dto.response.trim(), teacherRespondedAt: now };
  }

  async listTeacherReviews(teacherId: string) {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection(ECOSYSTEM_COLLECTIONS.TEACHER_REVIEWS)
      .find({ teacherId, status: { $in: ['PUBLISHED', 'REPORTED'] } })
      .sort({ createdAt: -1 })
      .toArray();
    const studentMap = await this.coursesAndAudit.getUserSummaryMap(
      docs.map((d) => String(d.studentId)),
    );
    return {
      reviews: docs.map((d) => ({
        id: d._id.toHexString(),
        ...d,
        studentName: studentMap.get(String(d.studentId))?.displayName ?? 'Verified Student',
      })),
    };
  }

  private async recalculateTeacherRatingStats(teacherId: string): Promise<void> {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const published = await db
      .collection(C.TEACHER_REVIEWS)
      .find({ teacherId, status: 'PUBLISHED' })
      .toArray();

    const count = published.length;
    const avg = (key: string) =>
      count > 0
        ? Number(
            (
              published.reduce((sum, r) => sum + Number(r[key] ?? 5), 0) / count
            ).toFixed(2),
          )
        : 0;

    await db.collection(C.TEACHER_PROFILES).updateOne(
      { userId: teacherId },
      {
        $set: {
          ratingCount: count,
          ratingAverage: avg('overallRating'),
          teachingQualityAvg: avg('teachingQualityRating'),
          communicationAvg: avg('communicationRating'),
          organizationAvg: avg('organizationRating'),
          updatedAt: new Date(),
        },
      },
    );
  }

  // =========================================================================
  // 26. SAFETY REPORTING & INTERNAL ADMINISTRATION
  // =========================================================================

  async submitSafetyReport(actorId: string, actorRole: string, dto: ReportEntityDto) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const now = new Date();

    if (dto.targetType === 'CONTRACT_DISPUTE') {
      const res = await db.collection(C.DISPUTES).insertOne({
        reporterId: actorId,
        reporterRole: actorRole,
        contractId: dto.targetId,
        reason: dto.reason.trim(),
        status: 'OPEN',
        resolutionNote: '',
        createdAt: now,
        updatedAt: now,
      });
      return { id: res.insertedId.toHexString(), kind: 'DISPUTE', status: 'OPEN' };
    }

    if (dto.targetType === 'REVIEW' && ObjectId.isValid(dto.targetId)) {
      await db
        .collection(C.TEACHER_REVIEWS)
        .updateOne(
          { _id: new ObjectId(dto.targetId) },
          { $set: { status: 'REPORTED', reportReason: dto.reason.trim(), updatedAt: now } },
        );
    }

    const res = await db.collection(C.USER_REPORTS).insertOne({
      reporterId: actorId,
      reporterRole: actorRole,
      targetType: dto.targetType,
      targetId: dto.targetId,
      reason: dto.reason.trim(),
      status: 'OPEN',
      resolutionNote: '',
      createdAt: now,
      updatedAt: now,
    });
    return { id: res.insertedId.toHexString(), kind: 'REPORT', status: 'OPEN' };
  }

  async getAdminOperationsDashboard() {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;

    const [
      config,
      profiles,
      verifications,
      contracts,
      payments,
      payouts,
      refunds,
      reports,
      disputes,
      reviews,
      auditLogs,
      subjectRequests,
    ] = await Promise.all([
      this.coursesAndAudit.getPlatformConfig(),
      db.collection(C.TEACHER_PROFILES).find({}).sort({ createdAt: -1 }).toArray(),
      db.collection(C.TEACHER_VERIFICATIONS).find({}).sort({ submittedAt: -1 }).limit(50).toArray(),
      db.collection(C.TEACHING_CONTRACTS).find({}).sort({ createdAt: -1 }).limit(100).toArray(),
      db.collection(C.PAYMENTS).find({}).sort({ createdAt: -1 }).limit(100).toArray(),
      db.collection(C.TEACHER_PAYOUTS).find({}).sort({ createdAt: -1 }).limit(100).toArray(),
      db.collection(C.REFUND_REQUESTS).find({}).sort({ createdAt: -1 }).limit(50).toArray(),
      db.collection(C.USER_REPORTS).find({}).sort({ createdAt: -1 }).limit(50).toArray(),
      db.collection(C.DISPUTES).find({}).sort({ createdAt: -1 }).limit(50).toArray(),
      db.collection(C.TEACHER_REVIEWS).find({}).sort({ createdAt: -1 }).limit(50).toArray(),
      db.collection(C.AUDIT_LOGS).find({}).sort({ createdAt: -1 }).limit(80).toArray(),
      db.collection(C.TEACHER_SUBJECT_REQUESTS).find({}).sort({ createdAt: -1 }).limit(80).toArray(),
    ]);

    const allUserIds = Array.from(
      new Set([
        ...profiles.map((p) => String(p.userId)),
        ...verifications.map((v) => String(v.teacherId)),
        ...contracts.flatMap((c) => [String(c.teacherId), String(c.studentId)]),
        ...payouts.map((po) => String(po.teacherId)),
        ...subjectRequests.map((sr) => String(sr.teacherId)),
      ]),
    );
    const userMap = await this.coursesAndAudit.getUserSummaryMap(allUserIds);

    const succeededPayments = payments.filter((p) => p.status === 'SUCCEEDED');
    const totalGrossVolume = succeededPayments.reduce((s, p) => s + Number(p.grossAmount ?? 0), 0);
    const totalPlatformCommission = succeededPayments.reduce(
      (s, p) => s + Number(p.commissionAmount ?? 0),
      0,
    );

    return {
      config,
      analytics: {
        totalTeachers: profiles.length,
        verifiedTeachers: profiles.filter((p) => p.isVerified).length,
        pendingVerifications: verifications.filter((v) => v.status === 'PENDING').length,
        activeContracts: contracts.filter((c) => c.status === 'ACTIVE').length,
        totalContracts: contracts.length,
        totalGrossVolume,
        totalPlatformCommission,
        pendingPayoutsCount: payouts.filter((po) => po.status === 'REQUESTED').length,
        pendingRefundsCount: refunds.filter((r) => r.status === 'PENDING').length,
        openDisputesCount:
          disputes.filter((d) => d.status === 'OPEN').length +
          reports.filter((rp) => rp.status === 'OPEN').length,
      },
      verifications: verifications.map((v) => ({
        id: v._id.toHexString(),
        ...v,
        teacher: userMap.get(String(v.teacherId)) ?? null,
      })),
      teachers: profiles.map((p) => ({
        id: p._id.toHexString(),
        ...p,
      })),
      contracts: contracts.map((c) => ({
        id: c._id.toHexString(),
        ...c,
        teacher: userMap.get(String(c.teacherId)) ?? null,
        student: userMap.get(String(c.studentId)) ?? null,
      })),
      payments: payments.map((p) => ({ id: p._id.toHexString(), ...p })),
      payouts: payouts.map((po) => ({
        id: po._id.toHexString(),
        ...po,
        teacher: userMap.get(String(po.teacherId)) ?? null,
      })),
      refunds: refunds.map((r) => ({ id: r._id.toHexString(), ...r })),
      reports: reports.map((rp) => ({ id: rp._id.toHexString(), ...rp })),
      disputes: disputes.map((d) => ({ id: d._id.toHexString(), ...d })),
      reviews: reviews.map((rv) => ({ id: rv._id.toHexString(), ...rv })),
      auditLogs: auditLogs.map((al) => ({ id: al._id.toHexString(), ...al })),
      subjectRequests: subjectRequests.map((sr) => ({
        id: sr._id.toHexString(),
        ...sr,
        teacher: userMap.get(String(sr.teacherId)) ?? null,
      })),
    };
  }

  async adminDecideSubjectRequest(
    adminId: string,
    requestId: string,
    dto: AdminSubjectRequestDecisionDto,
  ) {
    if (!ObjectId.isValid(requestId)) {
      throw new NotFoundException('Subject request not found');
    }
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const existing = await db
      .collection(C.TEACHER_SUBJECT_REQUESTS)
      .findOne({ _id: new ObjectId(requestId) });
    if (!existing) {
      throw new NotFoundException('Subject request not found');
    }
    const now = new Date();
    await db.collection(C.TEACHER_SUBJECT_REQUESTS).updateOne(
      { _id: existing._id },
      {
        $set: {
          status: dto.status,
          adminNote: dto.adminNote ?? '',
          reviewedBy: adminId,
          reviewedAt: now,
          updatedAt: now,
        },
      },
    );
    await this.coursesAndAudit.recordAudit({
      actorId: adminId,
      actorRole: Role.ADMIN,
      action: 'TEACHER_SUBJECT_REQUEST_DECIDED',
      entityType: 'teacherSubjectRequest',
      entityId: requestId,
      label: `Subject request ${dto.status}`,
    });
    if (existing.teacherId) {
      await this.coursesAndAudit.sendNotification({
        userId: String(existing.teacherId),
        actorId: adminId,
        category: 'SUBJECT_REQUEST',
        title: `Subject request ${dto.status.toLowerCase()}: ${String(existing.subjectName ?? '')}`,
        body: dto.adminNote
          ? `Your subject request for "${String(existing.subjectName ?? '')}" was ${dto.status.toLowerCase()}. Note: ${dto.adminNote}`
          : `Your subject request for "${String(existing.subjectName ?? '')}" was ${dto.status.toLowerCase()} by Knowmili administration.`,
        actionUrl: `/teacher/${String(existing.teacherId)}/courses`,
        sendEmail: true,
      });
    }
    return { id: requestId, status: dto.status };
  }

  async adminDecideVerification(
    adminId: string,
    verificationId: string,
    dto: AdminVerificationDecisionDto,
  ) {
    if (!ObjectId.isValid(verificationId)) {
      throw new NotFoundException('Verification submission not found');
    }
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const ver = await db
      .collection(C.TEACHER_VERIFICATIONS)
      .findOne({ _id: new ObjectId(verificationId) });
    if (!ver) throw new NotFoundException('Verification submission not found');

    const now = new Date();
    const approved = dto.status === 'APPROVED';

    await db.collection(C.TEACHER_VERIFICATIONS).updateOne(
      { _id: ver._id },
      {
        $set: {
          status: dto.status,
          rejectionReason: approved ? '' : dto.rejectionReason ?? '',
          reviewedBy: adminId,
          reviewedAt: now,
          updatedAt: now,
        },
      },
    );

    const teacherId = String(ver.teacherId);
    await db.collection(C.TEACHER_PROFILES).updateOne(
      { userId: teacherId },
      {
        $set: {
          isVerified: approved,
          verificationStatus: dto.status,
          updatedAt: now,
        },
      },
    );

    // If unapproved/rejected, unpublish any paid packages automatically
    if (!approved) {
      await db.collection(C.TEACHER_PACKAGES).updateMany(
        { teacherId, price: { $gt: 0 }, status: 'PUBLISHED' },
        { $set: { status: 'UNPUBLISHED', updatedAt: now } },
      );
    }

    await this.coursesAndAudit.sendNotification({
      userId: teacherId,
      actorId: adminId,
      category: 'VERIFICATION_UPDATE',
      title: approved
        ? 'Teacher Verification Approved!'
        : `Teacher Verification Status: ${dto.status}`,
      body: approved
        ? 'Your credentials are verified. You can now publish paid teaching packages in the Knowmili Marketplace!'
        : dto.rejectionReason || 'Please review your verification submission in Teacher Dashboard.',
      actionUrl: `/teacher/${teacherId}/verification`,
      sendEmail: true,
    });

    await this.coursesAndAudit.recordAudit({
      actorId: adminId,
      actorRole: Role.ADMIN,
      action: `ADMIN_TEACHER_VERIFICATION_${dto.status}`,
      entityType: 'teacherVerification',
      entityId: verificationId,
      label: `Teacher ${teacherId} verification -> ${dto.status}`,
    });

    return { id: verificationId, teacherId, status: dto.status, isVerified: approved };
  }

  async adminUpdateCommissionConfig(adminId: string, dto: AdminCommissionConfigDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const patch: Record<string, unknown> = {
      defaultCommissionPercent: dto.defaultCommissionPercent,
      updatedAt: now,
    };
    if (dto.payoutHoldDays !== undefined) patch.payoutHoldDays = dto.payoutHoldDays;
    if (dto.minWithdrawalJpy !== undefined) patch.minWithdrawalJpy = dto.minWithdrawalJpy;
    if (dto.minWithdrawalUsd !== undefined) patch.minWithdrawalUsd = dto.minWithdrawalUsd;
    if (dto.extraSswCategories !== undefined) {
      patch.extraSswCategories = dto.extraSswCategories.map(
        (c): ReleaseCourseItem => ({
          courseId: String(c.courseId ?? ''),
          code: String(c.code ?? c.courseId ?? ''),
          title: String(c.title ?? ''),
          japaneseTitle: String(c.japaneseTitle ?? ''),
          category: 'SSW',
          level: String(c.level ?? 'SSW-1'),
          description: String(c.description ?? ''),
          enabled: c.enabled !== false,
        }),
      );
    }

    await db
      .collection(ECOSYSTEM_COLLECTIONS.PLATFORM_CONFIG)
      .updateOne({ key: 'GLOBAL' }, { $set: patch }, { upsert: true });

    await this.coursesAndAudit.recordAudit({
      actorId: adminId,
      actorRole: Role.ADMIN,
      action: 'ADMIN_UPDATE_MARKETPLACE_COMMISSION',
      entityType: 'platformMarketplaceConfig',
      entityId: 'GLOBAL',
      label: `Set platform commission to ${dto.defaultCommissionPercent}%`,
    });

    return this.coursesAndAudit.getPlatformConfig();
  }

  async adminProcessPayout(adminId: string, payoutId: string, dto: AdminProcessPayoutDto) {
    if (!ObjectId.isValid(payoutId)) throw new NotFoundException('Payout request not found');
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const po = await db.collection(C.TEACHER_PAYOUTS).findOne({ _id: new ObjectId(payoutId) });
    if (!po) throw new NotFoundException('Payout request not found');

    const now = new Date();
    await db.collection(C.TEACHER_PAYOUTS).updateOne(
      { _id: po._id },
      {
        $set: {
          status: dto.status,
          adminNote: dto.adminNote ?? '',
          processedBy: adminId,
          ...(dto.status === 'COMPLETED' || dto.status === 'REJECTED'
            ? { processedAt: now }
            : {}),
          updatedAt: now,
        },
      },
    );

    if (dto.status === 'COMPLETED' || dto.status === 'REJECTED') {
      await db.collection(C.FINANCIAL_LEDGER).insertOne({
        entryType: dto.status === 'COMPLETED' ? 'PAYOUT_COMPLETED' : 'PAYOUT_REVERSED',
        teacherId: String(po.teacherId),
        payoutId,
        currency: String(po.currency ?? 'JPY'),
        amount: Number(po.amount ?? 0),
        direction: dto.status === 'COMPLETED' ? 'DEBIT' : 'CREDIT',
        balanceBucket: 'AVAILABLE',
        description: `Admin marked payout ${String(po.payoutRef)} as ${dto.status}`,
        createdAt: now,
      });

      await this.coursesAndAudit.sendNotification({
        userId: String(po.teacherId),
        actorId: adminId,
        category: 'PAYOUT_UPDATE',
        title: `Withdrawal ${String(po.payoutRef)}: ${dto.status}`,
        body: dto.adminNote || `Your payout request has been updated to ${dto.status}.`,
        actionUrl: `/teacher/${String(po.teacherId)}/withdrawals`,
        sendEmail: true,
      });
    }

    await this.coursesAndAudit.recordAudit({
      actorId: adminId,
      actorRole: Role.ADMIN,
      action: `ADMIN_PAYOUT_${dto.status}`,
      entityType: 'teacherPayout',
      entityId: payoutId,
    });

    return { id: payoutId, status: dto.status };
  }

  async adminResolveRefund(adminId: string, refundId: string, dto: AdminResolveRefundDto) {
    if (!ObjectId.isValid(refundId)) throw new NotFoundException('Refund request not found');
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const rf = await db.collection(C.REFUND_REQUESTS).findOne({ _id: new ObjectId(refundId) });
    if (!rf) throw new NotFoundException('Refund request not found');
    if (rf.status !== 'PENDING') {
      throw new BadRequestException('Refund request has already been resolved');
    }

    const now = new Date();
    const approvedAmt =
      dto.status === 'APPROVED'
        ? Math.min(
            Number(rf.requestedAmount),
            dto.approvedAmount ?? Number(rf.requestedAmount),
          )
        : 0;

    await db.collection(C.REFUND_REQUESTS).updateOne(
      { _id: rf._id },
      {
        $set: {
          status: dto.status,
          approvedAmount: approvedAmt,
          adminResolutionNote: dto.adminResolutionNote ?? '',
          resolvedBy: adminId,
          resolvedAt: now,
          updatedAt: now,
        },
      },
    );

    if (dto.status === 'APPROVED' && ObjectId.isValid(String(rf.paymentId))) {
      const payment = await db
        .collection(C.PAYMENTS)
        .findOne({ _id: new ObjectId(String(rf.paymentId)) });
      if (payment) {
        const isFull = approvedAmt >= Number(payment.grossAmount);
        await db.collection(C.PAYMENTS).updateOne(
          { _id: payment._id },
          { $set: { status: isFull ? 'REFUNDED' : 'PARTIALLY_REFUNDED', updatedAt: now } },
        );
        const rate = Number(payment.commissionRatePercent ?? 20);
        const teacherShareDeduction = Math.round(approvedAmt * ((100 - rate) / 100));
        await db.collection(C.FINANCIAL_LEDGER).insertOne({
          entryType: 'REFUND_DEDUCTION',
          teacherId: String(rf.teacherId),
          studentId: String(rf.studentId),
          paymentId: String(rf.paymentId),
          refundId,
          contractId: String(rf.contractId ?? ''),
          currency: String(rf.currency ?? 'JPY'),
          amount: teacherShareDeduction,
          direction: 'DEBIT',
          balanceBucket: 'AVAILABLE',
          description: `Approved student refund deduction (${String(rf.currency)} ${approvedAmt} gross)`,
          createdAt: now,
        });
      }
    }

    await this.coursesAndAudit.recordAudit({
      actorId: adminId,
      actorRole: Role.ADMIN,
      action: `ADMIN_REFUND_${dto.status}`,
      entityType: 'refundRequest',
      entityId: refundId,
    });

    const currency = String(rf.currency ?? 'JPY');
    if (rf.studentId) {
      await this.coursesAndAudit.sendNotification({
        userId: String(rf.studentId),
        actorId: adminId,
        category: 'REFUNDS',
        title: `Refund request ${dto.status.toLowerCase()}`,
        body:
          dto.status === 'APPROVED'
            ? `Your refund request has been approved for ${currency} ${approvedAmt.toLocaleString()}.${dto.adminResolutionNote ? ` Note: ${dto.adminResolutionNote}` : ''}`
            : `Your refund request was ${dto.status.toLowerCase()}.${dto.adminResolutionNote ? ` Note: ${dto.adminResolutionNote}` : ''}`,
        actionUrl: `/${String(rf.studentId)}/dashboard/my-teachers`,
        sendEmail: true,
      });
    }
    if (rf.teacherId) {
      await this.coursesAndAudit.sendNotification({
        userId: String(rf.teacherId),
        actorId: adminId,
        category: 'REFUNDS',
        title: `Student refund ${dto.status.toLowerCase()}`,
        body: `A student refund request (${currency} ${approvedAmt.toLocaleString()}) was marked ${dto.status.toLowerCase()} by administration.`,
        actionUrl: `/teacher/${String(rf.teacherId)}/earnings`,
        sendEmail: true,
      });
    }

    return { id: refundId, status: dto.status, approvedAmount: approvedAmt };
  }

  async adminModerateEntity(
    adminId: string,
    kind: 'review' | 'report' | 'dispute',
    id: string,
    dto: AdminModerateItemDto,
  ) {
    if (!ObjectId.isValid(id)) throw new NotFoundException('Item not found');
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const now = new Date();

    if (kind === 'review') {
      const rev = await db.collection(C.TEACHER_REVIEWS).findOne({ _id: new ObjectId(id) });
      if (!rev) throw new NotFoundException('Review not found');
      await db.collection(C.TEACHER_REVIEWS).updateOne(
        { _id: rev._id },
        {
          $set: {
            status: dto.status,
            moderatedBy: adminId,
            moderatedAt: now,
            updatedAt: now,
          },
        },
      );
      await this.recalculateTeacherRatingStats(String(rev.teacherId));
    } else if (kind === 'report') {
      await db.collection(C.USER_REPORTS).updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            status: dto.status,
            resolutionNote: dto.note ?? '',
            resolvedBy: adminId,
            updatedAt: now,
          },
        },
      );
    } else {
      await db.collection(C.DISPUTES).updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            status: dto.status,
            resolutionNote: dto.note ?? '',
            resolvedBy: adminId,
            updatedAt: now,
          },
        },
      );
    }

    await this.coursesAndAudit.recordAudit({
      actorId: adminId,
      actorRole: Role.ADMIN,
      action: `ADMIN_MODERATE_${kind.toUpperCase()}`,
      entityType: kind,
      entityId: id,
    });

    return { id, kind, status: dto.status };
  }
}
