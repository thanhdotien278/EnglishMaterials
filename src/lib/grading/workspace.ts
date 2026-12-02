import { z } from 'zod';
import type {
  AssignmentPromptConfig,
  AssignmentStatus,
  CriterionScore,
  GraderType,
  InlineAnnotation,
  RubricCriterion,
  RubricErrorCode,
  SubmissionContent,
  SubmissionPasteEvent,
  SubmissionStatus,
} from '@/db/schema';
import type { SubmissionTelemetrySummary } from '@/lib/grading/queue';
import { roundScore } from '@/lib/grading/rubric';
import type { MessageKey } from '@/lib/i18n/messages';
import type { AttemptProgression } from '@/lib/results/revisions';

export const MAX_MODEL_REWRITE_LENGTH = 50_000;
export const MAX_OVERALL_FEEDBACK_LENGTH = 10_000;

export type TeacherGradeAction = 'draft' | 'release';

export interface TeacherTelemetryDetail extends SubmissionTelemetrySummary {
  pasteEvents: SubmissionPasteEvent[];
}

export interface TeacherGradeRecord {
  id: string;
  graderType: GraderType;
  totalScore: number;
  maxScore: number;
  criteriaScores: CriterionScore[];
  inlineAnnotations: InlineAnnotation[];
  modelRewrite: string;
  overallFeedback: string;
  isReleased: boolean;
  releasedAt: string | null;
  updatedAt: string;
}

export interface TeacherAttemptSummary {
  submissionId: string;
  attemptNo: number;
  status: SubmissionStatus;
  submittedAt: string | null;
  totalScore: number | null;
  maxScore: number | null;
  isReleased: boolean;
}

export interface TeacherPreviousGradedAttempt {
  submissionId: string;
  attemptNo: number;
  totalScore: number;
  maxScore: number;
  criteriaScores: CriterionScore[];
}

export interface TeacherRubricDetail {
  id: string;
  code: string;
  title: string;
  maxScore: number;
  criteria: RubricCriterion[];
  errorCodes: RubricErrorCode[];
}

export interface TeacherSubmissionDetail {
  submissionId: string;
  assignmentId: string;
  assignmentTitle: string;
  assignmentStatus: AssignmentStatus;
  moduleType: string;
  allowRevision: boolean;
  maxAttempts: number;
  promptConfig: AssignmentPromptConfig;
  classId: string | null;
  classCode: string | null;
  className: string | null;
  courseId: string;
  courseTitleVi: string;
  courseTitleEn: string;
  studentId: string;
  studentName: string;
  studentUsername: string | null;
  studentCode: string | null;
  attemptNo: number;
  wordCount: number;
  durationSec: number;
  status: SubmissionStatus;
  isFlagged: boolean;
  telemetry: TeacherTelemetryDetail;
  submittedAt: string | null;
  essayText: string;
  essayTitle: string | null;
  rubric: TeacherRubricDetail;
  teacherGrade: TeacherGradeRecord | null;
  aiGrade: TeacherGradeRecord | null;
  attempts: TeacherAttemptSummary[];
  previousGradedAttempt: TeacherPreviousGradedAttempt | null;
  progression: AttemptProgression | null;
  nextUngradedSubmissionId: string | null;
}

export interface SaveTeacherGradeResponseData {
  submissionId: string;
  submissionStatus: SubmissionStatus;
  grade: TeacherGradeRecord;
}

export interface BatchReleaseResponseData {
  releasedCount: number;
  releasedSubmissionIds: string[];
  releasedAt: string | null;
}

export const saveTeacherGradeSchema = z.object({
  action: z.enum(['draft', 'release'], { error: 'INVALID_ACTION' }),
  criteriaScores: z.unknown(),
  inlineAnnotations: z.unknown().optional().default([]),
  modelRewrite: z
    .string({ error: 'INVALID_MODEL_REWRITE' })
    .max(MAX_MODEL_REWRITE_LENGTH, 'MODEL_REWRITE_TOO_LONG')
    .optional()
    .default(''),
  overallFeedback: z
    .string({ error: 'INVALID_OVERALL_FEEDBACK' })
    .max(MAX_OVERALL_FEEDBACK_LENGTH, 'OVERALL_FEEDBACK_TOO_LONG')
    .optional()
    .default(''),
});

export type SaveTeacherGradeInput = z.infer<typeof saveTeacherGradeSchema>;

const optionalScopeIdSchema = z
  .union([z.string(), z.null()])
  .optional()
  .transform((value) => {
    if (typeof value !== 'string') {
      return undefined;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 && trimmed !== 'all' ? trimmed : undefined;
  });

export const batchReleaseSchema = z
  .object({
    classId: optionalScopeIdSchema,
    assignmentId: optionalScopeIdSchema,
  })
  .refine((data) => Boolean(data.classId || data.assignmentId), {
    path: ['classId'],
    message: 'SCOPE_REQUIRED',
  });

export type BatchReleaseInput = z.infer<typeof batchReleaseSchema>;

/**
 * Extracts plain essay text & optional title from `submissions.content` using the
 * exact same precedence as the student `/my-results` viewer so UTF-16 annotation offsets match 1:1.
 */
export function extractSubmissionEssayText(
  content: SubmissionContent | null | undefined,
): { essayText: string; essayTitle: string | null } {
  if (!content || typeof content !== 'object') {
    return { essayText: '', essayTitle: null };
  }

  const rawTitle = typeof content.title === 'string' ? content.title.trim() : '';
  const essayTitle = rawTitle.length > 0 ? rawTitle : null;

  if (typeof content.text === 'string' && content.text.trim().length > 0) {
    return { essayText: content.text, essayTitle };
  }

  if (content.sections && typeof content.sections === 'object') {
    const cleanValues: string[] = [];
    for (const val of Object.values(content.sections)) {
      if (typeof val === 'string' && val.trim().length > 0) {
        cleanValues.push(val);
      }
    }
    if (cleanValues.length > 0) {
      return { essayText: cleanValues.join('\n\n'), essayTitle };
    }
  }

  return { essayText: '', essayTitle };
}

/**
 * Builds an ordered list of criterion scores aligned with `rubricCriteria`,
 * preserving existing values clamped within `[0, criterion.max]`.
 */
export function buildInitialCriteriaScores(
  rubricCriteria: readonly RubricCriterion[],
  existingScores?: readonly CriterionScore[] | null,
): CriterionScore[] {
  const existingMap = new Map<string, CriterionScore>();
  if (Array.isArray(existingScores)) {
    for (const item of existingScores) {
      if (item && typeof item.key === 'string' && item.key.trim().length > 0) {
        existingMap.set(item.key.trim(), item);
      }
    }
  }

  return rubricCriteria.map((criterion) => {
    const max = roundScore(criterion.max, 2);
    const existing = existingMap.get(criterion.key);
    const rawScore =
      existing && Number.isFinite(existing.score) ? existing.score : 0;
    const clampedScore = roundScore(Math.max(0, Math.min(max, rawScore)), 2);
    const comment =
      existing && typeof existing.comment === 'string'
        ? existing.comment
        : '';

    return {
      key: criterion.key,
      label: criterion.label,
      score: clampedScore,
      max,
      comment,
    };
  });
}

function isHighSurrogate(codeUnit: number): boolean {
  return codeUnit >= 0xd800 && codeUnit <= 0xdbff;
}

function isLowSurrogate(codeUnit: number): boolean {
  return codeUnit >= 0xdc00 && codeUnit <= 0xdfff;
}

function snapSelectionStart(text: string, offset: number): number {
  if (offset <= 0) {
    return 0;
  }
  if (offset >= text.length) {
    return text.length;
  }
  if (
    isHighSurrogate(text.charCodeAt(offset - 1)) &&
    isLowSurrogate(text.charCodeAt(offset))
  ) {
    return offset - 1;
  }
  return offset;
}

function snapSelectionEnd(text: string, offset: number): number {
  if (offset <= 0) {
    return 0;
  }
  if (offset >= text.length) {
    return text.length;
  }
  if (
    isHighSurrogate(text.charCodeAt(offset - 1)) &&
    isLowSurrogate(text.charCodeAt(offset))
  ) {
    return Math.min(text.length, offset + 1);
  }
  return offset;
}

/**
 * Normalizes a `[start, end)` UTF-16 character range on `text`, snapping around
 * surrogate pairs and trimming leading/trailing whitespace.
 */
export function resolveSelectionRangeInText(
  text: string,
  rawStart: number,
  rawEnd: number,
): { start: number; end: number; quote: string } | null {
  if (
    typeof text !== 'string' ||
    text.length === 0 ||
    !Number.isFinite(rawStart) ||
    !Number.isFinite(rawEnd)
  ) {
    return null;
  }

  const orderedStart = Math.min(Math.trunc(rawStart), Math.trunc(rawEnd));
  const orderedEnd = Math.max(Math.trunc(rawStart), Math.trunc(rawEnd));

  if (orderedStart >= orderedEnd) {
    return null;
  }

  let start = snapSelectionStart(
    text,
    Math.max(0, Math.min(text.length, orderedStart)),
  );
  let end = snapSelectionEnd(
    text,
    Math.max(0, Math.min(text.length, orderedEnd)),
  );

  if (start >= end) {
    return null;
  }

  while (start < end && /\s/.test(text.charAt(start))) {
    start += 1;
  }
  while (end > start && /\s/.test(text.charAt(end - 1))) {
    end -= 1;
  }

  start = snapSelectionStart(text, start);
  end = snapSelectionEnd(text, end);

  if (start >= end) {
    return null;
  }

  const quote = text.slice(start, end);
  if (!quote.trim()) {
    return null;
  }

  return { start, end, quote };
}

/**
 * Generates a compact, collision-free inline annotation ID (`ann-1`, `ann-2`, ...).
 */
export function createAnnotationId(
  existingIds: Iterable<string>,
): string {
  const used = new Set(existingIds);
  let counter = 1;
  while (used.has(`ann-${counter}`)) {
    counter += 1;
  }
  return `ann-${counter}`;
}

export function mapGradingWorkspaceErrorToMessageKey(
  errorCode?: string | null,
): MessageKey {
  switch (errorCode) {
    case 'FORBIDDEN':
    case 'FORBIDDEN_ORIGIN':
      return 'grading.error.forbidden';
    case 'UNAUTHORIZED':
      return 'grading.error.unauthorized';
    case 'SUBMISSION_NOT_FOUND':
      return 'grading.workspace.errorNotFound';
    case 'ASSIGNMENT_NOT_FOUND':
      return 'grading.error.assignmentNotFound';
    case 'ASSIGNMENT_CLASS_MISMATCH':
    case 'SCOPE_REQUIRED':
      return 'grading.batchReleaseErrorScope';
    case 'MODEL_REWRITE_TOO_LONG':
    case 'OVERALL_FEEDBACK_TOO_LONG':
    case 'INVALID_MODEL_REWRITE':
    case 'INVALID_OVERALL_FEEDBACK':
    case 'INVALID_ACTION':
    case 'VALIDATION_ERROR':
    case 'INVALID_JSON':
      return 'grading.workspace.errorValidation';
    case 'CLASS_NOT_FOUND':
      return 'grading.error.classNotFound';
    case 'DATABASE_UNAVAILABLE':
      return 'grading.error.database';
    default:
      return 'grading.error.generic';
  }
}
