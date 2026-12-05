import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { MessageKey } from '@/lib/i18n/messages';

export const DEFAULT_AI_DAILY_QUOTA = 5;
export const MAX_AI_DAILY_QUOTA = 100;

export const CLASS_CODE_REGEX = /^[A-Z0-9][A-Z0-9_-]{1,31}$/;
export const JOIN_CODE_REGEX = /^[A-Z0-9][A-Z0-9-]{2,22}[A-Z0-9]$/;
export const STUDENT_CODE_IN_CLASS_REGEX = /^[A-Z0-9][A-Z0-9_.-]{0,31}$/;

const JOIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function normalizeClassCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function normalizeJoinCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function normalizeStudentCodeInClass(raw: string): string {
  return raw.trim().toUpperCase();
}

/**
 * Generates an 8-character unambiguous uppercase join code formatted as XXXX-XXXX.
 * Alphabet length is 32, so (byte & 31) maps uniformly with zero modulo bias.
 */
export function generateJoinCode(): string {
  const bytes = randomBytes(8);
  let raw = '';
  for (let i = 0; i < 8; i++) {
    raw += JOIN_CODE_ALPHABET[bytes[i] & 31];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

const optionalJoinCodeSchema = z
  .string()
  .trim()
  .optional()
  .transform((value) => {
    if (!value || value.length === 0) {
      return undefined;
    }
    return normalizeJoinCode(value);
  })
  .refine((value) => value === undefined || JOIN_CODE_REGEX.test(value), {
    message: 'INVALID_JOIN_CODE',
  });

export const createClassSchema = z.object({
  courseId: z.string().trim().min(1, 'COURSE_REQUIRED'),
  code: z
    .string()
    .trim()
    .transform(normalizeClassCode)
    .refine((value) => CLASS_CODE_REGEX.test(value), {
      message: 'INVALID_CLASS_CODE',
    }),
  name: z.string().trim().min(2, 'INVALID_CLASS_NAME').max(120, 'INVALID_CLASS_NAME'),
  term: z.string().trim().max(60, 'INVALID_TERM').optional().default(''),
  aiDailyQuota: z
    .number()
    .int('INVALID_QUOTA')
    .min(0, 'INVALID_QUOTA')
    .max(MAX_AI_DAILY_QUOTA, 'INVALID_QUOTA')
    .optional()
    .default(DEFAULT_AI_DAILY_QUOTA),
  isActive: z.boolean().optional().default(true),
  joinCode: optionalJoinCodeSchema,
  teacherIds: z
    .array(z.string().trim().min(1))
    .optional()
    .default([])
    .transform((ids) => [...new Set(ids)]),
});

export const updateClassSchema = z
  .object({
    courseId: z.string().trim().min(1, 'COURSE_REQUIRED').optional(),
    code: z
      .string()
      .trim()
      .transform(normalizeClassCode)
      .refine((value) => CLASS_CODE_REGEX.test(value), {
        message: 'INVALID_CLASS_CODE',
      })
      .optional(),
    name: z
      .string()
      .trim()
      .min(2, 'INVALID_CLASS_NAME')
      .max(120, 'INVALID_CLASS_NAME')
      .optional(),
    term: z.string().trim().max(60, 'INVALID_TERM').optional(),
    aiDailyQuota: z
      .number()
      .int('INVALID_QUOTA')
      .min(0, 'INVALID_QUOTA')
      .max(MAX_AI_DAILY_QUOTA, 'INVALID_QUOTA')
      .optional(),
    isActive: z.boolean().optional(),
    joinCode: z
      .string()
      .trim()
      .transform(normalizeJoinCode)
      .refine((value) => JOIN_CODE_REGEX.test(value), {
        message: 'INVALID_JOIN_CODE',
      })
      .optional(),
    rotateJoinCode: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.courseId !== undefined ||
      data.code !== undefined ||
      data.name !== undefined ||
      data.term !== undefined ||
      data.aiDailyQuota !== undefined ||
      data.isActive !== undefined ||
      data.joinCode !== undefined ||
      data.rotateJoinCode === true,
    { message: 'EMPTY_UPDATE' },
  )
  .refine(
    (data) => !(data.joinCode !== undefined && data.rotateJoinCode === true),
    {
      path: ['rotateJoinCode'],
      message: 'CONFLICTING_JOIN_CODE_UPDATE',
    },
  );

export const assignTeacherSchema = z.object({
  teacherId: z.string().trim().min(1, 'TEACHER_REQUIRED'),
});

export const joinClassSchema = z.object({
  joinCode: z
    .string()
    .trim()
    .min(1, 'JOIN_CODE_REQUIRED')
    .transform(normalizeJoinCode)
    .refine((value) => JOIN_CODE_REGEX.test(value), {
      message: 'INVALID_JOIN_CODE',
    }),
  studentCodeInClass: z
    .string()
    .trim()
    .min(1, 'STUDENT_CODE_REQUIRED')
    .transform(normalizeStudentCodeInClass)
    .refine((value) => STUDENT_CODE_IN_CLASS_REGEX.test(value), {
      message: 'INVALID_STUDENT_CODE',
    }),
});

export type CreateClassInput = z.infer<typeof createClassSchema>;
export type UpdateClassInput = z.infer<typeof updateClassSchema>;
export type JoinClassInput = z.infer<typeof joinClassSchema>;

export interface PgErrorDetails {
  code?: string;
  constraint?: string;
}

export function extractPgError(error: unknown): PgErrorDetails {
  if (!error || typeof error !== 'object') {
    return {};
  }

  const record = error as {
    code?: unknown;
    constraint?: unknown;
    cause?: unknown;
  };

  if (typeof record.code === 'string') {
    return {
      code: record.code,
      constraint:
        typeof record.constraint === 'string' ? record.constraint : undefined,
    };
  }

  if (record.cause && typeof record.cause === 'object') {
    const cause = record.cause as { code?: unknown; constraint?: unknown };
    if (typeof cause.code === 'string') {
      return {
        code: cause.code,
        constraint:
          typeof cause.constraint === 'string' ? cause.constraint : undefined,
      };
    }
  }

  return {};
}

export function mapPgUniqueErrorCode(
  error: unknown,
): 'CLASS_CODE_TAKEN' | 'JOIN_CODE_TAKEN' | 'CONFLICT' | null {
  const details = extractPgError(error);
  if (details.code !== '23505') {
    return null;
  }

  const constraint = details.constraint?.toLowerCase() ?? '';
  if (constraint.includes('join_code')) {
    return 'JOIN_CODE_TAKEN';
  }
  if (constraint.includes('code')) {
    return 'CLASS_CODE_TAKEN';
  }
  return 'CONFLICT';
}

export function mapClassApiErrorToMessageKey(
  errorCode?: string | null,
): MessageKey {
  switch (errorCode) {
    case 'CLASS_CODE_TAKEN':
      return 'classes.error.classCodeTaken';
    case 'JOIN_CODE_TAKEN':
      return 'classes.error.joinCodeTaken';
    case 'COURSE_NOT_FOUND':
      return 'classes.error.courseNotFound';
    case 'INVALID_TEACHER':
      return 'classes.error.invalidTeacher';
    case 'CLASS_NOT_FOUND':
      return 'classes.error.classNotFound';
    case 'VALIDATION_ERROR':
      return 'classes.error.validation';
    default:
      return 'classes.error.generic';
  }
}

export function mapJoinApiErrorToMessageKey(
  errorCode?: string | null,
): MessageKey {
  switch (errorCode) {
    case 'JOIN_CODE_REQUIRED':
      return 'profile.joinError.joinCodeRequired';
    case 'INVALID_JOIN_CODE':
      return 'profile.joinError.invalidJoinCode';
    case 'STUDENT_CODE_REQUIRED':
      return 'profile.joinError.studentCodeRequired';
    case 'INVALID_STUDENT_CODE':
      return 'profile.joinError.invalidStudentCode';
    case 'JOIN_CODE_NOT_FOUND':
      return 'profile.joinError.notFound';
    case 'CLASS_INACTIVE':
      return 'profile.joinError.classInactive';
    case 'ALREADY_ENROLLED':
      return 'profile.joinError.alreadyEnrolled';
    case 'ALREADY_ENROLLED_IN_COURSE':
      return 'profile.joinError.alreadyEnrolledInCourse';
    case 'VALIDATION_ERROR':
      return 'profile.joinError.validation';
    default:
      return 'profile.joinError.generic';
  }
}
