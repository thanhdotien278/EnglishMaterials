import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { getDb } from '@/db';
import { classes, classTeachers, courses, user } from '@/db/schema';
import {
  generateJoinCode,
  mapPgUniqueErrorCode,
  type CreateClassInput,
  type UpdateClassInput,
} from './validation';

const MAX_JOIN_CODE_ATTEMPTS = 5;

export interface AssignedTeacherSummary {
  id: string;
  name: string;
  username: string | null;
  email?: string;
  assignedAt: string;
}

export interface TeacherOption {
  id: string;
  name: string;
  email: string;
  username: string | null;
}

export interface ClassItem {
  id: string;
  courseId: string;
  courseSlug: string;
  courseTitleVi: string;
  courseTitleEn: string;
  code: string;
  name: string;
  joinCode: string;
  term: string;
  aiDailyQuota: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  teachers: AssignedTeacherSummary[];
}

export type ClassMutationResult =
  | { ok: true; data: ClassItem }
  | { ok: false; status: 400 | 404 | 409 | 503; code: string };

type RawClassRow = {
  id: string;
  courseId: string;
  courseSlug: string;
  courseTitleVi: string;
  courseTitleEn: string;
  code: string;
  name: string;
  joinCode: string;
  term: string;
  aiDailyQuota: number;
  isActive: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
};

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function mapClassRowsWithTeachers(
  rows: RawClassRow[],
  teachersByClassId: Map<string, AssignedTeacherSummary[]>,
): ClassItem[] {
  return rows.map((row) => ({
    id: row.id,
    courseId: row.courseId,
    courseSlug: row.courseSlug,
    courseTitleVi: row.courseTitleVi,
    courseTitleEn: row.courseTitleEn,
    code: row.code,
    name: row.name,
    joinCode: row.joinCode,
    term: row.term,
    aiDailyQuota: row.aiDailyQuota,
    isActive: Boolean(row.isActive),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
    teachers: teachersByClassId.get(row.id) ?? [],
  }));
}

async function fetchAssignedTeachersByClassIds(
  classIds: string[],
  includeTeacherEmail: boolean,
): Promise<Map<string, AssignedTeacherSummary[]>> {
  const result = new Map<string, AssignedTeacherSummary[]>();
  const db = getDb();
  if (!db || classIds.length === 0) {
    return result;
  }

  const rows = await db
    .select({
      classId: classTeachers.classId,
      teacherId: user.id,
      name: user.name,
      username: user.username,
      email: user.email,
      assignedAt: classTeachers.assignedAt,
    })
    .from(classTeachers)
    .innerJoin(user, eq(classTeachers.teacherId, user.id))
    .where(inArray(classTeachers.classId, classIds))
    .orderBy(asc(user.name), asc(classTeachers.assignedAt));

  for (const row of rows) {
    const list = result.get(row.classId) ?? [];
    const entry: AssignedTeacherSummary = {
      id: row.teacherId,
      name: row.name,
      username: row.username ?? null,
      assignedAt: toIsoString(row.assignedAt),
    };
    if (includeTeacherEmail) {
      entry.email = row.email;
    }
    list.push(entry);
    result.set(row.classId, list);
  }

  return result;
}

/**
 * Checks whether `teacherId` is assigned to `classId` in `class_teachers`.
 * Always fails closed (returns `false`) on invalid inputs, missing DB, or query error.
 */
export async function isTeacherAssignedToClassInDb(
  teacherId: string,
  classId: string,
): Promise<boolean> {
  const trimmedTeacherId = typeof teacherId === 'string' ? teacherId.trim() : '';
  const trimmedClassId = typeof classId === 'string' ? classId.trim() : '';
  if (!trimmedTeacherId || !trimmedClassId) {
    return false;
  }

  const db = getDb();
  if (!db) {
    return false;
  }

  try {
    const rows = await db
      .select({ classId: classTeachers.classId })
      .from(classTeachers)
      .where(
        and(
          eq(classTeachers.classId, trimmedClassId),
          eq(classTeachers.teacherId, trimmedTeacherId),
        ),
      )
      .limit(1);

    return rows.length > 0;
  } catch (error) {
    console.error('[classes] Failed to check class_teachers assignment:', error);
    return false;
  }
}

export async function listClassesForUser(viewer: {
  id: string;
  role: 'teacher' | 'admin';
}): Promise<{ status: 'ok'; classes: ClassItem[] } | { status: 'error' }> {
  const db = getDb();
  if (!db) {
    return { status: 'error' };
  }

  try {
    const baseSelection = {
      id: classes.id,
      courseId: classes.courseId,
      courseSlug: courses.slug,
      courseTitleVi: courses.titleVi,
      courseTitleEn: courses.titleEn,
      code: classes.code,
      name: classes.name,
      joinCode: classes.joinCode,
      term: classes.term,
      aiDailyQuota: classes.aiDailyQuota,
      isActive: classes.isActive,
      createdAt: classes.createdAt,
      updatedAt: classes.updatedAt,
    };

    const rows =
      viewer.role === 'admin'
        ? await db
            .select(baseSelection)
            .from(classes)
            .innerJoin(courses, eq(classes.courseId, courses.id))
            .orderBy(desc(classes.isActive), asc(classes.code))
        : await db
            .select(baseSelection)
            .from(classes)
            .innerJoin(courses, eq(classes.courseId, courses.id))
            .innerJoin(
              classTeachers,
              and(
                eq(classTeachers.classId, classes.id),
                eq(classTeachers.teacherId, viewer.id),
              ),
            )
            .orderBy(desc(classes.isActive), asc(classes.code));

    const classIds = rows.map((row) => row.id);
    const teachersByClassId = await fetchAssignedTeachersByClassIds(
      classIds,
      viewer.role === 'admin',
    );

    return {
      status: 'ok',
      classes: mapClassRowsWithTeachers(rows, teachersByClassId),
    };
  } catch (error) {
    console.error('[classes] Failed to list classes:', error);
    return { status: 'error' };
  }
}

export async function getClassDetailById(
  classId: string,
  options: { includeTeacherEmail?: boolean } = {},
): Promise<{ status: 'ok'; classItem: ClassItem | null } | { status: 'error' }> {
  const trimmedId = classId.trim();
  if (!trimmedId) {
    return { status: 'ok', classItem: null };
  }

  const db = getDb();
  if (!db) {
    return { status: 'error' };
  }

  try {
    const rows = await db
      .select({
        id: classes.id,
        courseId: classes.courseId,
        courseSlug: courses.slug,
        courseTitleVi: courses.titleVi,
        courseTitleEn: courses.titleEn,
        code: classes.code,
        name: classes.name,
        joinCode: classes.joinCode,
        term: classes.term,
        aiDailyQuota: classes.aiDailyQuota,
        isActive: classes.isActive,
        createdAt: classes.createdAt,
        updatedAt: classes.updatedAt,
      })
      .from(classes)
      .innerJoin(courses, eq(classes.courseId, courses.id))
      .where(eq(classes.id, trimmedId))
      .limit(1);

    if (rows.length === 0) {
      return { status: 'ok', classItem: null };
    }

    const teachersByClassId = await fetchAssignedTeachersByClassIds(
      [trimmedId],
      Boolean(options.includeTeacherEmail),
    );

    return {
      status: 'ok',
      classItem: mapClassRowsWithTeachers(rows, teachersByClassId)[0] ?? null,
    };
  } catch (error) {
    console.error('[classes] Failed to get class detail:', error);
    return { status: 'error' };
  }
}

export async function listAssignableTeachers(): Promise<TeacherOption[]> {
  const db = getDb();
  if (!db) {
    return [];
  }

  try {
    const rows = await db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        username: user.username,
      })
      .from(user)
      .where(eq(user.role, 'teacher'))
      .orderBy(asc(user.name));

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      username: row.username ?? null,
    }));
  } catch (error) {
    console.error('[classes] Failed to list assignable teachers:', error);
    return [];
  }
}

export async function createClassRecord(
  input: CreateClassInput,
): Promise<ClassMutationResult> {
  const db = getDb();
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  try {
    const existingCourses = await db
      .select({ id: courses.id })
      .from(courses)
      .where(eq(courses.id, input.courseId))
      .limit(1);

    if (existingCourses.length === 0) {
      return { ok: false, status: 400, code: 'COURSE_NOT_FOUND' };
    }

    if (input.teacherIds.length > 0) {
      const validTeachers = await db
        .select({ id: user.id })
        .from(user)
        .where(
          and(inArray(user.id, input.teacherIds), eq(user.role, 'teacher')),
        );
      if (validTeachers.length !== input.teacherIds.length) {
        return { ok: false, status: 400, code: 'INVALID_TEACHER' };
      }
    }

    const classId = randomUUID();
    const isAutoJoinCode = !input.joinCode;
    const maxAttempts = isAutoJoinCode ? MAX_JOIN_CODE_ATTEMPTS : 1;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const joinCode = input.joinCode ?? generateJoinCode();
      const now = new Date();

      try {
        await db.transaction(async (tx) => {
          await tx.insert(classes).values({
            id: classId,
            courseId: input.courseId,
            code: input.code,
            name: input.name,
            joinCode,
            term: input.term,
            aiDailyQuota: input.aiDailyQuota,
            isActive: input.isActive,
            createdAt: now,
            updatedAt: now,
          });

          if (input.teacherIds.length > 0) {
            await tx.insert(classTeachers).values(
              input.teacherIds.map((teacherId) => ({
                classId,
                teacherId,
                assignedAt: now,
              })),
            );
          }
        });

        const detail = await getClassDetailById(classId, {
          includeTeacherEmail: true,
        });
        if (detail.status === 'error' || !detail.classItem) {
          return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
        }
        return { ok: true, data: detail.classItem };
      } catch (error) {
        const uniqueCode = mapPgUniqueErrorCode(error);
        if (
          uniqueCode === 'JOIN_CODE_TAKEN' &&
          isAutoJoinCode &&
          attempt < maxAttempts - 1
        ) {
          continue;
        }
        if (uniqueCode) {
          return { ok: false, status: 409, code: uniqueCode };
        }
        throw error;
      }
    }

    return { ok: false, status: 409, code: 'JOIN_CODE_TAKEN' };
  } catch (error) {
    console.error('[classes] Failed to create class:', error);
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}

export async function updateClassRecord(
  classId: string,
  input: UpdateClassInput,
): Promise<ClassMutationResult> {
  const db = getDb();
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  try {
    const existingRows = await db
      .select({ id: classes.id, joinCode: classes.joinCode })
      .from(classes)
      .where(eq(classes.id, classId))
      .limit(1);

    if (existingRows.length === 0) {
      return { ok: false, status: 404, code: 'CLASS_NOT_FOUND' };
    }
    const existing = existingRows[0];

    if (input.courseId !== undefined) {
      const existingCourses = await db
        .select({ id: courses.id })
        .from(courses)
        .where(eq(courses.id, input.courseId))
        .limit(1);
      if (existingCourses.length === 0) {
        return { ok: false, status: 400, code: 'COURSE_NOT_FOUND' };
      }
    }

    const shouldRotate = input.rotateJoinCode === true && input.joinCode === undefined;
    const maxAttempts = shouldRotate ? MAX_JOIN_CODE_ATTEMPTS : 1;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      let nextJoinCode = input.joinCode;
      if (shouldRotate) {
        let candidate = generateJoinCode();
        if (candidate === existing.joinCode) {
          candidate = generateJoinCode();
        }
        nextJoinCode = candidate;
      }

      const updateValues: Partial<typeof classes.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (input.courseId !== undefined) {
        updateValues.courseId = input.courseId;
      }
      if (input.code !== undefined) {
        updateValues.code = input.code;
      }
      if (input.name !== undefined) {
        updateValues.name = input.name;
      }
      if (input.term !== undefined) {
        updateValues.term = input.term;
      }
      if (input.aiDailyQuota !== undefined) {
        updateValues.aiDailyQuota = input.aiDailyQuota;
      }
      if (input.isActive !== undefined) {
        updateValues.isActive = input.isActive;
      }
      if (nextJoinCode !== undefined) {
        updateValues.joinCode = nextJoinCode;
      }

      try {
        const updated = await db
          .update(classes)
          .set(updateValues)
          .where(eq(classes.id, classId))
          .returning({ id: classes.id });

        if (updated.length === 0) {
          return { ok: false, status: 404, code: 'CLASS_NOT_FOUND' };
        }

        const detail = await getClassDetailById(classId, {
          includeTeacherEmail: true,
        });
        if (detail.status === 'error' || !detail.classItem) {
          return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
        }
        return { ok: true, data: detail.classItem };
      } catch (error) {
        const uniqueCode = mapPgUniqueErrorCode(error);
        if (
          uniqueCode === 'JOIN_CODE_TAKEN' &&
          shouldRotate &&
          attempt < maxAttempts - 1
        ) {
          continue;
        }
        if (uniqueCode) {
          return { ok: false, status: 409, code: uniqueCode };
        }
        throw error;
      }
    }

    return { ok: false, status: 409, code: 'JOIN_CODE_TAKEN' };
  } catch (error) {
    console.error('[classes] Failed to update class:', error);
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}

export async function assignTeacherToClass(
  classId: string,
  teacherId: string,
): Promise<ClassMutationResult> {
  const db = getDb();
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  try {
    const existingClass = await db
      .select({ id: classes.id })
      .from(classes)
      .where(eq(classes.id, classId))
      .limit(1);
    if (existingClass.length === 0) {
      return { ok: false, status: 404, code: 'CLASS_NOT_FOUND' };
    }

    const existingTeacher = await db
      .select({ id: user.id })
      .from(user)
      .where(and(eq(user.id, teacherId), eq(user.role, 'teacher')))
      .limit(1);
    if (existingTeacher.length === 0) {
      return { ok: false, status: 400, code: 'INVALID_TEACHER' };
    }

    await db
      .insert(classTeachers)
      .values({
        classId,
        teacherId,
        assignedAt: new Date(),
      })
      .onConflictDoNothing();

    const detail = await getClassDetailById(classId, {
      includeTeacherEmail: true,
    });
    if (detail.status === 'error' || !detail.classItem) {
      return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
    }
    return { ok: true, data: detail.classItem };
  } catch (error) {
    console.error('[classes] Failed to assign teacher to class:', error);
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}

export async function removeTeacherFromClass(
  classId: string,
  teacherId: string,
): Promise<ClassMutationResult> {
  const db = getDb();
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  try {
    const existingClass = await db
      .select({ id: classes.id })
      .from(classes)
      .where(eq(classes.id, classId))
      .limit(1);
    if (existingClass.length === 0) {
      return { ok: false, status: 404, code: 'CLASS_NOT_FOUND' };
    }

    await db
      .delete(classTeachers)
      .where(
        and(
          eq(classTeachers.classId, classId),
          eq(classTeachers.teacherId, teacherId),
        ),
      );

    const detail = await getClassDetailById(classId, {
      includeTeacherEmail: true,
    });
    if (detail.status === 'error' || !detail.classItem) {
      return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
    }
    return { ok: true, data: detail.classItem };
  } catch (error) {
    console.error('[classes] Failed to remove teacher from class:', error);
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}
