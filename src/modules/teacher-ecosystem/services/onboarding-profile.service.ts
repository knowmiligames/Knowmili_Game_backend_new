import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ObjectId } from 'mongodb';
import { MongoService } from '@/infrastructure/mongo/mongo.service';
import { StorageService } from '@/infrastructure/storage/storage.service';
import { Role } from '@/common/types/role.enum';
import { ECOSYSTEM_COLLECTIONS, isTeacherPayoutCurrency } from '../teacher-ecosystem.types';
import { teachingPackageQuote } from '../teaching-package-price';
import { EcosystemRealtimeService } from '../realtime.service';
import { CoursesAndAuditService } from './courses-and-audit.service';
import type {
  PatchAvailabilityScheduleDateDto,
  SaveOnboardingStepDto,
  SaveTeacherSubjectsDto,
  SaveTeacherTeachingScopeDto,
  SubmitTeacherSubjectRequestDto,
  SubmitVerificationDto,
  UpdateTeacherAvailabilityDto,
  UpdateTeacherProfileDto,
  UpsertTeacherAvailabilityScheduleDto,
  UpsertTeacherServiceDto,
  UpsertTeachingPackageDto,
} from '../dto/teacher-ecosystem.dto';

const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'video/mp4',
  'video/webm',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);

@Injectable()
export class OnboardingProfileService {
  constructor(
    private readonly mongo: MongoService,
    private readonly storage: StorageService,
    private readonly coursesAndAudit: CoursesAndAuditService,
    private readonly realtime: EcosystemRealtimeService,
  ) {}

  async getOrCreateTeacherProfile(teacherId: string) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    let profile = await db.collection(C.TEACHER_PROFILES).findOne({ userId: teacherId });

    if (!profile) {
      const userDoc = ObjectId.isValid(teacherId)
        ? await db.collection('users').findOne({ _id: new ObjectId(teacherId) })
        : null;
      const now = new Date();
      const seedDoc = {
        userId: teacherId,
        fullName: String(userDoc?.displayName ?? 'Teacher'),
        avatarUrl: String(userDoc?.avatarUrl ?? ''),
        country: 'Japan',
        timezone: 'Asia/Tokyo',
        languages: ['Japanese', 'English'],
        teachingLanguages: ['Japanese', 'English'],
        contactEmail: String(userDoc?.email ?? ''),
        phone: '',
        professionalTitle: '',
        bio: '',
        yearsOfExperience: 0,
        qualifications: [],
        certificates: [],
        introVideoUrl: '',
        teachingMethods: [],
        faqs: [],
        supportedCourses: [],
        maxActiveStudents: 15,
        defaultSessionMinutes: 60,
        acceptingNewStudents: true,
        onlineStatus: 'ONLINE',
        onboardingStep: 1,
        onboardingCompleted: false,
        isVerified: false,
        verificationStatus: 'NOT_SUBMITTED',
        payoutMethod: 'STRIPE_CONNECT_SANDBOX',
        payoutCurrency: 'JPY',
        accountHolderName: '',
        bankName: '',
        maskedAccountLast4: '',
        payoutVerified: false,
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
        createdAt: now,
        updatedAt: now,
      };
      const res = await db.collection(C.TEACHER_PROFILES).insertOne(seedDoc);
      profile = { ...seedDoc, _id: res.insertedId };
    }

    const [availability, verifications, services, packages] = await Promise.all([
      this.getTeacherAvailability(teacherId),
      db
        .collection(C.TEACHER_VERIFICATIONS)
        .find({ teacherId })
        .sort({ submittedAt: -1 })
        .limit(5)
        .toArray(),
      db.collection(C.TEACHER_SERVICES).find({ teacherId }).toArray(),
      db
        .collection(C.TEACHER_PACKAGES)
        .find({ teacherId, isDeleted: { $ne: true } })
        .toArray(),
    ]);

    return {
      profile: this.serializeProfile(profile, true),
      availability,
      latestVerification: verifications[0] ? this.serializeDoc(verifications[0]) : null,
      verificationHistory: verifications.map((v) => this.serializeDoc(v)),
      services: services.map((s) => this.serializeDoc(s)),
      packages: packages.map((p) => this.serializeDoc(p)),
    };
  }

  async saveOnboardingStep(teacherId: string, dto: SaveOnboardingStepDto) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    await this.getOrCreateTeacherProfile(teacherId);

    const now = new Date();
    const p = dto.payload ?? {};
    const updatePatch: Record<string, unknown> = {
      updatedAt: now,
    };

    if (dto.step === 1) {
      if (typeof p.fullName === 'string') updatePatch.fullName = p.fullName.trim();
      if (typeof p.avatarUrl === 'string') updatePatch.avatarUrl = p.avatarUrl.trim();
      if (typeof p.country === 'string') updatePatch.country = p.country.trim();
      if (typeof p.timezone === 'string') updatePatch.timezone = p.timezone.trim();
      if (Array.isArray(p.languages)) updatePatch.languages = p.languages.map(String);
      if (typeof p.phone === 'string') updatePatch.phone = p.phone.trim();
      if (typeof p.contactEmail === 'string') updatePatch.contactEmail = p.contactEmail.trim();
    } else if (dto.step === 2) {
      if (typeof p.professionalTitle === 'string') {
        updatePatch.professionalTitle = p.professionalTitle.trim();
      }
      if (typeof p.bio === 'string') updatePatch.bio = p.bio.trim();
      if (p.yearsOfExperience !== undefined) {
        updatePatch.yearsOfExperience = Math.max(0, Number(p.yearsOfExperience) || 0);
      }
      if (Array.isArray(p.qualifications)) updatePatch.qualifications = p.qualifications;
      if (Array.isArray(p.certificates)) updatePatch.certificates = p.certificates;
      if (Array.isArray(p.teachingLanguages)) {
        updatePatch.teachingLanguages = p.teachingLanguages.map(String);
      }
      if (typeof p.introVideoUrl === 'string') updatePatch.introVideoUrl = p.introVideoUrl.trim();
      if (Array.isArray(p.teachingMethods)) {
        updatePatch.teachingMethods = p.teachingMethods.map(String);
      }
    } else if (dto.step === 3) {
      const enabledCourses = await this.coursesAndAudit.listEnabledReleaseCourses();
      const enabledSet = new Set(enabledCourses.map((c) => c.courseId));
      const requested = Array.isArray(p.supportedCourses)
        ? p.supportedCourses.map(String).filter((id) => enabledSet.has(id))
        : [];
      updatePatch.supportedCourses = requested;

      for (const courseId of requested) {
        const meta = enabledCourses.find((c) => c.courseId === courseId);
        await db.collection(C.TEACHER_SERVICES).updateOne(
          { teacherId, courseId },
          {
            $set: {
              teacherId,
              courseId,
              courseCode: meta?.code ?? courseId,
              courseTitle: meta?.title ?? courseId,
              category: meta?.category ?? 'JLPT',
              supportsPrivate: true,
              supportsGroup: Boolean(p.supportsGroup ?? false),
              isActive: true,
              updatedAt: now,
            },
            $setOnInsert: { createdAt: now, teachingMethodology: '' },
          },
          { upsert: true },
        );
      }
    } else if (dto.step === 4) {
      if (p.maxActiveStudents !== undefined) {
        updatePatch.maxActiveStudents = Math.max(1, Number(p.maxActiveStudents) || 15);
      }
      if (p.defaultSessionMinutes !== undefined) {
        updatePatch.defaultSessionMinutes = Math.max(15, Number(p.defaultSessionMinutes) || 60);
      }
      if (typeof p.timezone === 'string') {
        updatePatch.timezone = p.timezone.trim();
      }
      if (Array.isArray(p.weekdays)) {
        await this.updateAvailability(teacherId, {
          timezone: typeof p.timezone === 'string' ? p.timezone : 'Asia/Tokyo',
          sessionDurationMinutes: Number(p.defaultSessionMinutes) || 60,
          bufferMinutes: Number(p.bufferMinutes) || 10,
          weekdays: p.weekdays as Array<Record<string, unknown>>,
        });
      }
    } else if (dto.step === 5) {
      // Step 5 packages can be saved directly or via packages endpoint; if draft package passed:
      if (p.draftPackage && typeof p.draftPackage === 'object') {
        const dp = p.draftPackage as Record<string, unknown>;
        if (dp.name && dp.courseId) {
          await this.upsertPackage(teacherId, undefined, {
            name: String(dp.name),
            description: String(dp.description ?? 'Personal teaching package'),
            packageType: String(dp.packageType ?? 'MONTHLY_GUIDANCE'),
            courseId: String(dp.courseId),
            price: Math.max(0, Number(dp.price ?? 5000)),
            currency: dp.currency === 'USD' ? 'USD' : 'JPY',
            durationDays: Math.max(1, Number(dp.durationDays ?? 30)),
            liveClassesCount: Math.max(0, Number(dp.liveClassesCount ?? 4)),
            classDurationMinutes: Math.max(15, Number(dp.classDurationMinutes ?? 60)),
            assignmentsCount: Math.max(0, Number(dp.assignmentsCount ?? 4)),
            messagingSupport: dp.messagingSupport !== false,
            mockExamAccess: Boolean(dp.mockExamAccess),
            status: 'DRAFT',
          });
        }
      }
    } else if (dto.step === 6) {
      if (Array.isArray(p.identityDocuments) || Array.isArray(p.qualificationDocuments)) {
        await this.submitVerification(teacherId, {
          identityDocuments: (Array.isArray(p.identityDocuments)
            ? p.identityDocuments
            : []) as Array<Record<string, unknown>>,
          qualificationDocuments: (Array.isArray(p.qualificationDocuments)
            ? p.qualificationDocuments
            : []) as Array<Record<string, unknown>>,
          notes: typeof p.notes === 'string' ? p.notes : undefined,
        });
      }
    } else if (dto.step === 7) {
      if (typeof p.payoutMethod === 'string') updatePatch.payoutMethod = p.payoutMethod.trim();
      if (isTeacherPayoutCurrency(p.payoutCurrency)) {
        updatePatch.payoutCurrency = String(p.payoutCurrency).toUpperCase();
      }
      if (typeof p.accountHolderName === 'string') {
        updatePatch.accountHolderName = p.accountHolderName.trim();
      }
      if (typeof p.bankName === 'string') updatePatch.bankName = p.bankName.trim();
      if (typeof p.maskedAccountLast4 === 'string') {
        updatePatch.maskedAccountLast4 = p.maskedAccountLast4.replace(/\D/g, '').slice(-4);
      }
      updatePatch.payoutVerified = Boolean(updatePatch.accountHolderName);
    }

    const current = await db.collection(C.TEACHER_PROFILES).findOne({ userId: teacherId });
    const nextStep = Math.max(Number(current?.onboardingStep ?? 1), Math.min(7, dto.step + 1));
    updatePatch.onboardingStep = dto.completeOnboarding ? 7 : nextStep;
    if (dto.completeOnboarding || dto.step === 7) {
      updatePatch.onboardingCompleted = true;
    }

    await db.collection(C.TEACHER_PROFILES).updateOne({ userId: teacherId }, { $set: updatePatch });

    await this.coursesAndAudit.recordAudit({
      actorId: teacherId,
      actorRole: Role.TEACHER,
      action: `TEACHER_ONBOARDING_STEP_${dto.step}`,
      entityType: 'teacherProfile',
      entityId: teacherId,
    });

    return this.getOrCreateTeacherProfile(teacherId);
  }

  async updateProfile(teacherId: string, dto: UpdateTeacherProfileDto) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    await this.getOrCreateTeacherProfile(teacherId);

    const patch: Record<string, unknown> = { updatedAt: new Date() };
    const allowedKeys: Array<keyof UpdateTeacherProfileDto> = [
      'fullName',
      'displayName',
      'avatarUrl',
      'coverImageUrl',
      'country',
      'city',
      'timezone',
      'languages',
      'teachingLanguages',
      'phone',
      'contactEmail',
      'legalFullName',
      'professionalTitle',
      'shortIntroduction',
      'bio',
      'teachingPhilosophy',
      'teachingStyle',
      'yearsOfExperience',
      'qualifications',
      'certificates',
      'professionalCertifications',
      'japaneseLanguageQualifications',
      'workExperience',
      'introVideoUrl',
      'teachingMethods',
      'teachingSubjects',
      'specializations',
      'supportedExamTypes',
      'teachingLevels',
      'studentLevels',
      'offersIndividualClasses',
      'offersGroupClasses',
      'offersOnlineClasses',
      'offersPhysicalClasses',
      'hourlyRate',
      'monthlyPackagePrice',
      'coursePackagePrice',
      'pricingCurrency',
      'freeTrialLesson',
      'trialLessonDuration',
      'faqs',
      'supportedCourses',
      'maxActiveStudents',
      'defaultSessionMinutes',
      'acceptingNewStudents',
      'onlineStatus',
      'notificationPreferences',
      'privacySettings',
      'payoutMethod',
      'payoutCurrency',
      'accountHolderName',
      'bankName',
      'maskedAccountLast4',
    ];

    for (const key of allowedKeys) {
      if (dto[key] !== undefined) {
        if (key === 'maskedAccountLast4' && typeof dto[key] === 'string') {
          patch[key] = dto[key].replace(/\D/g, '').slice(-4);
        } else if (key === 'payoutCurrency') {
          if (isTeacherPayoutCurrency(dto.payoutCurrency)) {
            patch.payoutCurrency = String(dto.payoutCurrency).toUpperCase();
          }
        } else if (key === 'pricingCurrency') {
          if (isTeacherPayoutCurrency(dto.pricingCurrency)) {
            patch.pricingCurrency = String(dto.pricingCurrency).toUpperCase();
          }
        } else {
          patch[key] = dto[key];
        }
      }
    }

    if (dto.supportedCourses) {
      const enabled = await this.coursesAndAudit.listEnabledReleaseCourses();
      const validIds = new Set(enabled.map((c) => c.courseId));
      patch.supportedCourses = dto.supportedCourses.filter((c) => validIds.has(c));
    }

    if (dto.onlineStatus) {
      this.realtime.setPresence(teacherId, dto.onlineStatus);
    }

    const publicName = (dto.displayName ?? dto.fullName ?? '').trim();
    if (publicName && ObjectId.isValid(teacherId)) {
      await db
        .collection('users')
        .updateOne(
          { _id: new ObjectId(teacherId) },
          { $set: { displayName: publicName, updatedAt: new Date() } },
        );
    }

    await db.collection(C.TEACHER_PROFILES).updateOne({ userId: teacherId }, { $set: patch });
    return this.getOrCreateTeacherProfile(teacherId);
  }

  async getTeacherAvailability(teacherId: string) {
    const db = await this.mongo.getDb();
    const doc = await db
      .collection(ECOSYSTEM_COLLECTIONS.TEACHER_AVAILABILITY)
      .findOne({ teacherId });
    if (doc) {
      return this.serializeDoc(doc);
    }
    const defaultWeekdays = [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      dayOfWeek,
      enabled: dayOfWeek >= 1 && dayOfWeek <= 5,
      windows: dayOfWeek >= 1 && dayOfWeek <= 5 ? [{ startTime: '09:00', endTime: '17:00' }] : [],
    }));
    return {
      teacherId,
      timezone: 'Asia/Tokyo',
      sessionDurationMinutes: 60,
      bufferMinutes: 15,
      weekdays: defaultWeekdays,
      unavailableDates: [],
      holidays: [],
    };
  }

  async updateAvailability(teacherId: string, dto: UpdateTeacherAvailabilityDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const doc = {
      teacherId,
      timezone: dto.timezone ?? 'Asia/Tokyo',
      sessionDurationMinutes: dto.sessionDurationMinutes ?? 60,
      bufferMinutes: dto.bufferMinutes ?? 15,
      weekdays: dto.weekdays,
      unavailableDates: dto.unavailableDates ?? [],
      holidays: dto.holidays ?? [],
      updatedAt: now,
    };
    await db
      .collection(ECOSYSTEM_COLLECTIONS.TEACHER_AVAILABILITY)
      .updateOne({ teacherId }, { $set: doc }, { upsert: true });
    return doc;
  }

  private normalizeClockWindowList(raw: unknown): Array<{ startTime: string; endTime: string }> {
    if (!Array.isArray(raw)) return [];
    const clockRe = /^([01]\d|2[0-3]):([0-5]\d)$/;
    const parsed: Array<{ startMin: number; endMin: number; startTime: string; endTime: string }> =
      [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const w = item as Record<string, unknown>;
      const startTime = String(w.startTime ?? '').trim();
      const endTime = String(w.endTime ?? '').trim();
      const sm = clockRe.exec(startTime);
      const em = clockRe.exec(endTime);
      if (!sm || !em) {
        throw new BadRequestException(
          `Invalid time window "${startTime} – ${endTime}". Use 24-hour HH:mm format.`,
        );
      }
      const startMin = Number(sm[1]) * 60 + Number(sm[2]);
      const endMin = Number(em[1]) * 60 + Number(em[2]);
      if (endMin <= startMin) {
        throw new BadRequestException(
          `End time (${endTime}) must be after start time (${startTime}).`,
        );
      }
      parsed.push({ startMin, endMin, startTime, endTime });
    }
    parsed.sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
    const merged: Array<{ startMin: number; endMin: number; startTime: string; endTime: string }> =
      [];
    const fmt = (mins: number) =>
      `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
    for (const slot of parsed) {
      const prev = merged[merged.length - 1];
      if (prev && slot.startMin < prev.endMin) {
        prev.endMin = Math.max(prev.endMin, slot.endMin);
        prev.endTime = fmt(prev.endMin);
      } else {
        merged.push({ ...slot });
      }
    }
    return merged.map(({ startTime, endTime }) => ({ startTime, endTime }));
  }

  private assertValidDateKey(raw: unknown, fieldName: string): string {
    const val = String(raw ?? '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) {
      throw new BadRequestException(`Invalid ${fieldName} "${val}". Expected YYYY-MM-DD.`);
    }
    const [y, m, d] = val.split('-').map(Number);
    const dt = new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1));
    if (
      Number.isNaN(dt.getTime()) ||
      dt.getUTCFullYear() !== y ||
      dt.getUTCMonth() !== (m ?? 1) - 1 ||
      dt.getUTCDate() !== d
    ) {
      throw new BadRequestException(`Invalid calendar date for ${fieldName}: "${val}".`);
    }
    return val;
  }

  private countMatchingScheduleDates(input: {
    scopeType: string;
    startDate: string;
    endDate: string;
    specificDates: string[];
    weekdays: Array<{
      dayOfWeek: number;
      enabled: boolean;
      windows: Array<{ startTime: string; endTime: string }>;
    }>;
    excludedDates: string[];
    dateOverrides: Record<string, Array<{ startTime: string; endTime: string }>>;
  }): number {
    const excluded = new Set(input.excludedDates);
    if (input.scopeType === 'SPECIFIC_DATES') {
      return input.specificDates.filter((d) => !excluded.has(d)).length;
    }
    const enabledMap = new Map<number, number>();
    for (const w of input.weekdays) {
      if (w.enabled && w.windows.length > 0) {
        enabledMap.set(w.dayOfWeek, w.windows.length);
      }
    }
    const [sy, sm, sd] = input.startDate.split('-').map(Number);
    const [ey, em, ed] = input.endDate.split('-').map(Number);
    const startUtc = Date.UTC(sy!, (sm ?? 1) - 1, sd ?? 1);
    const endUtc = Date.UTC(ey!, (em ?? 1) - 1, ed ?? 1);
    let count = 0;
    const dayMs = 24 * 60 * 60 * 1000;
    for (let t = startUtc; t <= endUtc; t += dayMs) {
      const dt = new Date(t);
      const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
        dt.getUTCDate(),
      ).padStart(2, '0')}`;
      if (excluded.has(key)) continue;
      const override = input.dateOverrides[key];
      if (override && override.length > 0) {
        count += 1;
        continue;
      }
      if (enabledMap.has(dt.getUTCDay())) {
        count += 1;
      }
    }
    return count;
  }

  private async syncTeacherAvailabilitySummary(teacherId: string) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const allDocs = await db
      .collection(C.TEACHER_AVAILABILITY_SCHEDULES)
      .find({ teacherId })
      .toArray();
    const activeDocs = allDocs.filter((d) => d.isActive !== false);
    if (activeDocs.length === 0) {
      return;
    }

    const windowsByDay = new Map<number, Array<{ startTime: string; endTime: string }>>();
    for (let d = 0; d <= 6; d += 1) {
      windowsByDay.set(d, []);
    }

    for (const sched of activeDocs) {
      const scopeType = String(sched.scopeType ?? 'FULL_MONTH');
      const wList = Array.isArray(sched.weekdays)
        ? (sched.weekdays as Array<Record<string, unknown>>)
        : [];
      if (scopeType === 'SPECIFIC_DATES') {
        const defaultWins =
          wList.flatMap((w) =>
            Array.isArray(w.windows)
              ? (w.windows as Array<{ startTime: string; endTime: string }>)
              : [],
          ) ?? [];
        const dates = Array.isArray(sched.specificDates) ? sched.specificDates.map(String) : [];
        const overrides =
          sched.dateOverrides && typeof sched.dateOverrides === 'object'
            ? (sched.dateOverrides as Record<string, Array<{ startTime: string; endTime: string }>>)
            : {};
        for (const dk of dates) {
          const [y, m, day] = dk.split('-').map(Number);
          const dow = new Date(Date.UTC(y!, (m ?? 1) - 1, day ?? 1)).getUTCDay();
          const wins = overrides[dk] && overrides[dk].length > 0 ? overrides[dk] : defaultWins;
          windowsByDay.get(dow)?.push(...wins);
        }
      } else {
        for (const w of wList) {
          const dow = Number(w.dayOfWeek);
          if (dow >= 0 && dow <= 6 && w.enabled === true && Array.isArray(w.windows)) {
            windowsByDay
              .get(dow)
              ?.push(...(w.windows as Array<{ startTime: string; endTime: string }>));
          }
        }
      }
    }

    const latest = activeDocs[activeDocs.length - 1]!;
    const summaryWeekdays = [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => {
      const rawWins = windowsByDay.get(dayOfWeek) ?? [];
      const merged = rawWins.length > 0 ? this.normalizeClockWindowList(rawWins) : [];
      return {
        dayOfWeek,
        enabled: merged.length > 0,
        windows: merged,
      };
    });

    const existingSummary = await db.collection(C.TEACHER_AVAILABILITY).findOne({ teacherId });
    await db.collection(C.TEACHER_AVAILABILITY).updateOne(
      { teacherId },
      {
        $set: {
          teacherId,
          timezone: String(latest.timezone ?? existingSummary?.timezone ?? 'Asia/Tokyo'),
          sessionDurationMinutes: Number(
            latest.sessionDurationMinutes ?? existingSummary?.sessionDurationMinutes ?? 60,
          ),
          bufferMinutes: Number(latest.bufferMinutes ?? existingSummary?.bufferMinutes ?? 10),
          weekdays: summaryWeekdays,
          unavailableDates: Array.isArray(existingSummary?.unavailableDates)
            ? existingSummary.unavailableDates
            : [],
          holidays: Array.isArray(existingSummary?.holidays) ? existingSummary.holidays : [],
          updatedAt: new Date(),
        },
      },
      { upsert: true },
    );
  }

  async listAvailabilitySchedules(teacherId: string) {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection(ECOSYSTEM_COLLECTIONS.TEACHER_AVAILABILITY_SCHEDULES)
      .find({ teacherId })
      .sort({ startDate: 1, createdAt: -1 })
      .toArray();
    const active = docs.filter((d) => d.isActive !== false);
    return {
      schedules: active.map((d) => this.serializeDoc(d)),
    };
  }

  async upsertAvailabilitySchedule(
    teacherId: string,
    scheduleId: string | undefined,
    dto: UpsertTeacherAvailabilityScheduleDto,
  ) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const col = db.collection(C.TEACHER_AVAILABILITY_SCHEDULES);
    const now = new Date();

    const scopeType = dto.scopeType;
    const excludedDates = Array.from(
      new Set((dto.excludedDates ?? []).map((d) => this.assertValidDateKey(d, 'excludedDate'))),
    ).sort();

    const dateOverrides: Record<string, Array<{ startTime: string; endTime: string }>> = {};
    if (dto.dateOverrides && typeof dto.dateOverrides === 'object') {
      for (const [k, v] of Object.entries(dto.dateOverrides)) {
        const cleanDate = this.assertValidDateKey(k, 'dateOverride');
        const wins = this.normalizeClockWindowList(v);
        if (wins.length > 0) {
          dateOverrides[cleanDate] = wins;
        }
      }
    }

    let startDate = '';
    let endDate = '';
    let specificDates: string[] = [];
    const normalizedWeekdays = [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => {
      const found = (dto.weekdays ?? []).find((w) => Number(w.dayOfWeek) === dayOfWeek);
      const enabled = Boolean(found?.enabled);
      const windows = enabled ? this.normalizeClockWindowList(found?.windows ?? []) : [];
      return {
        dayOfWeek,
        enabled: enabled && windows.length > 0,
        windows,
      };
    });

    if (scopeType === 'SPECIFIC_DATES') {
      specificDates = Array.from(
        new Set((dto.specificDates ?? []).map((d) => this.assertValidDateKey(d, 'specificDate'))),
      ).sort();
      if (specificDates.length === 0) {
        throw new BadRequestException('Select at least one date on the calendar.');
      }
      startDate = specificDates[0]!;
      endDate = specificDates[specificDates.length - 1]!;

      // Collect time windows for specific dates (either from first enabled weekday rule or dateOverrides)
      const sharedWindows =
        normalizedWeekdays.find((w) => w.windows.length > 0)?.windows ??
        this.normalizeClockWindowList(
          (dto.weekdays ?? []).flatMap((w) => (Array.isArray(w.windows) ? w.windows : [])),
        );
      if (sharedWindows.length === 0 && Object.keys(dateOverrides).length === 0) {
        throw new BadRequestException('Add at least one free time slot for the selected date(s).');
      }
      if (sharedWindows.length > 0) {
        for (const w of normalizedWeekdays) {
          w.enabled = true;
          w.windows = sharedWindows;
        }
      }
    } else {
      startDate = this.assertValidDateKey(dto.startDate, 'startDate');
      endDate = this.assertValidDateKey(dto.endDate, 'endDate');
      if (endDate < startDate) {
        throw new BadRequestException('Schedule end date must be on or after the start date.');
      }
      const [sy, sm, sd] = startDate.split('-').map(Number);
      const [ey, em, ed] = endDate.split('-').map(Number);
      const spanDays =
        Math.round(
          (Date.UTC(ey!, (em ?? 1) - 1, ed ?? 1) - Date.UTC(sy!, (sm ?? 1) - 1, sd ?? 1)) /
            (24 * 60 * 60 * 1000),
        ) + 1;
      if (spanDays > 735) {
        throw new BadRequestException('Schedule duration cannot exceed 2 years at once.');
      }
      if (!normalizedWeekdays.some((w) => w.enabled && w.windows.length > 0)) {
        throw new BadRequestException(
          'Enable at least one day of the week with a valid free time slot.',
        );
      }
    }

    const activeDateCount = this.countMatchingScheduleDates({
      scopeType,
      startDate,
      endDate,
      specificDates,
      weekdays: normalizedWeekdays,
      excludedDates,
      dateOverrides,
    });
    if (activeDateCount === 0) {
      throw new BadRequestException(
        'None of the selected weekdays fall within the chosen date range. Adjust your dates or selected weekdays.',
      );
    }

    let existingIdObj: ObjectId | null = null;
    if (scheduleId) {
      if (!ObjectId.isValid(scheduleId)) {
        throw new NotFoundException('Availability schedule not found');
      }
      existingIdObj = new ObjectId(scheduleId);
      const existing = await col.findOne({ _id: existingIdObj });
      if (!existing || existing.isActive === false) {
        throw new NotFoundException('Availability schedule not found');
      }
      if (String(existing.teacherId) !== teacherId) {
        throw new ForbiddenException('You can only edit your own availability schedules');
      }
    }

    if (dto.replaceOverlapping === true) {
      const existingAll = await col.find({ teacherId }).toArray();
      for (const item of existingAll) {
        if (item.isActive === false) continue;
        if (existingIdObj && item._id instanceof ObjectId && item._id.equals(existingIdObj)) {
          continue;
        }
        const itemStart = String(item.startDate ?? '');
        const itemEnd = String(item.endDate ?? '');
        if (itemStart <= endDate && itemEnd >= startDate && item._id instanceof ObjectId) {
          await col.updateOne({ _id: item._id }, { $set: { isActive: false, updatedAt: now } });
        }
      }
    }

    const allowedColors = new Set([
      '#16A34A',
      '#0D9488',
      '#0284C7',
      '#7C3AED',
      '#D97706',
      '#33B679',
    ]);
    const color = dto.color && allowedColors.has(dto.color.trim()) ? dto.color.trim() : '#16A34A';

    const record = {
      teacherId,
      title: (dto.title ?? '').trim() || 'Available for Live Classes',
      scopeType,
      startDate,
      endDate,
      specificDates,
      weekdays: normalizedWeekdays,
      excludedDates,
      dateOverrides,
      sessionDurationMinutes: Math.min(
        240,
        Math.max(15, Number(dto.sessionDurationMinutes ?? 60) || 60),
      ),
      bufferMinutes: Math.min(120, Math.max(0, Number(dto.bufferMinutes ?? 10) || 0)),
      timezone: (dto.timezone ?? '').trim() || 'Asia/Tokyo',
      courseIds: Array.from(
        new Set((dto.courseIds ?? []).map((c) => String(c).trim()).filter(Boolean)),
      ),
      classTypes: Array.from(
        new Set((dto.classTypes ?? []).map((c) => String(c).trim()).filter(Boolean)),
      ),
      color,
      notes: (dto.notes ?? '').trim(),
      activeDateCount,
      isActive: true,
      updatedAt: now,
    };

    let savedId = scheduleId ?? '';
    if (existingIdObj) {
      await col.updateOne({ _id: existingIdObj }, { $set: record });
      savedId = existingIdObj.toHexString();
    } else {
      const inserted = await col.insertOne({ ...record, createdAt: now });
      savedId = inserted.insertedId.toHexString();
    }

    await this.syncTeacherAvailabilitySummary(teacherId);
    await this.coursesAndAudit.recordAudit({
      actorId: teacherId,
      actorRole: Role.TEACHER,
      action: existingIdObj
        ? 'TEACHER_AVAILABILITY_SCHEDULE_UPDATED'
        : 'TEACHER_AVAILABILITY_SCHEDULE_CREATED',
      entityType: 'teacherAvailabilitySchedule',
      entityId: savedId,
      label: `${record.title} (${scopeType}: ${startDate} to ${endDate})`,
    });

    const savedDoc = await col.findOne({ _id: new ObjectId(savedId) });
    return {
      schedule: savedDoc ? this.serializeDoc(savedDoc) : { id: savedId, ...record },
      activeDateCount,
    };
  }

  async patchAvailabilityScheduleDate(
    teacherId: string,
    scheduleId: string,
    dto: PatchAvailabilityScheduleDateDto,
  ) {
    if (!ObjectId.isValid(scheduleId)) {
      throw new NotFoundException('Availability schedule not found');
    }
    const dateKey = this.assertValidDateKey(dto.date, 'date');
    const db = await this.mongo.getDb();
    const col = db.collection(ECOSYSTEM_COLLECTIONS.TEACHER_AVAILABILITY_SCHEDULES);
    const _id = new ObjectId(scheduleId);
    const existing = await col.findOne({ _id });
    if (!existing || existing.isActive === false) {
      throw new NotFoundException('Availability schedule not found');
    }
    if (String(existing.teacherId) !== teacherId) {
      throw new ForbiddenException('You can only modify your own availability schedules');
    }

    const excludedSet = new Set(
      Array.isArray(existing.excludedDates) ? existing.excludedDates.map(String) : [],
    );
    const specificSet = new Set(
      Array.isArray(existing.specificDates) ? existing.specificDates.map(String) : [],
    );
    const overrides: Record<
      string,
      Array<{ startTime: string; endTime: string }>
    > = existing.dateOverrides && typeof existing.dateOverrides === 'object'
      ? {
          ...(existing.dateOverrides as Record<
            string,
            Array<{ startTime: string; endTime: string }>
          >),
        }
      : {};

    let isActive = true;
    if (dto.action === 'EXCLUDE_DATE') {
      excludedSet.add(dateKey);
      delete overrides[dateKey];
      if (String(existing.scopeType) === 'SPECIFIC_DATES') {
        specificSet.delete(dateKey);
        if (specificSet.size === 0) {
          isActive = false;
        }
      }
    } else if (dto.action === 'RESTORE_DATE') {
      excludedSet.delete(dateKey);
    } else if (dto.action === 'OVERRIDE_WINDOWS') {
      const wins = this.normalizeClockWindowList(dto.windows ?? []);
      if (wins.length === 0) {
        throw new BadRequestException('Provide at least one valid time slot for this date.');
      }
      excludedSet.delete(dateKey);
      overrides[dateKey] = wins;
    }

    const nextSpecificDates = Array.from(specificSet).sort();
    const nextExcludedDates = Array.from(excludedSet).sort();
    const now = new Date();

    await col.updateOne(
      { _id },
      {
        $set: {
          specificDates: nextSpecificDates,
          excludedDates: nextExcludedDates,
          dateOverrides: overrides,
          isActive,
          updatedAt: now,
        },
      },
    );

    await this.syncTeacherAvailabilitySummary(teacherId);
    const updated = await col.findOne({ _id });
    return {
      schedule: updated ? this.serializeDoc(updated) : null,
      isActive,
    };
  }

  async deleteAvailabilitySchedule(teacherId: string, scheduleId: string) {
    if (!ObjectId.isValid(scheduleId)) {
      throw new NotFoundException('Availability schedule not found');
    }
    const db = await this.mongo.getDb();
    const col = db.collection(ECOSYSTEM_COLLECTIONS.TEACHER_AVAILABILITY_SCHEDULES);
    const _id = new ObjectId(scheduleId);
    const existing = await col.findOne({ _id });
    if (!existing || existing.isActive === false) {
      throw new NotFoundException('Availability schedule not found');
    }
    if (String(existing.teacherId) !== teacherId) {
      throw new ForbiddenException('You can only delete your own availability schedules');
    }

    await col.updateOne(
      { _id },
      { $set: { isActive: false, deletedAt: new Date(), updatedAt: new Date() } },
    );
    await this.syncTeacherAvailabilitySummary(teacherId);

    return { deleted: true, id: scheduleId };
  }

  async submitVerification(teacherId: string, dto: SubmitVerificationDto) {
    if (dto.identityDocuments.length === 0 && dto.qualificationDocuments.length === 0) {
      throw new BadRequestException(
        'Please attach at least one identity or qualification document for verification.',
      );
    }
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const now = new Date();

    const record = {
      teacherId,
      identityDocuments: dto.identityDocuments,
      qualificationDocuments: dto.qualificationDocuments,
      notes: dto.notes ?? '',
      status: 'PENDING',
      reviewedBy: null,
      reviewedAt: null,
      rejectionReason: '',
      submittedAt: now,
      updatedAt: now,
    };

    const res = await db.collection(C.TEACHER_VERIFICATIONS).insertOne(record);
    await db.collection(C.TEACHER_PROFILES).updateOne(
      { userId: teacherId },
      {
        $set: {
          verificationStatus: 'PENDING',
          updatedAt: now,
        },
      },
    );

    await this.coursesAndAudit.recordAudit({
      actorId: teacherId,
      actorRole: Role.TEACHER,
      action: 'TEACHER_VERIFICATION_SUBMITTED',
      entityType: 'teacherVerification',
      entityId: res.insertedId.toHexString(),
    });

    await this.coursesAndAudit.sendNotification({
      userId: teacherId,
      actorId: teacherId,
      category: 'VERIFICATION',
      title: 'Verification documents submitted',
      body: 'We received your teacher verification documents. Our team will review your submission and email you as soon as a decision is made.',
      actionUrl: `/teacher/${teacherId}/verification`,
      sendEmail: true,
    });

    return { id: res.insertedId.toHexString(), ...record };
  }

  async listTeacherServices(teacherId: string) {
    const db = await this.mongo.getDb();
    const [services, enabledCourses, currentSubjects] = await Promise.all([
      db.collection(ECOSYSTEM_COLLECTIONS.TEACHER_SERVICES).find({ teacherId }).toArray(),
      this.coursesAndAudit.listEnabledReleaseCourses(),
      this.coursesAndAudit.listCurrentTeacherSubjects(),
    ]);
    const profile = await db
      .collection(ECOSYSTEM_COLLECTIONS.TEACHER_PROFILES)
      .findOne({ userId: teacherId });
    const realIds = new Set(enabledCourses.map((course) => course.courseId));
    return {
      services: services
        .filter((service) => realIds.has(String(service.courseId ?? '')))
        .map((s) => this.serializeDoc(s)),
      enabledCourses,
      currentSubjects,
      teachingLanguages: Array.isArray(profile?.teachingLanguages)
        ? profile.teachingLanguages.map(String)
        : [],
      teachingCountryCodes: Array.isArray(profile?.teachingCountryCodes)
        ? profile.teachingCountryCodes.map(String)
        : [],
      teachingAllCountries: profile?.teachingAllCountries === true,
    };
  }

  async getTeacherTeachingCatalog(teacherId: string) {
    await this.getOrCreateTeacherProfile(teacherId);
    const db = await this.mongo.getDb();
    const [catalog, profile] = await Promise.all([
      this.coursesAndAudit.listTeacherTeachingCatalog(),
      db.collection(ECOSYSTEM_COLLECTIONS.TEACHER_PROFILES).findOne({ userId: teacherId }),
    ]);
    return {
      ...catalog,
      teachingLanguages: Array.isArray(profile?.teachingLanguages)
        ? profile.teachingLanguages.map(String)
        : [],
      teachingCountryCodes: Array.isArray(profile?.teachingCountryCodes)
        ? profile.teachingCountryCodes.map(String)
        : [],
      teachingAllCountries: profile?.teachingAllCountries === true,
      selectedCourseIds: Array.isArray(profile?.supportedCourses)
        ? profile.supportedCourses
            .map(String)
            .filter((courseId) =>
              catalog.categories.some((category) =>
                category.subCategories.some((sub) => sub.id === courseId),
              ),
            )
        : [],
    };
  }

  async saveTeacherTeachingScope(teacherId: string, dto: SaveTeacherTeachingScopeDto) {
    const catalog = await this.coursesAndAudit.listTeacherTeachingCatalog();
    const allowedLanguages = new Set(catalog.languages.map((item) => item.name));
    const languages = Array.from(
      new Set(
        dto.languages
          .map((item) => String(item).trim())
          .filter((item) => allowedLanguages.has(item)),
      ),
    );
    if (languages.length === 0) {
      throw new BadRequestException('Select at least one language that is currently on Knowmili');
    }
    const allowedCountries = new Set(catalog.countries.map((item) => item.code));
    const allCountries = dto.allCountries === true;
    const countryCodes = allCountries
      ? catalog.countries.map((item) => item.code)
      : Array.from(
          new Set(
            (dto.countryCodes ?? [])
              .map((item) => String(item).trim().toUpperCase())
              .filter((item) => allowedCountries.has(item)),
          ),
        );
    if (!allCountries && countryCodes.length === 0) {
      throw new BadRequestException('Select at least one country, or choose all countries');
    }
    await this.getOrCreateTeacherProfile(teacherId);
    await this.mongo.getDb().then((db) =>
      db.collection(ECOSYSTEM_COLLECTIONS.TEACHER_PROFILES).updateOne(
        { userId: teacherId },
        {
          $set: {
            teachingLanguages: languages,
            teachingCountryCodes: countryCodes,
            teachingAllCountries: allCountries,
            updatedAt: new Date(),
          },
        },
      ),
    );
    return this.getTeacherTeachingCatalog(teacherId);
  }

  async upsertTeacherService(teacherId: string, dto: UpsertTeacherServiceDto) {
    const enabled = await this.coursesAndAudit.listEnabledReleaseCourses();
    const currentSubjects = await this.coursesAndAudit.listCurrentTeacherSubjects();
    const course =
      currentSubjects.find((c) => c.courseId === dto.courseId) ??
      enabled.find((c) => c.courseId === dto.courseId);
    if (!course) {
      throw new BadRequestException('Selected course is not enabled for the current release');
    }
    const db = await this.mongo.getDb();
    const now = new Date();
    await db.collection(ECOSYSTEM_COLLECTIONS.TEACHER_SERVICES).updateOne(
      { teacherId, courseId: dto.courseId },
      {
        $set: {
          teacherId,
          courseId: dto.courseId,
          courseCode: course.code,
          courseTitle: course.title,
          category: course.category,
          supportsPrivate: dto.supportsPrivate !== false,
          supportsGroup: Boolean(dto.supportsGroup),
          teachingMethodology: dto.teachingMethodology ?? '',
          isActive: dto.isActive !== false,
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true },
    );

    await this.getOrCreateTeacherProfile(teacherId);
    if (dto.isActive !== false) {
      await db
        .collection(ECOSYSTEM_COLLECTIONS.TEACHER_PROFILES)
        .updateOne(
          { userId: teacherId },
          { $addToSet: { supportedCourses: dto.courseId }, $set: { updatedAt: now } },
        );
    } else {
      const profile = await db
        .collection(ECOSYSTEM_COLLECTIONS.TEACHER_PROFILES)
        .findOne({ userId: teacherId });
      const remaining = Array.isArray(profile?.supportedCourses)
        ? profile.supportedCourses.map(String).filter((courseId) => courseId !== dto.courseId)
        : [];
      await db
        .collection(ECOSYSTEM_COLLECTIONS.TEACHER_PROFILES)
        .updateOne(
          { userId: teacherId },
          { $set: { supportedCourses: remaining, updatedAt: now } },
        );
    }

    return this.listTeacherServices(teacherId);
  }

  async getTeacherSubjectSetup(teacherId: string) {
    await this.getOrCreateTeacherProfile(teacherId);
    const db = await this.mongo.getDb();
    const [profile, enabledCourses, currentSubjects, requests] = await Promise.all([
      db.collection(ECOSYSTEM_COLLECTIONS.TEACHER_PROFILES).findOne({ userId: teacherId }),
      this.coursesAndAudit.listEnabledReleaseCourses(),
      this.coursesAndAudit.listCurrentTeacherSubjects(),
      db
        .collection(ECOSYSTEM_COLLECTIONS.TEACHER_SUBJECT_REQUESTS)
        .find({ teacherId })
        .sort({ createdAt: -1 })
        .limit(20)
        .toArray(),
    ]);
    const selectedCourseIds = Array.isArray(profile?.supportedCourses)
      ? profile.supportedCourses.map(String).filter(Boolean)
      : [];
    return {
      enabledCourses,
      currentSubjects,
      selectedCourseIds,
      subjectSetupSkipped: profile?.subjectSetupSkipped === true,
      requests: requests.map((doc) => this.serializeDoc(doc)),
    };
  }

  async saveTeacherSubjects(teacherId: string, dto: SaveTeacherSubjectsDto) {
    const enabled = await this.coursesAndAudit.listEnabledReleaseCourses();
    const validIds = new Set(enabled.map((course) => course.courseId));
    const courseIds = Array.from(
      new Set(dto.courseIds.map((id) => String(id).trim()).filter((id) => validIds.has(id))),
    );
    if (courseIds.length === 0) {
      throw new BadRequestException('Select at least one Knowmili subject');
    }
    await this.getOrCreateTeacherProfile(teacherId);
    for (const courseId of courseIds) {
      await this.upsertTeacherService(teacherId, {
        courseId,
        isActive: true,
        supportsPrivate: true,
      });
    }
    await this.mongo.getDb().then((db) =>
      db.collection(ECOSYSTEM_COLLECTIONS.TEACHER_PROFILES).updateOne(
        { userId: teacherId },
        {
          $set: {
            subjectSetupSkipped: false,
            subjectSetupCompletedAt: new Date(),
            updatedAt: new Date(),
          },
        },
      ),
    );
    return this.getTeacherSubjectSetup(teacherId);
  }

  async skipTeacherSubjectSetup(teacherId: string) {
    await this.getOrCreateTeacherProfile(teacherId);
    await this.mongo
      .getDb()
      .then((db) =>
        db
          .collection(ECOSYSTEM_COLLECTIONS.TEACHER_PROFILES)
          .updateOne(
            { userId: teacherId },
            { $set: { subjectSetupSkipped: true, updatedAt: new Date() } },
          ),
      );
    return this.getTeacherSubjectSetup(teacherId);
  }

  async submitTeacherSubjectRequest(teacherId: string, dto: SubmitTeacherSubjectRequestDto) {
    const subjectName = dto.subjectName.trim();
    const qualifications = dto.qualifications.trim();
    if (subjectName.length < 2) {
      throw new BadRequestException('Enter the subject you want to teach');
    }
    if (qualifications.length < 10) {
      throw new BadRequestException('Add your qualifications for this subject');
    }
    const enabled = await this.coursesAndAudit.listEnabledReleaseCourses();
    const needle = subjectName.toLowerCase();
    const existing = enabled.find(
      (course) =>
        course.courseId.toLowerCase() === needle ||
        course.code.toLowerCase() === needle ||
        course.title.toLowerCase() === needle,
    );
    if (existing) {
      throw new BadRequestException(
        `${existing.title} is already on Knowmili. Select it from the subject list.`,
      );
    }

    await this.getOrCreateTeacherProfile(teacherId);
    const db = await this.mongo.getDb();
    const now = new Date();
    const record = {
      teacherId,
      subjectName,
      qualifications,
      requestAddToPlatform: dto.requestAddToPlatform === true,
      status: 'PENDING',
      createdAt: now,
      updatedAt: now,
    };
    const inserted = await db
      .collection(ECOSYSTEM_COLLECTIONS.TEACHER_SUBJECT_REQUESTS)
      .insertOne(record);

    await this.coursesAndAudit.recordAudit({
      actorId: teacherId,
      actorRole: Role.TEACHER,
      action: 'TEACHER_SUBJECT_REQUESTED',
      entityType: 'teacherSubjectRequest',
      entityId: inserted.insertedId.toHexString(),
      label: `Requested subject ${subjectName}`,
    });

    await this.coursesAndAudit.sendNotification({
      userId: teacherId,
      actorId: teacherId,
      category: 'SUBJECT_REQUEST',
      title: `Subject request submitted: ${subjectName}`,
      body: `We received your request to teach "${subjectName}" on Knowmili. We will review your qualifications and notify you by email.`,
      actionUrl: `/teacher/${teacherId}/courses`,
      sendEmail: true,
    });

    return { id: inserted.insertedId.toHexString(), ...record, createdAt: now.toISOString() };
  }

  async listTeacherPackages(teacherId: string) {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection(ECOSYSTEM_COLLECTIONS.TEACHER_PACKAGES)
      .find({ teacherId, isDeleted: { $ne: true } })
      .sort({ createdAt: -1 })
      .toArray();
    return { packages: docs.map((d) => this.serializeDoc(d)) };
  }

  async upsertPackage(
    teacherId: string,
    packageId: string | undefined,
    dto: UpsertTeachingPackageDto,
  ) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const profile = await db.collection(C.TEACHER_PROFILES).findOne({ userId: teacherId });

    const requestedStatus = dto.status ?? 'DRAFT';
    const isApproved = profile?.isVerified === true && profile?.verificationStatus === 'APPROVED';

    if (dto.packageType === 'LEVEL_HIRE') {
      const requestedDays = Number(dto.durationDays ?? 0);
      if (requestedDays < 1 || requestedDays > 7) {
        throw new BadRequestException(
          'Course level hire days must be between 1 and 7 days (within a single week).',
        );
      }
    }

    const enabledCourses = await this.coursesAndAudit.listEnabledReleaseCourses();
    const matchedCourse = enabledCourses.find(
      (course) =>
        course.courseId === dto.courseId ||
        course.code === dto.courseId ||
        course.linkedSubCategoryId === dto.courseId,
    );
    if (enabledCourses.length > 0 && !matchedCourse) {
      throw new BadRequestException('Select a published Knowmili course for this package');
    }

    const supportedCourses = Array.isArray(profile?.supportedCourses)
      ? profile.supportedCourses.map(String)
      : [];
    const realSupported = supportedCourses.filter((courseId) =>
      enabledCourses.some((course) => course.courseId === courseId),
    );
    if (realSupported.length > 0 && !realSupported.includes(dto.courseId)) {
      throw new BadRequestException(
        'Add this course in My Courses before creating a package for it',
      );
    }

    const resolvedCourseId = matchedCourse?.courseId ?? dto.courseId;
    const courseTitle =
      matchedCourse?.title ?? (await this.coursesAndAudit.resolveCourseTitle(dto.courseId));
    const currency = isTeacherPayoutCurrency(dto.currency)
      ? String(dto.currency).toUpperCase()
      : isTeacherPayoutCurrency(profile?.pricingCurrency)
        ? String(profile?.pricingCurrency).toUpperCase()
        : 'JPY';
    const now = new Date();
    const levelNumber = Number(dto.levelNumber ?? 0);

    let effectivePrice = Math.max(0, Number(dto.price ?? 0));
    let inheritedDayHours = 0;
    if (dto.packageType === 'LEVEL_HIRE') {
      const dayPkg = await db.collection(C.TEACHER_PACKAGES).findOne({
        teacherId,
        courseId: resolvedCourseId,
        packageType: 'DAY_HIRE',
        isDeleted: { $ne: true },
      });
      if (dayPkg) {
        const levelDays = Math.max(1, Math.min(7, Math.round(Number(dto.durationDays ?? 1))));
        const dayQuote = teachingPackageQuote({
          price: dayPkg.price,
          currency,
          discountEnabled: dayPkg.discountEnabled === true,
          discountType: dayPkg.discountType,
          discountValue: dayPkg.discountValue,
        });
        if (effectivePrice <= 0 && dayQuote.salePrice > 0) {
          effectivePrice = dayQuote.salePrice * levelDays;
        }
        inheritedDayHours = Math.max(0, Number(dayPkg.hoursPerDay ?? dayPkg.totalHours ?? 0));
      }
    }

    const isPaid = effectivePrice > 0;
    // Mandatory Security & Business Rule: Prevent unapproved teachers from publishing paid services
    if (requestedStatus === 'PUBLISHED' && isPaid && !isApproved) {
      throw new ForbiddenException(
        'Only verified and approved teachers can publish paid teaching packages. Save as DRAFT until verification is approved.',
      );
    }

    const quote = teachingPackageQuote({
      price: effectivePrice,
      currency,
      discountEnabled: dto.discountEnabled === true,
      discountType: dto.discountType,
      discountValue: dto.discountValue,
    });

    const roundHours = (val: number) => Math.round(Math.max(0, val) * 100) / 100;
    let hourlyRate = Math.max(0, Number(dto.hourlyRate ?? 0));
    let hoursPerDay = roundHours(Number(dto.hoursPerDay ?? 0));
    let daysPerWeek = Math.max(0, Math.round(Number(dto.daysPerWeek ?? 0)));
    let weeksPerMonth = Math.max(0, Math.round(Number(dto.weeksPerMonth ?? 0)));
    let teachingDaysCount = Math.max(0, Math.round(Number(dto.teachingDaysCount ?? 0)));
    let totalHours = roundHours(Number(dto.totalHours ?? 0));

    if (dto.packageType === 'HOUR_HIRE') {
      teachingDaysCount = 1;
      hoursPerDay = 1;
      totalHours = 1;
      hourlyRate = hourlyRate > 0 ? hourlyRate : quote.salePrice;
    } else if (dto.packageType === 'DAY_HIRE') {
      teachingDaysCount = 1;
      hoursPerDay = hoursPerDay > 0 ? hoursPerDay : totalHours > 0 ? totalHours : 1;
      totalHours = totalHours > 0 ? totalHours : hoursPerDay;
    } else if (dto.packageType === 'MONTH_HIRE') {
      weeksPerMonth = weeksPerMonth > 0 ? Math.min(6, weeksPerMonth) : 4;
      daysPerWeek = daysPerWeek > 0 ? Math.min(7, daysPerWeek) : 2;
      teachingDaysCount = teachingDaysCount > 0 ? teachingDaysCount : weeksPerMonth * daysPerWeek;
      hoursPerDay = hoursPerDay > 0 ? hoursPerDay : 1;
      totalHours = totalHours > 0 ? totalHours : roundHours(teachingDaysCount * hoursPerDay);
    } else if (dto.packageType === 'LEVEL_HIRE') {
      const levelDays = Math.max(1, Math.min(7, Math.round(Number(dto.durationDays ?? 1))));
      teachingDaysCount = levelDays;
      hoursPerDay =
        hoursPerDay > 0 ? hoursPerDay : inheritedDayHours > 0 ? roundHours(inheritedDayHours) : 1;
      totalHours = roundHours(levelDays * hoursPerDay);
    }

    const derivedLiveClasses =
      dto.liveClassesCount > 0 ? dto.liveClassesCount : teachingDaysCount;
    const derivedClassMinutes =
      hoursPerDay > 0
        ? Math.max(15, Math.min(1440, Math.round(hoursPerDay * 60)))
        : dto.classDurationMinutes ?? 60;

    const payload = {
      teacherId,
      name: dto.name.trim(),
      description: dto.description.trim(),
      packageType: dto.packageType,
      courseId: resolvedCourseId,
      courseTitle,
      levelNumber: dto.packageType === 'LEVEL_HIRE' && levelNumber > 0 ? levelNumber : 0,
      levelTitle: dto.packageType === 'LEVEL_HIRE' ? String(dto.levelTitle ?? '').trim() : '',
      price: quote.listPrice,
      discountEnabled: quote.hasDiscount,
      discountType: quote.discountType,
      discountValue: quote.discountValue,
      salePrice: quote.salePrice,
      currency,
      durationDays: dto.durationDays,
      liveClassesCount: derivedLiveClasses,
      classDurationMinutes: derivedClassMinutes,
      hourlyRate,
      hoursPerDay,
      daysPerWeek,
      weeksPerMonth,
      teachingDaysCount,
      totalHours,
      assignmentsCount: dto.assignmentsCount ?? 0,
      messagingSupport: dto.messagingSupport !== false,
      progressReviewFrequency: dto.progressReviewFrequency ?? 'WEEKLY',
      mockExamAccess: Boolean(dto.mockExamAccess),
      maxStudents: dto.maxStudents ?? (dto.packageType === 'GROUP_PACKAGE' ? 10 : 1),
      isGroup: dto.packageType === 'GROUP_PACKAGE' || (dto.maxStudents ?? 1) > 1,
      cancellationPolicy:
        dto.cancellationPolicy ?? 'Cancel up to 24 hours before scheduled sessions.',
      autoRenewEligible: Boolean(dto.autoRenewEligible),
      features: (dto.features ?? []).map(String),
      status: requestedStatus,
      isDeleted: false,
      updatedAt: now,
    };

    if (dto.packageType === 'HOUR_HIRE' && quote.salePrice > 0) {
      await db
        .collection(C.TEACHER_PROFILES)
        .updateOne({ userId: teacherId }, { $set: { hourlyRate: quote.salePrice, updatedAt: now } });
    }

    if (packageId) {
      if (!ObjectId.isValid(packageId)) {
        throw new NotFoundException('Teaching package not found');
      }
      const existing = await db
        .collection(C.TEACHER_PACKAGES)
        .findOne({ _id: new ObjectId(packageId), teacherId });
      if (!existing) {
        throw new NotFoundException('Teaching package not found');
      }
      await db
        .collection(C.TEACHER_PACKAGES)
        .updateOne({ _id: new ObjectId(packageId) }, { $set: payload });
      return { id: packageId, ...payload };
    }

    const inserted = await db
      .collection(C.TEACHER_PACKAGES)
      .insertOne({ ...payload, createdAt: now });

    return { id: inserted.insertedId.toHexString(), ...payload, createdAt: now.toISOString() };
  }

  async deletePackage(teacherId: string, packageId: string) {
    if (!ObjectId.isValid(packageId)) {
      throw new NotFoundException('Package not found');
    }
    const db = await this.mongo.getDb();
    const res = await db
      .collection(ECOSYSTEM_COLLECTIONS.TEACHER_PACKAGES)
      .updateOne(
        { _id: new ObjectId(packageId), teacherId },
        { $set: { isDeleted: true, status: 'UNPUBLISHED', updatedAt: new Date() } },
      );
    if (res.matchedCount === 0) {
      throw new NotFoundException('Package not found');
    }
    return { deleted: true, id: packageId };
  }

  async createAuthorizedUploadUrl(
    actorId: string,
    input: { fileName: string; contentType: string; sizeBytes: number; folder?: string },
  ) {
    const mime = input.contentType.toLowerCase().trim();
    if (!ALLOWED_UPLOAD_MIME_TYPES.has(mime)) {
      throw new BadRequestException(`Unsupported file type: ${mime}`);
    }
    if (input.sizeBytes <= 0 || input.sizeBytes > 50 * 1024 * 1024) {
      throw new BadRequestException('File size must be between 1 byte and 50 MB');
    }
    const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80);
    const folder = (input.folder ?? 'materials').replace(/[^a-zA-Z0-9_-]/g, '');
    const storageKey = `teacher-ecosystem/${folder}/${actorId}/${Date.now()}-${safeName}`;

    let uploadUrl = '';
    try {
      uploadUrl = await this.storage.createUploadUrl(storageKey, mime, 300);
    } catch {
      uploadUrl = '';
    }

    return {
      storageKey,
      uploadUrl,
      authorizedAccessPath: `/api/v1/teacher-ecosystem/files/access?key=${encodeURIComponent(storageKey)}`,
      maxSizeBytes: 50 * 1024 * 1024,
    };
  }

  serializeProfile(doc: Record<string, unknown>, includePrivate: boolean) {
    const base = {
      id: doc._id instanceof ObjectId ? doc._id.toHexString() : String(doc.id ?? ''),
      userId: String(doc.userId ?? ''),
      fullName: String(doc.fullName ?? 'Teacher'),
      displayName: String(doc.displayName ?? doc.fullName ?? 'Teacher'),
      avatarUrl: String(doc.avatarUrl ?? ''),
      coverImageUrl: String(doc.coverImageUrl ?? ''),
      country: String(doc.country ?? 'Japan'),
      city: String(doc.city ?? ''),
      timezone: String(doc.timezone ?? 'Asia/Tokyo'),
      languages: Array.isArray(doc.languages) ? doc.languages.map(String) : [],
      teachingLanguages: Array.isArray(doc.teachingLanguages)
        ? doc.teachingLanguages.map(String)
        : [],
      teachingCountryCodes: Array.isArray(doc.teachingCountryCodes)
        ? doc.teachingCountryCodes.map(String)
        : [],
      teachingAllCountries: doc.teachingAllCountries === true,
      professionalTitle: String(doc.professionalTitle ?? ''),
      shortIntroduction: String(doc.shortIntroduction ?? ''),
      bio: String(doc.bio ?? ''),
      teachingPhilosophy: String(doc.teachingPhilosophy ?? ''),
      teachingStyle: String(doc.teachingStyle ?? ''),
      yearsOfExperience: Number(doc.yearsOfExperience ?? 0),
      qualifications: Array.isArray(doc.qualifications) ? doc.qualifications : [],
      certificates: Array.isArray(doc.certificates)
        ? (doc.certificates as Array<Record<string, unknown>>).map((c) => ({
            name: String(c.name ?? ''),
            issuer: String(c.issuer ?? ''),
            year: c.year ?? '',
            fileUrl: String(c.fileUrl ?? ''),
          }))
        : [],
      professionalCertifications: Array.isArray(doc.professionalCertifications)
        ? doc.professionalCertifications
        : [],
      japaneseLanguageQualifications: Array.isArray(doc.japaneseLanguageQualifications)
        ? doc.japaneseLanguageQualifications
        : [],
      workExperience: Array.isArray(doc.workExperience) ? doc.workExperience : [],
      introVideoUrl: String(doc.introVideoUrl ?? ''),
      teachingMethods: Array.isArray(doc.teachingMethods) ? doc.teachingMethods.map(String) : [],
      teachingSubjects: Array.isArray(doc.teachingSubjects) ? doc.teachingSubjects.map(String) : [],
      specializations: Array.isArray(doc.specializations) ? doc.specializations.map(String) : [],
      supportedExamTypes: Array.isArray(doc.supportedExamTypes)
        ? doc.supportedExamTypes.map(String)
        : [],
      teachingLevels: Array.isArray(doc.teachingLevels) ? doc.teachingLevels.map(String) : [],
      studentLevels: Array.isArray(doc.studentLevels) ? doc.studentLevels.map(String) : [],
      offersIndividualClasses: doc.offersIndividualClasses !== false,
      offersGroupClasses: doc.offersGroupClasses === true,
      offersOnlineClasses: doc.offersOnlineClasses !== false,
      offersPhysicalClasses: doc.offersPhysicalClasses === true,
      hourlyRate: Number(doc.hourlyRate ?? 0),
      monthlyPackagePrice: Number(doc.monthlyPackagePrice ?? 0),
      coursePackagePrice: Number(doc.coursePackagePrice ?? 0),
      pricingCurrency: isTeacherPayoutCurrency(doc.pricingCurrency)
        ? String(doc.pricingCurrency).toUpperCase()
        : 'JPY',
      freeTrialLesson: doc.freeTrialLesson === true,
      trialLessonDuration: Number(doc.trialLessonDuration ?? 0),
      faqs: Array.isArray(doc.faqs) ? doc.faqs : [],
      supportedCourses: Array.isArray(doc.supportedCourses) ? doc.supportedCourses.map(String) : [],
      maxActiveStudents: Number(doc.maxActiveStudents ?? 15),
      defaultSessionMinutes: Number(doc.defaultSessionMinutes ?? 60),
      acceptingNewStudents: doc.acceptingNewStudents !== false,
      onlineStatus: String(doc.onlineStatus ?? 'ONLINE'),
      isVerified: doc.isVerified === true,
      verificationStatus: String(doc.verificationStatus ?? 'NOT_SUBMITTED'),
      ratingAverage: Number(doc.ratingAverage ?? 0),
      ratingCount: Number(doc.ratingCount ?? 0),
      teachingQualityAvg: Number(doc.teachingQualityAvg ?? 0),
      communicationAvg: Number(doc.communicationAvg ?? 0),
      organizationAvg: Number(doc.organizationAvg ?? 0),
      activeStudentsCount: Number(doc.activeStudentsCount ?? 0),
      completedStudentsCount: Number(doc.completedStudentsCount ?? 0),
      isDemoSeed: doc.isDemoSeed === true,
    };

    if (!includePrivate) {
      // Strictly strip private personal info & payout/verification internals on public endpoints
      return base;
    }

    return {
      ...base,
      contactEmail: String(doc.contactEmail ?? ''),
      phone: String(doc.phone ?? ''),
      legalFullName: String(doc.legalFullName ?? ''),
      onboardingStep: Number(doc.onboardingStep ?? 1),
      onboardingCompleted: doc.onboardingCompleted === true,
      payoutMethod: String(doc.payoutMethod ?? 'STRIPE_CONNECT_SANDBOX'),
      payoutCurrency: String(doc.payoutCurrency ?? 'JPY'),
      accountHolderName: String(doc.accountHolderName ?? ''),
      bankName: String(doc.bankName ?? ''),
      maskedAccountLast4: String(doc.maskedAccountLast4 ?? ''),
      payoutVerified: doc.payoutVerified === true,
      notificationPreferences: (doc.notificationPreferences as Record<string, unknown>) ?? {},
      privacySettings: (doc.privacySettings as Record<string, unknown>) ?? {},
    };
  }

  private serializeDoc(doc: Record<string, unknown>) {
    const { _id, ...rest } = doc;
    return {
      id: _id instanceof ObjectId ? _id.toHexString() : String(doc.id ?? ''),
      ...rest,
    };
  }
}
