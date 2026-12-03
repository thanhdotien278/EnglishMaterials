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
export const MAX_PRACTICE_RECORD_KEY_LENGTH = 100;
export const MAX_PRACTICE_STEP_KEYS = 20;
export const MAX_PRACTICE_DURATION_SEC = 86_400;
export const FUTURE_TIMESTAMP_SKEW_MS = 60_000;

const PROTOTYPE_POLLUTION_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

/**
 * Normalizes an ISO timestamp to UTC (`...Z`) and clamps future timestamps
 * beyond `nowMs + 60s` to prevent chronological tampering.
 */
export function normalizePasteEventAt(
  rawAt: string,
  nowMs = Date.now(),
): string {
  const parsedMs = Date.parse(rawAt);
  if (!Number.isFinite(parsedMs)) {
    return new Date(nowMs).toISOString();
  }
  const clampedMs = Math.min(parsedMs, nowMs + FUTURE_TIMESTAMP_SKEW_MS);
  return new Date(clampedMs).toISOString();
}

export function isViolationPasteEvent(event: SubmissionPasteEvent): boolean {
  return (
    event.blocked || event.chars >= STRICT_MODE_SINGLE_PASTE_CHARS_THRESHOLD
  );
}

function compareEventsByEpochMs(
  a: SubmissionPasteEvent,
  b: SubmissionPasteEvent,
): number {
  const diff = Date.parse(a.at) - Date.parse(b.at);
  if (Number.isFinite(diff) && diff !== 0) {
    return diff;
  }
  return a.at.localeCompare(b.at);
}

/**
 * Keeps up to `MAX_TELEMETRY_PASTE_EVENTS` entries sorted chronologically while
 * prioritizing `blocked` or threshold-exceeding violation events so evidence
 * cannot be evicted by flooding benign events.
 */
export function pruneAndSortPasteEvents(
  events: readonly SubmissionPasteEvent[],
): SubmissionPasteEvent[] {
  if (events.length <= MAX_TELEMETRY_PASTE_EVENTS) {
    return [...events].sort(compareEventsByEpochMs);
  }

  const violations: SubmissionPasteEvent[] = [];
  const nonViolations: SubmissionPasteEvent[] = [];

  for (const event of events) {
    if (isViolationPasteEvent(event)) {
      violations.push(event);
    } else {
      nonViolations.push(event);
    }
  }

  violations.sort(compareEventsByEpochMs);
  nonViolations.sort(compareEventsByEpochMs);

  const keptViolations = violations.slice(-MAX_TELEMETRY_PASTE_EVENTS);
  const remainingSlots = MAX_TELEMETRY_PASTE_EVENTS - keptViolations.length;
  const keptNonViolations =
    remainingSlots > 0 ? nonViolations.slice(-remainingSlots) : [];

  return [...keptViolations, ...keptNonViolations].sort(compareEventsByEpochMs);
}

export const practicePasteEventSchema = z.object({
  at: z.iso
    .datetime({ offset: true })
    .transform((at) => normalizePasteEventAt(at)),
  chars: z
    .number()
    .finite()
    .min(0)
    .transform((n) => Math.min(MAX_PRACTICE_TEXT_LENGTH, Math.floor(n))),
  blocked: z.boolean(),
});

export const practiceTelemetryInputSchema = z.object({
  tabSwitches: z
    .number()
    .finite()
    .min(0)
    .transform((n) => Math.min(MAX_TELEMETRY_TAB_SWITCHES, Math.floor(n))),
  pasteEvents: z
    .array(practicePasteEventSchema)
    .transform((events) => pruneAndSortPasteEvents(events)),
});

const safeSectionsSchema = z
  .record(
    z.string().max(MAX_PRACTICE_RECORD_KEY_LENGTH, 'VALIDATION_ERROR'),
    z.string().max(MAX_PRACTICE_SECTION_LENGTH, 'PRACTICE_TEXT_TOO_LONG'),
  )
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
  .record(
    z.string().max(MAX_PRACTICE_RECORD_KEY_LENGTH, 'VALIDATION_ERROR'),
    z.number().int().min(0).max(MAX_PRACTICE_DURATION_SEC),
  )
  .refine((obj) => Object.keys(obj).length <= MAX_PRACTICE_STEP_KEYS, 'VALIDATION_ERROR')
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
export type PracticeDraftPayload = z.infer<typeof practiceDraftPayloadSchema>;
export type PracticeSubmitPayload = z.infer<
  typeof practiceSubmitPayloadSchema
>;

export function mapPracticeZodErrorCode(
  error: z.ZodError,
): 'PRACTICE_TEXT_TOO_LONG' | 'PRACTICE_TITLE_TOO_LONG' | 'VALIDATION_ERROR' {
  const firstMsg = error.issues[0]?.message;
  if (
    firstMsg === 'PRACTICE_TEXT_TOO_LONG' ||
    firstMsg === 'PRACTICE_TITLE_TOO_LONG'
  ) {
    return firstMsg;
  }
  return 'VALIDATION_ERROR';
}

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
    }
  }

  return {
    tabSwitches,
    pasteEvents: pruneAndSortPasteEvents(pasteEvents),
  };
}

function normalizePasteEventList(
  events: readonly SubmissionPasteEvent[],
): SubmissionPasteEvent[] {
  const normalized: SubmissionPasteEvent[] = [];
  for (const event of events) {
    const parsed = practicePasteEventSchema.safeParse(event);
    if (parsed.success) {
      normalized.push(parsed.data);
    }
  }
  return normalized;
}

export function mergeTelemetryMonotonic(
  existing: SubmissionTelemetry,
  incoming: SubmissionTelemetry,
): SubmissionTelemetry {
  const tabSwitches = Math.min(
    MAX_TELEMETRY_TAB_SWITCHES,
    Math.max(existing.tabSwitches, incoming.tabSwitches),
  );

  const countByKey = (events: readonly SubmissionPasteEvent[]) => {
    const counts = new Map<string, { event: SubmissionPasteEvent; count: number }>();
    for (const event of events) {
      const key = `${event.at}|${event.chars}|${event.blocked ? '1' : '0'}`;
      const prev = counts.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        counts.set(key, { event, count: 1 });
      }
    }
    return counts;
  };

  const existingCounts = countByKey(normalizePasteEventList(existing.pasteEvents));
  const incomingCounts = countByKey(normalizePasteEventList(incoming.pasteEvents));
  const allKeys = new Set([...existingCounts.keys(), ...incomingCounts.keys()]);
  const combined: SubmissionPasteEvent[] = [];

  for (const key of allKeys) {
    const ex = existingCounts.get(key);
    const inc = incomingCounts.get(key);
    const sample = ex?.event ?? inc?.event;
    if (!sample) {
      continue;
    }
    const maxCopies = Math.max(ex?.count ?? 0, inc?.count ?? 0);
    for (let i = 0; i < maxCopies; i += 1) {
      combined.push(sample);
    }
  }

  return {
    tabSwitches,
    pasteEvents: pruneAndSortPasteEvents(combined),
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
