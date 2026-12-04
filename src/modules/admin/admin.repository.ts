import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes, scryptSync } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { MongoService } from '@/infrastructure/mongo/mongo.service';
import { DEFAULT_COUNTRIES } from '@/modules/catalog/default-countries';
import type {
  CreateAdminUserDto,
  CreateCountryDto,
  CreateCourseCategoryDto,
  CreateCourseDto,
  CreateQuestionDto,
  CreateStaffInvitationDto,
  CreateTheoryDto,
  SaveCategoryPageDto,
  SaveExamLevelDto,
  SaveGameSequenceDto,
  SaveLearningPathDto,
  SaveQuestionTheoryDto,
  SaveRolePolicyDto,
  UpdateAdminUserDto,
  UpdateCountryDto,
  UpdateCourseCategoryDto,
  UpdateCourseDto,
} from './dto/admin.dto';

export interface AdminOverviewStats {
  totalStudents: number;
  activeStudents: number;
  publishedCourses: number;
  totalCourses: number;
  totalQuestions: number;
  publishedQuestions: number;
  draftQuestions: number;
  pendingReviewQuestions: number;
  totalTheoryLessons: number;
  totalGameSequences: number;
  recentActivities: Array<{
    id: string;
    action: string;
    entityType: string;
    label: string;
    createdAt: string;
  }>;
}

@Injectable()
export class AdminRepository {
  constructor(private readonly mongo: MongoService) {}

  async getOverviewStats(): Promise<AdminOverviewStats> {
    const db = await this.mongo.getDb();

    const [
      totalStudents,
      activeStudents,
      totalCourses,
      publishedCourses,
      totalQuestions,
      publishedQuestions,
      draftQuestions,
      pendingReviewQuestions,
      totalTheoryLessons,
      totalGameSequences,
      recentDocs,
    ] = await Promise.all([
      db.collection('users').countDocuments({ role: 'STUDENT' }),
      db.collection('users').countDocuments({ role: 'STUDENT', isActive: true }),
      db.collection('admin_courses').countDocuments({}),
      db.collection('admin_courses').countDocuments({ status: 'PUBLISHED' }),
      db.collection('admin_questions').countDocuments({}),
      db.collection('admin_questions').countDocuments({ status: 'PUBLISHED' }),
      db.collection('admin_questions').countDocuments({ status: 'DRAFT' }),
      db.collection('admin_questions').countDocuments({ status: 'IN_REVIEW' }),
      db.collection('admin_theory').countDocuments({}),
      db.collection('admin_game_sequences').countDocuments({}),
      db.collection('admin_audit_logs').find({}).sort({ createdAt: -1 }).limit(8).toArray(),
    ]);

    return {
      totalStudents,
      activeStudents,
      publishedCourses,
      totalCourses,
      totalQuestions,
      publishedQuestions,
      draftQuestions,
      pendingReviewQuestions,
      totalTheoryLessons,
      totalGameSequences,
      recentActivities: recentDocs.map((doc) => ({
        id: doc._id.toHexString(),
        action: String(doc.action ?? 'UPDATE'),
        entityType: String(doc.entityType ?? 'SYSTEM'),
        label: String(doc.label ?? ''),
        createdAt:
          doc.createdAt instanceof Date ? doc.createdAt.toISOString() : new Date().toISOString(),
      })),
    };
  }

  async listCourses() {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('admin_courses')
      .find({})
      .sort({ displayOrder: 1, createdAt: -1 })
      .toArray();
    return docs.map((d) => ({ ...d, id: d._id.toHexString() }));
  }

  async createCourse(dto: CreateCourseDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const doc = {
      ...dto,
      countryCode: dto.countryCode.toUpperCase(),
      targetLanguage: dto.targetLanguage ?? 'ja',
      displayOrder: dto.displayOrder ?? 0,
      status: dto.status ?? 'DRAFT',
      createdAt: now,
      updatedAt: now,
    };
    const res = await db.collection('admin_courses').insertOne(doc);
    await this.recordAudit('CREATE_COURSE', 'COURSE', dto.englishName);
    return { ...doc, id: res.insertedId.toHexString() };
  }

  async updateCourse(id: string, dto: UpdateCourseDto) {
    const db = await this.mongo.getDb();
    const objectId = new ObjectId(id);
    const updatePayload: Record<string, unknown> = {
      ...dto,
      updatedAt: new Date(),
    };
    if (dto.countryCode) {
      updatePayload.countryCode = dto.countryCode.toUpperCase();
    }
    const updated = await db
      .collection('admin_courses')
      .findOneAndUpdate({ _id: objectId }, { $set: updatePayload }, { returnDocument: 'after' });
    if (!updated) {
      throw new NotFoundException(`Course "${id}" not found`);
    }
    await this.recordAudit('UPDATE_COURSE', 'COURSE', String(updated.englishName ?? id));
    return { ...updated, id: updated._id.toHexString() };
  }

  async duplicateCourse(id: string) {
    const db = await this.mongo.getDb();
    const existing = await db.collection('admin_courses').findOne({ _id: new ObjectId(id) });
    if (!existing) {
      throw new NotFoundException(`Course "${id}" not found`);
    }
    const now = new Date();
    const suffix = Date.now().toString().slice(-4);
    const copy = {
      countryCode: String(existing.countryCode ?? 'JP'),
      code: `${String(existing.code)}_COPY_${suffix}`,
      slug: `${String(existing.slug)}-copy-${suffix}`,
      englishName: `${String(existing.englishName)} (Copy)`,
      japaneseName: existing.japaneseName ? String(existing.japaneseName) : '',
      shortDescription: existing.shortDescription ? String(existing.shortDescription) : '',
      category: String(existing.category ?? 'JLPT'),
      level: String(existing.level ?? 'N5'),
      targetLanguage: String(existing.targetLanguage ?? 'ja'),
      displayOrder: Number(existing.displayOrder ?? 0) + 1,
      status: 'DRAFT',
      createdAt: now,
      updatedAt: now,
    };
    const res = await db.collection('admin_courses').insertOne(copy);
    await this.recordAudit('DUPLICATE_COURSE', 'COURSE', copy.englishName);
    return { ...copy, id: res.insertedId.toHexString() };
  }

  async deleteCourse(id: string) {
    const db = await this.mongo.getDb();
    const res = await db.collection('admin_courses').deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Course "${id}" not found`);
    }
    await this.recordAudit('DELETE_COURSE', 'COURSE', id);
    return { deleted: true, id };
  }

  async listCourseCategories() {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('admin_course_categories')
      .find({})
      .sort({ displayOrder: 1, createdAt: 1 })
      .toArray();
    return docs.map((d) => ({ ...d, id: d._id.toHexString() }));
  }

  async createCourseCategory(dto: CreateCourseCategoryDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const doc = {
      ...dto,
      countryCode: (dto.countryCode ?? 'JP').toUpperCase(),
      ctaLink: dto.ctaLink ?? '/courses',
      displayOrder: dto.displayOrder ?? 0,
      status: dto.status ?? 'PUBLISHED',
      createdAt: now,
      updatedAt: now,
    };
    const res = await db.collection('admin_course_categories').insertOne(doc);
    await this.recordAudit('CREATE_COURSE_CATEGORY', 'COURSE_CATEGORY', dto.title);
    return { ...doc, id: res.insertedId.toHexString() };
  }

  async updateCourseCategory(id: string, dto: UpdateCourseCategoryDto) {
    const db = await this.mongo.getDb();
    const updated = await db
      .collection('admin_course_categories')
      .findOneAndUpdate(
        { _id: new ObjectId(id) },
        { $set: { ...dto, updatedAt: new Date() } },
        { returnDocument: 'after' },
      );
    if (!updated) {
      throw new NotFoundException(`Course category "${id}" not found`);
    }
    await this.recordAudit(
      'UPDATE_COURSE_CATEGORY',
      'COURSE_CATEGORY',
      String(updated.title ?? id),
    );
    return { ...updated, id: updated._id.toHexString() };
  }

  async deleteCourseCategory(id: string) {
    const db = await this.mongo.getDb();
    const res = await db.collection('admin_course_categories').deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Course category "${id}" not found`);
    }
    await this.recordAudit('DELETE_COURSE_CATEGORY', 'COURSE_CATEGORY', id);
    return { deleted: true, id };
  }

  async listCategoryPages() {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('admin_category_pages')
      .find({})
      .sort({ updatedAt: -1 })
      .toArray();
    return docs.map((d) => ({ ...d, id: d._id.toHexString() }));
  }

  async saveCategoryPage(dto: SaveCategoryPageDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const raw = dto.targetRoute.trim();
    const pathname =
      raw.startsWith('http://') || raw.startsWith('https://') ? new URL(raw).pathname : raw;
    const withSlash = pathname.startsWith('/') ? pathname : `/${pathname}`;
    const normalizedRoute =
      withSlash.length > 1 ? withSlash.replace(/\/+$/, '').toLowerCase() : withSlash;

    const doc = {
      categoryId: dto.categoryId ?? '',
      targetRoute: normalizedRoute,
      welcomeMessage: dto.welcomeMessage,
      heading: dto.heading,
      subheading: dto.subheading ?? '',
      subCategories: dto.subCategories ?? [],
      status: dto.status ?? 'PUBLISHED',
      updatedAt: now,
    };

    await db
      .collection('admin_category_pages')
      .updateOne(
        { targetRoute: normalizedRoute },
        { $set: doc, $setOnInsert: { createdAt: now } },
        { upsert: true },
      );

    await this.recordAudit('SAVE_CATEGORY_PAGE', 'CATEGORY_PAGE', normalizedRoute);
    return doc;
  }

  async deleteCategoryPage(id: string) {
    const db = await this.mongo.getDb();
    const res = await db.collection('admin_category_pages').deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Category page "${id}" not found`);
    }
    await this.recordAudit('DELETE_CATEGORY_PAGE', 'CATEGORY_PAGE', id);
    return { deleted: true, id };
  }

  async listQuestions() {
    const db = await this.mongo.getDb();
    const docs = await db.collection('admin_questions').find({}).sort({ createdAt: -1 }).toArray();
    return docs.map((d) => ({ ...d, id: d._id.toHexString() }));
  }

  async createQuestion(dto: CreateQuestionDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const doc = {
      ...dto,
      status: dto.status ?? 'DRAFT',
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    const res = await db.collection('admin_questions').insertOne(doc);
    await this.recordAudit('CREATE_QUESTION', 'QUESTION', dto.code);
    return { ...doc, id: res.insertedId.toHexString() };
  }

  async listTheory() {
    const db = await this.mongo.getDb();
    const docs = await db.collection('admin_theory').find({}).sort({ createdAt: -1 }).toArray();
    return docs.map((d) => ({ ...d, id: d._id.toHexString() }));
  }

  async createTheory(dto: CreateTheoryDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const doc = {
      ...dto,
      blocks: dto.blocks ?? [],
      status: dto.status ?? 'DRAFT',
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    const res = await db.collection('admin_theory').insertOne(doc);
    await this.recordAudit('CREATE_THEORY', 'THEORY', dto.title);
    return { ...doc, id: res.insertedId.toHexString() };
  }

  async listGameSequences() {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('admin_game_sequences')
      .find({})
      .sort({ updatedAt: -1 })
      .toArray();
    return docs.map((d) => ({ ...d, id: d._id.toHexString() }));
  }

  async saveGameSequence(dto: SaveGameSequenceDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const doc = {
      ...dto,
      status: dto.status ?? 'DRAFT',
      version: 1,
      updatedAt: now,
    };
    await db
      .collection('admin_game_sequences')
      .updateOne(
        { code: dto.code },
        { $set: doc, $setOnInsert: { createdAt: now } },
        { upsert: true },
      );
    await this.recordAudit('SAVE_GAME_SEQUENCE', 'GAME_SEQUENCE', dto.title);
    return doc;
  }

  async listExamLevels(subCategoryId?: string) {
    const db = await this.mongo.getDb();
    const filter = subCategoryId ? { subCategoryId } : {};
    const docs = await db
      .collection('admin_exam_levels')
      .find(filter)
      .sort({ subCategoryId: 1, levelNumber: 1, updatedAt: -1 })
      .toArray();
    return docs.map((d) => ({ ...d, id: d._id.toHexString() }));
  }

  async saveExamLevel(dto: SaveExamLevelDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const doc = {
      subCategoryId: dto.subCategoryId,
      subCategoryTitle: dto.subCategoryTitle ?? '',
      categoryPageRoute: dto.categoryPageRoute ?? '',
      examPath: dto.examPath ?? `/exam/${dto.subCategoryId}`,
      levelNumber: dto.levelNumber,
      levelTitle: dto.levelTitle,
      xpReward: dto.xpReward ?? 15,
      questions: dto.questions ?? [],
      status: dto.status ?? 'PUBLISHED',
      updatedAt: now,
    };
    const updated = await db
      .collection('admin_exam_levels')
      .findOneAndUpdate(
        { subCategoryId: dto.subCategoryId, levelNumber: dto.levelNumber },
        { $set: doc, $setOnInsert: { createdAt: now } },
        { upsert: true, returnDocument: 'after' },
      );
    await this.recordAudit(
      'SAVE_EXAM_LEVEL',
      'EXAM_LEVEL',
      `${dto.subCategoryTitle || dto.subCategoryId} L${dto.levelNumber}`,
    );
    return updated ? { ...updated, id: updated._id.toHexString() } : doc;
  }

  async deleteExamLevel(id: string) {
    const db = await this.mongo.getDb();
    const res = await db.collection('admin_exam_levels').deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Exam level "${id}" not found`);
    }
    await this.recordAudit('DELETE_EXAM_LEVEL', 'EXAM_LEVEL', id);
    return { deleted: true, id };
  }

  async saveQuestionTheory(dto: SaveQuestionTheoryDto) {
    const db = await this.mongo.getDb();
    const doc = await db
      .collection('admin_exam_levels')
      .findOne({ _id: new ObjectId(dto.examLevelId) });
    if (!doc) {
      throw new NotFoundException(`Exam level "${dto.examLevelId}" not found`);
    }
    const questions = Array.isArray(doc.questions) ? doc.questions : [];
    const updatedQuestions = questions.map((q: Record<string, unknown>) =>
      q.id === dto.questionId ? { ...q, theory: dto.theory } : q,
    );
    const updated = await db
      .collection('admin_exam_levels')
      .findOneAndUpdate(
        { _id: new ObjectId(dto.examLevelId) },
        { $set: { questions: updatedQuestions, updatedAt: new Date() } },
        { returnDocument: 'after' },
      );
    await this.recordAudit('SAVE_QUESTION_THEORY', 'EXAM_LEVEL', dto.questionId);
    return updated ? { ...updated, id: updated._id.toHexString() } : doc;
  }

  async listLearningPaths() {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('admin_learning_paths')
      .find({})
      .sort({ updatedAt: -1 })
      .toArray();
    return docs.map((d) => ({ ...d, id: d._id.toHexString() }));
  }

  async saveLearningPath(dto: SaveLearningPathDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const doc = {
      title: dto.title,
      description: dto.description ?? '',
      categoryId: dto.categoryId ?? '',
      categoryTitle: dto.categoryTitle ?? '',
      subCategoryId: dto.subCategoryId ?? '',
      subCategoryTitle: dto.subCategoryTitle ?? '',
      themeColor: dto.themeColor ?? '#7956CF',
      accentColor: dto.accentColor ?? '#58CC02',
      nodes: dto.nodes ?? [],
      isTemplate: Boolean(dto.isTemplate),
      status: dto.status ?? 'PUBLISHED',
      updatedAt: now,
    };

    if (dto.id) {
      const updated = await db
        .collection('admin_learning_paths')
        .findOneAndUpdate(
          { _id: new ObjectId(dto.id) },
          { $set: doc },
          { returnDocument: 'after' },
        );
      if (updated) {
        await this.recordAudit('UPDATE_LEARNING_PATH', 'LEARNING_PATH', dto.title);
        return { ...updated, id: updated._id.toHexString() };
      }
    }

    const res = await db.collection('admin_learning_paths').insertOne({ ...doc, createdAt: now });
    await this.recordAudit('CREATE_LEARNING_PATH', 'LEARNING_PATH', dto.title);
    return { ...doc, id: res.insertedId.toHexString() };
  }

  async deleteLearningPath(id: string) {
    const db = await this.mongo.getDb();
    const res = await db.collection('admin_learning_paths').deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Learning path "${id}" not found`);
    }
    await this.recordAudit('DELETE_LEARNING_PATH', 'LEARNING_PATH', id);
    return { deleted: true, id };
  }

  async listUsers(group?: 'students' | 'staff') {
    const db = await this.mongo.getDb();
    const filter =
      group === 'students'
        ? { role: 'STUDENT' }
        : group === 'staff'
          ? { role: { $ne: 'STUDENT' } }
          : {};
    const [docs, startedCourses] = await Promise.all([
      db.collection('users').find(filter).sort({ createdAt: -1 }).toArray(),
      db.collection('user_started_courses').find({}).toArray(),
    ]);

    const statsByUser = new Map<string, { coursesCount: number; totalXp: number }>();
    for (const c of startedCourses) {
      const uid = String(c.userId ?? '');
      const prev = statsByUser.get(uid) ?? { coursesCount: 0, totalXp: 0 };
      statsByUser.set(uid, {
        coursesCount: prev.coursesCount + 1,
        totalXp: prev.totalXp + Number(c.xpEarned ?? 0),
      });
    }

    return docs.map((u) => {
      const id = u._id.toHexString();
      const stats = statsByUser.get(id) ?? { coursesCount: 0, totalXp: 0 };
      return {
        id,
        email: String(u.email ?? ''),
        displayName: String(u.displayName ?? ''),
        role: String(u.role ?? 'STUDENT'),
        targetTrack: String(u.targetTrack ?? 'JLPT_N5'),
        locale: String(u.locale ?? 'en'),
        isActive: u.isActive !== false,
        coursesCount: stats.coursesCount,
        totalXp: stats.totalXp,
        createdAt: u.createdAt ? new Date(u.createdAt as string | Date).toISOString() : '',
      };
    });
  }

  async createUser(dto: CreateAdminUserDto) {
    const db = await this.mongo.getDb();
    const email = dto.email.toLowerCase().trim();
    const existing = await db.collection('users').findOne({ email });
    if (existing) {
      throw new ConflictException(`User with email "${email}" already exists`);
    }
    const salt = randomBytes(16).toString('hex');
    const derived = scryptSync(dto.password, salt, 64).toString('hex');
    const now = new Date();
    const doc = {
      email,
      passwordHash: `${salt}:${derived}`,
      displayName: dto.displayName.trim(),
      role: dto.role || 'TEACHER',
      targetTrack: dto.targetTrack ?? 'JLPT_N5',
      locale: dto.locale ?? 'en',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    const res = await db.collection('users').insertOne(doc);
    await this.recordAudit('CREATE_USER', 'USER', `${doc.displayName} (${doc.role})`);
    return {
      id: res.insertedId.toHexString(),
      email: doc.email,
      displayName: doc.displayName,
      role: doc.role,
      targetTrack: doc.targetTrack,
      locale: doc.locale,
      isActive: doc.isActive,
      createdAt: now.toISOString(),
    };
  }

  async updateUser(id: string, dto: UpdateAdminUserDto) {
    const db = await this.mongo.getDb();
    const updated = await db
      .collection('users')
      .findOneAndUpdate(
        { _id: new ObjectId(id) },
        { $set: { ...dto, updatedAt: new Date() } },
        { returnDocument: 'after' },
      );
    if (!updated) {
      throw new NotFoundException(`User "${id}" not found`);
    }
    await this.recordAudit('UPDATE_USER', 'USER', String(updated.email ?? id));
    return {
      id: updated._id.toHexString(),
      email: String(updated.email ?? ''),
      displayName: String(updated.displayName ?? ''),
      role: String(updated.role ?? 'STUDENT'),
      targetTrack: String(updated.targetTrack ?? 'JLPT_N5'),
      locale: String(updated.locale ?? 'en'),
      isActive: updated.isActive !== false,
    };
  }

  async deleteUser(id: string) {
    const db = await this.mongo.getDb();
    const res = await db.collection('users').deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`User "${id}" not found`);
    }
    await this.recordAudit('DELETE_USER', 'USER', id);
    return { deleted: true, id };
  }

  async listStudentEnrollments() {
    const db = await this.mongo.getDb();
    const [enrollments, users] = await Promise.all([
      db.collection('user_started_courses').find({}).sort({ updatedAt: -1 }).toArray(),
      db.collection('users').find({}).toArray(),
    ]);
    const userMap = new Map<string, { displayName: string; email: string }>();
    for (const u of users) {
      userMap.set(u._id.toHexString(), {
        displayName: String(u.displayName ?? 'Unknown'),
        email: String(u.email ?? ''),
      });
    }
    return enrollments.map((e) => {
      const uid = String(e.userId ?? '');
      const u = userMap.get(uid);
      return {
        id: e._id.toHexString(),
        userId: uid,
        studentName: u?.displayName ?? uid,
        studentEmail: u?.email ?? '',
        subCategoryId: String(e.subCategoryId ?? ''),
        subCategoryTitle: String(e.subCategoryTitle ?? ''),
        totalLevels: Number(e.totalLevels ?? 1),
        completedLevelNumbers: Array.isArray(e.completedLevelNumbers)
          ? e.completedLevelNumbers
          : [],
        lastLevelNumber: Number(e.lastLevelNumber ?? 1),
        xpEarned: Number(e.xpEarned ?? 0),
        updatedAt: e.updatedAt ? new Date(e.updatedAt as string | Date).toISOString() : '',
      };
    });
  }

  async resetStudentEnrollment(id: string) {
    const db = await this.mongo.getDb();
    const updated = await db.collection('user_started_courses').findOneAndUpdate(
      { _id: new ObjectId(id) },
      {
        $set: {
          completedLevelNumbers: [],
          lastLevelNumber: 1,
          xpEarned: 0,
          updatedAt: new Date(),
        },
      },
      { returnDocument: 'after' },
    );
    if (!updated) {
      throw new NotFoundException(`Enrollment "${id}" not found`);
    }
    await this.recordAudit('RESET_ENROLLMENT', 'ENROLLMENT', id);
    return { ...updated, id: updated._id.toHexString() };
  }

  async listStaffInvitations() {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('admin_staff_invitations')
      .find({})
      .sort({ createdAt: -1 })
      .toArray();
    return docs.map((d) => ({ ...d, id: d._id.toHexString() }));
  }

  async createStaffInvitation(dto: CreateStaffInvitationDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const token = randomBytes(16).toString('hex');
    const doc = {
      email: dto.email.toLowerCase().trim(),
      role: dto.role,
      note: dto.note ?? '',
      token,
      status: 'PENDING',
      expiresAt: expiresAt.toISOString(),
      createdAt: now.toISOString(),
    };
    const res = await db.collection('admin_staff_invitations').insertOne(doc);
    await this.recordAudit('CREATE_STAFF_INVITATION', 'STAFF_INVITATION', doc.email);
    return { ...doc, id: res.insertedId.toHexString() };
  }

  async revokeStaffInvitation(id: string) {
    const db = await this.mongo.getDb();
    const updated = await db
      .collection('admin_staff_invitations')
      .findOneAndUpdate(
        { _id: new ObjectId(id) },
        { $set: { status: 'REVOKED', updatedAt: new Date().toISOString() } },
        { returnDocument: 'after' },
      );
    if (!updated) {
      throw new NotFoundException(`Invitation "${id}" not found`);
    }
    await this.recordAudit('REVOKE_STAFF_INVITATION', 'STAFF_INVITATION', id);
    return { ...updated, id: updated._id.toHexString() };
  }

  async deleteStaffInvitation(id: string) {
    const db = await this.mongo.getDb();
    const res = await db.collection('admin_staff_invitations').deleteOne({ _id: new ObjectId(id) });
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Invitation "${id}" not found`);
    }
    return { deleted: true, id };
  }

  async listRolePolicies() {
    const db = await this.mongo.getDb();
    const col = db.collection('admin_role_policies');
    let docs = await col.find({}).toArray();
    if (docs.length === 0) {
      const now = new Date();
      const defaults = [
        {
          role: 'STUDENT',
          label: 'Student',
          description: 'Standard learner access to enrolled courses, exams, and personal progress.',
          permissions: ['courses.view', 'exams.play', 'theory.view', 'learning_paths.play'],
          updatedAt: now,
        },
        {
          role: 'TEACHER',
          label: 'Teacher',
          description:
            'Manage course levels, exams, theory documents, and inspect student progress.',
          permissions: [
            'courses.view',
            'courses.manage',
            'exams.manage',
            'theory.manage',
            'students.view',
          ],
          updatedAt: now,
        },
        {
          role: 'CONTENT_EDITOR',
          label: 'Content Creator',
          description: 'Author course categories, exams, theory guides, and learning paths.',
          permissions: [
            'courses.view',
            'courses.manage',
            'exams.manage',
            'theory.manage',
            'learning_paths.manage',
          ],
          updatedAt: now,
        },
        {
          role: 'REVIEWER',
          label: 'Reviewer',
          description: 'Review and approve published courses, exams, and translations.',
          permissions: ['courses.view', 'exams.review', 'theory.view', 'students.view'],
          updatedAt: now,
        },
        {
          role: 'ADMIN',
          label: 'Administrator',
          description: 'Full administrative control over courses, users, staff, and RBAC policies.',
          permissions: [
            'courses.view',
            'courses.manage',
            'exams.manage',
            'exams.review',
            'theory.manage',
            'learning_paths.manage',
            'students.view',
            'users.manage',
            'roles.manage',
          ],
          updatedAt: now,
        },
      ];
      await col.insertMany(defaults);
      docs = await col.find({}).toArray();
    }
    return docs.map((d) => ({ ...d, id: d._id.toHexString() }));
  }

  async saveRolePolicy(dto: SaveRolePolicyDto) {
    const db = await this.mongo.getDb();
    const now = new Date();
    const roleKey = dto.role.toUpperCase().trim();
    const updated = await db.collection('admin_role_policies').findOneAndUpdate(
      { role: roleKey },
      {
        $set: {
          role: roleKey,
          label: dto.label,
          description: dto.description ?? '',
          permissions: dto.permissions ?? [],
          updatedAt: now,
        },
      },
      { upsert: true, returnDocument: 'after' },
    );
    await this.recordAudit('SAVE_ROLE_POLICY', 'ROLE_POLICY', roleKey);
    return updated ? { ...updated, id: updated._id.toHexString() } : dto;
  }

  async listCountries() {
    const db = await this.mongo.getDb();
    const col = db.collection('admin_countries');
    let docs = await col.find({}).sort({ displayOrder: 1, createdAt: 1 }).toArray();
    if (docs.length === 0) {
      const now = new Date();
      await col.insertMany(
        DEFAULT_COUNTRIES.map((c) => ({
          ...c,
          createdAt: now,
          updatedAt: now,
        })),
      );
      docs = await col.find({}).sort({ displayOrder: 1, createdAt: 1 }).toArray();
    }
    return docs.map((d) => ({
      id: d._id.toHexString(),
      code: String(d.code ?? '').toUpperCase(),
      name: String(d.name ?? ''),
      nativeName: String(d.nativeName ?? ''),
      tagline: String(d.tagline ?? ''),
      flagEmoji: String(d.flagEmoji ?? ''),
      accentColor: String(d.accentColor ?? '#7956CF'),
      isLocked: Boolean(d.isLocked),
      status: String(d.status ?? 'PUBLISHED'),
      displayOrder: Number(d.displayOrder ?? 0),
      createdAt: d.createdAt instanceof Date ? d.createdAt.toISOString() : new Date().toISOString(),
      updatedAt: d.updatedAt instanceof Date ? d.updatedAt.toISOString() : new Date().toISOString(),
    }));
  }

  async createCountry(dto: CreateCountryDto) {
    const db = await this.mongo.getDb();
    const col = db.collection('admin_countries');
    const code = dto.code.trim().toUpperCase();
    const existing = await col.findOne({ code });
    if (existing) {
      throw new ConflictException(`Country code "${code}" already exists.`);
    }
    const now = new Date();
    const count = await col.countDocuments({});
    const payload = {
      code,
      name: dto.name.trim(),
      nativeName: (dto.nativeName ?? '').trim(),
      tagline: (dto.tagline ?? '').trim(),
      flagEmoji: (dto.flagEmoji ?? '').trim(),
      accentColor: (dto.accentColor ?? '#7956CF').trim(),
      isLocked: dto.isLocked ?? false,
      status: (dto.status ?? 'PUBLISHED').toUpperCase(),
      displayOrder: dto.displayOrder ?? count + 1,
      createdAt: now,
      updatedAt: now,
    };
    const result = await col.insertOne(payload);
    await this.recordAudit('CREATE', 'COUNTRY', `${payload.name} (${code})`);
    return {
      ...payload,
      id: result.insertedId.toHexString(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
  }

  async updateCountry(id: string, dto: UpdateCountryDto) {
    const db = await this.mongo.getDb();
    const col = db.collection('admin_countries');
    let objectId: ObjectId;
    try {
      objectId = new ObjectId(id);
    } catch {
      throw new NotFoundException('Country not found.');
    }
    const existing = await col.findOne({ _id: objectId });
    if (!existing) {
      throw new NotFoundException('Country not found.');
    }

    const updatePayload: Record<string, unknown> = { updatedAt: new Date() };
    if (dto.code !== undefined) {
      const nextCode = dto.code.trim().toUpperCase();
      if (nextCode !== existing.code) {
        const duplicate = await col.findOne({ code: nextCode, _id: { $ne: objectId } });
        if (duplicate) {
          throw new ConflictException(`Country code "${nextCode}" already exists.`);
        }
      }
      updatePayload.code = nextCode;
    }
    if (dto.name !== undefined) updatePayload.name = dto.name.trim();
    if (dto.nativeName !== undefined) updatePayload.nativeName = dto.nativeName.trim();
    if (dto.tagline !== undefined) updatePayload.tagline = dto.tagline.trim();
    if (dto.flagEmoji !== undefined) updatePayload.flagEmoji = dto.flagEmoji.trim();
    if (dto.accentColor !== undefined) updatePayload.accentColor = dto.accentColor.trim();
    if (dto.isLocked !== undefined) updatePayload.isLocked = Boolean(dto.isLocked);
    if (dto.status !== undefined) updatePayload.status = dto.status.toUpperCase();
    if (dto.displayOrder !== undefined) updatePayload.displayOrder = Number(dto.displayOrder);

    const updated = await col.findOneAndUpdate(
      { _id: objectId },
      { $set: updatePayload },
      { returnDocument: 'after' },
    );
    if (!updated) {
      throw new NotFoundException('Country not found.');
    }
    await this.recordAudit('UPDATE', 'COUNTRY', `${updated.name} (${updated.code})`);
    return {
      id: updated._id.toHexString(),
      code: String(updated.code ?? '').toUpperCase(),
      name: String(updated.name ?? ''),
      nativeName: String(updated.nativeName ?? ''),
      tagline: String(updated.tagline ?? ''),
      flagEmoji: String(updated.flagEmoji ?? ''),
      accentColor: String(updated.accentColor ?? '#7956CF'),
      isLocked: Boolean(updated.isLocked),
      status: String(updated.status ?? 'PUBLISHED'),
      displayOrder: Number(updated.displayOrder ?? 0),
      createdAt:
        updated.createdAt instanceof Date
          ? updated.createdAt.toISOString()
          : new Date().toISOString(),
      updatedAt:
        updated.updatedAt instanceof Date
          ? updated.updatedAt.toISOString()
          : new Date().toISOString(),
    };
  }

  async deleteCountry(id: string) {
    const db = await this.mongo.getDb();
    let objectId: ObjectId;
    try {
      objectId = new ObjectId(id);
    } catch {
      throw new NotFoundException('Country not found.');
    }
    const existing = await db.collection('admin_countries').findOne({ _id: objectId });
    if (!existing) {
      throw new NotFoundException('Country not found.');
    }
    await db.collection('admin_countries').deleteOne({ _id: objectId });
    await this.recordAudit('DELETE', 'COUNTRY', `${existing.name} (${existing.code})`);
    return { deleted: true, id };
  }

  private async recordAudit(action: string, entityType: string, label: string): Promise<void> {
    const db = await this.mongo.getDb();
    await db.collection('admin_audit_logs').insertOne({
      action,
      entityType,
      label,
      createdAt: new Date(),
    });
  }
}
