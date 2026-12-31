import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { ObjectId } from 'mongodb';
import type { EnvConfig } from '@/config/env.schema';
import { MongoService } from '@/infrastructure/mongo/mongo.service';
import { Role } from '@/common/types/role.enum';
import { ECOSYSTEM_COLLECTIONS } from '../teacher-ecosystem.types';
import { teachingPackageQuote } from '../teaching-package-price';
import { EcosystemRealtimeService } from '../realtime.service';
import { CoursesAndAuditService } from './courses-and-audit.service';
import type {
  MarketplaceCheckoutDto,
  PaymentWebhookDto,
  RequestPayoutDto,
  RequestRefundDto,
} from '../dto/teacher-ecosystem.dto';

@Injectable()
export class PaymentsFinanceService {
  constructor(
    private readonly mongo: MongoService,
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly coursesAndAudit: CoursesAndAuditService,
    private readonly realtime: EcosystemRealtimeService,
  ) {}

  signWebhookPayload(payload: string, timestampSec?: number): string {
    const ts = timestampSec ?? Math.floor(Date.now() / 1000);
    const secret = this.configService.get('PAYMENT_WEBHOOK_SECRET', { infer: true });
    const digest = createHmac('sha256', secret).update(`${ts}.${payload}`).digest('hex');
    return `t=${ts},v1=${digest}`;
  }

  verifyWebhookSignature(rawPayload: string, signatureHeader: string): boolean {
    if (!signatureHeader) return false;
    const parts = Object.fromEntries(
      signatureHeader.split(',').map((kv) => {
        const [k, v] = kv.trim().split('=');
        return [k ?? '', v ?? ''];
      }),
    );
    const ts = Number(parts.t);
    const v1 = String(parts.v1 ?? '');
    if (!ts || !v1 || Math.abs(Math.floor(Date.now() / 1000) - ts) > 300) {
      return false;
    }
    const secret = this.configService.get('PAYMENT_WEBHOOK_SECRET', { infer: true });
    const expected = createHmac('sha256', secret).update(`${ts}.${rawPayload}`).digest('hex');
    const candBuf = Buffer.from(v1, 'hex');
    const expBuf = Buffer.from(expected, 'hex');
    if (candBuf.length !== expBuf.length) return false;
    return timingSafeEqual(candBuf, expBuf);
  }

  /**
   * Initiates a student marketplace payment (initial hire, package renewal, or upgrade)
   * in sandbox mode and verifies settlement exclusively through the signed server-side webhook handler.
   */
  async checkoutMarketplacePayment(studentId: string, dto: MarketplaceCheckoutDto) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;

    // Idempotency guard: prevent duplicate payments
    const existingPayment = await db
      .collection(C.PAYMENTS)
      .findOne({ idempotencyKey: dto.idempotencyKey });
    if (existingPayment) {
      return {
        paymentId: existingPayment._id.toHexString(),
        status: existingPayment.status,
        contractId: existingPayment.contractId,
        receiptNumber: existingPayment.receiptNumber,
        deduplicated: true,
      };
    }

    const platformCfg = await this.coursesAndAudit.getPlatformConfig();
    const commissionRatePercent = platformCfg.defaultCommissionPercent;
    const paymentKind = dto.paymentKind ?? 'INITIAL_HIRE';
    const now = new Date();

    let teacherId = '';
    let courseId = '';
    let courseTitle = '';
    let packageId = '';
    let grossAmount = 0;
    let currency = 'JPY';
    let hireRequestId: string | null = null;
    let targetContractId: string | null = null;

    if (paymentKind === 'INITIAL_HIRE') {
      if (!dto.hireRequestId || !ObjectId.isValid(dto.hireRequestId)) {
        throw new BadRequestException('Valid hireRequestId is required for initial hire checkout');
      }
      const hireReq = await db.collection(C.HIRE_REQUESTS).findOne({
        _id: new ObjectId(dto.hireRequestId),
        studentId,
      });
      if (!hireReq) {
        throw new NotFoundException('Hire request not found');
      }
      if (!['ACCEPTED', 'AWAITING_PAYMENT', 'PAYMENT_FAILED'].includes(String(hireReq.status))) {
        throw new BadRequestException(
          `Hire request must be accepted by the teacher before payment (current: ${String(hireReq.status)})`,
        );
      }
      hireRequestId = hireReq._id.toHexString();
      teacherId = String(hireReq.teacherId);
      courseId = String(hireReq.courseId);
      courseTitle = String(hireReq.courseTitle ?? courseId);
      packageId = String(hireReq.packageId);
      const snap = (hireReq.packageSnapshot as Record<string, unknown>) ?? {};
      grossAmount = Math.max(0, Number(snap.price ?? 0));
      currency = String(snap.currency ?? 'JPY') || 'JPY';
    } else {
      if (!dto.contractId || !ObjectId.isValid(dto.contractId)) {
        throw new BadRequestException('Valid contractId is required for renewal or upgrade');
      }
      const contract = await db.collection(C.TEACHING_CONTRACTS).findOne({
        _id: new ObjectId(dto.contractId),
        studentId,
      });
      if (!contract) {
        throw new NotFoundException('Teaching contract not found');
      }
      targetContractId = contract._id.toHexString();
      teacherId = String(contract.teacherId);
      courseId = String(contract.courseId);
      courseTitle = String(contract.courseTitle ?? courseId);

      const pkgIdToCharge =
        paymentKind === 'UPGRADE' && dto.upgradePackageId
          ? dto.upgradePackageId
          : String(contract.packageId);
      if (!ObjectId.isValid(pkgIdToCharge)) {
        throw new BadRequestException('Valid teaching package is required');
      }
      const pkg = await db
        .collection(C.TEACHER_PACKAGES)
        .findOne({ _id: new ObjectId(pkgIdToCharge), teacherId });
      if (!pkg) {
        throw new NotFoundException('Teaching package not found');
      }
      packageId = pkg._id.toHexString();
      const quote = teachingPackageQuote(pkg);
      grossAmount = quote.salePrice;
      currency = String(pkg.currency ?? 'JPY') || 'JPY';
    }

    const zeroDecimalCurrencies = new Set(['JPY', 'KRW']);
    const commissionAmount = zeroDecimalCurrencies.has(currency)
      ? Math.round((grossAmount * commissionRatePercent) / 100)
      : Math.round(grossAmount * commissionRatePercent) / 100;
    const netTeacherAmount = Math.max(0, Number((grossAmount - commissionAmount).toFixed(2)));

    const cleanLast4 = (dto.cardLast4 ?? '4242').replace(/\D/g, '').slice(-4) || '4242';
    const shouldFail = dto.simulateFailure === true || cleanLast4 === '0002';
    const transactionRef = `KMPAY-${Date.now()}-${randomBytes(3).toString('hex').toUpperCase()}`;
    const receiptNumber = `RCP-${new Date().getFullYear()}-${randomBytes(4).toString('hex').toUpperCase()}`;

    // Never store raw card number or CVV — only sanitized brand & last4 summary
    const paymentDoc = {
      transactionRef,
      idempotencyKey: dto.idempotencyKey,
      studentId,
      teacherId,
      hireRequestId,
      contractId: targetContractId,
      packageId,
      courseId,
      courseTitle,
      paymentKind,
      currency,
      grossAmount,
      commissionRatePercent,
      commissionAmount,
      netTeacherAmount,
      provider: 'KNOWMILI_PAY_SANDBOX',
      paymentMethodSummary: {
        brand:
          dto.paymentMethod === 'APPLE_PAY'
            ? 'APPLE_PAY'
            : dto.paymentMethod === 'GOOGLE_PAY'
              ? 'GOOGLE_PAY'
              : (dto.cardBrand ?? 'VISA').toUpperCase().slice(0, 16),
        last4: dto.paymentMethod === 'APPLE_PAY' || dto.paymentMethod === 'GOOGLE_PAY' ? '0000' : cleanLast4,
      },
      status: 'PENDING',
      failureReason: '',
      webhookVerified: false,
      receiptNumber,
      paidAt: null,
      createdAt: now,
      updatedAt: now,
    };

    const inserted = await db.collection(C.PAYMENTS).insertOne(paymentDoc);
    const paymentId = inserted.insertedId.toHexString();

    // Dispatch signed server-side sandbox webhook event and verify signature
    const webhookPayload: PaymentWebhookDto = {
      eventId: `evt_${paymentId}_${shouldFail ? 'fail' : 'ok'}`,
      eventType: shouldFail ? 'payment.failed' : 'payment.succeeded',
      paymentId,
      ...(shouldFail ? { failureReason: 'Card declined by issuer (sandbox test card)' } : {}),
    };
    const serialized = JSON.stringify(webhookPayload);
    const signature = this.signWebhookPayload(serialized);

    return await this.processSignedWebhook(webhookPayload, serialized, signature);
  }

  async processSignedWebhook(
    dto: PaymentWebhookDto,
    rawJsonPayload: string,
    signatureHeader: string,
  ) {
    if (!this.verifyWebhookSignature(rawJsonPayload, signatureHeader)) {
      throw new UnauthorizedException('Invalid or expired payment webhook signature');
    }

    if (!ObjectId.isValid(dto.paymentId)) {
      throw new NotFoundException('Payment record not found');
    }

    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;

    // Duplicate webhook idempotency guard
    const existingWebhookMatch = await db
      .collection(C.PAYMENTS)
      .findOne({ webhookEventId: dto.eventId });
    if (existingWebhookMatch) {
      return {
        paymentId: existingWebhookMatch._id.toHexString(),
        status: existingWebhookMatch.status,
        contractId: existingWebhookMatch.contractId,
        receiptNumber: existingWebhookMatch.receiptNumber,
        deduplicated: true,
      };
    }

    const payment = await db
      .collection(C.PAYMENTS)
      .findOne({ _id: new ObjectId(dto.paymentId) });
    if (!payment) {
      throw new NotFoundException('Payment record not found');
    }
    if (payment.status === 'SUCCEEDED') {
      return {
        paymentId: dto.paymentId,
        status: 'SUCCEEDED',
        contractId: payment.contractId,
        receiptNumber: payment.receiptNumber,
        deduplicated: true,
      };
    }

    const now = new Date();

    if (dto.eventType === 'payment.failed') {
      await db.collection(C.PAYMENTS).updateOne(
        { _id: payment._id },
        {
          $set: {
            status: 'FAILED',
            failureReason: dto.failureReason ?? 'Payment authorization failed',
            webhookEventId: dto.eventId,
            webhookVerified: true,
            updatedAt: now,
          },
        },
      );

      if (payment.hireRequestId && ObjectId.isValid(String(payment.hireRequestId))) {
        await db.collection(C.HIRE_REQUESTS).updateOne(
          { _id: new ObjectId(String(payment.hireRequestId)) },
          { $set: { status: 'PAYMENT_FAILED', updatedAt: now } },
        );
      }

      return {
        paymentId: dto.paymentId,
        status: 'FAILED',
        failureReason: dto.failureReason ?? 'Payment authorization failed',
        contractId: null,
      };
    }

    // Verified payment.succeeded -> activate or renew/upgrade contract atomically
    let contractId = payment.contractId ? String(payment.contractId) : '';
    let bookedClasses: Array<Record<string, unknown>> = [];
    let bookedClass: Record<string, unknown> | null = null;
    const studentId = String(payment.studentId);
    const teacherId = String(payment.teacherId);
    const courseId = String(payment.courseId);
    const courseTitle = String(payment.courseTitle ?? courseId);

    if (payment.paymentKind === 'INITIAL_HIRE' && payment.hireRequestId) {
      const hireReq = await db
        .collection(C.HIRE_REQUESTS)
        .findOne({ _id: new ObjectId(String(payment.hireRequestId)) });
      if (!hireReq) {
        throw new NotFoundException('Associated hire request not found');
      }

      // If this hire request replaces an existing active contract, close the previous contract first
      if (
        hireReq.replacementForContractId &&
        ObjectId.isValid(String(hireReq.replacementForContractId))
      ) {
        const oldContract = await db
          .collection(C.TEACHING_CONTRACTS)
          .findOne({ _id: new ObjectId(String(hireReq.replacementForContractId)), studentId });
        if (oldContract && oldContract.status === 'ACTIVE') {
          await db.collection(C.TEACHING_CONTRACTS).updateOne(
            { _id: oldContract._id },
            {
              $set: {
                status: 'CANCELLED',
                cancellationReason: 'Replaced by new personal teacher contract',
                updatedAt: now,
              },
            },
          );
          await db
            .collection(C.TEACHER_PROFILES)
            .updateOne({ userId: oldContract.teacherId }, { $inc: { activeStudentsCount: -1 } });
        }
      }

      // Prevent duplicate workspace/contract if already activated or if extending an active contract with the same teacher
      const existingByHireReq = await db
        .collection(C.TEACHING_CONTRACTS)
        .findOne({ hireRequestId: String(payment.hireRequestId) });
      const existingSameTeacherActive = !existingByHireReq
        ? await db.collection(C.TEACHING_CONTRACTS).findOne({
            studentId,
            teacherId,
            courseId,
            status: 'ACTIVE',
          })
        : null;

      if (existingByHireReq) {
        contractId = existingByHireReq._id.toHexString();
      } else if (existingSameTeacherActive) {
        contractId = existingSameTeacherActive._id.toHexString();
        const snap = (hireReq.packageSnapshot as Record<string, unknown>) ?? {};
        const durationDays = Math.max(1, Number(snap.durationDays ?? 1));
        const baseEnd =
          existingSameTeacherActive.endDate instanceof Date &&
          existingSameTeacherActive.endDate > now
            ? existingSameTeacherActive.endDate
            : now;
        const nextEndDate = new Date(baseEnd.getTime() + durationDays * 24 * 60 * 60 * 1000);
        await db.collection(C.TEACHING_CONTRACTS).updateOne(
          { _id: existingSameTeacherActive._id },
          {
            $set: { endDate: nextEndDate, updatedAt: now },
            $inc: {
              classesIncluded: Math.max(1, Number(snap.liveClassesCount ?? 1)),
              assignmentsIncluded: Number(snap.assignmentsCount ?? 0),
              renewalCount: 1,
            },
          },
        );
      } else {
        const snap = (hireReq.packageSnapshot as Record<string, unknown>) ?? {};
        const durationDays = Math.max(1, Number(snap.durationDays ?? 30));
        const endDate = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);
        const contractDoc = {
          contractNumber: `KMC-${Date.now().toString().slice(-7)}`,
          studentId,
          teacherId,
          enrollmentId: String(hireReq.enrollmentId ?? ''),
          courseId,
          courseTitle,
          hireRequestId: hireReq._id.toHexString(),
          packageId: String(hireReq.packageId),
          packageSnapshot: snap,
          learningGoals: String(hireReq.learningGoals ?? ''),
          status: 'ACTIVE',
          startDate: now,
          endDate,
          targetExamDate: hireReq.preferredExamDate ?? null,
          classesIncluded: Number(snap.liveClassesCount ?? 0),
          classesCompleted: 0,
          assignmentsIncluded: Number(snap.assignmentsCount ?? 0),
          assignmentsCompleted: 0,
          renewalCount: 0,
          previousContractId: hireReq.replacementForContractId ?? null,
          teacherNotes: [],
          progressReports: [],
          createdAt: now,
          updatedAt: now,
        };
        const createdContract = await db.collection(C.TEACHING_CONTRACTS).insertOne(contractDoc);
        contractId = createdContract.insertedId.toHexString();

        // Bind contract to student's courseEnrollment
        await db.collection(C.COURSE_ENROLLMENTS).updateOne(
          { studentId, courseId },
          {
            $set: {
              courseTitle,
              learningMode: 'TEACHER_GUIDED',
              activeContractId: contractId,
              activeTeacherId: teacherId,
              updatedAt: now,
            },
            $setOnInsert: {
              studentId,
              courseId,
              courseCode: courseId,
              completionPercentage: 0,
              status: 'ACTIVE',
              startedAt: now,
            },
          },
          { upsert: true },
        );

        // Initialize dedicated course conversation for personal workspace
        await db.collection(C.CONVERSATIONS).updateOne(
          { contractId },
          {
            $setOnInsert: {
              contractId,
              courseId,
              courseTitle,
              teacherId,
              studentId,
              participantIds: [teacherId, studentId],
              lastMessageText: 'Personal learning workspace activated!',
              lastMessageAt: now,
              unreadByTeacher: 0,
              unreadByStudent: 0,
              mutedByTeacher: false,
              mutedByStudent: false,
              blockedBy: null,
              isReported: false,
              createdAt: now,
              updatedAt: now,
            },
          },
          { upsert: true },
        );

        await db
          .collection(C.TEACHER_PROFILES)
          .updateOne({ userId: teacherId }, { $inc: { activeStudentsCount: 1 } });
      }

      bookedClasses = await this.materializePaidHireBookings({
        hireReq,
        contractId,
        paymentId: dto.paymentId,
        studentId,
        teacherId,
        courseId,
        courseTitle,
        now,
      });
      bookedClass = bookedClasses[0] ?? null;

      if (bookedClasses.length > 0 && contractId && ObjectId.isValid(contractId)) {
        const contractDocAfter = await db
          .collection(C.TEACHING_CONTRACTS)
          .findOne({ _id: new ObjectId(contractId) });
        const currentIncluded = Number(contractDocAfter?.classesIncluded ?? 0);
        await db.collection(C.TEACHING_CONTRACTS).updateOne(
          { _id: new ObjectId(contractId) },
          {
            $set: {
              ...(bookedClasses.length > currentIncluded
                ? { classesIncluded: bookedClasses.length }
                : {}),
              updatedAt: now,
            },
          },
        );
      }

      await db.collection(C.HIRE_REQUESTS).updateOne(
        { _id: hireReq._id },
        {
          $set: {
            status: 'ACTIVE',
            paidAt: now,
            ...(bookedClass
              ? { bookedClassId: bookedClass.id, bookedClass, bookedClasses }
              : {}),
            updatedAt: now,
          },
        },
      );
    } else if (contractId && ObjectId.isValid(contractId)) {
      // Renewal or Package Upgrade
      const contract = await db
        .collection(C.TEACHING_CONTRACTS)
        .findOne({ _id: new ObjectId(contractId) });
      const pkg = ObjectId.isValid(String(payment.packageId))
        ? await db
            .collection(C.TEACHER_PACKAGES)
            .findOne({ _id: new ObjectId(String(payment.packageId)) })
        : null;
      if (contract && pkg) {
        const baseEnd =
          contract.endDate instanceof Date && contract.endDate > now ? contract.endDate : now;
        const durationDays = Math.max(1, Number(pkg.durationDays ?? 30));
        const quote = teachingPackageQuote(pkg);
        const newEndDate = new Date(baseEnd.getTime() + durationDays * 24 * 60 * 60 * 1000);
        await db.collection(C.TEACHING_CONTRACTS).updateOne(
          { _id: contract._id },
          {
            $set: {
              status: 'ACTIVE',
              packageId: pkg._id.toHexString(),
              packageSnapshot: {
                id: pkg._id.toHexString(),
                name: String(pkg.name ?? ''),
                packageType: String(pkg.packageType ?? ''),
                price: quote.salePrice,
                listPrice: quote.listPrice,
                discountEnabled: quote.hasDiscount,
                discountType: quote.discountType,
                discountValue: quote.discountValue,
                currency: String(pkg.currency ?? 'JPY'),
                durationDays,
                liveClassesCount: Number(pkg.liveClassesCount ?? 0),
                classDurationMinutes: Number(pkg.classDurationMinutes ?? 60),
                assignmentsCount: Number(pkg.assignmentsCount ?? 0),
                messagingSupport: pkg.messagingSupport !== false,
                mockExamAccess: Boolean(pkg.mockExamAccess),
              },
              endDate: newEndDate,
              updatedAt: now,
            },
            $inc: {
              classesIncluded: Number(pkg.liveClassesCount ?? 0),
              assignmentsIncluded: Number(pkg.assignmentsCount ?? 0),
              renewalCount: 1,
            },
          },
        );
      }
    }

    await db.collection(C.PAYMENTS).updateOne(
      { _id: payment._id },
      {
        $set: {
          status: 'SUCCEEDED',
          contractId,
          ...(bookedClass
            ? { bookedClassId: bookedClass.id, bookedClass, bookedClasses }
            : {}),
          webhookEventId: dto.eventId,
          webhookVerified: true,
          paidAt: now,
          updatedAt: now,
        },
      },
    );

    const cfg = await this.coursesAndAudit.getPlatformConfig();
    const bucket = cfg.payoutHoldDays > 0 ? 'PENDING' : 'AVAILABLE';

    await db.collection(C.FINANCIAL_LEDGER).insertMany([
      {
        entryType: 'STUDENT_PAYMENT',
        teacherId,
        studentId,
        paymentId: dto.paymentId,
        contractId,
        courseId,
        currency: payment.currency,
        amount: Number(payment.grossAmount),
        direction: 'CREDIT',
        balanceBucket: 'PLATFORM',
        description: `Student payment for ${courseTitle} (${String(payment.paymentKind)})`,
        createdAt: now,
      },
      {
        entryType: 'PLATFORM_COMMISSION',
        teacherId,
        studentId,
        paymentId: dto.paymentId,
        contractId,
        courseId,
        currency: payment.currency,
        amount: Number(payment.commissionAmount),
        direction: 'CREDIT',
        balanceBucket: 'PLATFORM',
        description: `Platform commission (${String(payment.commissionRatePercent)}%)`,
        createdAt: now,
      },
      {
        entryType:
          bucket === 'AVAILABLE' ? 'TEACHER_EARNING_AVAILABLE' : 'TEACHER_EARNING_PENDING',
        teacherId,
        studentId,
        paymentId: dto.paymentId,
        contractId,
        courseId,
        currency: payment.currency,
        amount: Number(payment.netTeacherAmount),
        direction: 'CREDIT',
        balanceBucket: bucket,
        description: `Net teacher earnings for ${courseTitle}`,
        createdAt: now,
      },
    ]);

    await Promise.all([
      this.coursesAndAudit.sendNotification({
        userId: studentId,
        actorId: teacherId,
        category: 'PAYMENT_CONFIRMED',
        title: `Payment Confirmed — ${courseTitle} Workspace Ready!`,
        body: `Receipt ${String(payment.receiptNumber)} confirmed. Your personal learning workspace is now active.`,
        actionUrl: `/${studentId}/dashboard/my-teachers/${contractId}`,
        dedupeKey: `pay_ok_student_${dto.paymentId}`,
        sendEmail: true,
      }),
      this.coursesAndAudit.sendNotification({
        userId: teacherId,
        actorId: studentId,
        category: 'PAYMENT_CONFIRMED',
        title: `New Active Student Contract — ${courseTitle}`,
        body: `Payment verified (${String(payment.currency)} ${String(payment.grossAmount)}). Prepare the student's personalized learning plan.`,
        actionUrl: `/teacher/${teacherId}/students/${contractId}`,
        dedupeKey: `pay_ok_teacher_${dto.paymentId}`,
        sendEmail: true,
      }),
    ]);

    this.realtime.emitToUsers([studentId, teacherId], 'contract.updated', {
      contractId,
      status: 'ACTIVE',
      ...(bookedClass ? { bookedClass, bookedClasses } : {}),
    });

    return {
      paymentId: dto.paymentId,
      status: 'SUCCEEDED',
      contractId,
      receiptNumber: payment.receiptNumber,
      bookedClass,
      bookedClasses,
    };
  }

  private async materializePaidHireBookings(input: {
    hireReq: Record<string, unknown>;
    contractId: string;
    paymentId: string;
    studentId: string;
    teacherId: string;
    courseId: string;
    courseTitle: string;
    now: Date;
  }): Promise<Array<Record<string, unknown>>> {
    const rawList = Array.isArray(input.hireReq.bookingSelections)
      ? (input.hireReq.bookingSelections as Array<Record<string, unknown>>)
      : input.hireReq.bookingSelection && typeof input.hireReq.bookingSelection === 'object'
        ? [input.hireReq.bookingSelection as Record<string, unknown>]
        : [];
    if (rawList.length === 0) return [];

    const results: Array<Record<string, unknown>> = [];
    for (const rawSel of rawList) {
      const single = await this.materializeSinglePaidHireSlot({
        ...input,
        rawSel,
      });
      if (single) results.push(single);
    }
    return results;
  }

  private async materializeSinglePaidHireSlot(input: {
    rawSel: Record<string, unknown>;
    contractId: string;
    paymentId: string;
    studentId: string;
    teacherId: string;
    courseId: string;
    courseTitle: string;
    now: Date;
  }): Promise<Record<string, unknown> | null> {
    const rawSel = input.rawSel;
    if (!rawSel || typeof rawSel !== 'object') {
      return null;
    }

    const startTimeUtc = new Date(String(rawSel.startTimeUtc ?? ''));
    const endTimeUtc = new Date(String(rawSel.endTimeUtc ?? ''));
    if (
      Number.isNaN(startTimeUtc.getTime()) ||
      Number.isNaN(endTimeUtc.getTime()) ||
      endTimeUtc <= startTimeUtc
    ) {
      return null;
    }

    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const bookingMode =
      rawSel.bookingMode === 'GROUP'
        ? 'GROUP'
        : rawSel.bookingMode === 'SPECIAL'
          ? 'SPECIAL'
          : 'INDIVIDUAL';
    const bookedDate = String(rawSel.bookedDate ?? startTimeUtc.toISOString().slice(0, 10));
    const bookedStartTime = String(rawSel.bookedStartTime ?? '');
    const bookedEndTime = String(rawSel.bookedEndTime ?? '');
    const bookedTimezone = String(rawSel.bookedTimezone ?? 'Asia/Tokyo');
    const targetLiveClassId = rawSel.targetLiveClassId ? String(rawSel.targetLiveClassId) : '';

    // Resolve teacher's personal Google Meet URL and matching Drive presentations/tutes if configured
    const classMgmt = await db
      .collection('teacher_class_management')
      .findOne({ teacherId: input.teacherId });
    const personalMeetUrl =
      classMgmt?.googleMeetConnected === true
        ? String(classMgmt.personalMeetUrl ?? '').trim()
        : '';
    const mgmtDocs = Array.isArray(classMgmt?.documents)
      ? (classMgmt.documents as Array<Record<string, unknown>>)
      : [];
    const matchingPresentation = mgmtDocs.find(
      (d) =>
        d.kind === 'PRESENTATION' &&
        (!d.classDate || String(d.classDate) === bookedDate) &&
        String(d.driveUrl ?? '').trim().length > 0,
    );
    const matchingNotes = mgmtDocs
      .filter(
        (d) =>
          d.kind === 'NOTE' &&
          (!d.audience || d.audience === 'PAID' || d.audience === 'BOTH') &&
          (!d.classDate || String(d.classDate) === bookedDate) &&
          String(d.driveUrl ?? '').trim().length > 0,
      )
      .map((d, idx) => ({
        id: String(d.id ?? `doc-${idx}`),
        title: String(d.title ?? 'Class Tute / Drive Note'),
        driveUrl: String(d.driveUrl ?? '').trim(),
        audience: String(d.audience ?? 'PAID'),
        sentAt: input.now.toISOString(),
      }));

    // 1. Join an existing arranged Group Class or Special Session if targetLiveClassId (or matching open session) exists
    let existingOpenClass =
      targetLiveClassId && ObjectId.isValid(targetLiveClassId)
        ? await db.collection(C.LIVE_CLASSES).findOne({
            _id: new ObjectId(targetLiveClassId),
            teacherId: input.teacherId,
            status: { $in: ['SCHEDULED', 'LIVE', 'RESCHEDULED'] },
          })
        : null;

    if (!existingOpenClass && (bookingMode === 'GROUP' || bookingMode === 'SPECIAL')) {
      const targetClassTypes =
        bookingMode === 'GROUP'
          ? ['GROUP_CLASS']
          : ['SPECIAL_SESSION', 'REVISION_CLASS', 'MOCK_EXAM_DISCUSSION'];
      existingOpenClass = await db.collection(C.LIVE_CLASSES).findOne({
        teacherId: input.teacherId,
        courseId: input.courseId,
        classType: { $in: targetClassTypes },
        status: { $in: ['SCHEDULED', 'LIVE', 'RESCHEDULED'] },
        startTimeUtc,
        endTimeUtc,
      });
    }

    if (existingOpenClass) {
      await db.collection(C.LIVE_CLASSES).updateOne(
        { _id: existingOpenClass._id },
        {
          $addToSet: {
            studentIds: input.studentId,
            ...(input.contractId ? { contractIds: input.contractId } : {}),
          } as Record<string, unknown>,
          $set: { updatedAt: input.now },
        },
      );
      const classId = existingOpenClass._id.toHexString();
      const meetingLink = String(existingOpenClass.meetingLink ?? '') || personalMeetUrl;
      const title = String(existingOpenClass.title ?? `${input.courseTitle} Session`);

      await Promise.all([
        this.coursesAndAudit.sendNotification({
          userId: input.studentId,
          actorId: input.teacherId,
          category: 'UPCOMING_CLASS',
          title: `Session Booked: ${title}`,
          body: `Your seat is confirmed for ${bookedDate} (${bookedStartTime}–${bookedEndTime} ${bookedTimezone}).`,
          actionUrl: `/${input.studentId}/dashboard/my-teachers/${input.contractId}`,
          dedupeKey: `hire_cls_student_${input.paymentId}_${classId}`,
        }),
        this.coursesAndAudit.sendNotification({
          userId: input.teacherId,
          actorId: input.studentId,
          category: 'UPCOMING_CLASS',
          title: `New Student Booked: ${title}`,
          body: `A student booked & paid for ${bookedDate} (${bookedStartTime}–${bookedEndTime} ${bookedTimezone}).`,
          actionUrl: `/teacher/${input.teacherId}/calendar`,
          dedupeKey: `hire_cls_teacher_${input.paymentId}_${classId}`,
        }),
      ]);

      return {
        id: classId,
        title,
        classType: String(existingOpenClass.classType ?? 'GROUP_CLASS'),
        bookingMode,
        bookedDate,
        bookedStartTime,
        bookedEndTime,
        timezone: bookedTimezone,
        startTimeUtc: startTimeUtc.toISOString(),
        endTimeUtc: endTimeUtc.toISOString(),
        meetingLink,
      };
    }

    // 2. Create a new scheduled Live Class booking on the Teacher & Student calendars
    const classType =
      bookingMode === 'GROUP'
        ? 'GROUP_CLASS'
        : bookingMode === 'SPECIAL'
          ? 'SPECIAL_SESSION'
          : 'PRIVATE_ONE_TO_ONE';
    const modeLabel =
      bookingMode === 'GROUP'
        ? 'Group Class'
        : bookingMode === 'SPECIAL'
          ? 'Special Lecture Session'
          : '1-on-1 Individual Lesson';
    const title =
      String(rawSel.sessionTitle ?? '').trim() || `${input.courseTitle} — ${modeLabel}`;
    const roomId = `km-room-${Date.now()}-${randomBytes(3).toString('hex')}`;
    const meetingLink = personalMeetUrl || `/classroom/webrtc/${roomId}`;

    const newClassDoc = {
      teacherId: input.teacherId,
      courseId: input.courseId,
      courseTitle: input.courseTitle,
      contractIds: input.contractId ? [input.contractId] : [],
      studentIds: [input.studentId],
      title,
      description: `Booked during teacher hire checkout (${modeLabel}).`,
      classType,
      startTimeUtc,
      endTimeUtc,
      timezone: bookedTimezone,
      meetingProvider: personalMeetUrl ? 'GOOGLE_MEET' : 'WEBRTC_READY',
      meetingLink,
      presentationDriveUrl: String(matchingPresentation?.driveUrl ?? ''),
      presentationTitle: String(matchingPresentation?.title ?? ''),
      sentDocuments: matchingNotes,
      tuteLinks: matchingNotes.map((n) => ({
        id: n.id,
        title: n.title,
        driveUrl: n.driveUrl,
      })),
      webrtcRoomConfig: {
        roomId,
        architectureVersion: 'webrtc-v1-ready',
        recordingSupported: true,
      },
      maxParticipants: bookingMode === 'INDIVIDUAL' ? 1 : 15,
      recurrenceRule: 'NONE',
      attachedMaterialIds: [] as string[],
      instructions: '',
      status: 'SCHEDULED',
      classNotes: '',
      recordingUrl: '',
      postClassSummary: '',
      bookedViaHirePaymentId: input.paymentId,
      availabilityScheduleId: rawSel.availabilityScheduleId ?? null,
      createdAt: input.now,
      updatedAt: input.now,
    };

    const inserted = await db.collection(C.LIVE_CLASSES).insertOne(newClassDoc);
    const classId = inserted.insertedId.toHexString();

    for (const doc of matchingNotes) {
      await db.collection('student_class_documents').updateOne(
        { studentId: input.studentId, classId, documentId: doc.id },
        {
          $set: {
            studentId: input.studentId,
            teacherId: input.teacherId,
            classId,
            documentId: doc.id,
            title: doc.title,
            driveUrl: doc.driveUrl,
            audience: doc.audience,
            classDate: bookedDate,
            updatedAt: input.now,
          },
          $setOnInsert: { createdAt: input.now },
        },
        { upsert: true },
      );
    }

    await Promise.all([
      this.coursesAndAudit.sendNotification({
        userId: input.studentId,
        actorId: input.teacherId,
        category: 'UPCOMING_CLASS',
        title: `Class Booked: ${title}`,
        body: `Confirmed for ${bookedDate} (${bookedStartTime}–${bookedEndTime} ${bookedTimezone}).`,
        actionUrl: `/${input.studentId}/dashboard/my-teachers/${input.contractId}`,
        dedupeKey: `hire_cls_student_${input.paymentId}_${classId}`,
      }),
      this.coursesAndAudit.sendNotification({
        userId: input.teacherId,
        actorId: input.studentId,
        category: 'UPCOMING_CLASS',
        title: `New Paid Class Booking: ${title}`,
        body: `Booked on your calendar for ${bookedDate} (${bookedStartTime}–${bookedEndTime} ${bookedTimezone}).`,
        actionUrl: `/teacher/${input.teacherId}/calendar`,
        dedupeKey: `hire_cls_teacher_${input.paymentId}_${classId}`,
      }),
    ]);

    return {
      id: classId,
      title,
      classType,
      bookingMode,
      bookedDate,
      bookedStartTime,
      bookedEndTime,
      timezone: bookedTimezone,
      startTimeUtc: startTimeUtc.toISOString(),
      endTimeUtc: endTimeUtc.toISOString(),
      meetingLink,
      presentationDriveUrl: String(matchingPresentation?.driveUrl ?? ''),
      presentationTitle: String(matchingPresentation?.title ?? ''),
      tuteLinks: matchingNotes.map((n) => ({
        id: n.id,
        title: n.title,
        driveUrl: n.driveUrl,
      })),
    };
  }

  async getTeacherEarningsDashboard(teacherId: string) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;

    const [payments, payouts, ledger, platformCfg] = await Promise.all([
      db
        .collection(C.PAYMENTS)
        .find({ teacherId, status: { $in: ['SUCCEEDED', 'REFUNDED', 'PARTIALLY_REFUNDED'] } })
        .sort({ createdAt: -1 })
        .toArray(),
      db.collection(C.TEACHER_PAYOUTS).find({ teacherId }).sort({ createdAt: -1 }).toArray(),
      db.collection(C.FINANCIAL_LEDGER).find({ teacherId }).sort({ createdAt: -1 }).toArray(),
      this.coursesAndAudit.getPlatformConfig(),
    ]);

    const studentMap = await this.coursesAndAudit.getUserSummaryMap(
      payments.map((p) => String(p.studentId)),
    );

    let grossEarnings = 0;
    let platformCommission = 0;
    let netEarnings = 0;
    let pendingBalance = 0;
    let refundDeductions = 0;
    let completedPayouts = 0;
    let reservedPayouts = 0;

    const byCourseMap = new Map<string, { courseId: string; courseTitle: string; net: number; gross: number; count: number }>();
    const byStudentMap = new Map<string, { studentId: string; studentName: string; net: number; gross: number; count: number }>();
    const monthlyMap = new Map<string, { month: string; gross: number; net: number; commission: number }>();

    for (const p of payments) {
      const g = Number(p.grossAmount ?? 0);
      const c = Number(p.commissionAmount ?? 0);
      const n = Number(p.netTeacherAmount ?? 0);
      grossEarnings += g;
      platformCommission += c;
      netEarnings += n;

      const cid = String(p.courseId ?? 'GENERAL');
      const cTitle = String(p.courseTitle ?? cid);
      const cRec = byCourseMap.get(cid) ?? { courseId: cid, courseTitle: cTitle, net: 0, gross: 0, count: 0 };
      cRec.net += n;
      cRec.gross += g;
      cRec.count += 1;
      byCourseMap.set(cid, cRec);

      const sid = String(p.studentId ?? '');
      const sName = studentMap.get(sid)?.displayName ?? 'Student';
      const sRec = byStudentMap.get(sid) ?? { studentId: sid, studentName: sName, net: 0, gross: 0, count: 0 };
      sRec.net += n;
      sRec.gross += g;
      sRec.count += 1;
      byStudentMap.set(sid, sRec);

      const dt = p.paidAt instanceof Date ? p.paidAt : p.createdAt instanceof Date ? p.createdAt : new Date();
      const monthKey = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
      const mRec = monthlyMap.get(monthKey) ?? { month: monthKey, gross: 0, net: 0, commission: 0 };
      mRec.gross += g;
      mRec.net += n;
      mRec.commission += c;
      monthlyMap.set(monthKey, mRec);
    }

    for (const entry of ledger) {
      const amt = Number(entry.amount ?? 0);
      if (entry.entryType === 'TEACHER_EARNING_PENDING') {
        pendingBalance += amt;
      } else if (entry.entryType === 'REFUND_DEDUCTION') {
        refundDeductions += amt;
      }
    }

    for (const po of payouts) {
      const amt = Number(po.amount ?? 0);
      if (po.status === 'COMPLETED') {
        completedPayouts += amt;
      } else if (po.status === 'REQUESTED' || po.status === 'PROCESSING') {
        reservedPayouts += amt;
      }
    }

    const availableBalance = Math.max(
      0,
      Number((netEarnings - pendingBalance - refundDeductions - completedPayouts - reservedPayouts).toFixed(2)),
    );

    const now = new Date();
    const currentMonthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    const monthlyEarnings = monthlyMap.get(currentMonthKey)?.net ?? 0;

    return {
      currency: platformCfg.defaultCurrency,
      commissionRatePercent: platformCfg.defaultCommissionPercent,
      minWithdrawalJpy: platformCfg.minWithdrawalJpy,
      minWithdrawalUsd: platformCfg.minWithdrawalUsd,
      sandboxMode: platformCfg.paymentSandboxMode,
      summary: {
        grossEarnings,
        platformCommission,
        netEarnings,
        pendingBalance,
        availableBalance,
        completedPayouts,
        reservedPayouts,
        refundDeductions,
        monthlyEarnings,
      },
      earningsByCourse: Array.from(byCourseMap.values()).sort((a, b) => b.net - a.net),
      earningsByStudent: Array.from(byStudentMap.values()).sort((a, b) => b.net - a.net),
      monthlyChart: Array.from(monthlyMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
      transactions: payments.map((p) => ({
        id: p._id.toHexString(),
        transactionRef: String(p.transactionRef ?? ''),
        receiptNumber: String(p.receiptNumber ?? ''),
        studentName: studentMap.get(String(p.studentId))?.displayName ?? 'Student',
        courseTitle: String(p.courseTitle ?? ''),
        paymentKind: String(p.paymentKind ?? 'INITIAL_HIRE'),
        currency: String(p.currency ?? 'JPY'),
        grossAmount: Number(p.grossAmount ?? 0),
        commissionRatePercent: Number(p.commissionRatePercent ?? 20),
        commissionAmount: Number(p.commissionAmount ?? 0),
        netTeacherAmount: Number(p.netTeacherAmount ?? 0),
        status: String(p.status ?? ''),
        paidAt: p.paidAt instanceof Date ? p.paidAt.toISOString() : null,
        createdAt: p.createdAt instanceof Date ? p.createdAt.toISOString() : '',
      })),
      payouts: payouts.map((po) => ({
        id: po._id.toHexString(),
        payoutRef: String(po.payoutRef ?? ''),
        amount: Number(po.amount ?? 0),
        currency: String(po.currency ?? 'JPY'),
        status: String(po.status ?? 'REQUESTED'),
        payoutMethodSnapshot: po.payoutMethodSnapshot ?? {},
        adminNote: String(po.adminNote ?? ''),
        processedAt: po.processedAt instanceof Date ? po.processedAt.toISOString() : null,
        createdAt: po.createdAt instanceof Date ? po.createdAt.toISOString() : '',
      })),
    };
  }

  async requestPayout(teacherId: string, dto: RequestPayoutDto) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const [profile, finance, cfg] = await Promise.all([
      db.collection(C.TEACHER_PROFILES).findOne({ userId: teacherId }),
      this.getTeacherEarningsDashboard(teacherId),
      this.coursesAndAudit.getPlatformConfig(),
    ]);

    if (!profile || !profile.accountHolderName) {
      throw new BadRequestException(
        'Please configure your payout account holder details in Profile / Onboarding before requesting a withdrawal.',
      );
    }

    const currency = dto.currency ?? (profile.payoutCurrency === 'USD' ? 'USD' : 'JPY');
    const minReq = currency === 'USD' ? cfg.minWithdrawalUsd : cfg.minWithdrawalJpy;
    if (dto.amount < minReq) {
      throw new BadRequestException(`Minimum withdrawal amount is ${currency} ${minReq}`);
    }
    if (dto.amount > finance.summary.availableBalance) {
      throw new BadRequestException(
        `Requested amount exceeds your available balance (${currency} ${finance.summary.availableBalance})`,
      );
    }

    const now = new Date();
    const payoutDoc = {
      payoutRef: `PAYOUT-${Date.now().toString().slice(-7)}`,
      teacherId,
      currency,
      amount: dto.amount,
      payoutMethodSnapshot: {
        method: String(profile.payoutMethod ?? 'STRIPE_CONNECT_SANDBOX'),
        accountHolderName: String(profile.accountHolderName ?? ''),
        bankName: String(profile.bankName ?? ''),
        maskedAccountLast4: String(profile.maskedAccountLast4 ?? ''),
      },
      note: dto.note ?? '',
      status: 'REQUESTED',
      adminNote: '',
      processedBy: null,
      processedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    const res = await db.collection(C.TEACHER_PAYOUTS).insertOne(payoutDoc);
    const payoutId = res.insertedId.toHexString();

    await db.collection(C.FINANCIAL_LEDGER).insertOne({
      entryType: 'PAYOUT_RESERVED',
      teacherId,
      payoutId,
      currency,
      amount: dto.amount,
      direction: 'DEBIT',
      balanceBucket: 'AVAILABLE',
      description: `Withdrawal request ${payoutDoc.payoutRef}`,
      createdAt: now,
    });

    await this.coursesAndAudit.recordAudit({
      actorId: teacherId,
      actorRole: Role.TEACHER,
      action: 'TEACHER_PAYOUT_REQUESTED',
      entityType: 'teacherPayout',
      entityId: payoutId,
      metadata: { amount: dto.amount, currency },
    });

    await this.coursesAndAudit.sendNotification({
      userId: teacherId,
      actorId: teacherId,
      category: 'PAYOUTS',
      title: `Payout request received (${payoutDoc.payoutRef})`,
      body: `We received your payout request for ${currency} ${dto.amount.toLocaleString()}. You will receive another email once the transfer is processed.`,
      actionUrl: `/teacher/${teacherId}/earnings`,
      sendEmail: true,
    });

    return { id: payoutId, ...payoutDoc };
  }

  async exportTeacherStatementCsv(teacherId: string): Promise<string> {
    const data = await this.getTeacherEarningsDashboard(teacherId);
    const header =
      'TransactionRef,ReceiptNumber,Date,Course,Student,Type,Currency,Gross,CommissionRate%,Commission,NetTeacherAmount,Status';
    const rows = data.transactions.map((t) =>
      [
        t.transactionRef,
        t.receiptNumber,
        t.paidAt ?? t.createdAt,
        `"${t.courseTitle.replace(/"/g, '""')}"`,
        `"${t.studentName.replace(/"/g, '""')}"`,
        t.paymentKind,
        t.currency,
        t.grossAmount,
        t.commissionRatePercent,
        t.commissionAmount,
        t.netTeacherAmount,
        t.status,
      ].join(','),
    );
    return [header, ...rows].join('\n');
  }

  async requestStudentRefund(studentId: string, dto: RequestRefundDto) {
    if (!ObjectId.isValid(dto.paymentId)) {
      throw new NotFoundException('Payment transaction not found');
    }
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const payment = await db
      .collection(C.PAYMENTS)
      .findOne({ _id: new ObjectId(dto.paymentId), studentId });
    if (!payment) {
      throw new NotFoundException('Payment transaction not found');
    }
    if (payment.status !== 'SUCCEEDED') {
      throw new BadRequestException('Only succeeded payments are eligible for a refund request');
    }
    if (dto.requestedAmount > Number(payment.grossAmount)) {
      throw new BadRequestException('Refund amount cannot exceed original payment amount');
    }

    const existingOpen = await db
      .collection(C.REFUND_REQUESTS)
      .findOne({ paymentId: dto.paymentId, status: 'PENDING' });
    if (existingOpen) {
      throw new ForbiddenException('A pending refund request already exists for this payment');
    }

    const now = new Date();
    const refundDoc = {
      paymentId: dto.paymentId,
      contractId: String(payment.contractId ?? ''),
      studentId,
      teacherId: String(payment.teacherId ?? ''),
      courseId: String(payment.courseId ?? ''),
      currency: String(payment.currency ?? 'JPY'),
      requestedAmount: dto.requestedAmount,
      approvedAmount: 0,
      reason: dto.reason.trim(),
      status: 'PENDING',
      adminResolutionNote: '',
      resolvedBy: null,
      resolvedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    const inserted = await db.collection(C.REFUND_REQUESTS).insertOne(refundDoc);
    await Promise.all([
      this.coursesAndAudit.sendNotification({
        userId: studentId,
        actorId: studentId,
        category: 'REFUNDS',
        title: 'Refund request submitted',
        body: `Your refund request for ${refundDoc.currency} ${refundDoc.requestedAmount.toLocaleString()} has been submitted for review.`,
        actionUrl: `/${studentId}/dashboard/my-teachers`,
        sendEmail: true,
      }),
      refundDoc.teacherId
        ? this.coursesAndAudit.sendNotification({
            userId: refundDoc.teacherId,
            actorId: studentId,
            category: 'REFUNDS',
            title: 'New student refund request',
            body: `A student submitted a refund request for ${refundDoc.currency} ${refundDoc.requestedAmount.toLocaleString()}. Reason: ${refundDoc.reason}`,
            actionUrl: `/teacher/${refundDoc.teacherId}/earnings`,
            sendEmail: true,
          })
        : Promise.resolve(),
    ]);
    return { id: inserted.insertedId.toHexString(), ...refundDoc };
  }
}
