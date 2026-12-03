import { z } from 'zod';
import type {
  AssignmentPromptConfig,
  AssignmentStatus,
  GraderType,
  SubmissionStatus,
} from '@/db/schema';
import type { MessageKey } from '@/lib/i18n/messages';

export const ASSIGNMENT_STATUSES = ['draft', 'open', 'closed'] as const;

export const QUEUE_SUBMISSION_STATUSES = [
  'submitted',
  'ai_graded',
  'teacher_reviewed',
  'released',
] as const;

export type QueueSubmissionStatus = (typeof QUEUE_SUBMISSION_STATUSES)[number];

export const MIN_MAX_ATTEMPTS = 1;
export const MAX_MAX_ATTEMPTS = 10;
export const MIN_TIME_LIMIT_SEC = 60;
export const MAX_TIME_LIMIT_SEC = 14_400;
export const MAX_ASSIGNMENT_TITLE_LENGTH = 160;
export const MAX_PROMPT_TEXT_LENGTH = 4000;
export const MAX_INSTRUCTIONS_LENGTH = 2000;
export const MAX_MODULE_TYPE_LENGTH = 40;

export interface TeacherRubricOption {
  id: string;
  code: string;
  title: string;
  maxScore: number;
}

export interface TeacherAssignmentItem {
  id: string;
  courseId: string;
  classId: string;
  classCode: string;
  className: string;
  rubricId: string;
  rubricCode: string;
  rubricTitle: string;
  rubricMaxScore: number;
  moduleType: string;
  title: string;
  promptConfig: AssignmentPromptConfig;
  timeLimitSec: number | null;
  allowRevision: boolean;
  maxAttempts: number;
  strictMode: boolean;
  blockPaste: boolean;
  status: AssignmentStatus;
  submissionCount: number;
  pendingCount: number;
  flaggedCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SubmissionTelemetrySummary {
  tabSwitches: number;
  pasteCount: number;
  blockedPasteCount: number;
}

export interface GradingQueueItem {
  submissionId: string;
  assignmentId: string;
  assignmentTitle: string;
  moduleType: string;
  classId: string;
  classCode: string;
  className: string;
  studentId: string;
  studentName: string;
  studentUsername: string | null;
  studentCode: string | null;
  attemptNo: number;
  wordCount: number;
  status: QueueSubmissionStatus;
  isFlagged: boolean;
  telemetry: SubmissionTelemetrySummary;
  submittedAt: string | null;
  totalScore: number | null;
  maxScore: number | null;
  graderType: GraderType | null;
}

export interface GradingQueueSummary {
  total: number;
  submitted: number;
  aiGraded: number;
  teacherReviewed: number;
  released: number;
  pendingReview: number;
  flagged: number;
}

export interface GradingQueueFilters {
  classId: string;
  assignmentId: string;
  status: 'all' | QueueSubmissionStatus;
  flaggedOnly: boolean;
}

const optionalTrimmedText = (maxLength: number, errorCode: string) =>
  z
    .union([z.string().max(maxLength + 200, errorCode), z.null()])
    .optional()
    .transform((value) => {
      if (typeof value !== 'string') {
        return undefined;
      }
      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : undefined;
    })
    .refine((value) => value === undefined || value.length <= maxLength, {
      message: errorCode,
    });

const nullablePatchTrimmedText = (maxLength: number, errorCode: string) =>
  z
    .union([z.string().max(maxLength + 200, errorCode), z.null()])
    .optional()
    .transform((value) => {
      if (value === undefined) {
        return undefined;
      }
      if (value === null) {
        return null;
      }
      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine(
      (value) =>
        value === undefined || value === null || value.length <= maxLength,
      {
        message: errorCode,
      },
    );

const optionalMinWordsSchema = z
  .union([
    z
      .number({ error: 'INVALID_WORD_RANGE' })
      .int('INVALID_WORD_RANGE')
      .min(0, 'INVALID_WORD_RANGE')
      .max(10_000, 'INVALID_WORD_RANGE'),
    z.null(),
  ])
  .optional()
  .transform((value) => (typeof value === 'number' ? value : undefined));

const optionalMaxWordsSchema = z
  .union([
    z
      .number({ error: 'INVALID_WORD_RANGE' })
      .int('INVALID_WORD_RANGE')
      .min(1, 'INVALID_WORD_RANGE')
      .max(20_000, 'INVALID_WORD_RANGE'),
    z.null(),
  ])
  .optional()
  .transform((value) => (typeof value === 'number' ? value : undefined));

const patchMinWordsSchema = z
  .union([
    z
      .number({ error: 'INVALID_WORD_RANGE' })
      .int('INVALID_WORD_RANGE')
      .min(0, 'INVALID_WORD_RANGE')
      .max(10_000, 'INVALID_WORD_RANGE'),
    z.null(),
  ])
  .optional();

const patchMaxWordsSchema = z
  .union([
    z
      .number({ error: 'INVALID_WORD_RANGE' })
      .int('INVALID_WORD_RANGE')
      .min(1, 'INVALID_WORD_RANGE')
      .max(20_000, 'INVALID_WORD_RANGE'),
    z.null(),
  ])
  .optional();

export interface UpdatePromptConfigInput {
  prompt?: string | null;
  instructions?: string | null;
  instructionsVi?: string | null;
  minWords?: number | null;
  maxWords?: number | null;
  aiInstantRelease?: boolean | null;
}

const optionalAiInstantReleaseSchema = z
  .union([z.boolean(), z.null()])
  .optional()
  .transform((value) => (typeof value === 'boolean' ? value : undefined));

const patchAiInstantReleaseSchema = z
  .union([z.boolean(), z.null()])
  .optional();

export const assignmentPromptConfigSchema = z
  .object({
    prompt: optionalTrimmedText(MAX_PROMPT_TEXT_LENGTH, 'INVALID_PROMPT'),
    instructions: optionalTrimmedText(
      MAX_INSTRUCTIONS_LENGTH,
      'INVALID_INSTRUCTIONS',
    ),
    instructionsVi: optionalTrimmedText(
      MAX_INSTRUCTIONS_LENGTH,
      'INVALID_INSTRUCTIONS',
    ),
    minWords: optionalMinWordsSchema,
    maxWords: optionalMaxWordsSchema,
    aiInstantRelease: optionalAiInstantReleaseSchema,
  })
  .superRefine((data, ctx) => {
    if (
      data.minWords !== undefined &&
      data.maxWords !== undefined &&
      data.minWords > data.maxWords
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxWords'],
        message: 'INVALID_WORD_RANGE',
      });
    }
  })
  .transform((data): AssignmentPromptConfig => {
    const cleaned: AssignmentPromptConfig = {};
    if (data.prompt !== undefined) {
      cleaned.prompt = data.prompt;
    }
    if (data.instructions !== undefined) {
      cleaned.instructions = data.instructions;
    }
    if (data.instructionsVi !== undefined) {
      cleaned.instructionsVi = data.instructionsVi;
    }
    if (data.minWords !== undefined) {
      cleaned.minWords = data.minWords;
    }
    if (data.maxWords !== undefined) {
      cleaned.maxWords = data.maxWords;
    }
    if (data.aiInstantRelease !== undefined) {
      cleaned.aiInstantRelease = data.aiInstantRelease;
    }
    return cleaned;
  });

export const updatePromptConfigSchema = z
  .object({
    prompt: nullablePatchTrimmedText(MAX_PROMPT_TEXT_LENGTH, 'INVALID_PROMPT'),
    instructions: nullablePatchTrimmedText(
      MAX_INSTRUCTIONS_LENGTH,
      'INVALID_INSTRUCTIONS',
    ),
    instructionsVi: nullablePatchTrimmedText(
      MAX_INSTRUCTIONS_LENGTH,
      'INVALID_INSTRUCTIONS',
    ),
    minWords: patchMinWordsSchema,
    maxWords: patchMaxWordsSchema,
    aiInstantRelease: patchAiInstantReleaseSchema,
  })
  .superRefine((data, ctx) => {
    if (
      typeof data.minWords === 'number' &&
      typeof data.maxWords === 'number' &&
      data.minWords > data.maxWords
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxWords'],
        message: 'INVALID_WORD_RANGE',
      });
    }
  })
  .transform((data): UpdatePromptConfigInput => {
    const patch: UpdatePromptConfigInput = {};
    if (data.prompt !== undefined) {
      patch.prompt = data.prompt;
    }
    if (data.instructions !== undefined) {
      patch.instructions = data.instructions;
    }
    if (data.instructionsVi !== undefined) {
      patch.instructionsVi = data.instructionsVi;
    }
    if (data.minWords !== undefined) {
      patch.minWords = data.minWords;
    }
    if (data.maxWords !== undefined) {
      patch.maxWords = data.maxWords;
    }
    if (data.aiInstantRelease !== undefined) {
      patch.aiInstantRelease = data.aiInstantRelease;
    }
    return patch;
  });

export function mergeAssignmentPromptConfig(
  existing: AssignmentPromptConfig,
  patch: UpdatePromptConfigInput,
): { ok: true; data: AssignmentPromptConfig } | { ok: false; code: 'INVALID_WORD_RANGE' } {
  const next: AssignmentPromptConfig = { ...existing };

  if (Object.hasOwn(patch, 'prompt')) {
    if (patch.prompt === null || patch.prompt === undefined) {
      delete next.prompt;
    } else {
      next.prompt = patch.prompt;
    }
  }
  if (Object.hasOwn(patch, 'instructions')) {
    if (patch.instructions === null || patch.instructions === undefined) {
      delete next.instructions;
    } else {
      next.instructions = patch.instructions;
    }
  }
  if (Object.hasOwn(patch, 'instructionsVi')) {
    if (patch.instructionsVi === null || patch.instructionsVi === undefined) {
      delete next.instructionsVi;
    } else {
      next.instructionsVi = patch.instructionsVi;
    }
  }
  if (Object.hasOwn(patch, 'minWords')) {
    if (patch.minWords === null || patch.minWords === undefined) {
      delete next.minWords;
    } else {
      next.minWords = patch.minWords;
    }
  }
  if (Object.hasOwn(patch, 'maxWords')) {
    if (patch.maxWords === null || patch.maxWords === undefined) {
      delete next.maxWords;
    } else {
      next.maxWords = patch.maxWords;
    }
  }
  if (Object.hasOwn(patch, 'aiInstantRelease')) {
    if (
      patch.aiInstantRelease === null ||
      patch.aiInstantRelease === undefined
    ) {
      delete next.aiInstantRelease;
    } else {
      next.aiInstantRelease = patch.aiInstantRelease;
    }
  }

  if (
    next.minWords !== undefined &&
    next.maxWords !== undefined &&
    next.minWords > next.maxWords
  ) {
    return { ok: false, code: 'INVALID_WORD_RANGE' };
  }

  return { ok: true, data: next };
}

const timeLimitSecSchema = z
  .union([
    z
      .number({ error: 'INVALID_TIME_LIMIT' })
      .int('INVALID_TIME_LIMIT')
      .min(MIN_TIME_LIMIT_SEC, 'INVALID_TIME_LIMIT')
      .max(MAX_TIME_LIMIT_SEC, 'INVALID_TIME_LIMIT'),
    z.null(),
  ])
  .optional();

const maxAttemptsSchema = z
  .number({ error: 'INVALID_MAX_ATTEMPTS' })
  .int('INVALID_MAX_ATTEMPTS')
  .min(MIN_MAX_ATTEMPTS, 'INVALID_MAX_ATTEMPTS')
  .max(MAX_MAX_ATTEMPTS, 'INVALID_MAX_ATTEMPTS')
  .optional();

const moduleTypeSchema = z
  .string()
  .trim()
  .min(1, 'INVALID_MODULE_TYPE')
  .max(MAX_MODULE_TYPE_LENGTH, 'INVALID_MODULE_TYPE')
  .optional();

export const createAssignmentSchema = z
  .object({
    classId: z.string({ error: 'CLASS_REQUIRED' }).trim().min(1, 'CLASS_REQUIRED'),
    rubricId: z
      .string({ error: 'RUBRIC_REQUIRED' })
      .trim()
      .min(1, 'RUBRIC_REQUIRED'),
    title: z
      .string({ error: 'INVALID_ASSIGNMENT_TITLE' })
      .trim()
      .min(2, 'INVALID_ASSIGNMENT_TITLE')
      .max(MAX_ASSIGNMENT_TITLE_LENGTH, 'INVALID_ASSIGNMENT_TITLE'),
    moduleType: moduleTypeSchema,
    promptConfig: assignmentPromptConfigSchema.optional().default({}),
    timeLimitSec: timeLimitSecSchema.default(null),
    allowRevision: z.boolean().optional().default(false),
    maxAttempts: maxAttemptsSchema,
    strictMode: z.boolean().optional().default(false),
    blockPaste: z.boolean().optional().default(false),
    status: z.enum(ASSIGNMENT_STATUSES).optional().default('open'),
  })
  .superRefine((data, ctx) => {
    if (!data.allowRevision) {
      if (data.maxAttempts !== undefined && data.maxAttempts > 1) {
        ctx.addIssue({
          code: 'custom',
          path: ['maxAttempts'],
          message: 'INVALID_MAX_ATTEMPTS',
        });
      }
    } else if (data.maxAttempts !== undefined && data.maxAttempts < 2) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxAttempts'],
        message: 'INVALID_MAX_ATTEMPTS',
      });
    }

    if (!data.strictMode && data.blockPaste) {
      ctx.addIssue({
        code: 'custom',
        path: ['blockPaste'],
        message: 'BLOCK_PASTE_REQUIRES_STRICT_MODE',
      });
    }
  })
  .transform((data) => ({
    classId: data.classId,
    rubricId: data.rubricId,
    title: data.title,
    moduleType: data.moduleType,
    promptConfig: data.promptConfig,
    timeLimitSec: data.timeLimitSec ?? null,
    allowRevision: data.allowRevision,
    maxAttempts: data.allowRevision ? (data.maxAttempts ?? 2) : 1,
    strictMode: data.strictMode,
    blockPaste: data.strictMode ? data.blockPaste : false,
    status: data.status,
  }));

export const updateAssignmentSchema = z
  .object({
    rubricId: z
      .string({ error: 'RUBRIC_REQUIRED' })
      .trim()
      .min(1, 'RUBRIC_REQUIRED')
      .optional(),
    title: z
      .string({ error: 'INVALID_ASSIGNMENT_TITLE' })
      .trim()
      .min(2, 'INVALID_ASSIGNMENT_TITLE')
      .max(MAX_ASSIGNMENT_TITLE_LENGTH, 'INVALID_ASSIGNMENT_TITLE')
      .optional(),
    moduleType: moduleTypeSchema,
    promptConfig: updatePromptConfigSchema.optional(),
    timeLimitSec: timeLimitSecSchema,
    allowRevision: z.boolean().optional(),
    maxAttempts: maxAttemptsSchema,
    strictMode: z.boolean().optional(),
    blockPaste: z.boolean().optional(),
    status: z.enum(ASSIGNMENT_STATUSES).optional(),
  })
  .refine(
    (data) =>
      data.rubricId !== undefined ||
      data.title !== undefined ||
      data.moduleType !== undefined ||
      data.promptConfig !== undefined ||
      data.timeLimitSec !== undefined ||
      data.allowRevision !== undefined ||
      data.maxAttempts !== undefined ||
      data.strictMode !== undefined ||
      data.blockPaste !== undefined ||
      data.status !== undefined,
    { message: 'EMPTY_UPDATE' },
  )
  .superRefine((data, ctx) => {
    if (data.allowRevision === false && data.maxAttempts !== undefined && data.maxAttempts > 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxAttempts'],
        message: 'INVALID_MAX_ATTEMPTS',
      });
    }
    if (data.allowRevision === true && data.maxAttempts !== undefined && data.maxAttempts < 2) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxAttempts'],
        message: 'INVALID_MAX_ATTEMPTS',
      });
    }
    if (data.strictMode === false && data.blockPaste === true) {
      ctx.addIssue({
        code: 'custom',
        path: ['blockPaste'],
        message: 'BLOCK_PASTE_REQUIRES_STRICT_MODE',
      });
    }
  });

export type CreateAssignmentInput = z.infer<typeof createAssignmentSchema>;
export type UpdateAssignmentInput = z.infer<typeof updateAssignmentSchema>;

export function isQueueSubmissionStatus(
  value: unknown,
): value is QueueSubmissionStatus {
  return (
    typeof value === 'string' &&
    (QUEUE_SUBMISSION_STATUSES as readonly string[]).includes(value)
  );
}

export function isAssignmentStatus(value: unknown): value is AssignmentStatus {
  return (
    typeof value === 'string' &&
    (ASSIGNMENT_STATUSES as readonly string[]).includes(value)
  );
}

export function sanitizeTelemetrySummary(
  raw: unknown,
): SubmissionTelemetrySummary {
  if (!raw || typeof raw !== 'object') {
    return { tabSwitches: 0, pasteCount: 0, blockedPasteCount: 0 };
  }

  const record = raw as {
    tabSwitches?: unknown;
    pasteEvents?: unknown;
  };

  const tabSwitches =
    typeof record.tabSwitches === 'number' &&
    Number.isFinite(record.tabSwitches) &&
    record.tabSwitches >= 0
      ? Math.floor(record.tabSwitches)
      : 0;

  let pasteCount = 0;
  let blockedPasteCount = 0;

  if (Array.isArray(record.pasteEvents)) {
    for (const event of record.pasteEvents) {
      if (!event || typeof event !== 'object') {
        continue;
      }
      pasteCount += 1;
      if ((event as { blocked?: unknown }).blocked === true) {
        blockedPasteCount += 1;
      }
    }
  }

  return {
    tabSwitches,
    pasteCount,
    blockedPasteCount,
  };
}

const QUEUE_STATUS_PRIORITY: Record<QueueSubmissionStatus, number> = {
  submitted: 0,
  ai_graded: 1,
  teacher_reviewed: 2,
  released: 3,
};

function parseTimestamp(iso: string | null | undefined): number | null {
  if (!iso) {
    return null;
  }
  const time = Date.parse(iso);
  return Number.isFinite(time) ? time : null;
}

/**
 * Sorts submissions with pending items first (`submitted` -> `ai_graded` FIFO by submittedAt),
 * followed by `teacher_reviewed` and `released` newest-first.
 * Items missing a valid `submittedAt` always sort last within their status tier.
 */
export function sortGradingQueue(
  items: readonly GradingQueueItem[],
): GradingQueueItem[] {
  return [...items].sort((a, b) => {
    const priorityDiff =
      QUEUE_STATUS_PRIORITY[a.status] - QUEUE_STATUS_PRIORITY[b.status];
    if (priorityDiff !== 0) {
      return priorityDiff;
    }

    const isPending = a.status === 'submitted' || a.status === 'ai_graded';
    const rawTimeA = parseTimestamp(a.submittedAt);
    const rawTimeB = parseTimestamp(b.submittedAt);
    const timeA =
      rawTimeA ??
      (isPending ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY);
    const timeB =
      rawTimeB ??
      (isPending ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY);
    if (timeA !== timeB) {
      return isPending ? timeA - timeB : timeB - timeA;
    }

    if (a.attemptNo !== b.attemptNo) {
      return a.attemptNo - b.attemptNo;
    }

    return a.submissionId.localeCompare(b.submissionId);
  });
}

export function filterGradingQueue(
  items: readonly GradingQueueItem[],
  filters: GradingQueueFilters,
): GradingQueueItem[] {
  return items.filter((item) => {
    if (filters.classId !== 'all' && item.classId !== filters.classId) {
      return false;
    }
    if (
      filters.assignmentId !== 'all' &&
      item.assignmentId !== filters.assignmentId
    ) {
      return false;
    }
    if (filters.status !== 'all' && item.status !== filters.status) {
      return false;
    }
    if (filters.flaggedOnly && !item.isFlagged) {
      return false;
    }
    return true;
  });
}

export function isUngradedQueueStatus(status: SubmissionStatus): boolean {
  return status === 'submitted' || status === 'ai_graded';
}

export function findNextUngradedSubmission(
  items: readonly GradingQueueItem[],
): GradingQueueItem | null {
  const ungraded = items.filter((item) => isUngradedQueueStatus(item.status));
  if (ungraded.length === 0) {
    return null;
  }
  const sorted = sortGradingQueue(ungraded);
  return sorted[0] ?? null;
}

export function summarizeGradingQueue(
  items: readonly GradingQueueItem[],
): GradingQueueSummary {
  let submitted = 0;
  let aiGraded = 0;
  let teacherReviewed = 0;
  let released = 0;
  let flagged = 0;

  for (const item of items) {
    switch (item.status) {
      case 'submitted':
        submitted += 1;
        break;
      case 'ai_graded':
        aiGraded += 1;
        break;
      case 'teacher_reviewed':
        teacherReviewed += 1;
        break;
      case 'released':
        released += 1;
        break;
    }
    if (item.isFlagged) {
      flagged += 1;
    }
  }

  return {
    total: items.length,
    submitted,
    aiGraded,
    teacherReviewed,
    released,
    pendingReview: submitted + aiGraded,
    flagged,
  };
}

export function mapAssignmentApiErrorToMessageKey(
  errorCode?: string | null,
): MessageKey {
  switch (errorCode) {
    case 'CLASS_REQUIRED':
    case 'CLASS_NOT_FOUND':
      return 'grading.error.classNotFound';
    case 'RUBRIC_REQUIRED':
    case 'RUBRIC_NOT_FOUND':
      return 'grading.error.rubricNotFound';
    case 'ASSIGNMENT_NOT_FOUND':
      return 'grading.error.assignmentNotFound';
    case 'INVALID_ASSIGNMENT_TITLE':
      return 'grading.error.invalidTitle';
    case 'INVALID_TIME_LIMIT':
      return 'grading.error.invalidTimeLimit';
    case 'INVALID_MAX_ATTEMPTS':
      return 'grading.error.invalidMaxAttempts';
    case 'BLOCK_PASTE_REQUIRES_STRICT_MODE':
      return 'grading.error.blockPasteRequiresStrict';
    case 'INVALID_WORD_RANGE':
      return 'grading.error.invalidWordRange';
    case 'FORBIDDEN':
    case 'FORBIDDEN_ORIGIN':
      return 'grading.error.forbidden';
    case 'UNAUTHORIZED':
      return 'grading.error.unauthorized';
    case 'VALIDATION_ERROR':
    case 'INVALID_JSON':
    case 'INVALID_PROMPT':
    case 'INVALID_INSTRUCTIONS':
    case 'INVALID_MODULE_TYPE':
    case 'EMPTY_UPDATE':
      return 'grading.error.validation';
    case 'DATABASE_UNAVAILABLE':
      return 'grading.error.database';
    default:
      return 'grading.error.generic';
  }
}
