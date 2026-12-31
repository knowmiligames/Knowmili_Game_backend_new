import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ObjectId } from 'mongodb';
import { MongoService } from '@/infrastructure/mongo/mongo.service';
import { escapeRegex } from '@/common/security/input-sanitizer';
import { Role } from '@/common/types/role.enum';
import { ECOSYSTEM_COLLECTIONS } from '../teacher-ecosystem.types';
import {
  calculateMultiSlotPackagePricing,
  getWeekBoundsForDateKey,
  isCustomSlotBookingAllowed,
  publicPackagePriceFields,
} from '../teaching-package-price';
import { EcosystemRealtimeService } from '../realtime.service';
import { CoursesAndAuditService } from './courses-and-audit.service';
import { OnboardingProfileService } from './onboarding-profile.service';
import type {
  CreateHireRequestDto,
  RespondHireRequestDto,
  SelectEnrollmentModeDto,
} from '../dto/teacher-ecosystem.dto';

const SAVED_TEACHING_PACKAGE_STATUSES = ['PUBLISHED', 'DRAFT'];
const SPECIAL_SESSION_CLASS_TYPES = new Set([
  'SPECIAL_SESSION',
  'REVISION_CLASS',
  'MOCK_EXAM_DISCUSSION',
]);

function zonedDateClockToUtc(dateKey: string, clock: string, timeZone: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  const [hh, mm] = clock.split(':').map(Number);
  const guessUtc = Date.UTC(y || 2026, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0);
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const parts = Object.fromEntries(
      fmt.formatToParts(new Date(guessUtc)).map((p) => [p.type, p.value]),
    );
    const tzHour = Number(parts.hour ?? 0) % 24;
    const asIfUtc = Date.UTC(
      Number(parts.year ?? y),
      Number(parts.month ?? m) - 1,
      Number(parts.day ?? d),
      tzHour,
      Number(parts.minute ?? mm),
      Number(parts.second ?? 0),
    );
    return new Date(guessUtc - (asIfUtc - guessUtc));
  } catch {
    return new Date(`${dateKey}T${clock}:00Z`);
  }
}

function formatUtcInTimeZone(date: Date, timeZone: string): { dateKey: string; clock: string } {
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
    const hh = String(Number(parts.hour ?? 0) % 24).padStart(2, '0');
    const mm = String(parts.minute ?? '00').padStart(2, '0');
    return {
      dateKey: `${parts.year}-${parts.month}-${parts.day}`,
      clock: `${hh}:${mm}`,
    };
  } catch {
    const iso = date.toISOString();
    return { dateKey: iso.slice(0, 10), clock: iso.slice(11, 16) };
  }
}

function isRealPublishedPackage(
  pkg: Record<string, unknown>,
  realCourseIds: Set<string>,
) {
  const courseId = String(pkg.courseId ?? '');
  const name = String(pkg.name ?? '');
  const status = String(pkg.status ?? '');
  if (!realCourseIds.has(courseId)) return false;
  if (pkg.isDemoSeed === true) return false;
  if (/\(DEMO\)/i.test(name)) return false;
  if (status && !SAVED_TEACHING_PACKAGE_STATUSES.includes(status)) return false;
  if (!(Number(pkg.price ?? 0) > 0)) return false;
  return true;
}

@Injectable()
export class MarketplaceHiringService {
  constructor(
    private readonly mongo: MongoService,
    private readonly coursesAndAudit: CoursesAndAuditService,
    private readonly onboardingProfile: OnboardingProfileService,
    private readonly realtime: EcosystemRealtimeService,
  ) {}

  async browseMarketplace(
    query: {
      q?: string;
      courseId?: string;
      courseIds?: string;
      language?: string;
      minPrice?: number;
      maxPrice?: number;
      weekday?: number;
      qualification?: string;
      minRating?: number;
      minExperience?: number;
      classType?: 'private' | 'group';
      sort?: string;
      page?: number;
      limit?: number;
    },
    viewerStudentId?: string,
  ) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;

    const filter: Record<string, unknown> = {
      isVerified: true,
      verificationStatus: 'APPROVED',
      isDeactivated: { $ne: true },
      'supportedCourses.0': { $exists: true },
    };

    const requestedCourseIds = Array.from(
      new Set(
        [query.courseId?.trim() ?? '', ...(query.courseIds ?? '').split(',')]
          .map((item) => item.trim())
          .filter(Boolean),
      ),
    );
    if (requestedCourseIds.length === 1) {
      filter.supportedCourses = requestedCourseIds[0];
    } else if (requestedCourseIds.length > 1) {
      filter.supportedCourses = { $in: requestedCourseIds };
    }
    if (query.language) {
      const langRegex = new RegExp(`^${escapeRegex(query.language.trim())}$`, 'i');
      filter.$or = [{ languages: langRegex }, { teachingLanguages: langRegex }];
    }
    if (query.minRating !== undefined && !Number.isNaN(Number(query.minRating))) {
      filter.ratingAverage = { $gte: Number(query.minRating) };
    }
    if (query.minExperience !== undefined && !Number.isNaN(Number(query.minExperience))) {
      filter.yearsOfExperience = { $gte: Number(query.minExperience) };
    }
    if (query.q && query.q.trim()) {
      const rx = new RegExp(escapeRegex(query.q.trim()), 'i');
      filter.$and = [
        {
          $or: [
            { fullName: rx },
            { displayName: rx },
            { professionalTitle: rx },
            { shortIntroduction: rx },
            { bio: rx },
            { supportedCourses: rx },
          ],
        },
      ];
    }

    const profiles = await db.collection(C.TEACHER_PROFILES).find(filter).toArray();
    const teacherIds = profiles.map((p) => String(p.userId));

    const [allPackages, availabilities, favorites, enabledCourses] = await Promise.all([
      db
        .collection(C.TEACHER_PACKAGES)
        .find({
          teacherId: { $in: teacherIds },
          status: { $in: SAVED_TEACHING_PACKAGE_STATUSES },
          isDeleted: { $ne: true },
        })
        .toArray(),
      db
        .collection(C.TEACHER_AVAILABILITY)
        .find({ teacherId: { $in: teacherIds } })
        .toArray(),
      viewerStudentId
        ? db
            .collection(C.TEACHER_FAVORITES)
            .find({ studentId: viewerStudentId })
            .toArray()
        : Promise.resolve([]),
      this.coursesAndAudit.listEnabledReleaseCourses(),
    ]);

    const courseTitleMap = new Map(enabledCourses.map((c) => [c.courseId, c.title]));
    const browseCourseIds = new Set(enabledCourses.map((c) => c.courseId));
    const packagesByTeacher = new Map<string, Array<Record<string, unknown>>>();
    for (const pkg of allPackages) {
      if (!isRealPublishedPackage(pkg, browseCourseIds)) continue;
      const tid = String(pkg.teacherId);
      const list = packagesByTeacher.get(tid) ?? [];
      list.push({
        id: pkg._id.toHexString(),
        name: String(pkg.name ?? ''),
        packageType: String(pkg.packageType ?? ''),
        courseId: String(pkg.courseId ?? ''),
        courseTitle: String(pkg.courseTitle ?? ''),
        levelNumber: Number(pkg.levelNumber ?? 0),
        levelTitle: String(pkg.levelTitle ?? ''),
        ...publicPackagePriceFields(pkg),
        currency: String(pkg.currency ?? 'JPY'),
        durationDays: Number(pkg.durationDays ?? 30),
        liveClassesCount: Number(pkg.liveClassesCount ?? 0),
        classDurationMinutes: Number(pkg.classDurationMinutes ?? 60),
        assignmentsCount: Number(pkg.assignmentsCount ?? 0),
        messagingSupport: pkg.messagingSupport !== false,
        mockExamAccess: Boolean(pkg.mockExamAccess),
        isGroup: Boolean(pkg.isGroup),
        maxStudents: Number(pkg.maxStudents ?? 1),
        features: Array.isArray(pkg.features) ? pkg.features : [],
      });
      packagesByTeacher.set(tid, list);
    }

    const availMap = new Map(availabilities.map((a) => [String(a.teacherId), a]));
    const favSet = new Set(favorites.map((f) => String(f.teacherId)));

    const cards = [];
    for (const prof of profiles) {
      const tid = String(prof.userId);
      const pkgs = packagesByTeacher.get(tid) ?? [];
      const matchingCoursePkgs =
        requestedCourseIds.length > 0
          ? pkgs.filter((p) => requestedCourseIds.includes(String(p.courseId)))
          : pkgs;

      if (query.classType === 'private' && !matchingCoursePkgs.some((p) => !p.isGroup)) {
        continue;
      }
      if (query.classType === 'group' && !matchingCoursePkgs.some((p) => p.isGroup)) {
        continue;
      }

      const prices = matchingCoursePkgs.map((p) => Number(p.price));
      const startingPrice = prices.length > 0 ? Math.min(...prices) : 0;
      const currency =
        matchingCoursePkgs.length > 0 ? String(matchingCoursePkgs[0]!.currency) : 'JPY';

      if (
        query.minPrice !== undefined &&
        !Number.isNaN(Number(query.minPrice)) &&
        startingPrice < Number(query.minPrice)
      ) {
        continue;
      }
      if (
        query.maxPrice !== undefined &&
        !Number.isNaN(Number(query.maxPrice)) &&
        Number(query.maxPrice) > 0 &&
        startingPrice > Number(query.maxPrice)
      ) {
        continue;
      }

      if (query.qualification && query.qualification.trim()) {
        const qRx = new RegExp(escapeRegex(query.qualification.trim()), 'i');
        const quals = Array.isArray(prof.qualifications) ? prof.qualifications : [];
        const certs = Array.isArray(prof.certificates) ? prof.certificates : [];
        const hasQual =
          quals.some((q: Record<string, unknown>) =>
            qRx.test(`${String(q.degree ?? '')} ${String(q.institution ?? '')}`),
          ) ||
          certs.some((c: Record<string, unknown>) =>
            qRx.test(`${String(c.name ?? '')} ${String(c.issuer ?? '')}`),
          );
        if (!hasQual) continue;
      }

      const avail = availMap.get(tid);
      const weekdays = Array.isArray(avail?.weekdays)
        ? (avail.weekdays as Array<Record<string, unknown>>)
        : [];
      const activeWeekdays = weekdays
        .filter((w) => w.enabled === true)
        .map((w) => Number(w.dayOfWeek));

      if (
        query.weekday !== undefined &&
        !Number.isNaN(Number(query.weekday)) &&
        !activeWeekdays.includes(Number(query.weekday))
      ) {
        continue;
      }

      const publicProf = this.onboardingProfile.serializeProfile(prof, false);
      const currentSupportedCourses = publicProf.supportedCourses.filter((cid) =>
        courseTitleMap.has(cid),
      );
      if (
        requestedCourseIds.length > 0 &&
        !requestedCourseIds.some((courseId) => currentSupportedCourses.includes(courseId))
      ) {
        continue;
      }
      cards.push({
        ...publicProf,
        supportedCourses: currentSupportedCourses,
        supportedCourseDetails: currentSupportedCourses.map((cid) => ({
          courseId: cid,
          title: courseTitleMap.get(cid) ?? cid,
        })),
        packages: matchingCoursePkgs,
        startingPrice,
        currency,
        availableWeekdays: activeWeekdays,
        hasCapacity: publicProf.activeStudentsCount < publicProf.maxActiveStudents,
        isFavorite: favSet.has(tid),
        livePresence: this.realtime.getPresence(tid).status,
      });
    }

    const sortKey = query.sort ?? 'rating';
    cards.sort((a, b) => {
      if (sortKey === 'price_asc') return a.startingPrice - b.startingPrice;
      if (sortKey === 'price_desc') return b.startingPrice - a.startingPrice;
      if (sortKey === 'experience') return b.yearsOfExperience - a.yearsOfExperience;
      if (sortKey === 'students') return b.completedStudentsCount - a.completedStudentsCount;
      return b.ratingAverage - a.ratingAverage || b.yearsOfExperience - a.yearsOfExperience;
    });

    return {
      ...this.coursesAndAudit.paginate(cards, query.page ?? 1, query.limit ?? 12),
      enabledCourses,
    };
  }

  async listSystemLecturers(query: {
    q?: string;
    country?: string;
    courseId?: string;
    courseIds?: string;
    categoryId?: string;
    language?: string;
    verifiedOnly?: boolean;
    realOnly?: boolean;
    sort?: string;
    page?: number;
    limit?: number;
  }) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;

    const [teacherUsers, profileDocs, enabledCourses, teachingCatalog] = await Promise.all([
      db
        .collection('users')
        .find({
          role: Role.TEACHER,
          isActive: { $ne: false },
          status: { $ne: 'deactivated' },
        })
        .toArray(),
      db
        .collection(C.TEACHER_PROFILES)
        .find({ isDeactivated: { $ne: true } })
        .toArray(),
      this.coursesAndAudit.listEnabledReleaseCourses(),
      query.categoryId?.trim()
        ? this.coursesAndAudit.listTeacherTeachingCatalog()
        : Promise.resolve(null),
    ]);

    const userMap = new Map(teacherUsers.map((u) => [u._id.toHexString(), u]));
    const profileMap = new Map(profileDocs.map((p) => [String(p.userId), p]));
    const realCourseIds = new Set(enabledCourses.map((course) => course.courseId));
    const categoryCourseIds = query.categoryId?.trim()
      ? (teachingCatalog?.categories.find((category) => category.id === query.categoryId?.trim())
          ?.subCategories ?? []
        ).map((sub) => sub.id)
      : [];
    const requestedCourseIds = Array.from(
      new Set(
        [
          query.courseId?.trim() ?? '',
          ...(query.courseIds ?? '')
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean),
          ...categoryCourseIds,
        ].filter(Boolean),
      ),
    );
    const courseFilterRequested = Boolean(
      query.courseId?.trim() || query.courseIds?.trim() || query.categoryId?.trim(),
    );

    const allTeacherIds = Array.from(
      new Set([...userMap.keys(), ...profileMap.keys()]),
    );

    const [allPackages, availabilities] = await Promise.all([
      allTeacherIds.length > 0
        ? db
            .collection(C.TEACHER_PACKAGES)
            .find({
              teacherId: { $in: allTeacherIds },
              status: { $in: SAVED_TEACHING_PACKAGE_STATUSES },
              isDeleted: { $ne: true },
            })
            .toArray()
        : Promise.resolve([]),
      allTeacherIds.length > 0
        ? db
            .collection(C.TEACHER_AVAILABILITY)
            .find({ teacherId: { $in: allTeacherIds } })
            .toArray()
        : Promise.resolve([]),
    ]);

    const courseTitleMap = new Map(enabledCourses.map((c) => [c.courseId, c.title]));
    const lecturerCourseIds = new Set(enabledCourses.map((c) => c.courseId));
    const packagesByTeacher = new Map<string, Array<Record<string, unknown>>>();
    for (const pkg of allPackages) {
      if (!isRealPublishedPackage(pkg, lecturerCourseIds)) continue;
      const tid = String(pkg.teacherId);
      const list = packagesByTeacher.get(tid) ?? [];
      list.push({
        id: pkg._id.toHexString(),
        name: String(pkg.name ?? ''),
        packageType: String(pkg.packageType ?? ''),
        courseId: String(pkg.courseId ?? ''),
        courseTitle: String(pkg.courseTitle ?? ''),
        levelNumber: Number(pkg.levelNumber ?? 0),
        levelTitle: String(pkg.levelTitle ?? ''),
        ...publicPackagePriceFields(pkg),
        currency: String(pkg.currency ?? 'JPY'),
        durationDays: Number(pkg.durationDays ?? 30),
        liveClassesCount: Number(pkg.liveClassesCount ?? 0),
        classDurationMinutes: Number(pkg.classDurationMinutes ?? 60),
        assignmentsCount: Number(pkg.assignmentsCount ?? 0),
        messagingSupport: pkg.messagingSupport !== false,
        mockExamAccess: Boolean(pkg.mockExamAccess),
        isGroup: Boolean(pkg.isGroup),
      });
      packagesByTeacher.set(tid, list);
    }

    const availMap = new Map(availabilities.map((a) => [String(a.teacherId), a]));
    const countrySet = new Set<string>();
    const allCards = [];

    for (const tid of allTeacherIds) {
      const userDoc = userMap.get(tid);
      const profDoc = profileMap.get(tid);
      if (userDoc && userDoc.isActive === false) continue;
      if (!profDoc) continue;
      const listedCourses = Array.isArray(profDoc.supportedCourses)
        ? profDoc.supportedCourses.map(String).filter((courseId) => realCourseIds.has(courseId))
        : [];
      if (listedCourses.length === 0) continue;

      const publicProf = this.onboardingProfile.serializeProfile(profDoc, false);

      if (publicProf.country) {
        countrySet.add(publicProf.country);
      }

      const pkgs = packagesByTeacher.get(tid) ?? [];
      const prices = pkgs.map((p) => Number(p.price));
      const startingPrice = prices.length > 0 ? Math.min(...prices) : 0;
      const currency = pkgs.length > 0 ? String(pkgs[0]!.currency) : 'JPY';

      const avail = availMap.get(tid);
      const weekdays = Array.isArray(avail?.weekdays)
        ? (avail.weekdays as Array<Record<string, unknown>>)
        : [];
      const availableWeekdays = weekdays
        .filter((w) => w.enabled === true)
        .map((w) => Number(w.dayOfWeek));

      const realSupportedCourses = publicProf.supportedCourses.filter((cid) =>
        courseTitleMap.has(cid),
      );
      const supportedCourseDetails = realSupportedCourses.map((cid) => ({
        courseId: cid,
        title: courseTitleMap.get(cid) ?? cid,
      }));

      allCards.push({
        ...publicProf,
        supportedCourses: realSupportedCourses,
        supportedCourseDetails,
        packages: pkgs,
        packagesCount: pkgs.length,
        startingPrice,
        currency,
        availableWeekdays,
        livePresence: this.realtime.getPresence(tid).status,
        joinedAt:
          (profDoc?.createdAt instanceof Date
            ? profDoc.createdAt.toISOString()
            : userDoc?.createdAt instanceof Date
              ? userDoc.createdAt.toISOString()
              : '') || '',
      });
    }

    const totalSystemLecturers = allCards.length;
    const countries = Array.from(countrySet).sort((a, b) => a.localeCompare(b));

    const filtered = allCards.filter((card) => {
      if (query.realOnly && card.isDemoSeed) return false;
      if (query.verifiedOnly && !card.isVerified) return false;
      if (query.country && query.country.trim()) {
        if (card.country.toLowerCase() !== query.country.trim().toLowerCase()) return false;
      }
      if (courseFilterRequested) {
        if (
          requestedCourseIds.length === 0 ||
          !requestedCourseIds.some((courseId) => card.supportedCourses.includes(courseId))
        ) {
          return false;
        }
      }
      if (query.language && query.language.trim()) {
        const langLower = query.language.trim().toLowerCase();
        const hasLang =
          card.languages.some((l) => l.toLowerCase() === langLower) ||
          card.teachingLanguages.some((l) => l.toLowerCase() === langLower);
        if (!hasLang) return false;
      }
      if (query.q && query.q.trim()) {
        const rx = new RegExp(escapeRegex(query.q.trim()), 'i');
        const haystack = [
          card.fullName,
          card.displayName,
          card.professionalTitle,
          card.country,
          card.city,
          card.shortIntroduction,
          card.bio,
          ...card.languages,
          ...card.supportedCourseDetails.map((c) => c.title),
        ].join(' ');
        if (!rx.test(haystack)) return false;
      }
      return true;
    });

    const sortKey = query.sort ?? 'featured';
    filtered.sort((a, b) => {
      if (sortKey === 'name') return a.fullName.localeCompare(b.fullName);
      if (sortKey === 'experience') return b.yearsOfExperience - a.yearsOfExperience;
      if (sortKey === 'price_asc') {
        const pa = a.startingPrice > 0 ? a.startingPrice : Number.MAX_SAFE_INTEGER;
        const pb = b.startingPrice > 0 ? b.startingPrice : Number.MAX_SAFE_INTEGER;
        return pa - pb;
      }
      if (sortKey === 'rating') {
        return b.ratingAverage - a.ratingAverage || b.yearsOfExperience - a.yearsOfExperience;
      }
      // Default 'featured': verified first, then rating, then experience
      if (a.isVerified !== b.isVerified) return a.isVerified ? -1 : 1;
      return (
        b.ratingAverage - a.ratingAverage ||
        b.yearsOfExperience - a.yearsOfExperience ||
        a.fullName.localeCompare(b.fullName)
      );
    });

    return {
      ...this.coursesAndAudit.paginate(filtered, query.page ?? 1, query.limit ?? 24),
      totalSystemLecturers: query.realOnly ? filtered.length : totalSystemLecturers,
      countries,
      enabledCourses,
    };
  }

  async getPublicLecturerDetail(teacherId: string) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;

    const [prof, userDoc, enabledCourses] = await Promise.all([
      db.collection(C.TEACHER_PROFILES).findOne({
        userId: teacherId,
        isDeactivated: { $ne: true },
      }),
      ObjectId.isValid(teacherId)
        ? db.collection('users').findOne({
            _id: new ObjectId(teacherId),
            role: Role.TEACHER,
            isActive: { $ne: false },
          })
        : Promise.resolve(null),
      this.coursesAndAudit.listEnabledReleaseCourses(),
    ]);

    if (!prof && !userDoc) {
      throw new NotFoundException('Lecturer profile not found');
    }
    if (!prof) {
      throw new NotFoundException('Lecturer profile not found');
    }

    const [packages, availability, reviews] = await Promise.all([
      db
        .collection(C.TEACHER_PACKAGES)
        .find({
          teacherId,
          status: { $in: SAVED_TEACHING_PACKAGE_STATUSES },
          isDeleted: { $ne: true },
        })
        .sort({ price: 1 })
        .toArray(),
      prof ? this.onboardingProfile.getTeacherAvailability(teacherId) : Promise.resolve(null),
      db
        .collection(C.TEACHER_REVIEWS)
        .find({ teacherId, status: 'PUBLISHED' })
        .sort({ createdAt: -1 })
        .limit(20)
        .toArray(),
    ]);

    const reviewerMap = await this.coursesAndAudit.getUserSummaryMap(
      reviews.map((r) => String(r.studentId)),
    );
    const courseTitleMap = new Map(enabledCourses.map((c) => [c.courseId, c.title]));
    const realPackages = packages.filter((pkg) => isRealPublishedPackage(pkg, new Set(courseTitleMap.keys())));

    const publicProfile = prof
      ? this.onboardingProfile.serializeProfile(prof, false)
      : {
          id: teacherId,
          userId: teacherId,
          fullName: String(userDoc?.displayName ?? 'Knowmili Lecturer'),
          avatarUrl: String(userDoc?.avatarUrl ?? ''),
          country: String(userDoc?.country ?? 'Japan'),
          timezone: 'Asia/Tokyo',
          languages: ['Japanese', 'English'],
          teachingLanguages: ['Japanese', 'English'],
          professionalTitle: 'Knowmili Subject Lecturer',
          bio: 'Registered lecturer teaching courses and exam preparation on Knowmili.',
          yearsOfExperience: 1,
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
          isVerified: false,
          verificationStatus: 'NOT_SUBMITTED',
          ratingAverage: 0,
          ratingCount: 0,
          teachingQualityAvg: 0,
          communicationAvg: 0,
          organizationAvg: 0,
          activeStudentsCount: 0,
          completedStudentsCount: 0,
          isDemoSeed: false,
        };

    const privacy = ((prof?.privacySettings as Record<string, unknown>) ?? {});
    const showPublicAvailability = privacy.showAvailabilityPublicly !== false;
    const bookingCalendar = showPublicAvailability
      ? await this.buildPublicBookingCalendarData(teacherId, String(publicProfile.timezone ?? 'Asia/Tokyo'))
      : { availabilitySchedules: [], upcomingSessions: [] };

    return {
      teacher: {
        ...publicProfile,
        supportedCourses: publicProfile.supportedCourses.filter((cid) => courseTitleMap.has(cid)),
        supportedCourseDetails: publicProfile.supportedCourses
          .filter((cid) => courseTitleMap.has(cid))
          .map((cid) => ({
            courseId: cid,
            title: courseTitleMap.get(cid) ?? cid,
          })),
        livePresence: this.realtime.getPresence(teacherId).status,
      },
      schedule: showPublicAvailability ? availability : null,
      availabilitySchedules: bookingCalendar.availabilitySchedules,
      upcomingSessions: bookingCalendar.upcomingSessions,
      packages: realPackages.map((pkg) => ({
        id: pkg._id.toHexString(),
        name: String(pkg.name ?? ''),
        description: String(pkg.description ?? ''),
        packageType: String(pkg.packageType ?? ''),
        courseId: String(pkg.courseId ?? ''),
        courseTitle: String(pkg.courseTitle ?? ''),
        levelNumber: Number(pkg.levelNumber ?? 0),
        levelTitle: String(pkg.levelTitle ?? ''),
        ...publicPackagePriceFields(pkg),
        currency: String(pkg.currency ?? 'JPY'),
        durationDays: Number(pkg.durationDays ?? 30),
        liveClassesCount: Number(pkg.liveClassesCount ?? 0),
        classDurationMinutes: Number(pkg.classDurationMinutes ?? 60),
        assignmentsCount: Number(pkg.assignmentsCount ?? 0),
        messagingSupport: pkg.messagingSupport !== false,
        progressReviewFrequency: String(pkg.progressReviewFrequency ?? 'WEEKLY'),
        mockExamAccess: Boolean(pkg.mockExamAccess),
        maxStudents: Number(pkg.maxStudents ?? 1),
        isGroup: Boolean(pkg.isGroup),
        cancellationPolicy: String(pkg.cancellationPolicy ?? ''),
        autoRenewEligible: Boolean(pkg.autoRenewEligible),
        features: Array.isArray(pkg.features) ? pkg.features : [],
      })),
      reviews: reviews.map((rev) => ({
        id: rev._id.toHexString(),
        studentId: String(rev.studentId ?? ''),
        studentName: reviewerMap.get(String(rev.studentId))?.displayName ?? 'Verified Learner',
        courseTitle: String(rev.courseTitle ?? ''),
        overallRating: Number(rev.overallRating ?? 5),
        comment: String(rev.comment ?? ''),
        teacherResponse: String(rev.teacherResponse ?? ''),
        createdAt: rev.createdAt instanceof Date ? rev.createdAt.toISOString() : '',
      })),
    };
  }

  async getPublicTeacherProfile(teacherId: string, viewerStudentId?: string) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const prof = await db.collection(C.TEACHER_PROFILES).findOne({
      userId: teacherId,
      isDeactivated: { $ne: true },
    });
    if (!prof || prof.isVerified !== true || prof.verificationStatus !== 'APPROVED') {
      throw new NotFoundException('Verified teacher profile not found');
    }
    const [packages, availability, reviews, enabledCourses, favDoc] = await Promise.all([
      db
        .collection(C.TEACHER_PACKAGES)
        .find({
          teacherId,
          status: { $in: SAVED_TEACHING_PACKAGE_STATUSES },
          isDeleted: { $ne: true },
        })
        .sort({ price: 1 })
        .toArray(),
      this.onboardingProfile.getTeacherAvailability(teacherId),
      db
        .collection(C.TEACHER_REVIEWS)
        .find({ teacherId, status: 'PUBLISHED' })
        .sort({ createdAt: -1 })
        .limit(30)
        .toArray(),
      this.coursesAndAudit.listEnabledReleaseCourses(),
      viewerStudentId
        ? db
            .collection(C.TEACHER_FAVORITES)
            .findOne({ studentId: viewerStudentId, teacherId })
        : Promise.resolve(null),
    ]);

    const reviewerMap = await this.coursesAndAudit.getUserSummaryMap(
      reviews.map((r) => String(r.studentId)),
    );
    const courseTitleMap = new Map(enabledCourses.map((c) => [c.courseId, c.title]));
    const realPackages = packages.filter((pkg) => isRealPublishedPackage(pkg, new Set(courseTitleMap.keys())));
    const publicProfile = this.onboardingProfile.serializeProfile(prof, false);
    const privacy = (prof.privacySettings as Record<string, unknown>) ?? {};
    const showPublicAvailability = privacy.showAvailabilityPublicly !== false;
    const bookingCalendar = showPublicAvailability
      ? await this.buildPublicBookingCalendarData(teacherId, String(publicProfile.timezone ?? 'Asia/Tokyo'))
      : { availabilitySchedules: [], upcomingSessions: [] };

    return {
      teacher: {
        ...publicProfile,
        supportedCourses: publicProfile.supportedCourses.filter((cid) => courseTitleMap.has(cid)),
        supportedCourseDetails: publicProfile.supportedCourses
          .filter((cid) => courseTitleMap.has(cid))
          .map((cid) => ({
            courseId: cid,
            title: courseTitleMap.get(cid) ?? cid,
          })),
        isFavorite: Boolean(favDoc),
        livePresence: this.realtime.getPresence(teacherId).status,
      },
      schedule: showPublicAvailability ? availability : null,
      availabilitySchedules: bookingCalendar.availabilitySchedules,
      upcomingSessions: bookingCalendar.upcomingSessions,
      packages: realPackages.map((pkg) => ({
        id: pkg._id.toHexString(),
        name: String(pkg.name ?? ''),
        description: String(pkg.description ?? ''),
        packageType: String(pkg.packageType ?? ''),
        courseId: String(pkg.courseId ?? ''),
        courseTitle: String(pkg.courseTitle ?? ''),
        levelNumber: Number(pkg.levelNumber ?? 0),
        levelTitle: String(pkg.levelTitle ?? ''),
        ...publicPackagePriceFields(pkg),
        currency: String(pkg.currency ?? 'JPY'),
        durationDays: Number(pkg.durationDays ?? 30),
        liveClassesCount: Number(pkg.liveClassesCount ?? 0),
        classDurationMinutes: Number(pkg.classDurationMinutes ?? 60),
        assignmentsCount: Number(pkg.assignmentsCount ?? 0),
        messagingSupport: pkg.messagingSupport !== false,
        progressReviewFrequency: String(pkg.progressReviewFrequency ?? 'WEEKLY'),
        mockExamAccess: Boolean(pkg.mockExamAccess),
        maxStudents: Number(pkg.maxStudents ?? 1),
        isGroup: Boolean(pkg.isGroup),
        cancellationPolicy: String(pkg.cancellationPolicy ?? ''),
        autoRenewEligible: Boolean(pkg.autoRenewEligible),
        features: Array.isArray(pkg.features) ? pkg.features : [],
      })),
      reviews: reviews.map((rev) => ({
        id: rev._id.toHexString(),
        studentId: String(rev.studentId ?? ''),
        studentName: reviewerMap.get(String(rev.studentId))?.displayName ?? 'Verified Learner',
        courseTitle: String(rev.courseTitle ?? ''),
        overallRating: Number(rev.overallRating ?? 5),
        teachingQualityRating: Number(rev.teachingQualityRating ?? 5),
        communicationRating: Number(rev.communicationRating ?? 5),
        organizationRating: Number(rev.organizationRating ?? 5),
        comment: String(rev.comment ?? ''),
        teacherResponse: String(rev.teacherResponse ?? ''),
        teacherRespondedAt: rev.teacherRespondedAt ?? null,
        isVerifiedEngagement: rev.isVerifiedEngagement === true,
        createdAt:
          rev.createdAt instanceof Date ? rev.createdAt.toISOString() : String(rev.createdAt ?? ''),
      })),
    };
  }

  async compareTeachers(teacherIds: string[]) {
    const cleanIds = Array.from(new Set(teacherIds.filter(Boolean))).slice(0, 4);
    const results = [];
    for (const id of cleanIds) {
      try {
        const detail = await this.getPublicTeacherProfile(id);
        results.push(detail);
      } catch {
        // skip invalid or unverified IDs
      }
    }
    return { teachers: results };
  }

  async toggleFavoriteTeacher(studentId: string, teacherId: string) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const existing = await db
      .collection(C.TEACHER_FAVORITES)
      .findOne({ studentId, teacherId });
    if (existing) {
      await db.collection(C.TEACHER_FAVORITES).deleteOne({ _id: existing._id });
      return { isFavorite: false, teacherId };
    }
    await db.collection(C.TEACHER_FAVORITES).insertOne({
      studentId,
      teacherId,
      createdAt: new Date(),
    });
    return { isFavorite: true, teacherId };
  }

  async listFavoriteTeachers(studentId: string) {
    const db = await this.mongo.getDb();
    const favs = await db
      .collection(ECOSYSTEM_COLLECTIONS.TEACHER_FAVORITES)
      .find({ studentId })
      .toArray();
    if (favs.length === 0) return { teachers: [] };
    const browse = await this.browseMarketplace({ limit: 100 }, studentId);
    const favIds = new Set(favs.map((f) => String(f.teacherId)));
    return {
      teachers: browse.items.filter((t) => favIds.has(t.userId)),
    };
  }

  async selectCourseEnrollmentMode(studentId: string, dto: SelectEnrollmentModeDto) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const courseTitle = await this.coursesAndAudit.resolveCourseTitle(dto.courseId);
    const now = new Date();

    await db.collection(C.COURSE_ENROLLMENTS).updateOne(
      { studentId, courseId: dto.courseId },
      {
        $set: {
          courseTitle,
          learningMode: dto.learningMode,
          ...(dto.targetExamDate ? { targetExamDate: new Date(dto.targetExamDate) } : {}),
          updatedAt: now,
        },
        $setOnInsert: {
          studentId,
          courseId: dto.courseId,
          courseCode: dto.courseId,
          activeContractId: null,
          activeTeacherId: null,
          completionPercentage: 0,
          status: 'ACTIVE',
          startedAt: now,
        },
      },
      { upsert: true },
    );

    const doc = await db
      .collection(C.COURSE_ENROLLMENTS)
      .findOne({ studentId, courseId: dto.courseId });
    return {
      id: doc?._id.toHexString() ?? '',
      ...doc,
    };
  }

  async createHireRequest(studentId: string, dto: CreateHireRequestDto) {
    if (studentId === dto.teacherId) {
      throw new BadRequestException('You cannot submit a hiring request to yourself');
    }

    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;

    if (dto.idempotencyKey) {
      const deduped = await db
        .collection(C.HIRE_REQUESTS)
        .findOne({ idempotencyKey: dto.idempotencyKey, studentId });
      if (deduped) {
        return { id: deduped._id.toHexString(), ...deduped, deduplicated: true };
      }
    }

    const teacherProfile = await db.collection(C.TEACHER_PROFILES).findOne({
      userId: dto.teacherId,
      isDeactivated: { $ne: true },
    });
    if (!teacherProfile) {
      throw new BadRequestException('Selected teacher is unavailable');
    }
    if (teacherProfile.acceptingNewStudents === false) {
      throw new BadRequestException('This teacher is currently not accepting new students');
    }
    if (
      Number(teacherProfile.activeStudentsCount ?? 0) >=
      Number(teacherProfile.maxActiveStudents ?? 15)
    ) {
      throw new BadRequestException('This teacher has reached their maximum active student capacity');
    }

    if (!ObjectId.isValid(dto.packageId)) {
      throw new NotFoundException('Selected teaching package was not found');
    }
    const pkg = await db.collection(C.TEACHER_PACKAGES).findOne({
      _id: new ObjectId(dto.packageId),
      teacherId: dto.teacherId,
      status: { $in: SAVED_TEACHING_PACKAGE_STATUSES },
      isDeleted: { $ne: true },
    });
    if (!pkg) {
      throw new NotFoundException('Selected teaching package is not available');
    }
    if (String(pkg.courseId) !== dto.courseId) {
      throw new BadRequestException('Selected package does not match the chosen course');
    }
    const enabledCourses = await this.coursesAndAudit.listEnabledReleaseCourses();
    if (!isRealPublishedPackage(pkg, new Set(enabledCourses.map((course) => course.courseId)))) {
      throw new BadRequestException('Select a published hire price for a real Knowmili course');
    }

    // Check active contract for this specific course enrollment (unless replacing or booking more sessions with the same teacher!)
    const activeContract = await db.collection(C.TEACHING_CONTRACTS).findOne({
      studentId,
      courseId: dto.courseId,
      status: 'ACTIVE',
    });
    let extendExistingContractId: string | null = null;
    if (activeContract && !dto.replacementForContractId) {
      if (dto.payNow === true && String(activeContract.teacherId) === dto.teacherId) {
        extendExistingContractId = activeContract._id.toHexString();
      } else {
        throw new ConflictException(
          'You already have an active personal teacher for this course. Use the teacher replacement or upgrade option instead.',
        );
      }
    }

    // If payNow checkout is retried after backing out of a previous unpaid checkout for the same teacher/course, supersede the abandoned draft
    if (dto.payNow === true) {
      await db.collection(C.HIRE_REQUESTS).updateMany(
        {
          studentId,
          teacherId: dto.teacherId,
          courseId: dto.courseId,
          status: { $in: ['AWAITING_PAYMENT', 'PAYMENT_FAILED'] },
        },
        { $set: { status: 'CANCELLED', updatedAt: new Date() } },
      );
    }

    // Prevent duplicate pending/awaiting-payment hire requests on the same course
    const openRequest = await db.collection(C.HIRE_REQUESTS).findOne({
      studentId,
      courseId: dto.courseId,
      status: { $in: ['PENDING', 'ACCEPTED', 'AWAITING_PAYMENT'] },
    });
    if (openRequest) {
      throw new ConflictException(
        'You already have an open hire request for this course awaiting teacher response or payment.',
      );
    }

    const bookingSelections = await this.validateAndResolveBookingSelections(
      studentId,
      dto,
      String(teacherProfile.timezone ?? 'Asia/Tokyo'),
    );
    const pkgType = String(pkg.packageType ?? '');
    if (bookingSelections.length > 0 && !isCustomSlotBookingAllowed(pkgType)) {
      throw new BadRequestException(
        'Class booking dates and session times can only be selected for One Day and Course Level hires. Fixed packages use fixed prices and schedules.',
      );
    }
    if (pkgType === 'LEVEL_HIRE') {
      const requiredDays = Math.max(1, Number(pkg.durationDays ?? 1));
      if (dto.payNow === true || bookingSelections.length > 0) {
        if (bookingSelections.some((slot) => slot.bookingMode !== 'INDIVIDUAL')) {
          throw new BadRequestException(
            'Course level hire only allows Individual (1-on-1) class slots.',
          );
        }
        const distinctDates = new Set(bookingSelections.map((slot) => slot.bookedDate));
        if (distinctDates.size !== bookingSelections.length) {
          throw new BadRequestException(
            'Course level hire allows only one Individual class slot per selected day.',
          );
        }
        if (bookingSelections.length !== requiredDays) {
          throw new BadRequestException(
            `Select exactly ${requiredDays} Individual class date${requiredDays === 1 ? '' : 's'} for this level hire.`,
          );
        }
        const weekStarts = new Set(
          bookingSelections.map((slot) => getWeekBoundsForDateKey(slot.bookedDate).weekStartKey),
        );
        if (weekStarts.size > 1) {
          throw new BadRequestException(
            'All selected class dates for a Course Level hire must be within the same week.',
          );
        }
      }
    }
    const bookingSelection = bookingSelections[0] ?? null;

    const enrollment = await this.selectCourseEnrollmentMode(studentId, {
      courseId: dto.courseId,
      learningMode: 'TEACHER_GUIDED',
      targetExamDate: dto.preferredExamDate,
    });

    const courseTitle = await this.coursesAndAudit.resolveCourseTitle(dto.courseId);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const basePriceFields = publicPackagePriceFields(pkg);
    const multiSlotPricing = calculateMultiSlotPackagePricing(pkg, bookingSelections);
    const effectiveClassesCount = Math.max(
      Number(pkg.liveClassesCount ?? 0),
      bookingSelections.length,
    );

    const packageSnapshot = {
      id: pkg._id.toHexString(),
      name: String(pkg.name ?? ''),
      packageType: String(pkg.packageType ?? ''),
      levelNumber: Number(pkg.levelNumber ?? 0),
      levelTitle: String(pkg.levelTitle ?? ''),
      ...basePriceFields,
      unitListPrice: multiSlotPricing.unitListPrice,
      unitSalePrice: multiSlotPricing.unitSalePrice,
      billingUnits: multiSlotPricing.billingUnits,
      slotCount: multiSlotPricing.slotCount,
      uniqueDaysCount: multiSlotPricing.uniqueDaysCount,
      totalBookedHours: multiSlotPricing.totalBookedHours,
      breakdownLabel: multiSlotPricing.breakdownLabel,
      price: multiSlotPricing.totalSalePrice,
      listPrice: multiSlotPricing.totalListPrice,
      salePrice: multiSlotPricing.totalSalePrice,
      currency: String(pkg.currency ?? 'JPY'),
      durationDays: Number(pkg.durationDays ?? 30),
      liveClassesCount: effectiveClassesCount,
      classDurationMinutes: Number(pkg.classDurationMinutes ?? 60),
      assignmentsCount: Number(pkg.assignmentsCount ?? 0),
      messagingSupport: pkg.messagingSupport !== false,
      mockExamAccess: Boolean(pkg.mockExamAccess),
    };

    const doc = {
      studentId,
      teacherId: dto.teacherId,
      enrollmentId: enrollment.id,
      courseId: dto.courseId,
      courseTitle,
      packageId: dto.packageId,
      packageSnapshot,
      learningGoals: dto.learningGoals.trim(),
      currentLevel: dto.currentLevel ?? '',
      preferredExamDate: dto.preferredExamDate ? new Date(dto.preferredExamDate) : null,
      preferredScheduleNotes: dto.preferredScheduleNotes ?? '',
      bookingSelection,
      bookingSelections,
      replacementForContractId: dto.replacementForContractId ?? null,
      extendExistingContractId,
      status: dto.payNow === true ? 'AWAITING_PAYMENT' : 'PENDING',
      teacherResponseNote: '',
      rejectionReason: '',
      ...(dto.idempotencyKey ? { idempotencyKey: dto.idempotencyKey } : {}),
      expiresAt,
      acceptedAt: null,
      paidAt: null,
      createdAt: now,
      updatedAt: now,
    };

    const inserted = await db.collection(C.HIRE_REQUESTS).insertOne(doc);
    const requestId = inserted.insertedId.toHexString();

    await this.coursesAndAudit.sendNotification({
      userId: dto.teacherId,
      actorId: studentId,
      category: 'HIRE_REQUEST',
      title: `New Hire Request for ${courseTitle}`,
      body: `A student requested your "${packageSnapshot.name}" package. Review their goals and respond.`,
      actionUrl: `/teacher/${dto.teacherId}/hire-requests`,
      dedupeKey: `hire_req_created_${requestId}`,
      sendEmail: true,
    });

    this.realtime.emitToUsers([dto.teacherId], 'hire_request.updated', {
      hireRequestId: requestId,
      status: 'PENDING',
    });

    return { id: requestId, ...doc };
  }

  async respondToHireRequest(
    teacherId: string,
    requestId: string,
    dto: RespondHireRequestDto,
  ) {
    if (!ObjectId.isValid(requestId)) {
      throw new NotFoundException('Hire request not found');
    }
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const reqDoc = await db
      .collection(C.HIRE_REQUESTS)
      .findOne({ _id: new ObjectId(requestId), teacherId });
    if (!reqDoc) {
      throw new NotFoundException('Hire request not found');
    }
    if (reqDoc.status !== 'PENDING') {
      throw new BadRequestException(`Hire request is already in status ${String(reqDoc.status)}`);
    }

    const now = new Date();
    const isAccept = dto.decision === 'ACCEPT';
    const nextStatus = isAccept ? 'AWAITING_PAYMENT' : 'REJECTED';

    await db.collection(C.HIRE_REQUESTS).updateOne(
      { _id: reqDoc._id },
      {
        $set: {
          status: nextStatus,
          teacherResponseNote: isAccept ? dto.note ?? '' : '',
          rejectionReason: !isAccept ? dto.note ?? 'Schedule unavailable' : '',
          ...(isAccept ? { acceptedAt: now } : {}),
          updatedAt: now,
        },
      },
    );

    const studentId = String(reqDoc.studentId);
    const courseTitle = String(reqDoc.courseTitle ?? reqDoc.courseId);

    await this.coursesAndAudit.sendNotification({
      userId: studentId,
      actorId: teacherId,
      category: 'REQUEST_ACCEPTED',
      title: isAccept
        ? `Hire Request Accepted — Complete Payment for ${courseTitle}`
        : `Hire Request Update for ${courseTitle}`,
      body: isAccept
        ? `Your teacher accepted your request! Proceed to secure checkout to activate your personal learning workspace.`
        : `Your teacher was unable to accept this request (${dto.note ?? 'Schedule capacity'}). You can select another verified teacher anytime.`,
      actionUrl: `/${studentId}/dashboard/my-teachers`,
      dedupeKey: `hire_req_resp_${requestId}_${nextStatus}`,
      sendEmail: true,
    });

    this.realtime.emitToUsers([studentId, teacherId], 'hire_request.updated', {
      hireRequestId: requestId,
      status: nextStatus,
    });

    return {
      id: requestId,
      status: nextStatus,
      acceptedAt: isAccept ? now.toISOString() : null,
    };
  }

  async cancelHireRequest(studentId: string, requestId: string) {
    if (!ObjectId.isValid(requestId)) {
      throw new NotFoundException('Hire request not found');
    }
    const db = await this.mongo.getDb();
    const reqDoc = await db
      .collection(ECOSYSTEM_COLLECTIONS.HIRE_REQUESTS)
      .findOne({ _id: new ObjectId(requestId), studentId });
    if (!reqDoc) {
      throw new NotFoundException('Hire request not found');
    }
    if (['ACTIVE', 'COMPLETED', 'CANCELLED'].includes(String(reqDoc.status))) {
      throw new BadRequestException(`Cannot cancel request in status ${String(reqDoc.status)}`);
    }
    await db.collection(ECOSYSTEM_COLLECTIONS.HIRE_REQUESTS).updateOne(
      { _id: reqDoc._id },
      { $set: { status: 'CANCELLED', updatedAt: new Date() } },
    );
    if (reqDoc.teacherId) {
      await this.coursesAndAudit.sendNotification({
        userId: String(reqDoc.teacherId),
        actorId: studentId,
        category: 'HIRING',
        title: 'Student cancelled a hire request',
        body: `A pending hire request for ${String(reqDoc.courseTitle ?? 'your course')} was cancelled by the student.`,
        actionUrl: `/teacher/${String(reqDoc.teacherId)}/students`,
        sendEmail: true,
      });
    }
    return { id: requestId, status: 'CANCELLED' };
  }

  async listTeacherHireRequests(teacherId: string, status?: string) {
    const db = await this.mongo.getDb();
    const filter: Record<string, unknown> = { teacherId };
    if (status && status !== 'ALL') {
      filter.status = status;
    }
    const docs = await db
      .collection(ECOSYSTEM_COLLECTIONS.HIRE_REQUESTS)
      .find(filter)
      .sort({ createdAt: -1 })
      .toArray();
    const studentMap = await this.coursesAndAudit.getUserSummaryMap(
      docs.map((d) => String(d.studentId)),
    );
    return {
      requests: docs.map((d) => ({
        id: d._id.toHexString(),
        ...d,
        student: studentMap.get(String(d.studentId)) ?? {
          id: String(d.studentId),
          displayName: 'Student',
          email: '',
          avatarUrl: '',
        },
      })),
    };
  }

  async getStudentTeachersHub(studentId: string) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;

    const [enrollments, hireRequests, contracts, payments, reviews] = await Promise.all([
      db.collection(C.COURSE_ENROLLMENTS).find({ studentId }).sort({ updatedAt: -1 }).toArray(),
      db.collection(C.HIRE_REQUESTS).find({ studentId }).sort({ createdAt: -1 }).toArray(),
      db.collection(C.TEACHING_CONTRACTS).find({ studentId }).sort({ createdAt: -1 }).toArray(),
      db.collection(C.PAYMENTS).find({ studentId }).sort({ createdAt: -1 }).limit(30).toArray(),
      db.collection(C.TEACHER_REVIEWS).find({ studentId }).toArray(),
    ]);

    const contractIds = contracts.map((c) => c._id.toHexString());
    const teacherIds = Array.from(
      new Set([
        ...hireRequests.map((r) => String(r.teacherId)),
        ...contracts.map((c) => String(c.teacherId)),
      ]),
    );

    const [
      teacherProfiles,
      liveClasses,
      studyMaterials,
      studentClassDocs,
      tasks,
      assignments,
      exams,
      conversations,
    ] = await Promise.all([
      teacherIds.length > 0
        ? db
            .collection(C.TEACHER_PROFILES)
            .find({ userId: { $in: teacherIds } })
            .toArray()
        : Promise.resolve([]),
      contracts.length > 0
        ? db
            .collection(C.LIVE_CLASSES)
            .find({ studentIds: studentId, status: { $ne: 'CANCELLED' } })
            .sort({ startTimeUtc: 1 })
            .toArray()
        : Promise.resolve([]),
      teacherIds.length > 0
        ? db
            .collection(C.STUDY_MATERIALS)
            .find({ teacherId: { $in: teacherIds }, isDeleted: { $ne: true } })
            .sort({ createdAt: -1 })
            .toArray()
        : Promise.resolve([]),
      contracts.length > 0
        ? db.collection('student_class_documents').find({ studentId }).toArray()
        : Promise.resolve([]),
      contractIds.length > 0
        ? db
            .collection(C.LEARNING_TASKS)
            .find({ contractId: { $in: contractIds } })
            .toArray()
        : Promise.resolve([]),
      teacherIds.length > 0
        ? db
            .collection(C.ASSIGNMENTS)
            .find({ teacherId: { $in: teacherIds } })
            .sort({ createdAt: -1 })
            .toArray()
        : Promise.resolve([]),
      teacherIds.length > 0
        ? db
            .collection(C.EXAMS)
            .find({ teacherId: { $in: teacherIds } })
            .sort({ createdAt: -1 })
            .toArray()
        : Promise.resolve([]),
      contractIds.length > 0
        ? db
            .collection(C.CONVERSATIONS)
            .find({ contractId: { $in: contractIds } })
            .toArray()
        : Promise.resolve([]),
    ]);

    const teacherMap = new Map(
      teacherProfiles.map((p) => [
        String(p.userId),
        this.onboardingProfile.serializeProfile(p, false),
      ]),
    );
    const convoMap = new Map(
      conversations.map((cv) => [String(cv.contractId), cv._id.toHexString()]),
    );
    const reviewedContracts = new Set(reviews.map((r) => String(r.contractId)));

    return {
      enrollments: enrollments.map((e) => ({ id: e._id.toHexString(), ...e })),
      hireRequests: hireRequests.map((r) => ({
        id: r._id.toHexString(),
        ...r,
        teacher: teacherMap.get(String(r.teacherId)) ?? null,
      })),
      contracts: contracts.map((c) => {
        const cid = c._id.toHexString();
        const tid = String(c.teacherId);
        const courseId = String(c.courseId);

        const contractClasses = liveClasses
          .filter((cls) => {
            const cIds = Array.isArray(cls.contractIds) ? cls.contractIds.map(String) : [];
            if (cIds.includes(cid)) return true;
            return String(cls.teacherId) === tid && String(cls.courseId) === courseId;
          })
          .map((cls) => {
            const clsId = cls._id.toHexString();
            const extraDocs = studentClassDocs
              .filter((d) => String(d.classId) === clsId)
              .map((d) => ({
                id: d._id.toHexString(),
                title: String(d.title ?? 'Session Tute'),
                driveUrl: String(d.driveUrl ?? ''),
              }));
            const sentDocs = Array.isArray(cls.sentDocuments)
              ? (cls.sentDocuments as Array<Record<string, unknown>>).map((d, idx) => ({
                  id: String(d.id ?? `sent-${idx}`),
                  title: String(d.title ?? 'Class Note'),
                  driveUrl: String(d.driveUrl ?? ''),
                }))
              : [];
            const tuteLinks = Array.isArray(cls.tuteLinks)
              ? (cls.tuteLinks as Array<Record<string, unknown>>).map((d, idx) => ({
                  id: String(d.id ?? `tute-${idx}`),
                  title: String(d.title ?? 'Session Tute'),
                  driveUrl: String(d.driveUrl ?? ''),
                }))
              : [];
            const mergedTutesMap = new Map<string, { id: string; title: string; driveUrl: string }>();
            if (cls.presentationDriveUrl) {
              const pUrl = String(cls.presentationDriveUrl).trim();
              if (pUrl) {
                mergedTutesMap.set(pUrl, {
                  id: `pres-${clsId}`,
                  title: String(cls.presentationTitle || 'Lesson Presentation / Slides'),
                  driveUrl: pUrl,
                });
              }
            }
            for (const item of [...tuteLinks, ...sentDocs, ...extraDocs]) {
              if (item.driveUrl && !mergedTutesMap.has(item.driveUrl)) {
                mergedTutesMap.set(item.driveUrl, item);
              }
            }

            const tz = String(cls.timezone ?? 'Asia/Tokyo');
            const startDt = cls.startTimeUtc instanceof Date ? cls.startTimeUtc : null;
            const endDt = cls.endTimeUtc instanceof Date ? cls.endTimeUtc : null;
            const startFmt = startDt ? formatUtcInTimeZone(startDt, tz) : { dateKey: '', clock: '' };
            const endFmt = endDt ? formatUtcInTimeZone(endDt, tz) : { dateKey: '', clock: '' };

            return {
              id: clsId,
              title: String(cls.title ?? 'Live Class'),
              classType: String(cls.classType ?? 'PRIVATE_ONE_TO_ONE'),
              status: String(cls.status ?? 'SCHEDULED'),
              startTimeUtc: startDt ? startDt.toISOString() : '',
              endTimeUtc: endDt ? endDt.toISOString() : '',
              dateKey: startFmt.dateKey,
              startTime: startFmt.clock,
              endTime: endFmt.clock,
              timezone: tz,
              meetingProvider: String(cls.meetingProvider ?? ''),
              meetingLink: String(cls.meetingLink ?? ''),
              presentationDriveUrl: String(cls.presentationDriveUrl ?? ''),
              presentationTitle: String(cls.presentationTitle ?? ''),
              tuteLinks: Array.from(mergedTutesMap.values()),
              instructions: String(cls.instructions ?? ''),
              classNotes: String(cls.classNotes ?? ''),
              recordingUrl: String(cls.recordingUrl ?? ''),
              postClassSummary: String(cls.postClassSummary ?? ''),
            };
          });

        const contractMaterials = studyMaterials
          .filter((m) => {
            if (String(m.teacherId) !== tid) return false;
            const assigned = Array.isArray(m.assignedStudentIds)
              ? m.assignedStudentIds.map(String)
              : [];
            if (assigned.includes(studentId)) return true;
            return m.visibility === 'ALL_MY_STUDENTS' && String(m.courseId) === courseId;
          })
          .map((m) => ({
            id: m._id.toHexString(),
            title: String(m.title ?? 'Study Material'),
            description: String(m.description ?? ''),
            materialType: String(m.materialType ?? 'EXTERNAL_LINK'),
            externalUrl: String(m.externalUrl ?? ''),
            fileUrl: String(m.fileUrl ?? ''),
            textContent: String(m.textContent ?? ''),
            folderName: String(m.folderName ?? ''),
          }));

        const rawNotes = Array.isArray(c.teacherNotes)
          ? (c.teacherNotes as Array<Record<string, unknown>>)
          : [];
        const sharedNotes = rawNotes
          .filter((n) => n.visibleToStudent === true)
          .map((n, idx) => ({
            id: String(n.id ?? `note-${idx}`),
            content: String(n.content ?? ''),
            createdAt:
              n.createdAt instanceof Date
                ? n.createdAt.toISOString()
                : String(n.createdAt ?? ''),
          }));

        const contractTasks = tasks.filter((t) => String(t.contractId) === cid);
        const contractAssignments = assignments.filter((a) => {
          const cIds = Array.isArray(a.contractIds) ? a.contractIds.map(String) : [];
          const sIds = Array.isArray(a.assignedStudentIds) ? a.assignedStudentIds.map(String) : [];
          return cIds.includes(cid) || (String(a.teacherId) === tid && sIds.includes(studentId));
        });
        const contractExams = exams.filter((ex) => {
          const cIds = Array.isArray(ex.contractIds) ? ex.contractIds.map(String) : [];
          const sIds = Array.isArray(ex.assignedStudentIds)
            ? ex.assignedStudentIds.map(String)
            : [];
          return cIds.includes(cid) || (String(ex.teacherId) === tid && sIds.includes(studentId));
        });

        const contractPayments = payments.filter(
          (p) => String(p.contractId) === cid && p.status === 'SUCCEEDED',
        );
        const totalPaid = contractPayments.reduce((sum, p) => sum + Number(p.grossAmount ?? 0), 0);
        const latestPay = contractPayments[0];

        return {
          id: cid,
          ...c,
          teacher: teacherMap.get(tid) ?? null,
          hasSubmittedReview: reviewedContracts.has(cid),
          conversationId: convoMap.get(cid) ?? null,
          bookedClasses: contractClasses,
          studyMaterials: contractMaterials,
          sharedNotes,
          tasksSummary: {
            total: contractTasks.length,
            completed: contractTasks.filter((t) => t.status === 'COMPLETED').length,
          },
          assignmentsCount: contractAssignments.length,
          examsCount: contractExams.length,
          paymentSummary: latestPay
            ? {
                totalPaid,
                latestAmount: Number(latestPay.grossAmount ?? 0),
                currency: String(latestPay.currency ?? 'JPY'),
                receiptNumber: String(latestPay.receiptNumber ?? ''),
                paidAt:
                  latestPay.paidAt instanceof Date
                    ? latestPay.paidAt.toISOString()
                    : String(latestPay.createdAt ?? ''),
              }
            : null,
        };
      }),
      payments: payments.map((p) => ({ id: p._id.toHexString(), ...p })),
    };
  }

  async updateContractStatus(
    contractId: string,
    actorId: string,
    actorRole: string,
    status: string,
    reason?: string,
  ) {
    const contract = await this.coursesAndAudit.assertContractParticipant(
      contractId,
      actorId,
      actorRole,
    );
    if (actorRole === Role.STUDENT && status !== 'CANCELLED') {
      throw new ForbiddenException('Students can only request contract cancellation');
    }

    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const now = new Date();
    const prevStatus = String(contract.status);

    await db.collection(C.TEACHING_CONTRACTS).updateOne(
      { _id: contract._id },
      {
        $set: {
          status,
          ...(reason ? { cancellationReason: reason } : {}),
          updatedAt: now,
        },
      },
    );

    if (prevStatus === 'ACTIVE' && ['COMPLETED', 'CANCELLED', 'EXPIRED'].includes(status)) {
      await db.collection(C.COURSE_ENROLLMENTS).updateOne(
        { studentId: contract.studentId, courseId: contract.courseId, activeContractId: contractId },
        { $set: { activeContractId: null, activeTeacherId: null, updatedAt: now } },
      );
      await db.collection(C.TEACHER_PROFILES).updateOne(
        { userId: contract.teacherId },
        {
          $inc: {
            activeStudentsCount: -1,
            ...(status === 'COMPLETED' ? { completedStudentsCount: 1 } : {}),
          },
        },
      );
    }

    const notifyTargets = [
      {
        userId: String(contract.studentId ?? ''),
        actionUrl: `/${String(contract.studentId ?? '')}/dashboard/my-teachers`,
      },
      {
        userId: String(contract.teacherId ?? ''),
        actionUrl: `/teacher/${String(contract.teacherId ?? '')}/students`,
      },
    ].filter((target) => target.userId && target.userId !== actorId);

    await Promise.all(
      notifyTargets.map((target) =>
        this.coursesAndAudit.sendNotification({
          userId: target.userId,
          actorId,
          category: 'HIRING',
          title: `Teaching contract marked ${status.toLowerCase()}`,
          body: reason
            ? `Your teaching contract for ${String(contract.courseTitle ?? 'Knowmili course')} was updated to ${status}. Note: ${reason}`
            : `Your teaching contract for ${String(contract.courseTitle ?? 'Knowmili course')} was updated to ${status}.`,
          actionUrl: target.actionUrl,
          sendEmail: true,
        }),
      ),
    );

    return { id: contractId, status };
  }

  private async buildPublicBookingCalendarData(teacherId: string, defaultTimezone: string) {
    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;
    const yesterdayKey = new Date(Date.now() - 36 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const windowFrom = new Date(Date.now() - 12 * 60 * 60 * 1000);

    const [scheduleDocs, liveClassDocs] = await Promise.all([
      db
        .collection(C.TEACHER_AVAILABILITY_SCHEDULES)
        .find({ teacherId })
        .sort({ startDate: 1, createdAt: -1 })
        .toArray(),
      db
        .collection(C.LIVE_CLASSES)
        .find({
          teacherId,
          status: { $in: ['SCHEDULED', 'LIVE', 'RESCHEDULED'] },
          endTimeUtc: { $gte: windowFrom },
        })
        .sort({ startTimeUtc: 1 })
        .toArray(),
    ]);

    const availabilitySchedules = scheduleDocs
      .filter((doc) => doc.isActive !== false && String(doc.endDate ?? '') >= yesterdayKey)
      .map((doc) => ({
        id: doc._id.toHexString(),
        title: String(doc.title ?? 'Available for Live Classes'),
        scopeType: String(doc.scopeType ?? 'FULL_MONTH'),
        startDate: String(doc.startDate ?? ''),
        endDate: String(doc.endDate ?? ''),
        specificDates: Array.isArray(doc.specificDates) ? doc.specificDates.map(String) : [],
        weekdays: Array.isArray(doc.weekdays) ? doc.weekdays : [],
        excludedDates: Array.isArray(doc.excludedDates) ? doc.excludedDates.map(String) : [],
        dateOverrides:
          doc.dateOverrides && typeof doc.dateOverrides === 'object' ? doc.dateOverrides : {},
        sessionDurationMinutes: Number(doc.sessionDurationMinutes ?? 60),
        bufferMinutes: Number(doc.bufferMinutes ?? 10),
        timezone: String(doc.timezone ?? defaultTimezone),
        courseIds: Array.isArray(doc.courseIds) ? doc.courseIds.map(String) : [],
        classTypes: Array.isArray(doc.classTypes) ? doc.classTypes.map(String) : [],
        color: String(doc.color ?? '#16A34A'),
        notes: String(doc.notes ?? ''),
      }));

    const upcomingSessions = liveClassDocs
      .filter((cls) => cls.startTimeUtc instanceof Date && cls.endTimeUtc instanceof Date)
      .map((cls) => {
        const classType = String(cls.classType ?? 'PRIVATE_ONE_TO_ONE');
        const conductingMode: 'INDIVIDUAL' | 'GROUP' | 'SPECIAL' =
          classType === 'GROUP_CLASS'
            ? 'GROUP'
            : SPECIAL_SESSION_CLASS_TYPES.has(classType)
              ? 'SPECIAL'
              : 'INDIVIDUAL';
        const isOpenSession = conductingMode === 'GROUP' || conductingMode === 'SPECIAL';
        const studentIds = Array.isArray(cls.studentIds) ? cls.studentIds.map(String) : [];
        const defaultCap = isOpenSession ? 15 : 1;
        const rawCap = Number(cls.maxParticipants ?? defaultCap);
        const maxParticipants = Math.max(
          isOpenSession ? Math.max(2, studentIds.length) : 1,
          Number.isFinite(rawCap) && rawCap > 0 ? rawCap : defaultCap,
        );
        const seatsLeft = isOpenSession ? Math.max(0, maxParticipants - studentIds.length) : 0;
        const tz = String(cls.timezone ?? defaultTimezone);
        const startDt = cls.startTimeUtc as Date;
        const endDt = cls.endTimeUtc as Date;
        const startFmt = formatUtcInTimeZone(startDt, tz);
        const endFmt = formatUtcInTimeZone(endDt, tz);

        return {
          id: cls._id.toHexString(),
          classType,
          conductingMode,
          isOpenSession,
          title: isOpenSession ? String(cls.title ?? 'Live Session') : 'Booked Session',
          description: isOpenSession ? String(cls.description ?? '') : '',
          courseId: String(cls.courseId ?? ''),
          courseTitle: String(cls.courseTitle ?? ''),
          startTimeUtc: startDt.toISOString(),
          endTimeUtc: endDt.toISOString(),
          timezone: tz,
          dateKey: startFmt.dateKey,
          startTime: startFmt.clock,
          endTime: endFmt.clock,
          bookedCount: studentIds.length,
          maxParticipants,
          seatsLeft,
        };
      });

    return { availabilitySchedules, upcomingSessions };
  }

  private async validateAndResolveBookingSelections(
    studentId: string,
    dto: CreateHireRequestDto,
    fallbackTimezone: string,
  ) {
    const rawItems: Array<Record<string, unknown>> = [];
    if (Array.isArray(dto.bookingSlots) && dto.bookingSlots.length > 0) {
      if (dto.bookingSlots.length > 60) {
        throw new BadRequestException('You can book up to 60 class slots in a single checkout.');
      }
      for (const item of dto.bookingSlots) {
        if (item && typeof item === 'object') {
          rawItems.push(item);
        }
      }
    } else if (
      dto.targetLiveClassId?.trim() ||
      (dto.bookedDate?.trim() && dto.bookedStartTime?.trim() && dto.bookedEndTime?.trim()) ||
      (dto.bookedStartTimeUtc?.trim() && dto.bookedEndTimeUtc?.trim())
    ) {
      rawItems.push({
        bookingMode: dto.bookingMode,
        bookedDate: dto.bookedDate,
        bookedStartTime: dto.bookedStartTime,
        bookedEndTime: dto.bookedEndTime,
        bookedTimezone: dto.bookedTimezone,
        bookedStartTimeUtc: dto.bookedStartTimeUtc,
        bookedEndTimeUtc: dto.bookedEndTimeUtc,
        availabilityScheduleId: dto.availabilityScheduleId,
        targetLiveClassId: dto.targetLiveClassId,
        sessionTitle: dto.sessionTitle,
      });
    }

    if (rawItems.length === 0) return [];

    const resolved: Array<{
      bookingMode: 'INDIVIDUAL' | 'GROUP' | 'SPECIAL';
      bookedDate: string;
      bookedStartTime: string;
      bookedEndTime: string;
      bookedTimezone: string;
      startTimeUtc: string;
      endTimeUtc: string;
      availabilityScheduleId: string | null;
      targetLiveClassId: string | null;
      sessionTitle: string;
    }> = [];

    for (const raw of rawItems) {
      const slotDto: CreateHireRequestDto = {
        ...dto,
        bookingMode:
          raw.bookingMode === 'GROUP'
            ? 'GROUP'
            : raw.bookingMode === 'SPECIAL'
              ? 'SPECIAL'
              : 'INDIVIDUAL',
        bookedDate: raw.bookedDate ? String(raw.bookedDate) : undefined,
        bookedStartTime: raw.bookedStartTime ? String(raw.bookedStartTime) : undefined,
        bookedEndTime: raw.bookedEndTime ? String(raw.bookedEndTime) : undefined,
        bookedTimezone: raw.bookedTimezone ? String(raw.bookedTimezone) : dto.bookedTimezone,
        bookedStartTimeUtc: raw.bookedStartTimeUtc ? String(raw.bookedStartTimeUtc) : undefined,
        bookedEndTimeUtc: raw.bookedEndTimeUtc ? String(raw.bookedEndTimeUtc) : undefined,
        availabilityScheduleId: raw.availabilityScheduleId
          ? String(raw.availabilityScheduleId)
          : undefined,
        targetLiveClassId: raw.targetLiveClassId ? String(raw.targetLiveClassId) : undefined,
        sessionTitle: raw.sessionTitle ? String(raw.sessionTitle) : undefined,
      };
      const single = await this.validateAndResolveBookingSelection(
        studentId,
        slotDto,
        fallbackTimezone,
      );
      if (!single) continue;

      const sMs = new Date(single.startTimeUtc).getTime();
      const eMs = new Date(single.endTimeUtc).getTime();
      const duplicateOrOverlap = resolved.some((prev) => {
        if (
          single.targetLiveClassId &&
          prev.targetLiveClassId &&
          single.targetLiveClassId === prev.targetLiveClassId
        ) {
          return true;
        }
        const ps = new Date(prev.startTimeUtc).getTime();
        const pe = new Date(prev.endTimeUtc).getTime();
        return ps < eMs && pe > sMs;
      });
      if (duplicateOrOverlap) {
        throw new ConflictException(
          `Selected slots overlap on ${single.bookedDate} (${single.bookedStartTime}–${single.bookedEndTime}). Remove the overlapping slot and try again.`,
        );
      }
      resolved.push(single);
    }

    resolved.sort((a, b) => a.startTimeUtc.localeCompare(b.startTimeUtc));
    return resolved;
  }

  private async validateAndResolveBookingSelection(
    studentId: string,
    dto: CreateHireRequestDto,
    fallbackTimezone: string,
  ) {
    const hasTargetClass = Boolean(dto.targetLiveClassId?.trim());
    const hasDateClock = Boolean(
      dto.bookedDate?.trim() && dto.bookedStartTime?.trim() && dto.bookedEndTime?.trim(),
    );
    const hasUtcRange = Boolean(dto.bookedStartTimeUtc?.trim() && dto.bookedEndTimeUtc?.trim());

    if (!hasTargetClass && !hasDateClock && !hasUtcRange) {
      return null;
    }

    const db = await this.mongo.getDb();
    const C = ECOSYSTEM_COLLECTIONS;

    if (hasTargetClass) {
      const targetId = dto.targetLiveClassId!.trim();
      if (!ObjectId.isValid(targetId)) {
        throw new BadRequestException('Selected session is invalid.');
      }
      const cls = await db.collection(C.LIVE_CLASSES).findOne({
        _id: new ObjectId(targetId),
        teacherId: dto.teacherId,
        status: { $in: ['SCHEDULED', 'LIVE', 'RESCHEDULED'] },
      });
      if (!cls || !(cls.startTimeUtc instanceof Date) || !(cls.endTimeUtc instanceof Date)) {
        throw new NotFoundException('Selected session is no longer available.');
      }
      const classType = String(cls.classType ?? 'PRIVATE_ONE_TO_ONE');
      const conductingMode: 'INDIVIDUAL' | 'GROUP' | 'SPECIAL' =
        classType === 'GROUP_CLASS'
          ? 'GROUP'
          : SPECIAL_SESSION_CLASS_TYPES.has(classType)
            ? 'SPECIAL'
            : 'INDIVIDUAL';
      const studentIds = Array.isArray(cls.studentIds) ? cls.studentIds.map(String) : [];
      if (studentIds.includes(studentId)) {
        throw new ConflictException('You have already booked a seat in this session.');
      }
      const maxParticipants = Math.max(
        conductingMode === 'INDIVIDUAL' ? 1 : 2,
        Number(cls.maxParticipants ?? (conductingMode === 'INDIVIDUAL' ? 1 : 15)),
      );
      if (conductingMode === 'INDIVIDUAL' && studentIds.length > 0) {
        throw new ConflictException('This 1-on-1 session has already been booked.');
      }
      if (studentIds.length >= maxParticipants) {
        throw new ConflictException(
          'This session is full. Please choose another available date or session.',
        );
      }
      const tz = String(cls.timezone ?? dto.bookedTimezone ?? fallbackTimezone);
      const startFmt = formatUtcInTimeZone(cls.startTimeUtc, tz);
      const endFmt = formatUtcInTimeZone(cls.endTimeUtc, tz);
      return {
        bookingMode: conductingMode,
        bookedDate: startFmt.dateKey,
        bookedStartTime: startFmt.clock,
        bookedEndTime: endFmt.clock,
        bookedTimezone: tz,
        startTimeUtc: cls.startTimeUtc.toISOString(),
        endTimeUtc: cls.endTimeUtc.toISOString(),
        availabilityScheduleId: dto.availabilityScheduleId?.trim() || null,
        targetLiveClassId: targetId,
        sessionTitle: String(cls.title ?? dto.sessionTitle ?? 'Booked Live Session'),
      };
    }

    const tz = (dto.bookedTimezone ?? '').trim() || fallbackTimezone || 'Asia/Tokyo';
    const bookingMode: 'INDIVIDUAL' | 'GROUP' | 'SPECIAL' = dto.bookingMode ?? 'INDIVIDUAL';

    let slotStart: Date;
    let slotEnd: Date;
    let bookedDate = (dto.bookedDate ?? '').trim();
    let bookedStartTime = (dto.bookedStartTime ?? '').trim();
    let bookedEndTime = (dto.bookedEndTime ?? '').trim();

    if (hasUtcRange) {
      slotStart = new Date(dto.bookedStartTimeUtc!.trim());
      slotEnd = new Date(dto.bookedEndTimeUtc!.trim());
      if (Number.isNaN(slotStart.getTime()) || Number.isNaN(slotEnd.getTime())) {
        throw new BadRequestException('Invalid booking slot timestamps.');
      }
      if (!bookedDate || !bookedStartTime || !bookedEndTime) {
        const sFmt = formatUtcInTimeZone(slotStart, tz);
        const eFmt = formatUtcInTimeZone(slotEnd, tz);
        bookedDate = bookedDate || sFmt.dateKey;
        bookedStartTime = bookedStartTime || sFmt.clock;
        bookedEndTime = bookedEndTime || eFmt.clock;
      }
    } else {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(bookedDate)) {
        throw new BadRequestException('Invalid booking date format (expected YYYY-MM-DD).');
      }
      if (!/^\d{2}:\d{2}$/.test(bookedStartTime) || !/^\d{2}:\d{2}$/.test(bookedEndTime)) {
        throw new BadRequestException('Invalid booking time format (expected HH:MM).');
      }
      slotStart = zonedDateClockToUtc(bookedDate, bookedStartTime, tz);
      slotEnd = zonedDateClockToUtc(bookedDate, bookedEndTime, tz);
    }

    if (Number.isNaN(slotStart.getTime()) || Number.isNaN(slotEnd.getTime()) || slotEnd <= slotStart) {
      throw new BadRequestException('Booking end time must be after the start time.');
    }

    const overlapping = await db
      .collection(C.LIVE_CLASSES)
      .find({
        teacherId: dto.teacherId,
        status: { $in: ['SCHEDULED', 'LIVE', 'RESCHEDULED'] },
        startTimeUtc: { $lt: slotEnd },
        endTimeUtc: { $gt: slotStart },
      })
      .toArray();

    let resolvedTargetClassId: string | null = null;
    if (bookingMode === 'INDIVIDUAL') {
      if (overlapping.length > 0) {
        throw new ConflictException(
          'This time slot has already been booked. Please select another available date and time.',
        );
      }
    } else if (overlapping.length > 0) {
      for (const cls of overlapping) {
        const cType = String(cls.classType ?? 'PRIVATE_ONE_TO_ONE');
        const cMode =
          cType === 'GROUP_CLASS'
            ? 'GROUP'
            : SPECIAL_SESSION_CLASS_TYPES.has(cType)
              ? 'SPECIAL'
              : 'INDIVIDUAL';
        const exactSameWindow =
          cls.startTimeUtc instanceof Date &&
          cls.endTimeUtc instanceof Date &&
          cls.startTimeUtc.getTime() === slotStart.getTime() &&
          cls.endTimeUtc.getTime() === slotEnd.getTime();
        if (cMode === bookingMode && exactSameWindow && String(cls.courseId) === dto.courseId) {
          const sIds = Array.isArray(cls.studentIds) ? cls.studentIds.map(String) : [];
          if (sIds.includes(studentId)) {
            throw new ConflictException('You have already booked a seat in this session.');
          }
          const cap = Math.max(2, Number(cls.maxParticipants ?? 15));
          if (sIds.length >= cap) {
            throw new ConflictException('This group/special session slot is now full.');
          }
          resolvedTargetClassId = cls._id.toHexString();
        } else {
          throw new ConflictException(
            'This time slot conflicts with another scheduled class. Please select another slot.',
          );
        }
      }
    }

    return {
      bookingMode,
      bookedDate,
      bookedStartTime,
      bookedEndTime,
      bookedTimezone: tz,
      startTimeUtc: slotStart.toISOString(),
      endTimeUtc: slotEnd.toISOString(),
      availabilityScheduleId: dto.availabilityScheduleId?.trim() || null,
      targetLiveClassId: resolvedTargetClassId,
      sessionTitle: (dto.sessionTitle ?? '').trim(),
    };
  }
}
