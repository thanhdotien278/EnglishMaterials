import { randomUUID } from 'node:crypto';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import {
  CACHE_TAGS,
  invalidateCacheTag,
  runCachedQuery,
} from '@/lib/cache';
import {
  classEnrollments,
  classes,
  courses,
  lessonClassAccess,
  lessons,
  lessonUserAccess,
  user,
  type LessonAccessScope,
} from '@/db/schema';
import {
  isValidCourseSlug,
  isValidResourceType,
  type CourseHubResource,
  type CourseResourceLockReason,
  type CourseSlug,
  type ResourceType,
} from '@/lib/courses/catalog';
import { normalizeRole, type UserRole } from '@/lib/navigation';
import {
  isValidLessonAccessScope,
  parseBulkLessonInput,
  projectClientLessonUrl,
  type BulkImportMode,
} from './validation';

export interface LessonRecord {
  id: string;
  courseId: string;
  courseSlug: CourseSlug;
  slug: string;
  type: ResourceType;
  title: string;
  description: string;
  unit: string | null;
  url: string;
  accessScope: LessonAccessScope;
  allowedCourseSlugs: CourseSlug[];
  allowedClassIds: string[];
  allowedUserIds: string[];
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LessonViewerScope {
  role: UserRole;
  userId?: string | null;
  accessibleCourseSlugs?: Iterable<string>;
  accessibleClassIds?: Iterable<string>;
}

export interface LessonAccessClassOption {
  id: string;
  code: string;
  name: string;
  courseId: string;
  courseSlug: string;
  isActive: boolean;
}

export interface LessonAccessStudentOption {
  id: string;
  name: string;
  username: string | null;
  email: string;
  studentCode: string | null;
  classIds: string[];
}

export interface BulkImportSummary {
  totalParsed: number;
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  lessons: LessonRecord[];
}

export type LessonMutationResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: 400 | 404 | 409 | 503;
      code:
        | 'COURSE_NOT_FOUND'
        | 'LESSON_NOT_FOUND'
        | 'SLUG_ALREADY_EXISTS'
        | 'INVALID_BULK_ROWS'
        | 'INVALID_ACCESS_TARGET'
        | 'DATABASE_UNAVAILABLE';
      details?: unknown;
    };

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function toNormalizedSet(values: Iterable<string> | undefined): Set<string> {
  const set = new Set<string>();
  if (!values) {
    return set;
  }
  for (const item of values) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed) {
        set.add(trimmed);
      }
    }
  }
  return set;
}

function toNormalizedLowerSet(
  values: Iterable<string> | undefined,
): Set<string> {
  const set = new Set<string>();
  if (!values) {
    return set;
  }
  for (const item of values) {
    if (typeof item === 'string') {
      const normalized = item.trim().toLowerCase();
      if (normalized) {
        set.add(normalized);
      }
    }
  }
  return set;
}

export function evaluateLessonAccess(
  lesson: Pick<
    LessonRecord,
    | 'accessScope'
    | 'courseSlug'
    | 'allowedCourseSlugs'
    | 'allowedClassIds'
    | 'allowedUserIds'
  >,
  viewer: LessonViewerScope,
): { canOpen: boolean; lockReason: CourseResourceLockReason | null } {
  if (lesson.accessScope === 'public') {
    return { canOpen: true, lockReason: null };
  }

  const role = normalizeRole(viewer.role);
  if (role === 'admin') {
    return { canOpen: true, lockReason: null };
  }
  if (role === 'guest') {
    return { canOpen: false, lockReason: 'unauthenticated' };
  }

  const viewerUserId =
    typeof viewer.userId === 'string' ? viewer.userId.trim() : '';
  if (viewerUserId && lesson.allowedUserIds.includes(viewerUserId)) {
    return { canOpen: true, lockReason: null };
  }

  const viewerClassIds = toNormalizedSet(viewer.accessibleClassIds);
  if (lesson.allowedClassIds.some((classId) => viewerClassIds.has(classId))) {
    return { canOpen: true, lockReason: null };
  }

  if (lesson.accessScope === 'course') {
    const accessibleCourses = toNormalizedLowerSet(
      viewer.accessibleCourseSlugs,
    );
    const targetCourses =
      lesson.allowedCourseSlugs.length > 0
        ? [lesson.courseSlug, ...lesson.allowedCourseSlugs]
        : [lesson.courseSlug];
    if (
      targetCourses.some((slug) => accessibleCourses.has(slug.toLowerCase()))
    ) {
      return { canOpen: true, lockReason: null };
    }
  }

  return { canOpen: false, lockReason: 'class_required' };
}

/**
 * Projects database lesson records into CourseHubResource items, stripping
 * locked URLs and replacing external source URLs with `/courses/open/[lessonId]`
 * so raw source URLs are never exposed to client payloads.
 */
export function projectLessonsForViewer(
  records: readonly LessonRecord[],
  viewer: boolean | LessonViewerScope,
): CourseHubResource[] {
  const scope: LessonViewerScope =
    typeof viewer === 'boolean' ? { role: viewer ? 'admin' : 'guest' } : viewer;

  return records.map((lesson) => {
    const { canOpen, lockReason } = evaluateLessonAccess(lesson, scope);
    return {
      id: lesson.id,
      courseSlug: lesson.courseSlug,
      type: lesson.type,
      title: lesson.title,
      description: lesson.description,
      unit: lesson.unit,
      isPublic: lesson.accessScope === 'public',
      locked: !canOpen,
      lockReason,
      externalUrl: canOpen
        ? projectClientLessonUrl(lesson.id, lesson.url)
        : null,
    };
  });
}

async function fetchLessonRows(options?: {
  activeOnly?: boolean;
  lessonIds?: string[];
}): Promise<LessonRecord[]> {
  if (options?.lessonIds !== undefined && options.lessonIds.length === 0) {
    return [];
  }

  const db = getDb();
  if (!db) {
    return [];
  }

  const baseQuery = db
    .select({
      id: lessons.id,
      courseId: lessons.courseId,
      courseSlug: courses.slug,
      slug: lessons.slug,
      type: lessons.type,
      title: lessons.title,
      description: lessons.description,
      unit: lessons.unit,
      url: lessons.url,
      accessScope: lessons.accessScope,
      allowedCourseSlugs: lessons.allowedCourseSlugs,
      sortOrder: lessons.sortOrder,
      isActive: lessons.isActive,
      createdAt: lessons.createdAt,
      updatedAt: lessons.updatedAt,
    })
    .from(lessons)
    .innerJoin(courses, eq(lessons.courseId, courses.id));

  const conditions = [];
  if (options?.lessonIds && options.lessonIds.length > 0) {
    conditions.push(inArray(lessons.id, options.lessonIds));
  }
  if (options?.activeOnly) {
    conditions.push(eq(lessons.isActive, true));
  }

  const rows =
    conditions.length > 0
      ? await baseQuery
          .where(conditions.length === 1 ? conditions[0]! : and(...conditions))
          .orderBy(
            asc(courses.sortOrder),
            asc(lessons.sortOrder),
            asc(lessons.createdAt),
          )
      : await baseQuery.orderBy(
          asc(courses.sortOrder),
          asc(lessons.sortOrder),
          asc(lessons.createdAt),
        );

  if (rows.length === 0) {
    return [];
  }

  const lessonIds = rows.map((row) => row.id);
  const [classGrantRows, userGrantRows] = await Promise.all([
    db
      .select({
        lessonId: lessonClassAccess.lessonId,
        classId: lessonClassAccess.classId,
      })
      .from(lessonClassAccess)
      .where(inArray(lessonClassAccess.lessonId, lessonIds)),
    db
      .select({
        lessonId: lessonUserAccess.lessonId,
        userId: lessonUserAccess.userId,
      })
      .from(lessonUserAccess)
      .where(inArray(lessonUserAccess.lessonId, lessonIds)),
  ]);

  const classMap = new Map<string, string[]>();
  for (const grant of classGrantRows) {
    const list = classMap.get(grant.lessonId) ?? [];
    list.push(grant.classId);
    classMap.set(grant.lessonId, list);
  }

  const userMap = new Map<string, string[]>();
  for (const grant of userGrantRows) {
    const list = userMap.get(grant.lessonId) ?? [];
    list.push(grant.userId);
    userMap.set(grant.lessonId, list);
  }

  const records: LessonRecord[] = [];
  for (const row of rows) {
    if (!isValidCourseSlug(row.courseSlug) || !isValidResourceType(row.type)) {
      continue;
    }
    const allowedCourseSlugs = Array.isArray(row.allowedCourseSlugs)
      ? row.allowedCourseSlugs.filter((slug): slug is CourseSlug =>
          isValidCourseSlug(slug),
        )
      : [];

    records.push({
      id: row.id,
      courseId: row.courseId,
      courseSlug: row.courseSlug,
      slug: row.slug,
      type: row.type,
      title: row.title,
      description: row.description,
      unit: row.unit ?? null,
      url: row.url,
      accessScope: isValidLessonAccessScope(row.accessScope)
        ? row.accessScope
        : 'course',
      allowedCourseSlugs,
      allowedClassIds: classMap.get(row.id) ?? [],
      allowedUserIds: userMap.get(row.id) ?? [],
      sortOrder: row.sortOrder,
      isActive: Boolean(row.isActive),
      createdAt: toIsoString(row.createdAt),
      updatedAt: toIsoString(row.updatedAt),
    });
  }

  return records;
}

export async function listLessonsForHub(): Promise<
  { status: 'ok'; lessons: LessonRecord[] } | { status: 'error' }
> {
  const db = getDb();
  if (!db) {
    return { status: 'error' };
  }

  try {
    const records = await runCachedQuery(
      ['lessons-hub-active'],
      { tags: [CACHE_TAGS.LESSONS_HUB], revalidate: 120 },
      () => fetchLessonRows({ activeOnly: true }),
    );
    return { status: 'ok', lessons: records };
  } catch (error) {
    console.error('[lessons] Failed to list lessons for hub:', error);
    return { status: 'error' };
  }
}

export type LessonOpenLookupResult =
  | { status: 'ok'; lesson: LessonRecord }
  | { status: 'not_found' }
  | { status: 'db_unavailable' }
  | { status: 'error' };

export async function getLessonForOpenById(
  lessonId: string,
): Promise<LessonOpenLookupResult> {
  const db = getDb();
  if (!db) {
    return { status: 'db_unavailable' };
  }

  try {
    const records = await fetchLessonRows({
      activeOnly: true,
      lessonIds: [lessonId],
    });
    const match = records[0];
    if (!match) {
      return { status: 'not_found' };
    }
    return { status: 'ok', lesson: match };
  } catch (error) {
    console.error('[lessons] Failed to load lesson for open:', error);
    return { status: 'error' };
  }
}

export async function listLessonsForAdmin(): Promise<
  { status: 'ok'; lessons: LessonRecord[] } | { status: 'error' }
> {
  const db = getDb();
  if (!db) {
    return { status: 'error' };
  }

  try {
    const records = await fetchLessonRows({ activeOnly: false });
    return { status: 'ok', lessons: records };
  } catch (error) {
    console.error('[lessons] Failed to list lessons for admin:', error);
    return { status: 'error' };
  }
}

export type LessonAccessOptionsResult =
  | {
      status: 'ok';
      classes: LessonAccessClassOption[];
      students: LessonAccessStudentOption[];
    }
  | { status: 'error' };

export async function listLessonAccessOptions(): Promise<LessonAccessOptionsResult> {
  const db = getDb();
  if (!db) {
    return { status: 'error' };
  }

  try {
    const [classRows, studentRows, enrollmentRows] = await Promise.all([
      db
        .select({
          id: classes.id,
          code: classes.code,
          name: classes.name,
          courseId: classes.courseId,
          courseSlug: courses.slug,
          isActive: classes.isActive,
        })
        .from(classes)
        .innerJoin(courses, eq(classes.courseId, courses.id))
        .orderBy(asc(courses.sortOrder), asc(classes.code)),
      db
        .select({
          id: user.id,
          name: user.name,
          username: user.username,
          email: user.email,
          studentCode: user.studentCode,
        })
        .from(user)
        .where(and(eq(user.role, 'student'), eq(user.isActive, true)))
        .orderBy(asc(user.name), asc(user.email)),
      db
        .select({
          userId: classEnrollments.userId,
          classId: classEnrollments.classId,
        })
        .from(classEnrollments)
        .where(eq(classEnrollments.status, 'active')),
    ]);

    const enrolledClassMap = new Map<string, string[]>();
    for (const row of enrollmentRows) {
      const list = enrolledClassMap.get(row.userId) ?? [];
      list.push(row.classId);
      enrolledClassMap.set(row.userId, list);
    }

    return {
      status: 'ok',
      classes: classRows.map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        courseId: row.courseId,
        courseSlug: row.courseSlug,
        isActive: Boolean(row.isActive),
      })),
      students: studentRows.map((row) => ({
        id: row.id,
        name: row.name,
        username: row.username ?? null,
        email: row.email,
        studentCode: row.studentCode ?? null,
        classIds: enrolledClassMap.get(row.id) ?? [],
      })),
    };
  } catch (error) {
    console.error('[lessons] Failed to list access options:', error);
    return { status: 'error' };
  }
}

export interface CreateLessonInput {
  courseId: string;
  slug: string;
  type: ResourceType;
  title: string;
  description: string;
  unit: string | null;
  url: string;
  accessScope: LessonAccessScope;
  allowedCourseSlugs: CourseSlug[];
  allowedClassIds: string[];
  allowedUserIds: string[];
  sortOrder: number;
  isActive: boolean;
}

export interface UpdateLessonInput {
  courseId?: string;
  slug?: string;
  type?: ResourceType;
  title?: string;
  description?: string;
  unit?: string | null;
  url?: string;
  accessScope?: LessonAccessScope;
  allowedCourseSlugs?: CourseSlug[];
  allowedClassIds?: string[];
  allowedUserIds?: string[];
  sortOrder?: number;
  isActive?: boolean;
}

function getPgConstraintError(error: unknown): {
  code: string | null;
  constraint: string | null;
} {
  if (!error || typeof error !== 'object') {
    return { code: null, constraint: null };
  }
  const direct = error as { code?: unknown; constraint?: unknown };
  if (typeof direct.code === 'string') {
    return {
      code: direct.code,
      constraint:
        typeof direct.constraint === 'string' ? direct.constraint : null,
    };
  }
  const cause = (error as { cause?: unknown }).cause;
  if (cause && typeof cause === 'object') {
    const nested = cause as { code?: unknown; constraint?: unknown };
    if (typeof nested.code === 'string') {
      return {
        code: nested.code,
        constraint:
          typeof nested.constraint === 'string' ? nested.constraint : null,
      };
    }
  }
  return { code: null, constraint: null };
}

function classifyPgMutationError<T>(
  error: unknown,
): LessonMutationResult<T> | null {
  const { code, constraint } = getPgConstraintError(error);
  if (code === '23505') {
    return { ok: false, status: 409, code: 'SLUG_ALREADY_EXISTS' };
  }
  if (code === '23503') {
    if (constraint === 'lessons_course_id_courses_id_fk') {
      return { ok: false, status: 404, code: 'COURSE_NOT_FOUND' };
    }
    if (
      constraint === 'lesson_class_access_lesson_id_lessons_id_fk' ||
      constraint === 'lesson_user_access_lesson_id_lessons_id_fk'
    ) {
      return { ok: false, status: 404, code: 'LESSON_NOT_FOUND' };
    }
    return { ok: false, status: 400, code: 'INVALID_ACCESS_TARGET' };
  }
  return null;
}

export async function createLessonRecord(
  input: CreateLessonInput,
): Promise<LessonMutationResult<LessonRecord>> {
  const db = getDb();
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  try {
    const existingCourse = await db
      .select({ id: courses.id })
      .from(courses)
      .where(eq(courses.id, input.courseId))
      .limit(1);

    if (existingCourse.length === 0) {
      return { ok: false, status: 404, code: 'COURSE_NOT_FOUND' };
    }

    const existingSlug = await db
      .select({ id: lessons.id })
      .from(lessons)
      .where(eq(lessons.slug, input.slug))
      .limit(1);

    if (existingSlug.length > 0) {
      return { ok: false, status: 409, code: 'SLUG_ALREADY_EXISTS' };
    }

    const lessonId = randomUUID();
    const now = new Date();
    const classIds =
      input.accessScope === 'public' ? [] : [...new Set(input.allowedClassIds)];
    const userIds =
      input.accessScope === 'public' ? [] : [...new Set(input.allowedUserIds)];
    const courseSlugs =
      input.accessScope === 'course'
        ? [...new Set(input.allowedCourseSlugs)]
        : [];

    await db.transaction(async (tx) => {
      await tx.insert(lessons).values({
        id: lessonId,
        courseId: input.courseId,
        slug: input.slug,
        type: input.type,
        title: input.title,
        description: input.description,
        unit: input.unit,
        url: input.url,
        accessScope: input.accessScope,
        allowedCourseSlugs: courseSlugs,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
        createdAt: now,
        updatedAt: now,
      });

      if (classIds.length > 0) {
        await tx
          .insert(lessonClassAccess)
          .values(
            classIds.map((classId) => ({
              lessonId,
              classId,
              grantedAt: now,
            })),
          )
          .onConflictDoNothing();
      }

      if (userIds.length > 0) {
        await tx
          .insert(lessonUserAccess)
          .values(
            userIds.map((userId) => ({
              lessonId,
              userId,
              grantedAt: now,
            })),
          )
          .onConflictDoNothing();
      }
    });

    const createdRows = await fetchLessonRows({ lessonIds: [lessonId] });
    if (createdRows.length === 0) {
      return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
    }
    invalidateCacheTag(CACHE_TAGS.LESSONS_HUB);
    return { ok: true, data: createdRows[0]! };
  } catch (error) {
    const classified = classifyPgMutationError<LessonRecord>(error);
    if (classified) {
      return classified;
    }
    console.error('[lessons] Failed to create lesson:', error);
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}

export async function updateLessonRecord(
  lessonId: string,
  input: UpdateLessonInput,
): Promise<LessonMutationResult<LessonRecord>> {
  const db = getDb();
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  try {
    let txError: {
      status: 404 | 409;
      code: 'LESSON_NOT_FOUND' | 'COURSE_NOT_FOUND' | 'SLUG_ALREADY_EXISTS';
    } | null = null;

    await db.transaction(async (tx) => {
      const existingRows = await tx
        .select({
          id: lessons.id,
          slug: lessons.slug,
          accessScope: lessons.accessScope,
        })
        .from(lessons)
        .where(eq(lessons.id, lessonId))
        .limit(1);

      if (existingRows.length === 0) {
        txError = { status: 404, code: 'LESSON_NOT_FOUND' };
        return;
      }

      if (input.courseId !== undefined) {
        const courseRow = await tx
          .select({ id: courses.id })
          .from(courses)
          .where(eq(courses.id, input.courseId))
          .limit(1);
        if (courseRow.length === 0) {
          txError = { status: 404, code: 'COURSE_NOT_FOUND' };
          return;
        }
      }

      if (input.slug !== undefined && input.slug !== existingRows[0]!.slug) {
        const duplicateSlug = await tx
          .select({ id: lessons.id })
          .from(lessons)
          .where(eq(lessons.slug, input.slug))
          .limit(1);
        if (duplicateSlug.length > 0) {
          txError = { status: 409, code: 'SLUG_ALREADY_EXISTS' };
          return;
        }
      }

      const nextScope = input.accessScope ?? existingRows[0]!.accessScope;
      const now = new Date();

      const updateSet: Partial<typeof lessons.$inferInsert> = {
        updatedAt: now,
      };
      if (input.courseId !== undefined) updateSet.courseId = input.courseId;
      if (input.slug !== undefined) updateSet.slug = input.slug;
      if (input.type !== undefined) updateSet.type = input.type;
      if (input.title !== undefined) updateSet.title = input.title;
      if (input.description !== undefined) {
        updateSet.description = input.description;
      }
      if (input.unit !== undefined) updateSet.unit = input.unit;
      if (input.url !== undefined) updateSet.url = input.url;
      if (input.accessScope !== undefined) {
        updateSet.accessScope = input.accessScope;
      }
      if (input.allowedCourseSlugs !== undefined) {
        updateSet.allowedCourseSlugs =
          nextScope === 'course' ? [...new Set(input.allowedCourseSlugs)] : [];
      } else if (input.accessScope && input.accessScope !== 'course') {
        updateSet.allowedCourseSlugs = [];
      }
      if (input.sortOrder !== undefined) updateSet.sortOrder = input.sortOrder;
      if (input.isActive !== undefined) updateSet.isActive = input.isActive;

      const updated = await tx
        .update(lessons)
        .set(updateSet)
        .where(eq(lessons.id, lessonId))
        .returning({ id: lessons.id });

      if (updated.length === 0) {
        txError = { status: 404, code: 'LESSON_NOT_FOUND' };
        return;
      }

      if (nextScope === 'public') {
        await tx
          .delete(lessonClassAccess)
          .where(eq(lessonClassAccess.lessonId, lessonId));
        await tx
          .delete(lessonUserAccess)
          .where(eq(lessonUserAccess.lessonId, lessonId));
        return;
      }

      if (input.allowedClassIds !== undefined) {
        await tx
          .delete(lessonClassAccess)
          .where(eq(lessonClassAccess.lessonId, lessonId));
        const classIds = [...new Set(input.allowedClassIds)];
        if (classIds.length > 0) {
          await tx
            .insert(lessonClassAccess)
            .values(
              classIds.map((classId) => ({
                lessonId,
                classId,
                grantedAt: now,
              })),
            )
            .onConflictDoNothing();
        }
      }

      if (input.allowedUserIds !== undefined) {
        await tx
          .delete(lessonUserAccess)
          .where(eq(lessonUserAccess.lessonId, lessonId));
        const userIds = [...new Set(input.allowedUserIds)];
        if (userIds.length > 0) {
          await tx
            .insert(lessonUserAccess)
            .values(
              userIds.map((userId) => ({
                lessonId,
                userId,
                grantedAt: now,
              })),
            )
            .onConflictDoNothing();
        }
      }
    });

    if (txError) {
      return {
        ok: false,
        ...(txError as {
          status: 404 | 409;
          code: 'LESSON_NOT_FOUND' | 'COURSE_NOT_FOUND' | 'SLUG_ALREADY_EXISTS';
        }),
      };
    }

    const updatedRows = await fetchLessonRows({ lessonIds: [lessonId] });
    if (updatedRows.length === 0) {
      return { ok: false, status: 404, code: 'LESSON_NOT_FOUND' };
    }
    invalidateCacheTag(CACHE_TAGS.LESSONS_HUB);
    return { ok: true, data: updatedRows[0]! };
  } catch (error) {
    const classified = classifyPgMutationError<LessonRecord>(error);
    if (classified) {
      return classified;
    }
    console.error('[lessons] Failed to update lesson:', error);
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}

export async function deleteLessonRecord(
  lessonId: string,
): Promise<LessonMutationResult<{ deletedId: string }>> {
  const db = getDb();
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  try {
    const deleted = await db
      .delete(lessons)
      .where(eq(lessons.id, lessonId))
      .returning({ id: lessons.id });

    if (deleted.length === 0) {
      return { ok: false, status: 404, code: 'LESSON_NOT_FOUND' };
    }

    invalidateCacheTag(CACHE_TAGS.LESSONS_HUB);
    return { ok: true, data: { deletedId: deleted[0]!.id } };
  } catch (error) {
    console.error('[lessons] Failed to delete lesson:', error);
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}

export interface BulkImportLessonsInput {
  rawText: string;
  defaultCourseSlug: CourseSlug;
  defaultType: ResourceType;
  defaultAccessScope: LessonAccessScope;
  defaultUnit?: string | null;
  mode: BulkImportMode;
  defaultClassIds: string[];
  defaultUserIds: string[];
}

export async function bulkImportLessons(
  input: BulkImportLessonsInput,
): Promise<LessonMutationResult<BulkImportSummary>> {
  const parsed = parseBulkLessonInput(input.rawText, {
    courseSlug: input.defaultCourseSlug,
    type: input.defaultType,
    accessScope: input.defaultAccessScope,
    unit: input.defaultUnit,
  });

  if (!parsed.ok || parsed.validRows.length === 0) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_BULK_ROWS',
      details: {
        headerError: parsed.headerError,
        invalidRows: parsed.rows
          .filter((row) => !row.valid)
          .map((row) => ({
            rowNumber: row.rowNumber,
            errors: row.errors,
          })),
      },
    };
  }

  const db = getDb();
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  try {
    const courseRows = await db
      .select({ id: courses.id, slug: courses.slug })
      .from(courses);
    const courseIdBySlug = new Map<string, string>();
    for (const row of courseRows) {
      courseIdBySlug.set(row.slug, row.id);
    }

    for (const row of parsed.validRows) {
      if (!courseIdBySlug.has(row.courseSlug)) {
        return { ok: false, status: 404, code: 'COURSE_NOT_FOUND' };
      }
    }

    const batchSlugs = parsed.validRows.map((row) => row.slug);
    const now = new Date();
    const affectedLessonIds: string[] = [];
    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    await db.transaction(async (tx) => {
      const existingRows = await tx
        .select({ id: lessons.id, slug: lessons.slug })
        .from(lessons)
        .where(inArray(lessons.slug, batchSlugs));
      const existingIdBySlug = new Map<string, string>();
      for (const row of existingRows) {
        existingIdBySlug.set(row.slug, row.id);
      }

      const maxSortRows = await tx
        .select({
          maxSortOrder: sql<number>`coalesce(max(${lessons.sortOrder}), 0)`,
        })
        .from(lessons);
      const parsedMax = Number(maxSortRows[0]?.maxSortOrder ?? 0);
      let nextSortOrder = Number.isFinite(parsedMax) ? parsedMax : 0;

      for (const row of parsed.validRows) {
        const courseId = courseIdBySlug.get(row.courseSlug)!;
        const existingId = existingIdBySlug.get(row.slug);

        if (existingId) {
          if (input.mode === 'create_only') {
            skippedCount += 1;
            continue;
          }

          const updateFields: Partial<typeof lessons.$inferInsert> = {
            courseId,
            type: row.type,
            title: row.title,
            unit: row.unit,
            url: row.url,
            accessScope: row.accessScope,
            isActive: true,
            updatedAt: now,
          };
          if (row.accessScope !== 'course') {
            updateFields.allowedCourseSlugs = [];
          }

          const updated = await tx
            .update(lessons)
            .set(updateFields)
            .where(eq(lessons.id, existingId))
            .returning({ id: lessons.id });

          if (updated.length > 0) {
            if (row.accessScope === 'public') {
              await tx
                .delete(lessonClassAccess)
                .where(eq(lessonClassAccess.lessonId, existingId));
              await tx
                .delete(lessonUserAccess)
                .where(eq(lessonUserAccess.lessonId, existingId));
            } else {
              if (input.defaultClassIds.length > 0) {
                await tx
                  .insert(lessonClassAccess)
                  .values(
                    input.defaultClassIds.map((classId) => ({
                      lessonId: existingId,
                      classId,
                      grantedAt: now,
                    })),
                  )
                  .onConflictDoNothing();
              }
              if (input.defaultUserIds.length > 0) {
                await tx
                  .insert(lessonUserAccess)
                  .values(
                    input.defaultUserIds.map((userId) => ({
                      lessonId: existingId,
                      userId,
                      grantedAt: now,
                    })),
                  )
                  .onConflictDoNothing();
              }
            }

            updatedCount += 1;
            affectedLessonIds.push(existingId);
            continue;
          }
        }

        const lessonId = randomUUID();
        nextSortOrder = Math.min(nextSortOrder + 1, 10000);
        const newValues = {
          id: lessonId,
          courseId,
          slug: row.slug,
          type: row.type,
          title: row.title,
          description: '',
          unit: row.unit,
          url: row.url,
          accessScope: row.accessScope,
          allowedCourseSlugs: [],
          sortOrder: nextSortOrder,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        };

        if (input.mode === 'create_only') {
          const inserted = await tx
            .insert(lessons)
            .values(newValues)
            .onConflictDoNothing({ target: lessons.slug })
            .returning({ id: lessons.id });
          if (inserted.length === 0) {
            skippedCount += 1;
            continue;
          }
        } else {
          await tx.insert(lessons).values(newValues);
        }

        if (row.accessScope !== 'public') {
          if (input.defaultClassIds.length > 0) {
            await tx
              .insert(lessonClassAccess)
              .values(
                input.defaultClassIds.map((classId) => ({
                  lessonId,
                  classId,
                  grantedAt: now,
                })),
              )
              .onConflictDoNothing();
          }
          if (input.defaultUserIds.length > 0) {
            await tx
              .insert(lessonUserAccess)
              .values(
                input.defaultUserIds.map((userId) => ({
                  lessonId,
                  userId,
                  grantedAt: now,
                })),
              )
              .onConflictDoNothing();
          }
        }

        createdCount += 1;
        affectedLessonIds.push(lessonId);
      }
    });

    const affectedLessons =
      affectedLessonIds.length > 0
        ? await fetchLessonRows({ lessonIds: affectedLessonIds })
        : [];

    if (createdCount > 0 || updatedCount > 0) {
      invalidateCacheTag(CACHE_TAGS.LESSONS_HUB);
    }

    return {
      ok: true,
      data: {
        totalParsed: parsed.validRows.length,
        createdCount,
        updatedCount,
        skippedCount,
        lessons: affectedLessons,
      },
    };
  } catch (error) {
    const classified = classifyPgMutationError<BulkImportSummary>(error);
    if (classified) {
      return classified;
    }
    console.error('[lessons] Failed to bulk import lessons:', error);
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}
