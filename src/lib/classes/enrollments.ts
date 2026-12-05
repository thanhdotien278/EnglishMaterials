import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { classEnrollments, classes, courses } from '@/db/schema';
import { extractPgError, type JoinClassInput } from './validation';

export interface StudentEnrollmentItem {
  id: string;
  classId: string;
  classCode: string;
  className: string;
  term: string;
  classIsActive: boolean;
  courseId: string;
  courseSlug: string;
  courseTitleVi: string;
  courseTitleEn: string;
  studentCodeInClass: string;
  status: 'active' | 'dropped';
  joinedAt: string;
}

export type JoinClassResult =
  | { ok: true; data: StudentEnrollmentItem }
  | {
      ok: false;
      status: 404 | 409 | 503;
      code:
        | 'JOIN_CODE_NOT_FOUND'
        | 'CLASS_INACTIVE'
        | 'ALREADY_ENROLLED'
        | 'ALREADY_ENROLLED_IN_COURSE'
        | 'DATABASE_UNAVAILABLE';
    };

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

/**
 * Checks whether `userId` has an active enrollment in `classId`.
 * Fails closed (`false`) on blank input, missing DB, or query failure.
 */
export async function isStudentEnrolledInClassInDb(
  userId: string,
  classId: string,
): Promise<boolean> {
  const trimmedUserId = typeof userId === 'string' ? userId.trim() : '';
  const trimmedClassId = typeof classId === 'string' ? classId.trim() : '';
  if (!trimmedUserId || !trimmedClassId) {
    return false;
  }

  const db = getDb();
  if (!db) {
    return false;
  }

  try {
    const rows = await db
      .select({ id: classEnrollments.id })
      .from(classEnrollments)
      .where(
        and(
          eq(classEnrollments.classId, trimmedClassId),
          eq(classEnrollments.userId, trimmedUserId),
          eq(classEnrollments.status, 'active'),
        ),
      )
      .limit(1);

    return rows.length > 0;
  } catch (error) {
    console.error('[enrollments] Failed to check class_enrollments:', error);
    return false;
  }
}

/**
 * Lists active class enrollments for `userId` without exposing join codes or teacher emails.
 */
export async function listEnrollmentsForUser(
  userId: string,
): Promise<StudentEnrollmentItem[]> {
  const trimmedUserId = typeof userId === 'string' ? userId.trim() : '';
  if (!trimmedUserId) {
    return [];
  }

  const db = getDb();
  if (!db) {
    return [];
  }

  try {
    const rows = await db
      .select({
        id: classEnrollments.id,
        classId: classes.id,
        classCode: classes.code,
        className: classes.name,
        term: classes.term,
        classIsActive: classes.isActive,
        courseId: courses.id,
        courseSlug: courses.slug,
        courseTitleVi: courses.titleVi,
        courseTitleEn: courses.titleEn,
        studentCodeInClass: classEnrollments.studentCodeInClass,
        status: classEnrollments.status,
        joinedAt: classEnrollments.joinedAt,
      })
      .from(classEnrollments)
      .innerJoin(classes, eq(classEnrollments.classId, classes.id))
      .innerJoin(courses, eq(classes.courseId, courses.id))
      .where(
        and(
          eq(classEnrollments.userId, trimmedUserId),
          eq(classEnrollments.status, 'active'),
        ),
      )
      .orderBy(desc(classEnrollments.joinedAt), asc(classes.code));

    return rows.map((row) => ({
      id: row.id,
      classId: row.classId,
      classCode: row.classCode,
      className: row.className,
      term: row.term,
      classIsActive: Boolean(row.classIsActive),
      courseId: row.courseId,
      courseSlug: row.courseSlug,
      courseTitleVi: row.courseTitleVi,
      courseTitleEn: row.courseTitleEn,
      studentCodeInClass: row.studentCodeInClass,
      status: row.status === 'dropped' ? 'dropped' : 'active',
      joinedAt: toIsoString(row.joinedAt),
    }));
  } catch (error) {
    console.error('[enrollments] Failed to list user enrollments:', error);
    return [];
  }
}

/**
 * Enrolls an authenticated user into an active class matching `input.joinCode`.
 */
export async function joinClassByJoinCode(
  userId: string,
  input: JoinClassInput,
): Promise<JoinClassResult> {
  const db = getDb();
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  try {
    const matchingClasses = await db
      .select({
        id: classes.id,
        code: classes.code,
        name: classes.name,
        term: classes.term,
        isActive: classes.isActive,
        courseId: courses.id,
        courseSlug: courses.slug,
        courseTitleVi: courses.titleVi,
        courseTitleEn: courses.titleEn,
      })
      .from(classes)
      .innerJoin(courses, eq(classes.courseId, courses.id))
      .where(eq(classes.joinCode, input.joinCode))
      .limit(1);

    if (matchingClasses.length === 0) {
      return { ok: false, status: 404, code: 'JOIN_CODE_NOT_FOUND' };
    }

    const targetClass = matchingClasses[0];
    if (!targetClass.isActive) {
      return { ok: false, status: 409, code: 'CLASS_INACTIVE' };
    }

    const existingEnrollment = await db
      .select({ id: classEnrollments.id })
      .from(classEnrollments)
      .where(
        and(
          eq(classEnrollments.classId, targetClass.id),
          eq(classEnrollments.userId, userId),
        ),
      )
      .limit(1);

    if (existingEnrollment.length > 0) {
      return { ok: false, status: 409, code: 'ALREADY_ENROLLED' };
    }

    const activeInSameCourse = await db
      .select({ id: classEnrollments.id })
      .from(classEnrollments)
      .innerJoin(classes, eq(classEnrollments.classId, classes.id))
      .where(
        and(
          eq(classEnrollments.userId, userId),
          eq(classEnrollments.status, 'active'),
          eq(classes.courseId, targetClass.courseId),
        ),
      )
      .limit(1);

    if (activeInSameCourse.length > 0) {
      return { ok: false, status: 409, code: 'ALREADY_ENROLLED_IN_COURSE' };
    }

    const enrollmentId = randomUUID();
    const now = new Date();

    await db.insert(classEnrollments).values({
      id: enrollmentId,
      classId: targetClass.id,
      userId,
      studentCodeInClass: input.studentCodeInClass,
      status: 'active',
      joinedAt: now,
    });

    return {
      ok: true,
      data: {
        id: enrollmentId,
        classId: targetClass.id,
        classCode: targetClass.code,
        className: targetClass.name,
        term: targetClass.term,
        classIsActive: Boolean(targetClass.isActive),
        courseId: targetClass.courseId,
        courseSlug: targetClass.courseSlug,
        courseTitleVi: targetClass.courseTitleVi,
        courseTitleEn: targetClass.courseTitleEn,
        studentCodeInClass: input.studentCodeInClass,
        status: 'active',
        joinedAt: now.toISOString(),
      },
    };
  } catch (error) {
    const pgDetails = extractPgError(error);
    if (pgDetails.code === '23505') {
      return { ok: false, status: 409, code: 'ALREADY_ENROLLED' };
    }
    console.error('[enrollments] Failed to join class:', error);
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}
