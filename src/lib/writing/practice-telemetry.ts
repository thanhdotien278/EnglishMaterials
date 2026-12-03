import { z } from 'zod';
import type { SubmissionPasteEvent, SubmissionTelemetry } from '@/db/schema';
import type { MessageKey } from '@/lib/i18n/messages';

export const STRICT_MODE_TAB_SWITCH_THRESHOLD = 3;
export const STRICT_MODE_PASTE_COUNT_THRESHOLD = 2;
export const STRICT_MODE_SINGLE_PASTE_CHARS_THRESHOLD = 50;
export const MAX_TELEMETRY_PASTE_EVENTS = 200;
export const MAX_TELEMETRY_TAB_SWITCHES = 10_000;
export const MAX_PRACTICE_TEXT_LENGTH = 50_000;
export const MAX_PRACTICE_TITLE_LENGTH = 200;
export const MAX_PRACTICE_SECTION_LENGTH = 10_000;
export const MAX_PRACTICE_SECTIONS = 12;
export const MAX_PRACTICE_DURATION_SEC = 86_400;

const PROTOTYPE_POLLUTION_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

export const practicePasteEventSchema = z.object({
  at: z.iso.datetime({ offset: true }),
  chars: z.number().int().min(0).max(MAX_PRACTICE_TEXT_LENGTH),
  blocked: z.boolean(),
});

export const practiceTelemetryInputSchema = z.object({
  tabSwitches: z.number().int().min(0).max(MAX_TELEMETRY_TAB_SWITCHES),
  pasteEvents: z.array(practicePasteEventSchema).max(MAX_TELEMETRY_PASTE_EVENTS),
});

const safeSectionsSchema = z
  .record(z.string(), z.string().max(MAX_PRACTICE_SECTION_LENGTH, 'PRACTICE_TEXT_TOO_LONG'))
  .refine(
    (obj) => Object.keys(obj).length <= MAX_PRACTICE_SECTIONS,
    'VALIDATION_ERROR',
  )
  .transform((obj) => {
    const clean: Record<string, string> = {};
    for (const [key, value] of Object.entries(obj)) {
      const trimmedKey = key.trim();
      if (!trimmedKey || PROTOTYPE_POLLUTION_KEYS.has(trimmedKey)) {
        continue;
      }
      clean[trimmedKey] = value;
    }
    return clean;
  });

const safeStepElapsedSchema = z
  .record(z.string(), z.number().int().min(0).max(MAX_PRACTICE_DURATION_SEC))
  .refine((obj) => Object.keys(obj).length <= 20, 'VALIDATION_ERROR')
  .transform((obj) => {
    const clean: Record<string, number> = {};
    for (const [key, value] of Object.entries(obj)) {
      const trimmedKey = key.trim();
      if (!trimmedKey || PROTOTYPE_POLLUTION_KEYS.has(trimmedKey)) {
        continue;
      }
      clean[trimmedKey] = value;
    }
    return clean;
  });

export const practiceDraftPayloadSchema = z.object({
  text: z
    .string()
    .max(MAX_PRACTICE_TEXT_LENGTH, 'PRACTICE_TEXT_TOO_LONG')
    .optional()
    .default(''),
  title: z
    .union([
      z.string().max(MAX_PRACTICE_TITLE_LENGTH + 100, 'PRACTICE_TITLE_TOO_LONG'),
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
      (value) => value === undefined || value.length <= MAX_PRACTICE_TITLE_LENGTH,
      { message: 'PRACTICE_TITLE_TOO_LONG' },
    ),
  sections: safeSectionsSchema.optional().default({}),
  activeStepIndex: z.number().int().min(0).max(20).optional().default(0),
  stepElapsedSec: safeStepElapsedSchema.optional().default({}),
  durationSec: z
    .number()
    .int()
    .min(0)
    .max(MAX_PRACTICE_DURATION_SEC)
    .optional()
    .default(0),
  telemetry: practiceTelemetryInputSchema.optional(),
});

export const practiceSubmitPayloadSchema = practiceDraftPayloadSchema.extend({
  autoSubmit: z.boolean().optional().default(false),
});

export type PracticeDraftPayloadInput = z.input<
  typeof practiceDraftPayloadSchema
>;
export type PracticeSubmitPayloadInput = z.input<
  typeof practiceSubmitPayloadSchema
>;

export function sanitizeTelemetry(raw: unknown): SubmissionTelemetry {
  if (!raw || typeof raw !== 'object') {
    return { tabSwitches: 0, pasteEvents: [] };
  }

  const record = raw as { tabSwitches?: unknown; pasteEvents?: unknown };
  const tabSwitches =
    typeof record.tabSwitches === 'number' &&
    Number.isFinite(record.tabSwitches) &&
    record.tabSwitches >= 0
      ? Math.min(MAX_TELEMETRY_TAB_SWITCHES, Math.floor(record.tabSwitches))
      : 0;

  const pasteEvents: SubmissionPasteEvent[] = [];
  if (Array.isArray(record.pasteEvents)) {
    for (const item of record.pasteEvents) {
      if (!item || typeof item !== 'object') {
        continue;
      }
      const parsed = practicePasteEventSchema.safeParse(item);
      if (parsed.success) {
        pasteEvents.push(parsed.data);
      }
      if (pasteEvents.length >= MAX_TELEMETRY_PASTE_EVENTS) {
        break;
      }
    }
  }

  return { tabSwitches, pasteEvents };
}

export function mergeTelemetryMonotonic(
  existing: SubmissionTelemetry,
  incoming: SubmissionTelemetry,
): SubmissionTelemetry {
  const tabSwitches = Math.min(
    MAX_TELEMETRY_TAB_SWITCHES,
    Math.max(existing.tabSwitches, incoming.tabSwitches),
  );

  const seen = new Set<string>();
  const combined: SubmissionPasteEvent[] = [];

  for (const event of [...existing.pasteEvents, ...incoming.pasteEvents]) {
    const key = `${event.at}|${event.chars}|${event.blocked ? '1' : '0'}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    combined.push(event);
  }

  combined.sort((a, b) => a.at.localeCompare(b.at));

  return {
    tabSwitches,
    pasteEvents: combined.slice(-MAX_TELEMETRY_PASTE_EVENTS),
  };
}

export function mergeStepElapsedMonotonic(
  existing: Record<string, number>,
  incoming: Record<string, number>,
): Record<string, number> {
  const merged: Record<string, number> = {};

  for (const [key, val] of Object.entries(existing)) {
    if (
      key &&
      !PROTOTYPE_POLLUTION_KEYS.has(key) &&
      Number.isFinite(val) &&
      val >= 0
    ) {
      merged[key] = Math.floor(val);
    }
  }

  for (const [key, val] of Object.entries(incoming)) {
    if (
      key &&
      !PROTOTYPE_POLLUTION_KEYS.has(key) &&
      Number.isFinite(val) &&
      val >= 0
    ) {
      const next = Math.floor(val);
      merged[key] = Math.max(merged[key] ?? 0, next);
    }
  }

  return merged;
}

/**
 * Evaluates whether a submission should be flagged (`is_flagged = true`) for teacher review.
 * Only flags when `strictMode === true` and telemetry crosses thresholds or a paste was blocked.
 */
export function evaluateStrictModeFlag(
  strictMode: boolean,
  telemetry: SubmissionTelemetry,
): boolean {
  if (!strictMode) {
    return false;
  }

  if (telemetry.tabSwitches >= STRICT_MODE_TAB_SWITCH_THRESHOLD) {
    return true;
  }

  if (telemetry.pasteEvents.length >= STRICT_MODE_PASTE_COUNT_THRESHOLD) {
    return true;
  }

  return telemetry.pasteEvents.some(
    (event) =>
      event.blocked || event.chars >= STRICT_MODE_SINGLE_PASTE_CHARS_THRESHOLD,
  );
}

/**
 * Assembles the primary essay text from `text` or falls back to joined non-empty
 * step `sections` when `text` is blank, matching `/my-results` & `/teacher/grading`.
 */
export function assembleSubmissionText(
  text: string,
  sections?: Record<string, string> | null,
): string {
  if (typeof text === 'string' && text.trim().length > 0) {
    return text;
  }
  if (sections && typeof sections === 'object') {
    const cleanValues: string[] = [];
    for (const val of Object.values(sections)) {
      if (typeof val === 'string' && val.trim().length > 0) {
        cleanValues.push(val.trim());
      }
    }
    if (cleanValues.length > 0) {
      return cleanValues.join('\n\n');
    }
  }
  return '';
}

export function mapPracticeApiErrorToMessageKey(
  errorCode?: string | null,
): MessageKey {
  switch (errorCode) {
    case 'PRACTICE_TEXT_REQUIRED':
      return 'writing.practice.error.textRequired';
    case 'PRACTICE_TEXT_TOO_LONG':
    case 'PRACTICE_TITLE_TOO_LONG':
      return 'writing.practice.error.textTooLong';
    case 'ASSIGNMENT_NOT_OPEN':
    case 'ASSIGNMENT_CLOSED':
      return 'writing.practice.error.assignmentNotOpen';
    case 'ALREADY_SUBMITTED':
    case 'SUBMISSION_CONFLICT':
    case 'DRAFT_CONFLICT':
      return 'writing.practice.error.alreadySubmitted';
    case 'MAX_ATTEMPTS_REACHED':
      return 'writing.practice.error.maxAttempts';
    case 'PENDING_REVISION_EXISTS':
      return 'writing.practice.error.pendingRevision';
    case 'FORBIDDEN':
    case 'FORBIDDEN_ORIGIN':
      return 'writing.practice.error.forbidden';
    case 'UNAUTHORIZED':
      return 'writing.practice.error.unauthorized';
    case 'DATABASE_UNAVAILABLE':
      return 'writing.practice.error.database';
    default:
      return 'writing.practice.error.generic';
  }
}
