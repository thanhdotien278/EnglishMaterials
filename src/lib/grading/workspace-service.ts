import { randomUUID } from 'node:crypto';
import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import {
  assignments,
  classEnrollments,
  classes,
  classTeachers,
  courses,
  grades,
  rubrics,
  submissions,
  user,
  type AssignmentPromptConfig,
  type AssignmentStatus,
  type CriterionScore,
  type GraderType,
  type InlineAnnotation,
  type RubricCriterion,
  type RubricErrorCode,
  type SubmissionContent,
  type SubmissionPasteEvent,
  type SubmissionStatus,
  type SubmissionTelemetry,
} from '@/db/schema';
import { isTeacherAssignedToClassInDb } from '@/lib/classes/queries';
import { sanitizeTelemetrySummary } from '@/lib/grading/queue';
import {
  roundScore,
  validateGradePayload,
  type GradingValidationIssue,
} from '@/lib/grading/rubric';
import { STANDARD_ERROR_CODES } from '@/lib/grading/rubrics-catalog';
import {
  batchReleaseSchema,
  extractSubmissionEssayText,
  saveTeacherGradeSchema,
  type BatchReleaseResponseData,
  type SaveTeacherGradeResponseData,
  type TeacherAttemptSummary,
  type TeacherGradeRecord,
  type TeacherPreviousGradedAttempt,
  type TeacherSubmissionDetail,
  type TeacherTelemetryDetail,
} from '@/lib/grading/workspace';
import { computeAttemptProgression } from '@/lib/results/revisions';

export type TeacherSubmissionDetailResult =
  | { status: 'ok'; detail: TeacherSubmissionDetail }
  | { status: 'not_found' }
  | { status: 'forbidden' }
  | { status: 'db_error' };

export type SaveTeacherGradeResult =
  | { ok: true; data: SaveTeacherGradeResponseData }
  | {
      ok: false;
      status: 400 | 403 | 404 | 503;
      code: string;
      issues?: GradingValidationIssue[];
    };

export type BatchReleaseResult =
  | { ok: true; data: BatchReleaseResponseData }
  | { ok: false; status: 400 | 403 | 404 | 503; code: string };

interface RawDetailRow {
  submissionId: string;
  assignmentId: string;
  assignmentTitle: string;
  assignmentStatus: AssignmentStatus;
  moduleType: string;
  allowRevision: boolean;
  maxAttempts: number;
  promptConfig: AssignmentPromptConfig | null;
  submissionClassId: string | null;
  assignmentClassId: string | null;
  classId: string | null;
  classCode: string | null;
  className: string | null;
  courseId: string;
  courseTitleVi: string;
  courseTitleEn: string;
  studentId: string;
  studentName: string;
  studentUsername: string | null;
  userStudentCode: string | null;
  studentCodeInClass: string | null;
  attemptNo: number;
  wordCount: number;
  durationSec: number;
  status: SubmissionStatus;
  isFlagged: boolean;
  telemetry: SubmissionTelemetry | null;
  content: SubmissionContent | null;
  submittedAt: Date | string | null;
  rubricId: string;
  rubricCode: string;
  rubricTitle: string;
  rubricMaxScore: number | string;
  rubricCriteria: RubricCriterion[] | null;
  rubricErrorCodes: RubricErrorCode[] | null;
}

interface RawGradeRow {
  id: string;
  submissionId: string;
  graderType: GraderType;
  totalScore: number | string;
  maxScore: number | string;
  criteriaScores: CriterionScore[] | null;
  inlineAnnotations: InlineAnnotation[] | null;
  modelRewrite: string | null;
  overallFeedback: string | null;
  isReleased: boolean;
  releasedAt: Date | string | null;
  updatedAt: Date | string;
}

interface RawSiblingRow {
  submissionId: string;
  attemptNo: number;
  status: SubmissionStatus;
  submittedAt: Date | string | null;
}

function toNullableIso(value: Date | string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : String(value);
}

function toRequiredIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function sanitizePasteEvents(raw: unknown): SubmissionPasteEvent[] {
  if (!raw || typeof raw !== 'object') {
    return [];
  }
  const pasteEvents = (raw as { pasteEvents?: unknown }).pasteEvents;
  if (!Array.isArray(pasteEvents)) {
    return [];
  }
  const sanitized: SubmissionPasteEvent[] = [];
  for (const entry of pasteEvents) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const item = entry as { at?: unknown; chars?: unknown; blocked?: unknown };
    if (typeof item.at !== 'string' || !item.at.trim()) {
      continue;
    }
    const chars =
      typeof item.chars === 'number' && Number.isFinite(item.chars) && item.chars >= 0
        ? Math.trunc(item.chars)
        : 0;
    sanitized.push({
      at: item.at,
      chars,
      blocked: item.blocked === true,
    });
  }
  return sanitized;
}

function sanitizeTelemetryDetail(raw: unknown): TeacherTelemetryDetail {
  const summary = sanitizeTelemetrySummary(raw);
  return {
    ...summary,
    pasteEvents: sanitizePasteEvents(raw),
  };
}

function sanitizePromptConfig(raw: unknown): AssignmentPromptConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  return raw as AssignmentPromptConfig;
}

function mapGradeRow(
  row: RawGradeRow,
  fallbackMaxScore: number,
): TeacherGradeRecord {
  const maxRaw = Number(row.maxScore);
  const totalRaw = Number(row.totalScore);
  return {
    id: row.id,
    graderType: row.graderType,
    totalScore: roundScore(Number.isFinite(totalRaw) ? totalRaw : 0, 2),
    maxScore: roundScore(
      Number.isFinite(maxRaw) && maxRaw > 0 ? maxRaw : fallbackMaxScore,
      2,
    ),
    criteriaScores: Array.isArray(row.criteriaScores) ? row.criteriaScores : [],
    inlineAnnotations: Array.isArray(row.inlineAnnotations)
      ? row.inlineAnnotations
      : [],
    modelRewrite: typeof row.modelRewrite === 'string' ? row.modelRewrite : '',
    overallFeedback:
      typeof row.overallFeedback === 'string' ? row.overallFeedback : '',
    isReleased: Boolean(row.isReleased),
    releasedAt: toNullableIso(row.releasedAt),
    updatedAt: toRequiredIso(row.updatedAt),
  };
}

function pickPreferredSiblingGrade(
  rows: readonly TeacherGradeRecord[],
): TeacherGradeRecord | null {
  if (rows.length === 0) {
    return null;
  }
  const released = rows.find((item) => item.isReleased);
  if (released) {
    return released;
  }
  const teacher = rows.find((item) => item.graderType === 'teacher');
  if (teacher) {
    return teacher;
  }
  return rows[0] ?? null;
}

async function isTeacherAssignedTx(
  tx: Parameters<Parameters<NonNullable<ReturnType<typeof getDb>>['transaction']>[0]>[0],
  teacherId: string,
  classId: string,
): Promise<boolean> {
  const rows = await tx
    .select({ classId: classTeachers.classId })
    .from(classTeachers)
    .where(
      and(
        eq(classTeachers.classId, classId),
        eq(classTeachers.teacherId, teacherId),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export async function getTeacherSubmissionDetail(
  viewer: { id: string; role: 'teacher' | 'admin' },
  submissionId: string,
): Promise<TeacherSubmissionDetailResult> {
  const trimmedSubmissionId =
    typeof submissionId === 'string' ? submissionId.trim() : '';
  if (!trimmedSubmissionId) {
    return { status: 'not_found' };
  }

  const db = getDb();
  if (!db) {
    return { status: 'db_error' };
  }

  try {
    const rows = (await db
      .select({
        submissionId: submissions.id,
        assignmentId: submissions.assignmentId,
        assignmentTitle: assignments.title,
        assignmentStatus: assignments.status,
        moduleType: assignments.moduleType,
        allowRevision: assignments.allowRevision,
        maxAttempts: assignments.maxAttempts,
        promptConfig: assignments.promptConfig,
        submissionClassId: submissions.classId,
        assignmentClassId: assignments.classId,
        classId: classes.id,
        classCode: classes.code,
        className: classes.name,
        courseId: courses.id,
        courseTitleVi: courses.titleVi,
        courseTitleEn: courses.titleEn,
        studentId: submissions.studentId,
        studentName: user.name,
        studentUsername: user.username,
        userStudentCode: user.studentCode,
        studentCodeInClass: classEnrollments.studentCodeInClass,
        attemptNo: submissions.attemptNo,
        wordCount: submissions.wordCount,
        durationSec: submissions.durationSec,
        status: submissions.status,
        isFlagged: submissions.isFlagged,
        telemetry: submissions.telemetry,
        content: submissions.content,
        submittedAt: submissions.submittedAt,
        rubricId: rubrics.id,
        rubricCode: rubrics.code,
        rubricTitle: rubrics.title,
        rubricMaxScore: rubrics.maxScore,
        rubricCriteria: rubrics.criteria,
        rubricErrorCodes: rubrics.errorCodes,
      })
      .from(submissions)
      .innerJoin(assignments, eq(submissions.assignmentId, assignments.id))
      .innerJoin(courses, eq(assignments.courseId, courses.id))
      .innerJoin(rubrics, eq(assignments.rubricId, rubrics.id))
      .innerJoin(user, eq(submissions.studentId, user.id))
      .leftJoin(
        classes,
        sql`${classes.id} = COALESCE(${submissions.classId}, ${assignments.classId})`,
      )
      .leftJoin(
        classEnrollments,
        and(
          eq(classEnrollments.classId, classes.id),
          eq(classEnrollments.userId, submissions.studentId),
        ),
      )
      .where(eq(submissions.id, trimmedSubmissionId))
      .limit(1)) as RawDetailRow[];

    const row = rows[0];
    if (!row || row.status === 'draft') {
      return { status: 'not_found' };
    }

    const effectiveClassId =
      row.classId ?? row.submissionClassId ?? row.assignmentClassId ?? null;

    if (viewer.role === 'teacher') {
      if (
        !effectiveClassId ||
        !(await isTeacherAssignedToClassInDb(viewer.id, effectiveClassId))
      ) {
        return { status: 'forbidden' };
      }
    }

    const rubricMaxScore = roundScore(Number(row.rubricMaxScore) || 10, 2);
    const rubricCriteria = Array.isArray(row.rubricCriteria)
      ? row.rubricCriteria
      : [];
    const rubricErrorCodes =
      Array.isArray(row.rubricErrorCodes) && row.rubricErrorCodes.length > 0
        ? row.rubricErrorCodes
        : [...STANDARD_ERROR_CODES];

    const siblingRows = (await db
      .select({
        submissionId: submissions.id,
        attemptNo: submissions.attemptNo,
        status: submissions.status,
        submittedAt: submissions.submittedAt,
      })
      .from(submissions)
      .where(
        and(
          eq(submissions.assignmentId, row.assignmentId),
          eq(submissions.studentId, row.studentId),
          ne(submissions.status, 'draft'),
        ),
      )
      .orderBy(asc(submissions.attemptNo))) as RawSiblingRow[];

    const relatedSubmissionIds = Array.from(
      new Set([row.submissionId, ...siblingRows.map((item) => item.submissionId)]),
    );

    const gradeRows = (await db
      .select({
        id: grades.id,
        submissionId: grades.submissionId,
        graderType: grades.graderType,
        totalScore: grades.totalScore,
        maxScore: grades.maxScore,
        criteriaScores: grades.criteriaScores,
        inlineAnnotations: grades.inlineAnnotations,
        modelRewrite: grades.modelRewrite,
        overallFeedback: grades.overallFeedback,
        isReleased: grades.isReleased,
        releasedAt: grades.releasedAt,
        updatedAt: grades.updatedAt,
      })
      .from(grades)
      .where(inArray(grades.submissionId, relatedSubmissionIds))) as RawGradeRow[];

    const gradesBySubmission = new Map<string, TeacherGradeRecord[]>();
    for (const gradeRow of gradeRows) {
      const mapped = mapGradeRow(gradeRow, rubricMaxScore);
      const list = gradesBySubmission.get(gradeRow.submissionId) ?? [];
      list.push(mapped);
      gradesBySubmission.set(gradeRow.submissionId, list);
    }

    const currentGrades = gradesBySubmission.get(row.submissionId) ?? [];
    const teacherGrade =
      currentGrades.find((item) => item.graderType === 'teacher') ?? null;
    const aiGrade =
      currentGrades.find((item) => item.graderType === 'ai') ?? null;

    const normalizedSiblings =
      siblingRows.length > 0
        ? siblingRows
        : [
            {
              submissionId: row.submissionId,
              attemptNo: row.attemptNo,
              status: row.status,
              submittedAt: row.submittedAt,
            },
          ];

    const attempts: TeacherAttemptSummary[] = normalizedSiblings.map(
      (sibling) => {
        const siblingGrades = gradesBySubmission.get(sibling.submissionId) ?? [];
        const preferred = pickPreferredSiblingGrade(siblingGrades);
        return {
          submissionId: sibling.submissionId,
          attemptNo: sibling.attemptNo,
          status: sibling.status,
          submittedAt: toNullableIso(sibling.submittedAt),
          totalScore: preferred ? preferred.totalScore : null,
          maxScore: preferred ? preferred.maxScore : null,
          isReleased: Boolean(preferred?.isReleased),
        };
      },
    );

    let previousGradedAttempt: TeacherPreviousGradedAttempt | null = null;
    for (const sibling of normalizedSiblings) {
      if (sibling.attemptNo >= row.attemptNo) {
        continue;
      }
      const preferred = pickPreferredSiblingGrade(
        gradesBySubmission.get(sibling.submissionId) ?? [],
      );
      if (preferred) {
        previousGradedAttempt = {
          submissionId: sibling.submissionId,
          attemptNo: sibling.attemptNo,
          totalScore: preferred.totalScore,
          maxScore: preferred.maxScore,
          criteriaScores: preferred.criteriaScores,
        };
      }
    }

    const currentComparableGrade = teacherGrade ?? aiGrade;
    const progression =
      currentComparableGrade && previousGradedAttempt
        ? computeAttemptProgression(
            {
              totalScore: currentComparableGrade.totalScore,
              maxScore: currentComparableGrade.maxScore,
              criteriaScores: currentComparableGrade.criteriaScores,
            },
            {
              totalScore: previousGradedAttempt.totalScore,
              maxScore: previousGradedAttempt.maxScore,
              criteriaScores: previousGradedAttempt.criteriaScores,
            },
          )
        : null;

    let nextUngradedSubmissionId: string | null = null;
    const nextConditions = [
      ne(submissions.id, row.submissionId),
      inArray(submissions.status, ['submitted', 'ai_graded']),
    ];
    if (effectiveClassId) {
      nextConditions.push(
        sql`COALESCE(${submissions.classId}, ${assignments.classId}) = ${effectiveClassId}`,
      );
    } else {
      nextConditions.push(eq(submissions.assignmentId, row.assignmentId));
    }

    const nextCandidateRows = await db
      .select({
        submissionId: submissions.id,
        assignmentId: submissions.assignmentId,
        status: submissions.status,
        submittedAt: submissions.submittedAt,
      })
      .from(submissions)
      .innerJoin(assignments, eq(submissions.assignmentId, assignments.id))
      .where(and(...nextConditions))
      .orderBy(
        sql`CASE WHEN ${submissions.assignmentId} = ${row.assignmentId} THEN 0 ELSE 1 END`,
        sql`CASE WHEN ${submissions.status} = 'submitted' THEN 0 ELSE 1 END`,
        asc(submissions.submittedAt),
        asc(submissions.attemptNo),
      )
      .limit(5);

    if (nextCandidateRows.length > 0) {
      const sameAssignmentFirst =
        nextCandidateRows.find(
          (candidate) =>
            candidate.assignmentId === row.assignmentId &&
            candidate.status === 'submitted',
        ) ??
        nextCandidateRows.find(
          (candidate) => candidate.assignmentId === row.assignmentId,
        ) ??
        nextCandidateRows.find((candidate) => candidate.status === 'submitted') ??
        nextCandidateRows[0];

      nextUngradedSubmissionId = sameAssignmentFirst?.submissionId ?? null;
    }

    const { essayText, essayTitle } = extractSubmissionEssayText(row.content);

    return {
      status: 'ok',
      detail: {
        submissionId: row.submissionId,
        assignmentId: row.assignmentId,
        assignmentTitle: row.assignmentTitle,
        assignmentStatus: row.assignmentStatus,
        moduleType: row.moduleType,
        allowRevision: Boolean(row.allowRevision),
        maxAttempts: row.maxAttempts,
        promptConfig: sanitizePromptConfig(row.promptConfig),
        classId: effectiveClassId,
        classCode: row.classCode ?? null,
        className: row.className ?? null,
        courseId: row.courseId,
        courseTitleVi: row.courseTitleVi,
        courseTitleEn: row.courseTitleEn,
        studentId: row.studentId,
        studentName: row.studentName,
        studentUsername: row.studentUsername ?? null,
        studentCode: row.studentCodeInClass ?? row.userStudentCode ?? null,
        attemptNo: row.attemptNo,
        wordCount: row.wordCount,
        durationSec: row.durationSec,
        status: row.status,
        isFlagged: Boolean(row.isFlagged),
        telemetry: sanitizeTelemetryDetail(row.telemetry),
        submittedAt: toNullableIso(row.submittedAt),
        essayText,
        essayTitle,
        rubric: {
          id: row.rubricId,
          code: row.rubricCode,
          title: row.rubricTitle,
          maxScore: rubricMaxScore,
          criteria: rubricCriteria,
          errorCodes: rubricErrorCodes,
        },
        teacherGrade,
        aiGrade,
        attempts,
        previousGradedAttempt,
        progression,
        nextUngradedSubmissionId,
      },
    };
  } catch (error) {
    console.error('[grading-workspace] Failed to fetch submission detail:', error);
    return { status: 'db_error' };
  }
}

export async function saveTeacherGrade(
  viewer: { id: string; role: 'teacher' | 'admin' },
  submissionId: string,
  rawInput: unknown,
): Promise<SaveTeacherGradeResult> {
  const trimmedSubmissionId =
    typeof submissionId === 'string' ? submissionId.trim() : '';
  if (!trimmedSubmissionId) {
    return { ok: false, status: 404, code: 'SUBMISSION_NOT_FOUND' };
  }

  const parsedInput = saveTeacherGradeSchema.safeParse(rawInput);
  if (!parsedInput.success) {
    const code = parsedInput.error.issues[0]?.message ?? 'VALIDATION_ERROR';
    return { ok: false, status: 400, code };
  }

  const db = getDb();
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  try {
    return await db.transaction(async (tx) => {
      // Lock submissions row before touching grades to match gradeSubmissionWithAi lock ordering and prevent 40P01 deadlocks.
      await tx.execute(
        sql`SELECT 1 FROM submissions WHERE id = ${trimmedSubmissionId} FOR UPDATE`,
      );

      const targetRows = await tx
        .select({
          submissionId: submissions.id,
          submissionStatus: submissions.status,
          submissionClassId: submissions.classId,
          assignmentClassId: assignments.classId,
          content: submissions.content,
          rubricMaxScore: rubrics.maxScore,
          rubricCriteria: rubrics.criteria,
          rubricErrorCodes: rubrics.errorCodes,
        })
        .from(submissions)
        .innerJoin(assignments, eq(submissions.assignmentId, assignments.id))
        .innerJoin(rubrics, eq(assignments.rubricId, rubrics.id))
        .where(eq(submissions.id, trimmedSubmissionId))
        .limit(1);

      const target = targetRows[0];
      if (!target || target.submissionStatus === 'draft') {
        return { ok: false, status: 404, code: 'SUBMISSION_NOT_FOUND' };
      }

      const effectiveClassId =
        target.submissionClassId ?? target.assignmentClassId ?? null;

      if (viewer.role === 'teacher') {
        if (
          !effectiveClassId ||
          !(await isTeacherAssignedTx(tx, viewer.id, effectiveClassId))
        ) {
          return { ok: false, status: 403, code: 'FORBIDDEN' };
        }
      }

      const { essayText } = extractSubmissionEssayText(target.content);
      const rubricErrorCodes =
        Array.isArray(target.rubricErrorCodes) &&
        target.rubricErrorCodes.length > 0
          ? target.rubricErrorCodes
          : [...STANDARD_ERROR_CODES];

      const normalizedAnnotations = Array.isArray(
        parsedInput.data.inlineAnnotations,
      )
        ? parsedInput.data.inlineAnnotations.map((entry) =>
            entry && typeof entry === 'object' && !Array.isArray(entry)
              ? {
                  ...(entry as Record<string, unknown>),
                  errorCode:
                    typeof (entry as { errorCode?: unknown }).errorCode ===
                    'string'
                      ? (entry as { errorCode: string }).errorCode
                          .trim()
                          .toUpperCase()
                      : (entry as { errorCode?: unknown }).errorCode,
                }
              : entry,
          )
        : parsedInput.data.inlineAnnotations;

      const validation = validateGradePayload(
        {
          maxScore: Number(target.rubricMaxScore) || 10,
          criteria: Array.isArray(target.rubricCriteria)
            ? target.rubricCriteria
            : [],
          errorCodes: rubricErrorCodes,
        },
        {
          criteriaScores: parsedInput.data.criteriaScores,
          inlineAnnotations: normalizedAnnotations,
          modelRewrite: parsedInput.data.modelRewrite,
          overallFeedback: parsedInput.data.overallFeedback,
        },
        { text: essayText },
      );

      if (!validation.ok) {
        return {
          ok: false,
          status: 400,
          code: 'VALIDATION_ERROR',
          issues: validation.errors,
        };
      }

      const isReleasing = parsedInput.data.action === 'release';
      const now = new Date();

      // Clear any previously released non-teacher grade (e.g., AI grade) before
      // updating/releasing the teacher grade so partial unique index `grades_submission_released_uidx` holds.
      await tx
        .update(grades)
        .set({
          isReleased: false,
          releasedAt: null,
          updatedAt: now,
        })
        .where(
          and(
            eq(grades.submissionId, trimmedSubmissionId),
            ne(grades.graderType, 'teacher'),
            eq(grades.isReleased, true),
          ),
        );

      const upsertedRows = (await tx
        .insert(grades)
        .values({
          id: randomUUID(),
          submissionId: trimmedSubmissionId,
          graderType: 'teacher',
          graderId: viewer.id,
          totalScore: validation.data.totalScore,
          maxScore: validation.data.maxScore,
          criteriaScores: validation.data.criteriaScores,
          inlineAnnotations: validation.data.inlineAnnotations,
          modelRewrite: validation.data.modelRewrite,
          overallFeedback: validation.data.overallFeedback,
          isReleased: isReleasing,
          releasedAt: isReleasing ? now : null,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [grades.submissionId, grades.graderType],
          set: {
            graderId: viewer.id,
            totalScore: validation.data.totalScore,
            maxScore: validation.data.maxScore,
            criteriaScores: validation.data.criteriaScores,
            inlineAnnotations: validation.data.inlineAnnotations,
            modelRewrite: validation.data.modelRewrite,
            overallFeedback: validation.data.overallFeedback,
            isReleased: isReleasing,
            releasedAt: isReleasing ? now : null,
            updatedAt: now,
          },
        })
        .returning({
          id: grades.id,
          submissionId: grades.submissionId,
          graderType: grades.graderType,
          totalScore: grades.totalScore,
          maxScore: grades.maxScore,
          criteriaScores: grades.criteriaScores,
          inlineAnnotations: grades.inlineAnnotations,
          modelRewrite: grades.modelRewrite,
          overallFeedback: grades.overallFeedback,
          isReleased: grades.isReleased,
          releasedAt: grades.releasedAt,
          updatedAt: grades.updatedAt,
        })) as RawGradeRow[];

      const nextSubmissionStatus: SubmissionStatus = isReleasing
        ? 'released'
        : 'teacher_reviewed';

      await tx
        .update(submissions)
        .set({
          status: nextSubmissionStatus,
          updatedAt: now,
        })
        .where(eq(submissions.id, trimmedSubmissionId));

      const savedRow = upsertedRows[0];
      return {
        ok: true,
        data: {
          submissionId: trimmedSubmissionId,
          submissionStatus: nextSubmissionStatus,
          grade: mapGradeRow(savedRow, validation.data.maxScore),
        },
      };
    });
  } catch (error) {
    console.error('[grading-workspace] Failed to save teacher grade:', error);
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}

export async function batchReleaseTeacherGrades(
  viewer: { id: string; role: 'teacher' | 'admin' },
  rawInput: unknown,
): Promise<BatchReleaseResult> {
  const parsedInput = batchReleaseSchema.safeParse(rawInput);
  if (!parsedInput.success) {
    const code = parsedInput.error.issues[0]?.message ?? 'VALIDATION_ERROR';
    return { ok: false, status: 400, code };
  }

  const db = getDb();
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  const { classId: requestedClassId, assignmentId: requestedAssignmentId } =
    parsedInput.data;

  try {
    return await db.transaction(async (tx) => {
      let targetClassId = requestedClassId;

      if (requestedClassId) {
        const classRows = await tx
          .select({ id: classes.id })
          .from(classes)
          .where(eq(classes.id, requestedClassId))
          .limit(1);
        if (!classRows[0]) {
          return { ok: false, status: 404, code: 'CLASS_NOT_FOUND' };
        }
      }

      if (requestedAssignmentId) {
        const assignmentRows = await tx
          .select({
            id: assignments.id,
            classId: assignments.classId,
          })
          .from(assignments)
          .where(eq(assignments.id, requestedAssignmentId))
          .limit(1);

        const assignment = assignmentRows[0];
        if (!assignment) {
          return { ok: false, status: 404, code: 'ASSIGNMENT_NOT_FOUND' };
        }

        if (
          requestedClassId &&
          assignment.classId &&
          assignment.classId !== requestedClassId
        ) {
          return { ok: false, status: 400, code: 'ASSIGNMENT_CLASS_MISMATCH' };
        }

        if (!targetClassId) {
          targetClassId = assignment.classId ?? undefined;
        }
      }

      if (viewer.role === 'teacher') {
        if (
          !targetClassId ||
          !(await isTeacherAssignedTx(tx, viewer.id, targetClassId))
        ) {
          return { ok: false, status: 403, code: 'FORBIDDEN' };
        }
      }

      const targetConditions = [
        eq(submissions.status, 'teacher_reviewed'),
        eq(grades.graderType, 'teacher'),
      ];
      if (targetClassId) {
        targetConditions.push(
          sql`COALESCE(${submissions.classId}, ${assignments.classId}) = ${targetClassId}`,
        );
      }
      if (requestedAssignmentId) {
        targetConditions.push(
          eq(submissions.assignmentId, requestedAssignmentId),
        );
      }

      const candidateRows = await tx
        .select({
          submissionId: submissions.id,
        })
        .from(submissions)
        .innerJoin(assignments, eq(submissions.assignmentId, assignments.id))
        .innerJoin(grades, eq(grades.submissionId, submissions.id))
        .where(and(...targetConditions));

      const targetSubmissionIds = Array.from(
        new Set(candidateRows.map((row) => row.submissionId)),
      );

      if (targetSubmissionIds.length === 0) {
        return {
          ok: true,
          data: {
            releasedCount: 0,
            releasedSubmissionIds: [],
            releasedAt: null,
          },
        };
      }

      const now = new Date();

      const updatedSubmissions = await tx
        .update(submissions)
        .set({
          status: 'released',
          updatedAt: now,
        })
        .where(
          and(
            inArray(submissions.id, targetSubmissionIds),
            eq(submissions.status, 'teacher_reviewed'),
          ),
        )
        .returning({ id: submissions.id });

      const releasedIds = updatedSubmissions.map((row) => row.id);
      if (releasedIds.length === 0) {
        return {
          ok: true,
          data: {
            releasedCount: 0,
            releasedSubmissionIds: [],
            releasedAt: null,
          },
        };
      }

      await tx
        .update(grades)
        .set({
          isReleased: false,
          releasedAt: null,
          updatedAt: now,
        })
        .where(
          and(
            inArray(grades.submissionId, releasedIds),
            ne(grades.graderType, 'teacher'),
            eq(grades.isReleased, true),
          ),
        );

      await tx
        .update(grades)
        .set({
          isReleased: true,
          releasedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            inArray(grades.submissionId, releasedIds),
            eq(grades.graderType, 'teacher'),
          ),
        );

      return {
        ok: true,
        data: {
          releasedCount: releasedIds.length,
          releasedSubmissionIds: releasedIds,
          releasedAt: now.toISOString(),
        },
      };
    });
  } catch (error) {
    console.error('[grading-workspace] Failed to batch release grades:', error);
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}
