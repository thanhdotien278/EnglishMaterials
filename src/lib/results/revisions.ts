import { z } from 'zod';
import { roundScore, type CriterionScore } from '@/lib/grading/rubric';
import type { MessageKey } from '@/lib/i18n/messages';

export const MAX_REVISION_TEXT_LENGTH = 50_000;
export const MAX_REVISION_TITLE_LENGTH = 200;

export const KNOWN_REVISION_VALIDATION_CODES = new Set([
  'REVISION_TEXT_REQUIRED',
  'REVISION_TEXT_TOO_LONG',
  'REVISION_TITLE_TOO_LONG',
] as const);

const PROTOTYPE_POLLUTION_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

export type DeltaDirection = 'up' | 'down' | 'same';

export interface GradeScoreSnapshot {
  totalScore: number;
  maxScore: number;
  criteriaScores: readonly CriterionScore[];
}

export interface CriterionProgression {
  key: string;
  label: string;
  currentScore: number;
  previousScore: number;
  max: number;
  delta: number;
  formattedDelta: string;
  direction: DeltaDirection;
}

export interface AttemptProgression {
  currentTotalScore: number;
  previousTotalScore: number;
  maxScore: number;
  totalDelta: number;
  formattedTotalDelta: string;
  direction: DeltaDirection;
  criteria: Record<string, CriterionProgression>;
}

/**
 * Counts words cleanly across English and Unicode text.
 */
export function countWords(text: string): number {
  if (typeof text !== 'string') {
    return 0;
  }
  const trimmed = text.trim();
  if (!trimmed) {
    return 0;
  }
  return trimmed.split(/\s+/).filter(Boolean).length;
}

/**
 * Formats a score delta with explicit sign and IEEE-754-safe rounding:
 * e.g. 0 -> "0.0", 1 -> "+1.0", 0.5 -> "+0.5", -0.25 -> "-0.25".
 */
export function formatScoreDelta(delta: number): string {
  if (!Number.isFinite(delta)) {
    return '0.0';
  }
  const rounded = roundScore(delta, 2);
  if (rounded === 0) {
    return '0.0';
  }
  const sign = rounded > 0 ? '+' : '-';
  const abs = Math.abs(rounded);
  const formattedAbs = Number.isInteger(abs) ? abs.toFixed(1) : String(abs);
  return `${sign}${formattedAbs}`;
}

export function getDeltaDirection(delta: number): DeltaDirection {
  if (!Number.isFinite(delta)) {
    return 'same';
  }
  const rounded = roundScore(delta, 2);
  if (rounded > 0) {
    return 'up';
  }
  if (rounded < 0) {
    return 'down';
  }
  return 'same';
}

/**
 * Computes total and criterion-level score progression between two released attempts.
 * Returns null if either grade snapshot is missing or invalid.
 */
export function computeAttemptProgression(
  currentGrade: GradeScoreSnapshot | null | undefined,
  previousGrade: GradeScoreSnapshot | null | undefined,
): AttemptProgression | null {
  if (!currentGrade || !previousGrade) {
    return null;
  }
  if (
    !Number.isFinite(currentGrade.totalScore) ||
    !Number.isFinite(previousGrade.totalScore)
  ) {
    return null;
  }

  const currentTotalScore = roundScore(currentGrade.totalScore, 2);
  const previousTotalScore = roundScore(previousGrade.totalScore, 2);
  const hasCurrentMax = Number.isFinite(currentGrade.maxScore);
  const hasPreviousMax = Number.isFinite(previousGrade.maxScore);
  if (
    hasCurrentMax &&
    hasPreviousMax &&
    roundScore(currentGrade.maxScore, 2) !== roundScore(previousGrade.maxScore, 2)
  ) {
    return null;
  }

  const maxScore = hasCurrentMax
    ? roundScore(currentGrade.maxScore, 2)
    : hasPreviousMax
      ? roundScore(previousGrade.maxScore, 2)
      : 10;
  const totalDelta = roundScore(currentTotalScore - previousTotalScore, 2);

  const prevCriteriaMap = new Map<string, CriterionScore>();
  for (const prevItem of previousGrade.criteriaScores ?? []) {
    if (prevItem && typeof prevItem.key === 'string') {
      const key = prevItem.key.trim();
      if (key && !PROTOTYPE_POLLUTION_KEYS.has(key)) {
        prevCriteriaMap.set(key, prevItem);
      }
    }
  }

  const criteria: Record<string, CriterionProgression> = {};
  for (const curItem of currentGrade.criteriaScores ?? []) {
    if (!curItem || typeof curItem.key !== 'string') {
      continue;
    }
    const key = curItem.key.trim();
    if (!key || PROTOTYPE_POLLUTION_KEYS.has(key)) {
      continue;
    }
    const prevItem = prevCriteriaMap.get(key);
    if (
      !prevItem ||
      !Number.isFinite(curItem.score) ||
      !Number.isFinite(prevItem.score)
    ) {
      continue;
    }
    const hasCurCriterionMax = Number.isFinite(curItem.max);
    const hasPrevCriterionMax = Number.isFinite(prevItem.max);
    if (
      hasCurCriterionMax &&
      hasPrevCriterionMax &&
      roundScore(curItem.max, 2) !== roundScore(prevItem.max, 2)
    ) {
      continue;
    }
    const currentScore = roundScore(curItem.score, 2);
    const previousScore = roundScore(prevItem.score, 2);
    const delta = roundScore(currentScore - previousScore, 2);
    criteria[key] = {
      key,
      label: curItem.label || prevItem.label || key,
      currentScore,
      previousScore,
      max: hasCurCriterionMax
        ? roundScore(curItem.max, 2)
        : hasPrevCriterionMax
          ? roundScore(prevItem.max, 2)
          : 0,
      delta,
      formattedDelta: formatScoreDelta(delta),
      direction: getDeltaDirection(delta),
    };
  }

  return {
    currentTotalScore,
    previousTotalScore,
    maxScore,
    totalDelta,
    formattedTotalDelta: formatScoreDelta(totalDelta),
    direction: getDeltaDirection(totalDelta),
    criteria,
  };
}

export const createRevisionSchema = z.object({
  text: z
    .string({ error: 'REVISION_TEXT_REQUIRED' })
    .max(MAX_REVISION_TEXT_LENGTH, 'REVISION_TEXT_TOO_LONG')
    .transform((value) => value.trim())
    .pipe(z.string().min(1, 'REVISION_TEXT_REQUIRED')),
  title: z
    .union([
      z.string().max(MAX_REVISION_TITLE_LENGTH + 200, 'REVISION_TITLE_TOO_LONG'),
      z.null(),
    ])
    .optional()
    .transform((value) => {
      if (typeof value !== 'string') {
        return undefined;
      }
      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : undefined;
    })
    .refine(
      (value) => value === undefined || value.length <= MAX_REVISION_TITLE_LENGTH,
      { message: 'REVISION_TITLE_TOO_LONG' },
    ),
});

export interface CreateRevisionInput {
  text: string;
  title?: string;
}

export function mapRevisionApiErrorToMessageKey(
  errorCode?: string | null,
): MessageKey {
  switch (errorCode) {
    case 'REVISION_TEXT_REQUIRED':
      return 'results.revisionErrorTextRequired';
    case 'REVISION_TEXT_TOO_LONG':
      return 'results.revisionErrorTextTooLong';
    case 'REVISION_TITLE_TOO_LONG':
      return 'results.revisionErrorTitleTooLong';
    case 'VALIDATION_ERROR':
    case 'INVALID_JSON':
      return 'results.revisionErrorValidation';
    case 'UNAUTHORIZED':
      return 'results.revisionErrorUnauthorized';
    case 'FORBIDDEN':
    case 'FORBIDDEN_ORIGIN':
      return 'results.revisionErrorForbidden';
    case 'SUBMISSION_NOT_FOUND':
      return 'results.revisionErrorNotFound';
    case 'REVISION_NOT_ALLOWED':
      return 'results.revisionErrorNotAllowed';
    case 'ASSIGNMENT_NOT_AVAILABLE':
      return 'results.revisionErrorAssignmentUnavailable';
    case 'MAX_ATTEMPTS_REACHED':
      return 'results.revisionErrorMaxAttempts';
    case 'SUBMISSION_NOT_RELEASED':
      return 'results.revisionErrorNotReleased';
    case 'PENDING_REVISION_EXISTS':
      return 'results.revisionErrorPendingExists';
    case 'REVISION_CONFLICT':
      return 'results.revisionErrorConflict';
    case 'DATABASE_UNAVAILABLE':
      return 'results.revisionErrorDatabase';
    default:
      return 'results.revisionErrorGeneric';
  }
}
