import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray, ne, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import {
  assignments,
  classEnrollments,
  classes,
  grades,
  rubrics,
  submissions,
  user,
  type AssignmentPromptConfig,
  type AssignmentStatus,
  type GraderType,
  type SubmissionStatus,
} from '@/db/schema';
import { listClassesForUser, type ClassItem } from '@/lib/classes/queries';
import { RUBRIC_CODES } from '@/lib/grading/rubrics-catalog';
import {
  isQueueSubmissionStatus,
  isUngradedQueueStatus,
  mergeAssignmentPromptConfig,
  sanitizeTelemetrySummary,
  sortGradingQueue,
  summarizeGradingQueue,
  type CreateAssignmentInput,
  type GradingQueueItem,
  type GradingQueueSummary,
  type QueueSubmissionStatus,
  type TeacherAssignmentItem,
  type TeacherRubricOption,
  type UpdateAssignmentInput,
} from './queue';

export type TeacherGradingWorkspaceResult =
  | {
      status: 'ok';
      classes: ClassItem[];
      rubrics: TeacherRubricOption[];
      assignments: TeacherAssignmentItem[];
      submissions: GradingQueueItem[];
      summary: GradingQueueSummary;
    }
  | { status: 'forbidden' }
  | { status: 'db_error' };

export type AssignmentMutationResult =
  | { ok: true; data: TeacherAssignmentItem }
  | { ok: false; status: 400 | 404 | 503; code: string };

export interface AssignmentScopeInfo {
  id: string;
  classId: string | null;
  courseId: string;
}

function toIsoString(value: Date | string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : String(value);
}

function toRequiredIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function sortRubricOptions(
  rows: Array<{ id: string; code: string; title: string; maxScore: number }>,
): TeacherRubricOption[] {
  const orderIndex = new Map<string, number>(
    RUBRIC_CODES.map((code, index) => [code, index]),
  );

  return [...rows]
    .map((row) => ({
      id: row.id,
      code: row.code,
      title: row.title,
      maxScore: Number(row.maxScore),
    }))
    .sort((a, b) => {
      const idxA = orderIndex.get(a.code) ?? Number.MAX_SAFE_INTEGER;
      const idxB = orderIndex.get(b.code) ?? Number.MAX_SAFE_INTEGER;
      if (idxA !== idxB) {
        return idxA - idxB;
      }
      return a.title.localeCompare(b.title);
    });
}

function sanitizePromptConfig(raw: unknown): AssignmentPromptConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  return raw as AssignmentPromptConfig;
}

interface RawGradePick {
  submissionId: string;
  graderType: GraderType;
  totalScore: number;
  maxScore: number;
  isReleased: boolean;
}

function selectDisplayGradeBySubmission(
  rows: RawGradePick[],
): Map<string, RawGradePick> {
  const map = new Map<string, RawGradePick>();

  for (const row of rows) {
    const existing = map.get(row.submissionId);
    if (!existing) {
      map.set(row.submissionId, row);
      continue;
    }

    const rowPriority =
      (row.isReleased ? 4 : 0) + (row.graderType === 'teacher' ? 2 : 1);
    const existingPriority =
      (existing.isReleased ? 4 : 0) +
      (existing.graderType === 'teacher' ? 2 : 1);

    if (rowPriority > existingPriority) {
      map.set(row.submissionId, row);
    }
  }

  return map;
}

export async function listTeacherGradingWorkspace(
  viewer: { id: string; role: 'teacher' | 'admin' },
  options: {
    classId?: string;
    assignmentId?: string;
    status?: QueueSubmissionStatus;
    flaggedOnly?: boolean;
    preloadedClasses?: ClassItem[];
  } = {},
): Promise<TeacherGradingWorkspaceResult> {
  const db = getDb();
  if (!db) {
    return { status: 'db_error' };
  }

  try {
    let accessibleClasses = options.preloadedClasses;
    if (!accessibleClasses) {
      const classResult = await listClassesForUser(viewer);
      if (classResult.status === 'error') {
        return { status: 'db_error' };
      }
      accessibleClasses = classResult.classes;
    }

    const accessibleClassIds = new Set(accessibleClasses.map((item) => item.id));

    const requestedClassId = options.classId?.trim() || undefined;
    if (
      requestedClassId &&
      viewer.role === 'teacher' &&
      !accessibleClassIds.has(requestedClassId)
    ) {
      return { status: 'forbidden' };
    }

    const rubricRows = await db
      .select({
        id: rubrics.id,
        code: rubrics.code,
        title: rubrics.title,
        maxScore: rubrics.maxScore,
      })
      .from(rubrics)
      .orderBy(asc(rubrics.code));

    const rubricOptions = sortRubricOptions(rubricRows);

    const targetClassIds = requestedClassId
      ? accessibleClassIds.has(requestedClassId)
        ? [requestedClassId]
        : []
      : accessibleClasses.map((item) => item.id);

    if (targetClassIds.length === 0) {
      return {
        status: 'ok',
        classes: accessibleClasses,
        rubrics: rubricOptions,
        assignments: [],
        submissions: [],
        summary: summarizeGradingQueue([]),
      };
    }

    const assignmentRows = await db
      .select({
        id: assignments.id,
        courseId: assignments.courseId,
        classId: assignments.classId,
        classCode: classes.code,
        className: classes.name,
        rubricId: assignments.rubricId,
        rubricCode: rubrics.code,
        rubricTitle: rubrics.title,
        rubricMaxScore: rubrics.maxScore,
        moduleType: assignments.moduleType,
        title: assignments.title,
        promptConfig: assignments.promptConfig,
        timeLimitSec: assignments.timeLimitSec,
        allowRevision: assignments.allowRevision,
        maxAttempts: assignments.maxAttempts,
        strictMode: assignments.strictMode,
        blockPaste: assignments.blockPaste,
        status: assignments.status,
        createdAt: assignments.createdAt,
        updatedAt: assignments.updatedAt,
      })
      .from(assignments)
      .innerJoin(classes, eq(assignments.classId, classes.id))
      .innerJoin(rubrics, eq(assignments.rubricId, rubrics.id))
      .where(inArray(assignments.classId, targetClassIds))
      .orderBy(desc(assignments.updatedAt), desc(assignments.createdAt));

    const trimmedAssignmentFilter = options.assignmentId?.trim() || undefined;
    const hasQueueFilter = Boolean(
      trimmedAssignmentFilter || options.status || options.flaggedOnly,
    );

    const submissionConditions = [
      inArray(classes.id, targetClassIds),
      ne(submissions.status, 'draft'),
    ];
    if (trimmedAssignmentFilter) {
      submissionConditions.push(
        eq(submissions.assignmentId, trimmedAssignmentFilter),
      );
    }
    if (options.status) {
      submissionConditions.push(eq(submissions.status, options.status));
    }
    if (options.flaggedOnly) {
      submissionConditions.push(eq(submissions.isFlagged, true));
    }

    const submissionRows = await db
      .select({
        submissionId: submissions.id,
        assignmentId: submissions.assignmentId,
        assignmentTitle: assignments.title,
        moduleType: assignments.moduleType,
        classId: classes.id,
        classCode: classes.code,
        className: classes.name,
        studentId: submissions.studentId,
        studentName: user.name,
        studentUsername: user.username,
        userStudentCode: user.studentCode,
        studentCodeInClass: classEnrollments.studentCodeInClass,
        attemptNo: submissions.attemptNo,
        wordCount: submissions.wordCount,
        status: submissions.status,
        isFlagged: submissions.isFlagged,
        telemetry: submissions.telemetry,
        submittedAt: submissions.submittedAt,
      })
      .from(submissions)
      .innerJoin(assignments, eq(submissions.assignmentId, assignments.id))
      .innerJoin(
        classes,
        sql`${classes.id} = COALESCE(${submissions.classId}, ${assignments.classId})`,
      )
      .innerJoin(user, eq(submissions.studentId, user.id))
      .leftJoin(
        classEnrollments,
        and(
          eq(classEnrollments.classId, classes.id),
          eq(classEnrollments.userId, submissions.studentId),
        ),
      )
      .where(and(...submissionConditions))
      .orderBy(desc(submissions.submittedAt), asc(submissions.attemptNo));

    const submissionIds = submissionRows.map((row) => row.submissionId);
    const gradeRows =
      submissionIds.length > 0
        ? await db
            .select({
              submissionId: grades.submissionId,
              graderType: grades.graderType,
              totalScore: grades.totalScore,
              maxScore: grades.maxScore,
              isReleased: grades.isReleased,
            })
            .from(grades)
            .where(inArray(grades.submissionId, submissionIds))
        : [];

    const gradeBySubmission = selectDisplayGradeBySubmission(gradeRows);

    const statsByAssignment = new Map<
      string,
      { total: number; pending: number; flagged: number }
    >();

    if (hasQueueFilter) {
      const unfilteredStatsRows = await db
        .select({
          assignmentId: submissions.assignmentId,
          status: submissions.status,
          isFlagged: submissions.isFlagged,
        })
        .from(submissions)
        .innerJoin(assignments, eq(submissions.assignmentId, assignments.id))
        .innerJoin(
          classes,
          sql`${classes.id} = COALESCE(${submissions.classId}, ${assignments.classId})`,
        )
        .where(
          and(
            inArray(classes.id, targetClassIds),
            ne(submissions.status, 'draft'),
          ),
        );

      for (const statRow of unfilteredStatsRows) {
        if (!isQueueSubmissionStatus(statRow.status)) {
          continue;
        }
        const currentStats = statsByAssignment.get(statRow.assignmentId) ?? {
          total: 0,
          pending: 0,
          flagged: 0,
        };
        currentStats.total += 1;
        if (isUngradedQueueStatus(statRow.status as SubmissionStatus)) {
          currentStats.pending += 1;
        }
        if (statRow.isFlagged) {
          currentStats.flagged += 1;
        }
        statsByAssignment.set(statRow.assignmentId, currentStats);
      }
    }

    const queueItems: GradingQueueItem[] = [];
    for (const row of submissionRows) {
      if (!row.classId || !isQueueSubmissionStatus(row.status)) {
        continue;
      }

      if (!hasQueueFilter) {
        const currentStats = statsByAssignment.get(row.assignmentId) ?? {
          total: 0,
          pending: 0,
          flagged: 0,
        };
        currentStats.total += 1;
        if (isUngradedQueueStatus(row.status as SubmissionStatus)) {
          currentStats.pending += 1;
        }
        if (row.isFlagged) {
          currentStats.flagged += 1;
        }
        statsByAssignment.set(row.assignmentId, currentStats);
      }

      const grade = gradeBySubmission.get(row.submissionId);
      queueItems.push({
        submissionId: row.submissionId,
        assignmentId: row.assignmentId,
        assignmentTitle: row.assignmentTitle,
        moduleType: row.moduleType,
        classId: row.classId,
        classCode: row.classCode,
        className: row.className,
        studentId: row.studentId,
        studentName: row.studentName,
        studentUsername: row.studentUsername ?? null,
        studentCode: row.studentCodeInClass ?? row.userStudentCode ?? null,
        attemptNo: row.attemptNo,
        wordCount: row.wordCount,
        status: row.status,
        isFlagged: Boolean(row.isFlagged),
        telemetry: sanitizeTelemetrySummary(row.telemetry),
        submittedAt: toIsoString(row.submittedAt),
        totalScore: grade ? Number(grade.totalScore) : null,
        maxScore: grade ? Number(grade.maxScore) : null,
        graderType: grade ? grade.graderType : null,
      });
    }

    const mappedAssignments: TeacherAssignmentItem[] = assignmentRows
      .filter((row): row is typeof row & { classId: string } =>
        Boolean(row.classId),
      )
      .map((row) => {
        const stats = statsByAssignment.get(row.id) ?? {
          total: 0,
          pending: 0,
          flagged: 0,
        };
        return {
          id: row.id,
          courseId: row.courseId,
          classId: row.classId,
          classCode: row.classCode,
          className: row.className,
          rubricId: row.rubricId,
          rubricCode: row.rubricCode,
          rubricTitle: row.rubricTitle,
          rubricMaxScore: Number(row.rubricMaxScore),
          moduleType: row.moduleType,
          title: row.title,
          promptConfig: sanitizePromptConfig(row.promptConfig),
          timeLimitSec: row.timeLimitSec ?? null,
          allowRevision: Boolean(row.allowRevision),
          maxAttempts: row.maxAttempts,
          strictMode: Boolean(row.strictMode),
          blockPaste: Boolean(row.blockPaste),
          status: row.status as AssignmentStatus,
          submissionCount: stats.total,
          pendingCount: stats.pending,
          flaggedCount: stats.flagged,
          createdAt: toRequiredIsoString(row.createdAt),
          updatedAt: toRequiredIsoString(row.updatedAt),
        };
      });

    const sortedQueue = sortGradingQueue(queueItems);

    return {
      status: 'ok',
      classes: accessibleClasses,
      rubrics: rubricOptions,
      assignments: mappedAssignments,
      submissions: sortedQueue,
      summary: summarizeGradingQueue(sortedQueue),
    };
  } catch (error) {
    console.error('[grading-queue] Failed to load workspace:', error);
    return { status: 'db_error' };
  }
}

export async function getAssignmentScopeById(
  assignmentId: string,
): Promise<
  | { status: 'ok'; assignment: AssignmentScopeInfo | null }
  | { status: 'db_error' }
> {
  const trimmedId = assignmentId.trim();
  if (!trimmedId) {
    return { status: 'ok', assignment: null };
  }

  const db = getDb();
  if (!db) {
    return { status: 'db_error' };
  }

  try {
    const rows = await db
      .select({
        id: assignments.id,
        classId: assignments.classId,
        courseId: assignments.courseId,
      })
      .from(assignments)
      .where(eq(assignments.id, trimmedId))
      .limit(1);

    return {
      status: 'ok',
      assignment: rows[0] ?? null,
    };
  } catch (error) {
    console.error('[grading-queue] Failed to look up assignment scope:', error);
    return { status: 'db_error' };
  }
}

async function getAssignmentItemById(
  assignmentId: string,
): Promise<TeacherAssignmentItem | null> {
  const db = getDb();
  if (!db) {
    return null;
  }

  const rows = await db
    .select({
      id: assignments.id,
      courseId: assignments.courseId,
      classId: assignments.classId,
      classCode: classes.code,
      className: classes.name,
      rubricId: assignments.rubricId,
      rubricCode: rubrics.code,
      rubricTitle: rubrics.title,
      rubricMaxScore: rubrics.maxScore,
      moduleType: assignments.moduleType,
      title: assignments.title,
      promptConfig: assignments.promptConfig,
      timeLimitSec: assignments.timeLimitSec,
      allowRevision: assignments.allowRevision,
      maxAttempts: assignments.maxAttempts,
      strictMode: assignments.strictMode,
      blockPaste: assignments.blockPaste,
      status: assignments.status,
      createdAt: assignments.createdAt,
      updatedAt: assignments.updatedAt,
    })
    .from(assignments)
    .innerJoin(classes, eq(assignments.classId, classes.id))
    .innerJoin(rubrics, eq(assignments.rubricId, rubrics.id))
    .where(eq(assignments.id, assignmentId))
    .limit(1);

  const row = rows[0];
  if (!row || !row.classId) {
    return null;
  }

  const subStatsRows = await db
    .select({
      status: submissions.status,
      isFlagged: submissions.isFlagged,
    })
    .from(submissions)
    .where(
      and(
        eq(submissions.assignmentId, assignmentId),
        ne(submissions.status, 'draft'),
      ),
    );

  let submissionCount = 0;
  let pendingCount = 0;
  let flaggedCount = 0;
  for (const sub of subStatsRows) {
    submissionCount += 1;
    if (isUngradedQueueStatus(sub.status)) {
      pendingCount += 1;
    }
    if (sub.isFlagged) {
      flaggedCount += 1;
    }
  }

  return {
    id: row.id,
    courseId: row.courseId,
    classId: row.classId,
    classCode: row.classCode,
    className: row.className,
    rubricId: row.rubricId,
    rubricCode: row.rubricCode,
    rubricTitle: row.rubricTitle,
    rubricMaxScore: Number(row.rubricMaxScore),
    moduleType: row.moduleType,
    title: row.title,
    promptConfig: sanitizePromptConfig(row.promptConfig),
    timeLimitSec: row.timeLimitSec ?? null,
    allowRevision: Boolean(row.allowRevision),
    maxAttempts: row.maxAttempts,
    strictMode: Boolean(row.strictMode),
    blockPaste: Boolean(row.blockPaste),
    status: row.status as AssignmentStatus,
    submissionCount,
    pendingCount,
    flaggedCount,
    createdAt: toRequiredIsoString(row.createdAt),
    updatedAt: toRequiredIsoString(row.updatedAt),
  };
}

export async function createAssignmentRecord(
  input: CreateAssignmentInput,
): Promise<AssignmentMutationResult> {
  const db = getDb();
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  try {
    const classRows = await db
      .select({ id: classes.id, courseId: classes.courseId })
      .from(classes)
      .where(eq(classes.id, input.classId))
      .limit(1);

    const targetClass = classRows[0];
    if (!targetClass) {
      return { ok: false, status: 404, code: 'CLASS_NOT_FOUND' };
    }

    const rubricRows = await db
      .select({ id: rubrics.id, code: rubrics.code })
      .from(rubrics)
      .where(eq(rubrics.id, input.rubricId))
      .limit(1);

    const targetRubric = rubricRows[0];
    if (!targetRubric) {
      return { ok: false, status: 400, code: 'RUBRIC_NOT_FOUND' };
    }

    const assignmentId = randomUUID();
    const now = new Date();
    const moduleType = input.moduleType ?? targetRubric.code;

    await db.insert(assignments).values({
      id: assignmentId,
      courseId: targetClass.courseId,
      classId: targetClass.id,
      rubricId: targetRubric.id,
      moduleType,
      title: input.title,
      promptConfig: input.promptConfig,
      timeLimitSec: input.timeLimitSec,
      allowRevision: input.allowRevision,
      maxAttempts: input.maxAttempts,
      strictMode: input.strictMode,
      blockPaste: input.blockPaste,
      status: input.status,
      createdAt: now,
      updatedAt: now,
    });

    const created = await getAssignmentItemById(assignmentId);
    if (!created) {
      return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
    }

    return { ok: true, data: created };
  } catch (error) {
    console.error('[grading-queue] Failed to create assignment:', error);
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}

export async function updateAssignmentRecord(
  assignmentId: string,
  input: UpdateAssignmentInput,
): Promise<AssignmentMutationResult> {
  const db = getDb();
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  try {
    const txResult = await db.transaction<
      { ok: true } | { ok: false; status: 400 | 404; code: string }
    >(async (tx) => {
      const existingRows = await tx
        .select({
          id: assignments.id,
          classId: assignments.classId,
          rubricId: assignments.rubricId,
          moduleType: assignments.moduleType,
          promptConfig: assignments.promptConfig,
          allowRevision: assignments.allowRevision,
          maxAttempts: assignments.maxAttempts,
          strictMode: assignments.strictMode,
          blockPaste: assignments.blockPaste,
        })
        .from(assignments)
        .where(eq(assignments.id, assignmentId))
        .limit(1)
        .for('update');

      const existing = existingRows[0];
      if (!existing || !existing.classId) {
        return { ok: false, status: 404, code: 'ASSIGNMENT_NOT_FOUND' };
      }

      const effectiveAllowRevision =
        input.allowRevision ?? existing.allowRevision;
      let effectiveMaxAttempts: number | undefined;
      if (!effectiveAllowRevision) {
        if (input.maxAttempts !== undefined && input.maxAttempts > 1) {
          return { ok: false, status: 400, code: 'INVALID_MAX_ATTEMPTS' };
        }
        effectiveMaxAttempts = 1;
      } else if (input.maxAttempts !== undefined) {
        if (input.maxAttempts < 2) {
          return { ok: false, status: 400, code: 'INVALID_MAX_ATTEMPTS' };
        }
        effectiveMaxAttempts = input.maxAttempts;
      } else if (existing.maxAttempts < 2) {
        effectiveMaxAttempts = 2;
      }

      const effectiveStrictMode = input.strictMode ?? existing.strictMode;
      let effectiveBlockPaste: boolean | undefined = input.blockPaste;
      if (!effectiveStrictMode) {
        if (input.blockPaste === true) {
          return {
            ok: false,
            status: 400,
            code: 'BLOCK_PASTE_REQUIRES_STRICT_MODE',
          };
        }
        effectiveBlockPaste = false;
      }

      let mergedPromptConfig: AssignmentPromptConfig | undefined;
      if (input.promptConfig !== undefined) {
        const merged = mergeAssignmentPromptConfig(
          sanitizePromptConfig(existing.promptConfig),
          input.promptConfig,
        );
        if (!merged.ok) {
          return { ok: false, status: 400, code: merged.code };
        }
        mergedPromptConfig = merged.data;
      }

      let resolvedModuleType = input.moduleType;
      if (input.rubricId !== undefined) {
        const rubricRows = await tx
          .select({ id: rubrics.id, code: rubrics.code })
          .from(rubrics)
          .where(eq(rubrics.id, input.rubricId))
          .limit(1);

        const targetRubric = rubricRows[0];
        if (!targetRubric) {
          return { ok: false, status: 400, code: 'RUBRIC_NOT_FOUND' };
        }

        if (
          resolvedModuleType === undefined &&
          input.rubricId !== existing.rubricId
        ) {
          const oldRubricRows = await tx
            .select({ code: rubrics.code })
            .from(rubrics)
            .where(eq(rubrics.id, existing.rubricId))
            .limit(1);
          if (
            oldRubricRows[0] &&
            existing.moduleType === oldRubricRows[0].code
          ) {
            resolvedModuleType = targetRubric.code;
          }
        }
      }

      const updateValues: Partial<typeof assignments.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (input.rubricId !== undefined) {
        updateValues.rubricId = input.rubricId;
      }
      if (resolvedModuleType !== undefined) {
        updateValues.moduleType = resolvedModuleType;
      }
      if (input.title !== undefined) {
        updateValues.title = input.title;
      }
      if (mergedPromptConfig !== undefined) {
        updateValues.promptConfig = mergedPromptConfig;
      }
      if (input.timeLimitSec !== undefined) {
        updateValues.timeLimitSec = input.timeLimitSec;
      }
      if (input.allowRevision !== undefined) {
        updateValues.allowRevision = input.allowRevision;
      }
      if (effectiveMaxAttempts !== undefined) {
        updateValues.maxAttempts = effectiveMaxAttempts;
      }
      if (input.strictMode !== undefined) {
        updateValues.strictMode = input.strictMode;
      }
      if (effectiveBlockPaste !== undefined) {
        updateValues.blockPaste = effectiveBlockPaste;
      }
      if (input.status !== undefined) {
        updateValues.status = input.status;
      }

      const updatedRows = await tx
        .update(assignments)
        .set(updateValues)
        .where(eq(assignments.id, assignmentId))
        .returning({ id: assignments.id });

      if (updatedRows.length === 0) {
        return { ok: false, status: 404, code: 'ASSIGNMENT_NOT_FOUND' };
      }

      return { ok: true };
    });

    if (!txResult.ok) {
      return txResult;
    }

    const updated = await getAssignmentItemById(assignmentId);
    if (!updated) {
      return { ok: false, status: 404, code: 'ASSIGNMENT_NOT_FOUND' };
    }

    return { ok: true, data: updated };
  } catch (error) {
    console.error('[grading-queue] Failed to update assignment:', error);
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}
