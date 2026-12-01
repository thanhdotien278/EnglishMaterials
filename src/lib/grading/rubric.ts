import { z } from 'zod';
import {
  RUBRIC_ERROR_COLORS,
  type AssignmentPromptConfig,
  type AssignmentStatus,
  type CriterionScore,
  type GraderType,
  type InlineAnnotation,
  type RubricCriterion,
  type RubricErrorCode,
  type RubricErrorColor,
  type SubmissionContent,
  type SubmissionPasteEvent,
  type SubmissionStatus,
  type SubmissionTelemetry,
} from '@/db/schema/lms';

export { RUBRIC_ERROR_COLORS };

export type {
  AssignmentPromptConfig,
  AssignmentStatus,
  CriterionScore,
  GraderType,
  InlineAnnotation,
  RubricCriterion,
  RubricErrorCode,
  RubricErrorColor,
  SubmissionContent,
  SubmissionPasteEvent,
  SubmissionStatus,
  SubmissionTelemetry,
};

/** Maximum representable score for PostgreSQL numeric(5, 2). */
export const MAX_RUBRIC_SCORE = 999.99;

export interface RubricDefinition {
  id: string;
  code: string;
  title: string;
  maxScore: number;
  criteria: readonly RubricCriterion[];
  errorCodes: readonly RubricErrorCode[];
  aiSystemPrompt: string;
}

export interface GradingValidationIssue {
  code: string;
  path: string;
  message: string;
}

export type CriteriaValidationResult =
  | {
      ok: true;
      criteriaScores: CriterionScore[];
      totalScore: number;
      maxScore: number;
    }
  | {
      ok: false;
      errors: GradingValidationIssue[];
    };

export type InlineAnnotationsValidationResult =
  | {
      ok: true;
      inlineAnnotations: InlineAnnotation[];
    }
  | {
      ok: false;
      errors: GradingValidationIssue[];
    };

export interface ValidateInlineAnnotationsOptions {
  text?: string;
  rubric?: Pick<RubricDefinition, 'errorCodes'>;
}

export interface ValidatedGradePayload {
  criteriaScores: CriterionScore[];
  inlineAnnotations: InlineAnnotation[];
  totalScore: number;
  maxScore: number;
  modelRewrite: string;
  overallFeedback: string;
}

export type GradePayloadValidationResult =
  | {
      ok: true;
      data: ValidatedGradePayload;
    }
  | {
      ok: false;
      errors: GradingValidationIssue[];
    };

export const rubricCriterionSchema = z.object({
  key: z.string().trim().min(1),
  label: z.string().trim().min(1),
  labelVi: z.string().trim().min(1),
  max: z.number().finite().positive().max(MAX_RUBRIC_SCORE),
  description: z.string().trim().min(1),
  descriptionVi: z.string().trim().min(1),
});

export const rubricErrorCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1)
    .regex(/^[A-Z0-9_]+$/, 'Error code must be uppercase alphanumeric'),
  label: z.string().trim().min(1),
  labelVi: z.string().trim().min(1),
  description: z.string().trim().min(1),
  descriptionVi: z.string().trim().min(1),
  color: z.enum(RUBRIC_ERROR_COLORS),
});

export const criterionScoreSchema = z.object({
  key: z.string().trim().min(1, 'CRITERION_KEY_REQUIRED'),
  label: z.string().trim().min(1, 'CRITERION_LABEL_REQUIRED'),
  score: z.number().finite('SCORE_NOT_FINITE'),
  max: z
    .number()
    .finite('MAX_SCORE_NOT_FINITE')
    .positive('MAX_SCORE_POSITIVE')
    .max(MAX_RUBRIC_SCORE, 'MAX_SCORE_OVERFLOW'),
  comment: z.string().optional().default(''),
});

export const inlineAnnotationSchema = z
  .object({
    id: z.string().trim().min(1, 'ANNOTATION_ID_REQUIRED'),
    start: z
      .number()
      .int('OFFSET_MUST_BE_INTEGER')
      .min(0, 'START_OFFSET_NEGATIVE'),
    end: z.number().int('OFFSET_MUST_BE_INTEGER').min(1, 'END_OFFSET_POSITIVE'),
    quote: z.string().min(1, 'QUOTE_REQUIRED'),
    errorCode: z.string().trim().min(1, 'ERROR_CODE_REQUIRED'),
    comment: z.string().trim().min(1, 'COMMENT_REQUIRED'),
    suggestion: z.string().optional().default(''),
  })
  .refine((ann) => ann.start < ann.end, {
    path: ['end'],
    message: 'INVALID_OFFSET_RANGE',
  });

export const submissionTelemetrySchema = z.object({
  tabSwitches: z.number().int().min(0),
  pasteEvents: z.array(
    z.object({
      at: z.iso.datetime({ offset: true }),
      chars: z.number().int().min(0),
      blocked: z.boolean(),
    }),
  ),
});

export const gradePayloadSchema = z.object({
  criteriaScores: z.array(criterionScoreSchema),
  inlineAnnotations: z.array(inlineAnnotationSchema).default([]),
  modelRewrite: z.string().trim().default(''),
  overallFeedback: z.string().trim().default(''),
});

function isHighSurrogate(codeUnit: number): boolean {
  return codeUnit >= 0xd800 && codeUnit <= 0xdbff;
}

function isLowSurrogate(codeUnit: number): boolean {
  return codeUnit >= 0xdc00 && codeUnit <= 0xdfff;
}

function hasLoneSurrogate(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (isHighSurrogate(code)) {
      if (i + 1 >= value.length || !isLowSurrogate(value.charCodeAt(i + 1))) {
        return true;
      }
      i += 1;
    } else if (isLowSurrogate(code)) {
      return true;
    }
  }
  return false;
}

function splitsSurrogatePair(text: string, offset: number): boolean {
  return (
    offset > 0 &&
    offset < text.length &&
    isHighSurrogate(text.charCodeAt(offset - 1)) &&
    isLowSurrogate(text.charCodeAt(offset))
  );
}

/**
 * Rounds decimal scores symmetrically (half away from zero) to avoid IEEE 754 drift (e.g. 0.1 + 0.2, ±1.005).
 */
export function roundScore(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) {
    throw new RangeError('Score value must be a finite number');
  }
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 10) {
    throw new RangeError('Decimals must be an integer between 0 and 10');
  }
  const factor = 10 ** decimals;
  const scaledRaw = value * factor;
  if (!Number.isFinite(scaledRaw)) {
    throw new RangeError('Score value overflows rounding precision');
  }
  const sign = value < 0 ? -1 : 1;
  const scaled = Math.round(Number(Math.abs(scaledRaw).toPrecision(12)));
  const rounded = (sign * scaled) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Computes total score from criterion scores using IEEE 754-safe decimal addition.
 */
export function calculateTotalScore(
  criteriaScores: readonly Pick<CriterionScore, 'score'>[],
): number {
  const total = criteriaScores.reduce((sum, item) => {
    if (!Number.isFinite(item.score)) {
      throw new RangeError('Criterion score must be a finite number');
    }
    return sum + item.score;
  }, 0);

  return roundScore(total, 2);
}

function formatZodIssues(
  issues: readonly z.core.$ZodIssue[],
  prefix: string,
): GradingValidationIssue[] {
  return issues.map((issue) => ({
    code: 'SCHEMA_INVALID',
    path:
      issue.path.length > 0
        ? `${prefix}.${issue.path.map(String).join('.')}`
        : prefix,
    message: issue.message,
  }));
}

/**
 * Validates criterion-level scores against a rubric definition and calculates total_score.
 */
export function validateCriteriaScores(
  rubric: Pick<RubricDefinition, 'maxScore' | 'criteria'>,
  input: unknown,
): CriteriaValidationResult {
  const rubricErrors: GradingValidationIssue[] = [];
  if (
    !Number.isFinite(rubric.maxScore) ||
    rubric.maxScore <= 0 ||
    rubric.maxScore > MAX_RUBRIC_SCORE
  ) {
    rubricErrors.push({
      code: 'INVALID_RUBRIC',
      path: 'rubric.maxScore',
      message: `Rubric maxScore must be in (0, ${MAX_RUBRIC_SCORE}].`,
    });
  }

  const criterionMap = new Map<string, RubricCriterion>();
  if (!Array.isArray(rubric.criteria) || rubric.criteria.length === 0) {
    rubricErrors.push({
      code: 'INVALID_RUBRIC',
      path: 'rubric.criteria',
      message: 'Rubric must define at least one criterion.',
    });
  } else {
    rubric.criteria.forEach((criterion, index) => {
      if (!criterion.key || criterion.key.trim().length === 0) {
        rubricErrors.push({
          code: 'INVALID_RUBRIC',
          path: `rubric.criteria.${index}.key`,
          message: 'Rubric criterion key must be non-empty.',
        });
        return;
      }
      if (criterionMap.has(criterion.key)) {
        rubricErrors.push({
          code: 'INVALID_RUBRIC',
          path: `rubric.criteria.${index}.key`,
          message: `Rubric contains duplicate criterion key "${criterion.key}".`,
        });
        return;
      }
      if (
        !Number.isFinite(criterion.max) ||
        criterion.max <= 0 ||
        criterion.max > MAX_RUBRIC_SCORE
      ) {
        rubricErrors.push({
          code: 'INVALID_RUBRIC',
          path: `rubric.criteria.${index}.max`,
          message: `Rubric criterion "${criterion.key}" max must be in (0, ${MAX_RUBRIC_SCORE}].`,
        });
        return;
      }
      criterionMap.set(criterion.key, criterion);
    });
  }

  if (rubricErrors.length > 0) {
    return { ok: false, errors: rubricErrors };
  }

  const parsed = z.array(criterionScoreSchema).safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      errors: formatZodIssues(parsed.error.issues, 'criteriaScores'),
    };
  }

  const errors: GradingValidationIssue[] = [];
  const seenKeys = new Set<string>();
  const normalizedByKey = new Map<string, CriterionScore>();
  let hasOutOfRange = false;

  parsed.data.forEach((item, index) => {
    const path = `criteriaScores.${index}`;

    if (seenKeys.has(item.key)) {
      errors.push({
        code: 'DUPLICATE_CRITERION',
        path: `${path}.key`,
        message: `Duplicate criterion key "${item.key}".`,
      });
      return;
    }
    seenKeys.add(item.key);

    const rubricCriterion = criterionMap.get(item.key);
    if (!rubricCriterion) {
      errors.push({
        code: 'UNKNOWN_CRITERION',
        path: `${path}.key`,
        message: `Criterion "${item.key}" does not exist in rubric.`,
      });
      return;
    }

    const expectedMax = roundScore(rubricCriterion.max, 2);
    if (item.max !== expectedMax) {
      errors.push({
        code: 'MAX_MISMATCH',
        path: `${path}.max`,
        message: `Criterion "${item.key}" max must be ${expectedMax}, received ${item.max}.`,
      });
    }

    if (item.score < 0 || item.score > expectedMax) {
      hasOutOfRange = true;
      errors.push({
        code: 'SCORE_OUT_OF_RANGE',
        path: `${path}.score`,
        message: `Criterion "${item.key}" score must be between 0 and ${expectedMax}.`,
      });
      return;
    }

    const score = roundScore(item.score, 2);

    normalizedByKey.set(item.key, {
      key: item.key,
      label: item.label,
      score,
      max: expectedMax,
      comment: item.comment.trim(),
    });
  });

  const normalized: CriterionScore[] = [];
  for (const criterion of rubric.criteria) {
    if (!seenKeys.has(criterion.key)) {
      errors.push({
        code: 'MISSING_CRITERION',
        path: 'criteriaScores',
        message: `Missing required criterion "${criterion.key}".`,
      });
    } else {
      const entry = normalizedByKey.get(criterion.key);
      if (entry) {
        normalized.push(entry);
      }
    }
  }

  const maxScore = roundScore(rubric.maxScore, 2);
  const totalScore = calculateTotalScore(normalized);

  if (!hasOutOfRange && totalScore > maxScore) {
    errors.push({
      code: 'TOTAL_EXCEEDS_MAX',
      path: 'criteriaScores',
      message: `Total score ${totalScore} exceeds rubric max_score ${maxScore}.`,
    });
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    criteriaScores: normalized,
    totalScore,
    maxScore,
  };
}

/**
 * Validates inline text-span annotations against bounds, UTF-16 surrogate boundaries, submitted text slice, and rubric error codes.
 */
export function validateInlineAnnotations(
  input: unknown,
  options: ValidateInlineAnnotationsOptions = {},
): InlineAnnotationsValidationResult {
  const parsed = z.array(inlineAnnotationSchema).safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      errors: formatZodIssues(parsed.error.issues, 'inlineAnnotations'),
    };
  }

  const errors: GradingValidationIssue[] = [];
  const seenIds = new Set<string>();
  const allowedErrorCodes = options.rubric
    ? new Set(options.rubric.errorCodes.map((ec) => ec.code))
    : null;

  parsed.data.forEach((ann, index) => {
    const path = `inlineAnnotations.${index}`;

    if (seenIds.has(ann.id)) {
      errors.push({
        code: 'DUPLICATE_ANNOTATION_ID',
        path: `${path}.id`,
        message: `Duplicate annotation id "${ann.id}".`,
      });
    } else {
      seenIds.add(ann.id);
    }

    if (allowedErrorCodes && !allowedErrorCodes.has(ann.errorCode)) {
      errors.push({
        code: 'INVALID_ERROR_CODE',
        path: `${path}.errorCode`,
        message: `Error code "${ann.errorCode}" is not defined in rubric.`,
      });
    }

    if (hasLoneSurrogate(ann.quote)) {
      errors.push({
        code: 'INVALID_UNICODE_BOUNDARY',
        path: `${path}.quote`,
        message: 'Quote contains an unpaired UTF-16 surrogate code unit.',
      });
    }

    if (typeof options.text === 'string') {
      if (ann.end > options.text.length) {
        errors.push({
          code: 'OFFSET_OUT_OF_BOUNDS',
          path: `${path}.end`,
          message: `Annotation end offset ${ann.end} exceeds text length ${options.text.length}.`,
        });
      } else if (
        splitsSurrogatePair(options.text, ann.start) ||
        splitsSurrogatePair(options.text, ann.end)
      ) {
        errors.push({
          code: 'INVALID_UNICODE_BOUNDARY',
          path: `${path}.start`,
          message: `Annotation span [${ann.start}, ${ann.end}) splits a UTF-16 surrogate pair.`,
        });
      } else {
        const sliced = options.text.slice(ann.start, ann.end);
        if (sliced !== ann.quote) {
          errors.push({
            code: 'QUOTE_MISMATCH',
            path: `${path}.quote`,
            message: `Quote "${ann.quote}" does not match text slice "${sliced}" at [${ann.start}, ${ann.end}).`,
          });
        }
      }
    } else if (ann.quote.length !== ann.end - ann.start) {
      errors.push({
        code: 'QUOTE_LENGTH_MISMATCH',
        path: `${path}.quote`,
        message: `Quote length (${ann.quote.length}) must match span length (${ann.end - ann.start}).`,
      });
    }
  });

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    inlineAnnotations: parsed.data,
  };
}

function readOwnGradeField(
  record: Record<string, unknown>,
  camelKey: string,
  snakeKey: string,
  errors: GradingValidationIssue[],
): unknown {
  const hasCamel = Object.hasOwn(record, camelKey);
  const hasSnake = Object.hasOwn(record, snakeKey);

  if (hasCamel && hasSnake) {
    errors.push({
      code: 'SCHEMA_INVALID',
      path: camelKey,
      message: `Payload must not specify both "${camelKey}" and "${snakeKey}".`,
    });
    return undefined;
  }

  if (hasCamel) {
    return record[camelKey];
  }
  if (hasSnake) {
    return record[snakeKey];
  }
  return undefined;
}

/**
 * Unified validator for manual teacher grades and AI pre-grades (NFR4).
 * Accepts both camelCase TypeScript payloads and snake_case DB/AI contract keys.
 */
export function validateGradePayload(
  rubric: Pick<RubricDefinition, 'maxScore' | 'criteria' | 'errorCodes'>,
  input: unknown,
  options: { text?: string } = {},
): GradePayloadValidationResult {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {
      ok: false,
      errors: [
        {
          code: 'SCHEMA_INVALID',
          path: 'grade',
          message: 'Grade payload must be an object.',
        },
      ],
    };
  }

  const record = input as Record<string, unknown>;
  const errors: GradingValidationIssue[] = [];

  const criteriaRaw = readOwnGradeField(
    record,
    'criteriaScores',
    'criteria_scores',
    errors,
  );
  const annotationsRaw = readOwnGradeField(
    record,
    'inlineAnnotations',
    'inline_annotations',
    errors,
  );
  const modelRewriteRaw = readOwnGradeField(
    record,
    'modelRewrite',
    'model_rewrite',
    errors,
  );
  const overallFeedbackRaw = readOwnGradeField(
    record,
    'overallFeedback',
    'overall_feedback',
    errors,
  );

  const criteriaResult = validateCriteriaScores(rubric, criteriaRaw);
  if (!criteriaResult.ok) {
    errors.push(...criteriaResult.errors);
  }

  const annotationsResult = validateInlineAnnotations(
    annotationsRaw === undefined ? [] : annotationsRaw,
    {
      text: options.text,
      rubric,
    },
  );
  if (!annotationsResult.ok) {
    errors.push(...annotationsResult.errors);
  }

  const modelRewriteValue = modelRewriteRaw === undefined ? '' : modelRewriteRaw;
  const overallFeedbackValue =
    overallFeedbackRaw === undefined ? '' : overallFeedbackRaw;

  if (typeof modelRewriteValue !== 'string') {
    errors.push({
      code: 'SCHEMA_INVALID',
      path: 'modelRewrite',
      message: 'modelRewrite must be a string.',
    });
  }
  if (typeof overallFeedbackValue !== 'string') {
    errors.push({
      code: 'SCHEMA_INVALID',
      path: 'overallFeedback',
      message: 'overallFeedback must be a string.',
    });
  }

  if (errors.length > 0 || !criteriaResult.ok || !annotationsResult.ok) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      criteriaScores: criteriaResult.criteriaScores,
      inlineAnnotations: annotationsResult.inlineAnnotations,
      totalScore: criteriaResult.totalScore,
      maxScore: criteriaResult.maxScore,
      modelRewrite: (modelRewriteValue as string).trim(),
      overallFeedback: (overallFeedbackValue as string).trim(),
    },
  };
}
