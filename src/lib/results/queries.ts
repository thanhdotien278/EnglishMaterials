import { and, asc, desc, eq, ne, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import {
  assignments,
  classEnrollments,
  classes,
  courses,
  grades,
  rubrics,
  submissions,
  type AssignmentPromptConfig,
  type AssignmentStatus,
  type CriterionScore,
  type GraderType,
  type InlineAnnotation,
  type RubricCriterion,
  type RubricErrorCode,
  type SubmissionContent,
  type SubmissionStatus,
} from '@/db/schema';
import { MAX_RUBRIC_SCORE, roundScore } from '@/lib/grading/rubric';
import { STANDARD_ERROR_CODES } from '@/lib/grading/rubrics-catalog';
import {
  computeAttemptProgression,
  type AttemptProgression,
} from './revisions';

const RECENT_RELEASE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const CANONICAL_MODULE_ORDER = [
  'sentence',
  'paragraph',
  'vstep_task1',
  'essay',
  'life_pre_hp',
] as const;

export type StudentResultStatus = 'pending' | 'released';

export interface StudentReleasedGradeSummary {
  id: string;
  graderType: GraderType;
  totalScore: number;
  maxScore: number;
  releasedAt: string | null;
  annotationCount: number;
}

export interface StudentResultListItem {
  submissionId: string;
  assignmentId: string;
  assignmentTitle: string;
  moduleType: string;
  attemptNo: number;
  wordCount: number;
  submissionStatus: SubmissionStatus;
  resultStatus: StudentResultStatus;
  submittedAt: string | null;
  classId: string | null;
  classCode: string | null;
  className: string | null;
  courseId: string;
  courseSlug: string;
  courseTitleVi: string;
  courseTitleEn: string;
  rubricTitle: string;
  rubricMaxScore: number;
  grade: StudentReleasedGradeSummary | null;
  scoreDelta: number | null;
  previousAttemptNo: number | null;
}

export interface StudentResultsClassOption {
  id: string;
  code: string;
  name: string;
}

export interface StudentResultsFilterOptions {
  classes: StudentResultsClassOption[];
  moduleTypes: string[];
}

export interface StudentLatestReleasedInfo {
  submissionId: string;
  assignmentTitle: string;
  releasedAt: string | null;
  totalScore: number;
  maxScore: number;
}

export interface StudentResultsSummary {
  totalSubmissions: number;
  completedCount: number;
  pendingCount: number;
  averageScore: number | null;
  averageMaxScore: number | null;
  recentlyReleasedCount: number;
  latestReleased: StudentLatestReleasedInfo | null;
}

export type StudentResultsListResult =
  | {
      status: 'ok';
      items: StudentResultListItem[];
      summary: StudentResultsSummary;
      filters: StudentResultsFilterOptions;
    }
  | {
      status: 'db_error';
    };

export interface StudentReleasedGradeDetail {
  id: string;
  graderType: GraderType;
  totalScore: number;
  maxScore: number;
  criteriaScores: CriterionScore[];
  inlineAnnotations: InlineAnnotation[];
  modelRewrite: string;
  overallFeedback: string;
  releasedAt: string | null;
}

export interface StudentSubmissionAttemptSummary {
  submissionId: string;
  attemptNo: number;
  submissionStatus: SubmissionStatus;
  resultStatus: StudentResultStatus;
  submittedAt: string | null;
  totalScore: number | null;
  maxScore: number | null;
  releasedAt: string | null;
}

export interface PreviousReleasedAttemptSummary {
  submissionId: string;
  attemptNo: number;
  totalScore: number;
  maxScore: number;
  releasedAt: string | null;
}

export interface StudentSubmissionDetail {
  submissionId: string;
  assignmentId: string;
  assignmentTitle: string;
  assignmentStatus: AssignmentStatus;
  moduleType: string;
  attemptNo: number;
  allowRevision: boolean;
  maxAttempts: number;
  wordCount: number;
  durationSec: number;
  submissionStatus: SubmissionStatus;
  resultStatus: StudentResultStatus;
  submittedAt: string | null;
  essayText: string;
  essayTitle: string | null;
  essaySections: Record<string, string> | null;
  promptConfig: AssignmentPromptConfig;
  classId: string | null;
  classCode: string | null;
  className: string | null;
  studentCodeInClass: string | null;
  courseId: string;
  courseSlug: string;
  courseTitleVi: string;
  courseTitleEn: string;
  rubricId: string;
  rubricCode: string;
  rubricTitle: string;
  rubricMaxScore: number;
  rubricCriteria: RubricCriterion[];
  rubricErrorCodes: RubricErrorCode[];
  grade: StudentReleasedGradeDetail | null;
  attempts: StudentSubmissionAttemptSummary[];
  latestAttemptNo: number;
  hasPendingAttempt: boolean;
  canSubmitRevision: boolean;
  previousReleasedAttempt: PreviousReleasedAttemptSummary | null;
  progression: AttemptProgression | null;
}

export type StudentSubmissionDetailResult =
  | {
      status: 'ok';
      detail: StudentSubmissionDetail;
    }
  | {
      status: 'not_found';
    }
  | {
      status: 'forbidden';
    }
  | {
      status: 'db_error';
    };

type RawListRow = {
  submissionId: string;
  assignmentId: string;
  assignmentTitle: string;
  moduleType: string;
  attemptNo: number;
  wordCount: number;
  submissionStatus: SubmissionStatus;
  submittedAt: Date | string | null;
  classId: string | null;
  classCode: string | null;
  className: string | null;
  courseId: string;
  courseSlug: string;
  courseTitleVi: string;
  courseTitleEn: string;
  rubricTitle: string;
  rubricMaxScore: number | string;
  gradeId: string | null;
  gradeIsReleased: boolean | null;
  gradeGraderType: GraderType | null;
  gradeTotalScore: number | string | null;
  gradeMaxScore: number | string | null;
  gradeReleasedAt: Date | string | null;
  gradeInlineAnnotations: InlineAnnotation[] | null;
};

type RawDetailRow = RawListRow & {
  studentId: string;
  studentCodeInClass?: string | null;
  assignmentStatus?: AssignmentStatus | null;
  allowRevision: boolean;
  maxAttempts: number;
  durationSec: number;
  content: SubmissionContent | null;
  promptConfig: AssignmentPromptConfig | null;
  rubricId: string;
  rubricCode: string;
  rubricCriteria: RubricCriterion[] | null;
  rubricErrorCodes: RubricErrorCode[] | null;
  gradeCriteriaScores: CriterionScore[] | null;
  gradeModelRewrite: string | null;
  gradeOverallFeedback: string | null;
};

type RawSiblingAttemptRow = {
  submissionId: string;
  attemptNo: number;
  submissionStatus: SubmissionStatus;
  submittedAt: Date | string | null;
  gradeId: string | null;
  gradeIsReleased: boolean | null;
  gradeTotalScore: number | string | null;
  gradeMaxScore: number | string | null;
  gradeCriteriaScores: CriterionScore[] | null;
  gradeReleasedAt: Date | string | null;
};

function toNullableIsoString(value: Date | string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  const str = String(value).trim();
  return str.length > 0 ? str : null;
}

function toSafeNumber(value: number | string | null | undefined, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return fallback;
}

function normalizeCriteriaScores(value: unknown): CriterionScore[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const normalized: CriterionScore[] = [];
  const seenKeys = new Set<string>();
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const item = entry as Record<string, unknown>;
    const key = typeof item.key === 'string' ? item.key.trim() : '';
    const label = typeof item.label === 'string' ? item.label.trim() : key;
    const score = toSafeNumber(item.score as number | string, Number.NaN);
    const max = toSafeNumber(item.max as number | string, Number.NaN);
    if (
      !key ||
      seenKeys.has(key) ||
      !Number.isFinite(score) ||
      !Number.isFinite(max) ||
      max < 0.01 ||
      max > MAX_RUBRIC_SCORE
    ) {
      continue;
    }
    seenKeys.add(key);
    const safeMax = roundScore(max, 2);
    const clampedScore = roundScore(Math.max(0, Math.min(safeMax, score)), 2);
    normalized.push({
      key,
      label: label || key,
      score: clampedScore,
      max: safeMax,
      comment: typeof item.comment === 'string' ? item.comment.trim() : '',
    });
  }
  return normalized;
}

function normalizeInlineAnnotations(value: unknown): InlineAnnotation[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const normalized: InlineAnnotation[] = [];
  const idCounts = new Map<string, number>();
  value.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') {
      return;
    }
    const item = entry as Record<string, unknown>;
    const start = toSafeNumber(item.start as number | string, Number.NaN);
    const end = toSafeNumber(item.end as number | string, Number.NaN);
    const errorCode =
      typeof item.errorCode === 'string' ? item.errorCode.trim().toUpperCase() : '';
    const quote = typeof item.quote === 'string' ? item.quote : '';
    const comment = typeof item.comment === 'string' ? item.comment.trim() : '';
    if (
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      start < 0 ||
      start >= end ||
      !errorCode ||
      (!comment && !quote.trim())
    ) {
      return;
    }
    const baseId =
      typeof item.id === 'string' && item.id.trim().length > 0
        ? item.id.trim()
        : `ann-${index + 1}`;
    const seen = idCounts.get(baseId) ?? 0;
    idCounts.set(baseId, seen + 1);
    const uniqueId = seen === 0 ? baseId : `${baseId}-${seen + 1}`;

    normalized.push({
      id: uniqueId,
      start,
      end,
      quote,
      errorCode,
      comment,
      suggestion: typeof item.suggestion === 'string' ? item.suggestion.trim() : '',
    });
  });
  return normalized;
}

function sanitizePromptConfig(
  raw: AssignmentPromptConfig | null | undefined,
): AssignmentPromptConfig {
  if (!raw || typeof raw !== 'object') {
    return {};
  }
  const safe: AssignmentPromptConfig = {};
  if (typeof raw.instructions === 'string' && raw.instructions.trim().length > 0) {
    safe.instructions = raw.instructions.trim();
  }
  if (typeof raw.instructionsVi === 'string' && raw.instructionsVi.trim().length > 0) {
    safe.instructionsVi = raw.instructionsVi.trim();
  }
  if (typeof raw.prompt === 'string' && raw.prompt.trim().length > 0) {
    safe.prompt = raw.prompt.trim();
  }
  if (typeof raw.minWords === 'number' && Number.isFinite(raw.minWords) && raw.minWords >= 0) {
    safe.minWords = Math.trunc(raw.minWords);
  }
  if (typeof raw.maxWords === 'number' && Number.isFinite(raw.maxWords) && raw.maxWords > 0) {
    safe.maxWords = Math.trunc(raw.maxWords);
  }
  return safe;
}

function extractSubmissionContent(content: SubmissionContent | null | undefined): {
  essayText: string;
  essayTitle: string | null;
  essaySections: Record<string, string> | null;
} {
  if (!content || typeof content !== 'object') {
    return { essayText: '', essayTitle: null, essaySections: null };
  }

  const rawTitle = typeof content.title === 'string' ? content.title.trim() : '';
  const essayTitle = rawTitle.length > 0 ? rawTitle : null;

  let essaySections: Record<string, string> | null = null;
  if (content.sections && typeof content.sections === 'object') {
    const cleanSections: Record<string, string> = {};
    for (const [key, val] of Object.entries(content.sections)) {
      if (typeof val === 'string' && val.trim().length > 0) {
        cleanSections[key] = val;
      }
    }
    if (Object.keys(cleanSections).length > 0) {
      essaySections = cleanSections;
    }
  }

  if (typeof content.text === 'string' && content.text.trim().length > 0) {
    return { essayText: content.text, essayTitle, essaySections };
  }

  if (essaySections) {
    return {
      essayText: Object.values(essaySections).join('\n\n'),
      essayTitle,
      essaySections,
    };
  }

  return { essayText: '', essayTitle, essaySections };
}

function sortModuleTypes(moduleTypes: Iterable<string>): string[] {
  const unique = Array.from(new Set(moduleTypes)).filter((m) => m.trim().length > 0);
  const canonicalIndex = new Map<string, number>(
    CANONICAL_MODULE_ORDER.map((value, idx) => [value, idx]),
  );
  return unique.sort((a, b) => {
    const idxA = canonicalIndex.get(a);
    const idxB = canonicalIndex.get(b);
    if (idxA !== undefined && idxB !== undefined) {
      return idxA - idxB;
    }
    if (idxA !== undefined) {
      return -1;
    }
    if (idxB !== undefined) {
      return 1;
    }
    return a.localeCompare(b);
  });
}

function emptyResultsResponse(): Extract<StudentResultsListResult, { status: 'ok' }> {
  return {
    status: 'ok',
    items: [],
    summary: {
      totalSubmissions: 0,
      completedCount: 0,
      pendingCount: 0,
      averageScore: null,
      averageMaxScore: null,
      recentlyReleasedCount: 0,
      latestReleased: null,
    },
    filters: {
      classes: [],
      moduleTypes: [],
    },
  };
}

/**
 * Computes student summary metrics strictly from released grades (is_released = true).
 */
export function computeStudentResultsSummary(
  items: readonly StudentResultListItem[],
  now: Date = new Date(),
): StudentResultsSummary {
  const releasedItems = items.filter(
    (item): item is StudentResultListItem & { grade: StudentReleasedGradeSummary } =>
      item.resultStatus === 'released' && item.grade !== null,
  );

  const completedCount = releasedItems.length;
  const pendingCount = items.length - completedCount;

  const scorableItems = releasedItems.filter(
    (item) =>
      Number.isFinite(item.grade.totalScore) &&
      Number.isFinite(item.grade.maxScore) &&
      item.grade.maxScore > 0,
  );

  let averageScore: number | null = null;
  let averageMaxScore: number | null = null;

  if (scorableItems.length > 0) {
    const distinctMaxes = new Set(scorableItems.map((item) => item.grade.maxScore));
    if (distinctMaxes.size === 1) {
      const commonMax = scorableItems[0].grade.maxScore;
      averageScore = roundScore(
        scorableItems.reduce((sum, item) => sum + item.grade.totalScore, 0) /
          scorableItems.length,
        2,
      );
      averageMaxScore = roundScore(commonMax, 2);
    } else {
      // Normalize mixed rubric scales onto a consistent 10-point scale so each submission has equal weight.
      const avgRatio =
        scorableItems.reduce(
          (sum, item) => sum + item.grade.totalScore / item.grade.maxScore,
          0,
        ) / scorableItems.length;
      averageScore = roundScore(avgRatio * 10, 2);
      averageMaxScore = 10;
    }
  }

  const cutoffMs = now.getTime() - RECENT_RELEASE_WINDOW_MS;
  let recentlyReleasedCount = 0;
  let latestReleased: StudentLatestReleasedInfo | null = null;
  let latestTimestamp = -Infinity;

  for (const item of releasedItems) {
    const releasedIso = item.grade.releasedAt;
    const parsedMs = releasedIso ? Date.parse(releasedIso) : Number.NaN;

    if (Number.isFinite(parsedMs) && parsedMs >= cutoffMs) {
      recentlyReleasedCount += 1;
    }

    if (
      latestReleased === null ||
      (Number.isFinite(parsedMs) && parsedMs > latestTimestamp)
    ) {
      if (Number.isFinite(parsedMs)) {
        latestTimestamp = parsedMs;
      }
      latestReleased = {
        submissionId: item.submissionId,
        assignmentTitle: item.assignmentTitle,
        releasedAt: releasedIso,
        totalScore: item.grade.totalScore,
        maxScore: item.grade.maxScore,
      };
    }
  }

  return {
    totalSubmissions: items.length,
    completedCount,
    pendingCount,
    averageScore,
    averageMaxScore,
    recentlyReleasedCount,
    latestReleased,
  };
}

/**
 * Lists all submitted work for `studentId`, joining ONLY released grades (`is_released = true`).
 * Never leaks draft/unreleased teacher or AI grades (FR12, NFR2).
 */
export async function listStudentResults(
  studentId: string,
  options: { now?: Date } = {},
): Promise<StudentResultsListResult> {
  const trimmedStudentId = typeof studentId === 'string' ? studentId.trim() : '';
  if (!trimmedStudentId) {
    return emptyResultsResponse();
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
        moduleType: assignments.moduleType,
        attemptNo: submissions.attemptNo,
        wordCount: submissions.wordCount,
        submissionStatus: submissions.status,
        submittedAt: submissions.submittedAt,
        classId: classes.id,
        classCode: classes.code,
        className: classes.name,
        courseId: courses.id,
        courseSlug: courses.slug,
        courseTitleVi: courses.titleVi,
        courseTitleEn: courses.titleEn,
        rubricTitle: rubrics.title,
        rubricMaxScore: rubrics.maxScore,
        gradeId: grades.id,
        gradeIsReleased: grades.isReleased,
        gradeGraderType: grades.graderType,
        gradeTotalScore: grades.totalScore,
        gradeMaxScore: grades.maxScore,
        gradeReleasedAt: grades.releasedAt,
        gradeInlineAnnotations: grades.inlineAnnotations,
      })
      .from(submissions)
      .innerJoin(assignments, eq(submissions.assignmentId, assignments.id))
      .innerJoin(courses, eq(assignments.courseId, courses.id))
      .innerJoin(rubrics, eq(assignments.rubricId, rubrics.id))
      .leftJoin(
        classes,
        sql`${classes.id} = COALESCE(${submissions.classId}, ${assignments.classId})`,
      )
      .leftJoin(
        grades,
        and(eq(grades.submissionId, submissions.id), eq(grades.isReleased, true)),
      )
      .where(
        and(
          eq(submissions.studentId, trimmedStudentId),
          ne(submissions.status, 'draft'),
        ),
      )
      .orderBy(
        desc(
          sql`COALESCE(${grades.releasedAt}, ${submissions.submittedAt}, ${submissions.createdAt})`,
        ),
        desc(submissions.attemptNo),
      )) as RawListRow[];

    const classMap = new Map<string, StudentResultsClassOption>();
    const moduleTypes: string[] = [];

    const items: StudentResultListItem[] = rows.map((row) => {
      // Defensive double-barrier: ignore grade data unless explicitly released.
      const isGradeReleased = Boolean(row.gradeId && row.gradeIsReleased === true);
      const rubricMaxScore = roundScore(toSafeNumber(row.rubricMaxScore, 10), 2);
      const annotations = isGradeReleased
        ? normalizeInlineAnnotations(row.gradeInlineAnnotations)
        : [];

      const grade: StudentReleasedGradeSummary | null = isGradeReleased
        ? {
            id: row.gradeId as string,
            graderType: row.gradeGraderType === 'ai' ? 'ai' : 'teacher',
            totalScore: roundScore(toSafeNumber(row.gradeTotalScore, 0), 2),
            maxScore: roundScore(
              toSafeNumber(row.gradeMaxScore, rubricMaxScore),
              2,
            ),
            releasedAt: toNullableIsoString(row.gradeReleasedAt),
            annotationCount: annotations.length,
          }
        : null;

      if (row.classId && row.classCode) {
        classMap.set(row.classId, {
          id: row.classId,
          code: row.classCode,
          name: row.className ?? row.classCode,
        });
      }
      moduleTypes.push(row.moduleType);

      return {
        submissionId: row.submissionId,
        assignmentId: row.assignmentId,
        assignmentTitle: row.assignmentTitle,
        moduleType: row.moduleType,
        attemptNo: row.attemptNo,
        wordCount: row.wordCount,
        submissionStatus: row.submissionStatus,
        resultStatus: grade ? 'released' : 'pending',
        submittedAt: toNullableIsoString(row.submittedAt),
        classId: row.classId ?? null,
        classCode: row.classCode ?? null,
        className: row.className ?? null,
        courseId: row.courseId,
        courseSlug: row.courseSlug,
        courseTitleVi: row.courseTitleVi,
        courseTitleEn: row.courseTitleEn,
        rubricTitle: row.rubricTitle,
        rubricMaxScore,
        grade,
        scoreDelta: null,
        previousAttemptNo: null,
      };
    });

    // Compute in-memory score deltas across released attempts of the same assignment (0 extra SQL queries).
    const releasedByAssignment = new Map<string, StudentResultListItem[]>();
    for (const item of items) {
      if (item.resultStatus === 'released' && item.grade !== null) {
        const list = releasedByAssignment.get(item.assignmentId);
        if (list) {
          list.push(item);
        } else {
          releasedByAssignment.set(item.assignmentId, [item]);
        }
      }
    }
    for (const group of releasedByAssignment.values()) {
      if (group.length < 2) {
        continue;
      }
      group.sort((a, b) => a.attemptNo - b.attemptNo);
      for (let i = 1; i < group.length; i += 1) {
        const prev = group[i - 1];
        const cur = group[i];
        if (
          prev.grade &&
          cur.grade &&
          prev.grade.maxScore === cur.grade.maxScore
        ) {
          cur.scoreDelta = roundScore(
            cur.grade.totalScore - prev.grade.totalScore,
            2,
          );
          cur.previousAttemptNo = prev.attemptNo;
        }
      }
    }

    const summary = computeStudentResultsSummary(items, options.now);
    const classOptions = Array.from(classMap.values()).sort((a, b) =>
      a.code.localeCompare(b.code),
    );

    return {
      status: 'ok',
      items,
      summary,
      filters: {
        classes: classOptions,
        moduleTypes: sortModuleTypes(moduleTypes),
      },
    };
  } catch (error) {
    console.error('[results] Failed to list student results:', error);
    return { status: 'db_error' };
  }
}

/**
 * Fetches a single submission detail strictly for its owner (`submission.studentId === studentId`).
 * Enforces anti-IDOR ownership checks and strips unreleased grades (`is_released = false`).
 */
export async function getStudentSubmissionDetail(
  submissionId: string,
  studentId: string,
): Promise<StudentSubmissionDetailResult> {
  const trimmedSubmissionId =
    typeof submissionId === 'string' ? submissionId.trim() : '';
  const trimmedStudentId = typeof studentId === 'string' ? studentId.trim() : '';

  if (!trimmedSubmissionId) {
    return { status: 'not_found' };
  }
  if (!trimmedStudentId) {
    return { status: 'forbidden' };
  }

  const db = getDb();
  if (!db) {
    return { status: 'db_error' };
  }

  try {
    const rows = (await db
      .select({
        submissionId: submissions.id,
        studentId: submissions.studentId,
        assignmentId: submissions.assignmentId,
        assignmentTitle: assignments.title,
        assignmentStatus: assignments.status,
        moduleType: assignments.moduleType,
        allowRevision: assignments.allowRevision,
        maxAttempts: assignments.maxAttempts,
        attemptNo: submissions.attemptNo,
        wordCount: submissions.wordCount,
        durationSec: submissions.durationSec,
        submissionStatus: submissions.status,
        submittedAt: submissions.submittedAt,
        content: submissions.content,
        promptConfig: assignments.promptConfig,
        classId: classes.id,
        classCode: classes.code,
        className: classes.name,
        studentCodeInClass: classEnrollments.studentCodeInClass,
        courseId: courses.id,
        courseSlug: courses.slug,
        courseTitleVi: courses.titleVi,
        courseTitleEn: courses.titleEn,
        rubricId: rubrics.id,
        rubricCode: rubrics.code,
        rubricTitle: rubrics.title,
        rubricMaxScore: rubrics.maxScore,
        rubricCriteria: rubrics.criteria,
        rubricErrorCodes: rubrics.errorCodes,
        gradeId: grades.id,
        gradeIsReleased: grades.isReleased,
        gradeGraderType: grades.graderType,
        gradeTotalScore: grades.totalScore,
        gradeMaxScore: grades.maxScore,
        gradeCriteriaScores: grades.criteriaScores,
        gradeInlineAnnotations: grades.inlineAnnotations,
        gradeModelRewrite: grades.modelRewrite,
        gradeOverallFeedback: grades.overallFeedback,
        gradeReleasedAt: grades.releasedAt,
      })
      .from(submissions)
      .innerJoin(assignments, eq(submissions.assignmentId, assignments.id))
      .innerJoin(courses, eq(assignments.courseId, courses.id))
      .innerJoin(rubrics, eq(assignments.rubricId, rubrics.id))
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
      .leftJoin(
        grades,
        and(eq(grades.submissionId, submissions.id), eq(grades.isReleased, true)),
      )
      .where(eq(submissions.id, trimmedSubmissionId))
      .limit(1)) as RawDetailRow[];

    const row = rows[0];
    if (!row) {
      return { status: 'not_found' };
    }

    // Strict ownership check (anti-IDOR) before constructing any response payload.
    if (row.studentId !== trimmedStudentId) {
      return { status: 'forbidden' };
    }

    if (row.submissionStatus === 'draft') {
      return { status: 'not_found' };
    }

    const isGradeReleased = Boolean(row.gradeId && row.gradeIsReleased === true);
    const rubricMaxScore = roundScore(toSafeNumber(row.rubricMaxScore, 10), 2);
    const { essayText, essayTitle, essaySections } = extractSubmissionContent(
      row.content,
    );

    const grade: StudentReleasedGradeDetail | null = isGradeReleased
      ? {
          id: row.gradeId as string,
          graderType: row.gradeGraderType === 'ai' ? 'ai' : 'teacher',
          totalScore: roundScore(toSafeNumber(row.gradeTotalScore, 0), 2),
          maxScore: roundScore(
            toSafeNumber(row.gradeMaxScore, rubricMaxScore),
            2,
          ),
          criteriaScores: normalizeCriteriaScores(row.gradeCriteriaScores),
          inlineAnnotations: normalizeInlineAnnotations(row.gradeInlineAnnotations),
          modelRewrite:
            typeof row.gradeModelRewrite === 'string'
              ? row.gradeModelRewrite.trim()
              : '',
          overallFeedback:
            typeof row.gradeOverallFeedback === 'string'
              ? row.gradeOverallFeedback.trim()
              : '',
          releasedAt: toNullableIsoString(row.gradeReleasedAt),
        }
      : null;

    const rubricErrorCodes =
      Array.isArray(row.rubricErrorCodes) && row.rubricErrorCodes.length > 0
        ? row.rubricErrorCodes
        : [...STANDARD_ERROR_CODES];

    const siblingRows = (await db
      .select({
        submissionId: submissions.id,
        attemptNo: submissions.attemptNo,
        submissionStatus: submissions.status,
        submittedAt: submissions.submittedAt,
        gradeId: grades.id,
        gradeIsReleased: grades.isReleased,
        gradeTotalScore: grades.totalScore,
        gradeMaxScore: grades.maxScore,
        gradeCriteriaScores: grades.criteriaScores,
        gradeReleasedAt: grades.releasedAt,
      })
      .from(submissions)
      .leftJoin(
        grades,
        and(eq(grades.submissionId, submissions.id), eq(grades.isReleased, true)),
      )
      .where(
        and(
          eq(submissions.assignmentId, row.assignmentId),
          eq(submissions.studentId, trimmedStudentId),
          ne(submissions.status, 'draft'),
        ),
      )
      .orderBy(asc(submissions.attemptNo))) as RawSiblingAttemptRow[];

    const normalizedSiblings = siblingRows
      .filter((sibling) => sibling && sibling.submissionStatus !== 'draft')
      .map((sibling) => {
        // Defensive double-barrier: never expose scores unless grade is explicitly released.
        const released = Boolean(
          sibling.gradeId && sibling.gradeIsReleased === true,
        );
        const totalScore = released
          ? roundScore(toSafeNumber(sibling.gradeTotalScore, 0), 2)
          : null;
        const maxScore = released
          ? roundScore(toSafeNumber(sibling.gradeMaxScore, rubricMaxScore), 2)
          : null;
        const releasedAt = released
          ? toNullableIsoString(sibling.gradeReleasedAt)
          : null;
        return {
          summary: {
            submissionId: sibling.submissionId,
            attemptNo: sibling.attemptNo,
            submissionStatus: sibling.submissionStatus,
            resultStatus: (released ? 'released' : 'pending') as StudentResultStatus,
            submittedAt: toNullableIsoString(sibling.submittedAt),
            totalScore,
            maxScore,
            releasedAt,
          } satisfies StudentSubmissionAttemptSummary,
          releasedGrade: released
            ? {
                totalScore: totalScore as number,
                maxScore: maxScore as number,
                criteriaScores: normalizeCriteriaScores(sibling.gradeCriteriaScores),
                releasedAt,
              }
            : null,
        };
      })
      .sort((a, b) => a.summary.attemptNo - b.summary.attemptNo);

    const currentSnapshotEntry = {
      summary: {
        submissionId: row.submissionId,
        attemptNo: row.attemptNo,
        submissionStatus: row.submissionStatus,
        resultStatus: (grade ? 'released' : 'pending') as StudentResultStatus,
        submittedAt: toNullableIsoString(row.submittedAt),
        totalScore: grade ? grade.totalScore : null,
        maxScore: grade ? grade.maxScore : null,
        releasedAt: grade ? grade.releasedAt : null,
      } satisfies StudentSubmissionAttemptSummary,
      releasedGrade: grade
        ? {
            totalScore: grade.totalScore,
            maxScore: grade.maxScore,
            criteriaScores: grade.criteriaScores,
            releasedAt: grade.releasedAt,
          }
        : null,
    };

    const existingCurrentIndex = normalizedSiblings.findIndex(
      (s) => s.summary.submissionId === row.submissionId,
    );
    if (existingCurrentIndex >= 0) {
      normalizedSiblings[existingCurrentIndex] = currentSnapshotEntry;
    } else {
      normalizedSiblings.push(currentSnapshotEntry);
    }
    normalizedSiblings.sort((a, b) => a.summary.attemptNo - b.summary.attemptNo);

    const attempts = normalizedSiblings.map((item) => item.summary);
    const latestAttemptNo = attempts.reduce(
      (max, item) => Math.max(max, item.attemptNo),
      row.attemptNo,
    );
    const hasPendingAttempt = attempts.some(
      (item) => item.resultStatus !== 'released',
    );
    const allowRevision = Boolean(row.allowRevision);
    const maxAttempts = Math.max(1, row.maxAttempts ?? 1);
    const assignmentStatus: AssignmentStatus =
      row.assignmentStatus === 'draft' ||
      row.assignmentStatus === 'open' ||
      row.assignmentStatus === 'closed'
        ? row.assignmentStatus
        : 'draft';

    const canSubmitRevision =
      allowRevision &&
      assignmentStatus !== 'draft' &&
      isGradeReleased &&
      !hasPendingAttempt &&
      row.attemptNo === latestAttemptNo &&
      latestAttemptNo < maxAttempts;

    const priorReleasedEntry = grade
      ? [...normalizedSiblings]
          .reverse()
          .find(
            (item) =>
              item.summary.attemptNo < row.attemptNo &&
              item.releasedGrade !== null,
          )
      : undefined;

    const previousReleasedAttempt: PreviousReleasedAttemptSummary | null =
      priorReleasedEntry && priorReleasedEntry.releasedGrade
        ? {
            submissionId: priorReleasedEntry.summary.submissionId,
            attemptNo: priorReleasedEntry.summary.attemptNo,
            totalScore: priorReleasedEntry.releasedGrade.totalScore,
            maxScore: priorReleasedEntry.releasedGrade.maxScore,
            releasedAt: priorReleasedEntry.releasedGrade.releasedAt,
          }
        : null;

    const progression =
      grade && priorReleasedEntry?.releasedGrade
        ? computeAttemptProgression(grade, priorReleasedEntry.releasedGrade)
        : null;

    return {
      status: 'ok',
      detail: {
        submissionId: row.submissionId,
        assignmentId: row.assignmentId,
        assignmentTitle: row.assignmentTitle,
        assignmentStatus,
        moduleType: row.moduleType,
        attemptNo: row.attemptNo,
        allowRevision,
        maxAttempts,
        wordCount: row.wordCount,
        durationSec: row.durationSec,
        submissionStatus: row.submissionStatus,
        resultStatus: grade ? 'released' : 'pending',
        submittedAt: toNullableIsoString(row.submittedAt),
        essayText,
        essayTitle,
        essaySections,
        promptConfig: sanitizePromptConfig(row.promptConfig),
        classId: row.classId ?? null,
        classCode: row.classCode ?? null,
        className: row.className ?? null,
        studentCodeInClass:
          typeof row.studentCodeInClass === 'string' &&
          row.studentCodeInClass.trim().length > 0
            ? row.studentCodeInClass.trim()
            : null,
        courseId: row.courseId,
        courseSlug: row.courseSlug,
        courseTitleVi: row.courseTitleVi,
        courseTitleEn: row.courseTitleEn,
        rubricId: row.rubricId,
        rubricCode: row.rubricCode,
        rubricTitle: row.rubricTitle,
        rubricMaxScore,
        rubricCriteria: Array.isArray(row.rubricCriteria)
          ? row.rubricCriteria
          : [],
        rubricErrorCodes,
        grade,
        attempts,
        latestAttemptNo,
        hasPendingAttempt,
        canSubmitRevision,
        previousReleasedAttempt,
        progression,
      },
    };
  } catch (error) {
    console.error('[results] Failed to load student submission detail:', error);
    return { status: 'db_error' };
  }
}
