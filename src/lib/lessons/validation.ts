import { z } from 'zod';
import { LESSON_ACCESS_SCOPES, type LessonAccessScope } from '@/db/schema';
import {
  COURSE_SLUGS,
  isValidCourseSlug,
  isValidResourceType,
  RESOURCE_TYPES,
  type CourseSlug,
  type ResourceType,
} from '@/lib/courses/catalog';
import type { MessageKey } from '@/lib/i18n/messages';

export const MAX_BULK_IMPORT_ROWS = 200;
export const LESSON_SLUG_REGEX = /^[a-z0-9][a-z0-9_-]{1,119}$/;

export type BulkImportMode = 'upsert' | 'create_only';

export type BulkHeaderErrorCode = 'EMPTY_INPUT' | 'TOO_MANY_ROWS';

export type BulkRowErrorCode =
  | 'INVALID_URL'
  | 'INVALID_TITLE'
  | 'INVALID_SLUG'
  | 'INVALID_COURSE'
  | 'INVALID_TYPE'
  | 'INVALID_ACCESS_SCOPE'
  | 'DUPLICATE_IN_BATCH';

export interface BulkParsedLessonRow {
  rowNumber: number;
  rawLine: string;
  title: string;
  slug: string;
  url: string;
  unit: string | null;
  courseSlug: CourseSlug;
  type: ResourceType;
  accessScope: LessonAccessScope;
  valid: boolean;
  errors: BulkRowErrorCode[];
}

export interface BulkLessonParseResult {
  ok: boolean;
  headerError: BulkHeaderErrorCode | null;
  rows: BulkParsedLessonRow[];
  validRows: BulkParsedLessonRow[];
  validCount: number;
  invalidCount: number;
}

export function isPlaceholderLegacyUrl(url: string): boolean {
  return url.toLowerCase().includes('resources.example.com');
}

export function isSafeLessonUrl(raw: string): boolean {
  if (typeof raw !== 'string') {
    return false;
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) {
    return false;
  }
  if (/[\s\x00-\x1f\x7f]/.test(trimmed)) {
    return false;
  }
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.includes('\\')) {
      return false;
    }
    try {
      const parsed = new URL(trimmed, 'http://localhost');
      return (
        parsed.origin === 'http://localhost' &&
        !parsed.pathname.startsWith('//')
      );
    } catch {
      return false;
    }
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isInternalLessonUrl(raw: string): boolean {
  if (typeof raw !== 'string') {
    return false;
  }
  const trimmed = raw.trim();
  return trimmed.startsWith('/') && isSafeLessonUrl(trimmed);
}

export const LESSON_OPEN_PATH_PREFIX = '/courses/open/';

export function buildLessonOpenPath(lessonId: string): string {
  return `${LESSON_OPEN_PATH_PREFIX}${encodeURIComponent(lessonId)}`;
}

export function isProtectedLessonOpenPath(raw: string): boolean {
  if (typeof raw !== 'string') {
    return false;
  }
  const trimmed = raw.trim();
  return (
    trimmed.startsWith(LESSON_OPEN_PATH_PREFIX) &&
    trimmed.length > LESSON_OPEN_PATH_PREFIX.length &&
    isSafeLessonUrl(trimmed)
  );
}

function normalizeLessonPathname(rawPathname: string): string | null {
  if (!rawPathname || /[\x00-\x1f\x7f]/.test(rawPathname)) {
    return null;
  }

  let decoded = rawPathname;
  for (let pass = 0; pass < 3; pass++) {
    try {
      const next = decodeURIComponent(decoded);
      if (next === decoded) {
        break;
      }
      decoded = next;
    } catch {
      return null;
    }
  }

  if (decoded.includes('\\') || /[\x00-\x1f\x7f]/.test(decoded)) {
    return null;
  }

  const collapsed = decoded.replace(/\/{2,}/g, '/');
  const prefixed = collapsed.startsWith('/') ? collapsed : `/${collapsed}`;

  try {
    const resolved = new URL(prefixed, 'http://localhost').pathname;
    return resolved.replace(/\/{2,}/g, '/').toLowerCase();
  } catch {
    return null;
  }
}

export function isLessonOpenPathname(rawPathname: string): boolean {
  const normalized = normalizeLessonPathname(rawPathname);
  if (normalized === null) {
    return true;
  }
  return (
    normalized === '/courses/open' ||
    normalized.startsWith('/courses/open/')
  );
}

/**
 * Rejects unsafe URLs and self-referential `/courses/open/...` paths so saved
 * lessons cannot trigger redirect loops through `/courses/open/[lessonId]`.
 */
export function isAllowedLessonTargetUrl(raw: string): boolean {
  if (!isSafeLessonUrl(raw)) {
    return false;
  }
  const trimmed = raw.trim();
  if (trimmed.startsWith('/')) {
    try {
      const parsed = new URL(trimmed, 'http://localhost');
      return !isLessonOpenPathname(parsed.pathname);
    } catch {
      return false;
    }
  }
  return true;
}

/**
 * Projects a lesson URL for client payloads.
 * - Unsafe or self-referential `/courses/open/...` URLs fail closed (`null`).
 * - Internal app routes (`/writing/guides/...`) remain directly navigable.
 * - External `http(s)://` URLs are replaced by the opaque server redirect path so
 *   raw `source_url` values are never serialized into client HTML/RSC payloads.
 */
export function projectClientLessonUrl(
  lessonId: string,
  rawUrl: string,
): string | null {
  if (!isAllowedLessonTargetUrl(rawUrl)) {
    return null;
  }
  const trimmed = rawUrl.trim();
  if (isInternalLessonUrl(trimmed)) {
    return trimmed;
  }
  const normalizedId = typeof lessonId === 'string' ? lessonId.trim() : '';
  if (!normalizedId) {
    return null;
  }
  return buildLessonOpenPath(normalizedId);
}

export function normalizeLessonSlug(raw: string): string {
  const ascii = raw
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const cleaned = ascii
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '');

  return cleaned.slice(0, 120);
}

function stripSlugSuffix(value: string): string {
  return value.replace(/\.[a-z0-9]{1,8}$/i, '');
}

export function deriveSlugFromUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/')) {
    const cleanPath = trimmed.split(/[?#]/)[0] ?? trimmed;
    const segments = cleanPath.split('/').filter(Boolean);
    const tail = segments[segments.length - 1] ?? 'lesson';
    return normalizeLessonSlug(stripSlugSuffix(tail)) || 'lesson';
  }

  try {
    const parsed = new URL(trimmed);
    const segments = parsed.pathname.split('/').filter(Boolean);
    const tail = segments[segments.length - 1] ?? parsed.hostname;
    const slug = normalizeLessonSlug(stripSlugSuffix(tail));
    return slug || normalizeLessonSlug(parsed.hostname) || 'lesson';
  } catch {
    return normalizeLessonSlug(trimmed) || 'lesson';
  }
}

export function deriveTitleFromUrl(rawUrl: string): string {
  const slug = deriveSlugFromUrl(rawUrl);
  const words = slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1));
  return words.join(' ').slice(0, 160) || rawUrl.trim().slice(0, 160);
}

export function isValidLessonAccessScope(
  value: unknown,
): value is LessonAccessScope {
  return (
    typeof value === 'string' &&
    (LESSON_ACCESS_SCOPES as readonly string[]).includes(value)
  );
}

const optionalCourseSlugArraySchema = z
  .array(z.enum(COURSE_SLUGS))
  .optional()
  .default([])
  .transform((values) => [...new Set(values)]);

const optionalIdArraySchema = z
  .array(z.string().trim().min(1))
  .optional()
  .default([])
  .transform((ids) => [...new Set(ids)]);

export const createLessonSchema = z.object({
  courseId: z.string().trim().min(1, 'COURSE_REQUIRED'),
  slug: z
    .string()
    .trim()
    .transform(normalizeLessonSlug)
    .refine((value) => LESSON_SLUG_REGEX.test(value), {
      message: 'INVALID_SLUG',
    }),
  type: z.enum(RESOURCE_TYPES, { message: 'INVALID_TYPE' }),
  title: z.string().trim().min(2, 'INVALID_TITLE').max(200, 'INVALID_TITLE'),
  description: z
    .string()
    .trim()
    .max(1000, 'INVALID_DESCRIPTION')
    .optional()
    .default(''),
  unit: z
    .string()
    .trim()
    .max(120, 'INVALID_UNIT')
    .optional()
    .nullable()
    .transform((value) => (value && value.length > 0 ? value : null)),
  url: z
    .string()
    .trim()
    .refine(isAllowedLessonTargetUrl, { message: 'INVALID_URL' }),
  accessScope: z.enum(LESSON_ACCESS_SCOPES, {
    message: 'INVALID_ACCESS_SCOPE',
  }),
  allowedCourseSlugs: optionalCourseSlugArraySchema,
  allowedClassIds: optionalIdArraySchema,
  allowedUserIds: optionalIdArraySchema,
  sortOrder: z
    .number()
    .int('INVALID_SORT_ORDER')
    .min(0, 'INVALID_SORT_ORDER')
    .max(10000, 'INVALID_SORT_ORDER')
    .optional()
    .default(0),
  isActive: z.boolean().optional().default(true),
});

export const updateLessonSchema = z
  .object({
    courseId: z.string().trim().min(1, 'COURSE_REQUIRED').optional(),
    slug: z
      .string()
      .trim()
      .transform(normalizeLessonSlug)
      .refine((value) => LESSON_SLUG_REGEX.test(value), {
        message: 'INVALID_SLUG',
      })
      .optional(),
    type: z.enum(RESOURCE_TYPES, { message: 'INVALID_TYPE' }).optional(),
    title: z
      .string()
      .trim()
      .min(2, 'INVALID_TITLE')
      .max(200, 'INVALID_TITLE')
      .optional(),
    description: z.string().trim().max(1000, 'INVALID_DESCRIPTION').optional(),
    unit: z
      .string()
      .trim()
      .max(120, 'INVALID_UNIT')
      .nullable()
      .optional()
      .transform((value) =>
        value === undefined
          ? undefined
          : value && value.length > 0
            ? value
            : null,
      ),
    url: z
      .string()
      .trim()
      .refine(isAllowedLessonTargetUrl, { message: 'INVALID_URL' })
      .optional(),
    accessScope: z
      .enum(LESSON_ACCESS_SCOPES, { message: 'INVALID_ACCESS_SCOPE' })
      .optional(),
    allowedCourseSlugs: z
      .array(z.enum(COURSE_SLUGS))
      .transform((values) => [...new Set(values)])
      .optional(),
    allowedClassIds: z
      .array(z.string().trim().min(1))
      .transform((ids) => [...new Set(ids)])
      .optional(),
    allowedUserIds: z
      .array(z.string().trim().min(1))
      .transform((ids) => [...new Set(ids)])
      .optional(),
    sortOrder: z
      .number()
      .int('INVALID_SORT_ORDER')
      .min(0, 'INVALID_SORT_ORDER')
      .max(10000, 'INVALID_SORT_ORDER')
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.courseId !== undefined ||
      data.slug !== undefined ||
      data.type !== undefined ||
      data.title !== undefined ||
      data.description !== undefined ||
      data.unit !== undefined ||
      data.url !== undefined ||
      data.accessScope !== undefined ||
      data.allowedCourseSlugs !== undefined ||
      data.allowedClassIds !== undefined ||
      data.allowedUserIds !== undefined ||
      data.sortOrder !== undefined ||
      data.isActive !== undefined,
    { message: 'EMPTY_UPDATE' },
  );

export const bulkImportLessonsSchema = z.object({
  rawText: z
    .string()
    .trim()
    .min(1, 'EMPTY_INPUT')
    .max(200_000, 'TOO_MANY_ROWS'),
  defaultCourseSlug: z.enum(COURSE_SLUGS, { message: 'INVALID_COURSE' }),
  defaultType: z.enum(RESOURCE_TYPES, { message: 'INVALID_TYPE' }),
  defaultAccessScope: z.enum(LESSON_ACCESS_SCOPES, {
    message: 'INVALID_ACCESS_SCOPE',
  }),
  defaultUnit: z
    .string()
    .trim()
    .max(120, 'INVALID_UNIT')
    .optional()
    .nullable()
    .transform((value) => (value && value.length > 0 ? value : null)),
  mode: z.enum(['upsert', 'create_only']).optional().default('upsert'),
  defaultClassIds: optionalIdArraySchema,
  defaultUserIds: optionalIdArraySchema,
});

function splitCsvFields(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  fields.push(current.trim());
  return fields;
}

function splitBulkColumns(line: string): string[] {
  if (line.includes('\t')) {
    return line.split('\t').map((cell) => cell.trim());
  }
  const trimmed = line.trim();
  if (trimmed.startsWith('"') && trimmed.includes(',')) {
    return splitCsvFields(trimmed);
  }
  if (
    trimmed.includes(' | ') ||
    (trimmed.includes('|') && !isSafeLessonUrl(trimmed))
  ) {
    return trimmed.split('|').map((cell) => cell.trim());
  }
  if (trimmed.includes(',')) {
    if (!isSafeLessonUrl(trimmed)) {
      return splitCsvFields(trimmed);
    }
    const csvCols = splitCsvFields(trimmed);
    const hasQueryOrHash = /[?#]/.test(csvCols[0] ?? '');
    const tailLooksLikeUrlPart = csvCols
      .slice(1)
      .some((part) => /[/?&=]/.test(part));
    if (!hasQueryOrHash && !tailLooksLikeUrlPart) {
      const looksLikeMetadataCsv =
        csvCols.length >= 3 ||
        (csvCols.length === 2 &&
          /^[A-Za-zÀ-ỹ][A-Za-zÀ-ỹ0-9 _-]{1,}$/.test(csvCols[1] ?? ''));
      if (looksLikeMetadataCsv) {
        return csvCols;
      }
    }
    return [trimmed];
  }
  return [trimmed];
}

function isHeaderLine(columns: string[]): boolean {
  if (columns.length < 2) {
    const normalized = (columns[0] ?? '').toLowerCase();
    return normalized === 'url' || normalized === 'link';
  }
  const lowered = columns.map((c) => c.toLowerCase());
  const firstTwo = `${lowered[0]} ${lowered[1]}`;
  return (
    (lowered.includes('url') || lowered.includes('link')) &&
    (lowered.includes('title') ||
      lowered.includes('name') ||
      firstTwo.includes('url'))
  );
}

function looksLikeUrlCandidate(value: string): boolean {
  const trimmed = value.trim();
  return (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/') ||
    /^[a-z][a-z0-9+.-]*:/i.test(trimmed)
  );
}

export interface BulkLessonParseDefaults {
  courseSlug: CourseSlug;
  type: ResourceType;
  accessScope: LessonAccessScope;
  unit?: string | null;
}

export function parseBulkLessonInput(
  rawText: string,
  defaults: BulkLessonParseDefaults,
): BulkLessonParseResult {
  const normalizedText = rawText.replace(/^\uFEFF/, '');
  const rawLines = normalizedText.split(/\r\n|\n|\r/);
  const candidateLines: Array<{ lineNumber: number; rawLine: string }> = [];

  for (let i = 0; i < rawLines.length; i++) {
    const trimmed = rawLines[i]!.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    if (
      candidateLines.length === 0 &&
      isHeaderLine(splitBulkColumns(trimmed))
    ) {
      continue;
    }
    candidateLines.push({ lineNumber: i + 1, rawLine: trimmed });
  }

  if (candidateLines.length === 0) {
    return {
      ok: false,
      headerError: 'EMPTY_INPUT',
      rows: [],
      validRows: [],
      validCount: 0,
      invalidCount: 0,
    };
  }

  if (candidateLines.length > MAX_BULK_IMPORT_ROWS) {
    return {
      ok: false,
      headerError: 'TOO_MANY_ROWS',
      rows: [],
      validRows: [],
      validCount: 0,
      invalidCount: 0,
    };
  }

  const seenSlugs = new Set<string>();
  const rows: BulkParsedLessonRow[] = [];

  for (const entry of candidateLines) {
    const cols = splitBulkColumns(entry.rawLine);
    const errors: BulkRowErrorCode[] = [];

    let rawTitle = '';
    let rawUrl = '';
    let rawUnit = defaults.unit?.trim() || '';
    let rawCourse: string = defaults.courseSlug;
    let rawType: string = defaults.type;
    let rawScope: string = defaults.accessScope;

    if (cols.length === 1) {
      rawUrl = cols[0] ?? '';
      rawTitle = deriveTitleFromUrl(rawUrl);
    } else {
      const col0 = cols[0] ?? '';
      const col1 = cols[1] ?? '';
      if (looksLikeUrlCandidate(col0) && !looksLikeUrlCandidate(col1)) {
        rawUrl = col0;
        rawTitle = col1 || deriveTitleFromUrl(col0);
      } else {
        rawTitle = col0;
        rawUrl = col1;
      }

      if (cols[2]) {
        rawUnit = cols[2];
      }
      if (cols[3]) {
        rawCourse = cols[3].toLowerCase();
      }
      if (cols[4]) {
        rawType = cols[4].toLowerCase();
      }
      if (cols[5]) {
        rawScope = cols[5].toLowerCase();
      }
    }

    if (!isAllowedLessonTargetUrl(rawUrl)) {
      errors.push('INVALID_URL');
    }

    const title = rawTitle.trim();
    if (title.length < 2 || title.length > 200) {
      errors.push('INVALID_TITLE');
    }

    const slug = deriveSlugFromUrl(rawUrl);
    if (!LESSON_SLUG_REGEX.test(slug)) {
      errors.push('INVALID_SLUG');
    }

    if (!isValidCourseSlug(rawCourse)) {
      errors.push('INVALID_COURSE');
    }
    if (!isValidResourceType(rawType)) {
      errors.push('INVALID_TYPE');
    }
    if (!isValidLessonAccessScope(rawScope)) {
      errors.push('INVALID_ACCESS_SCOPE');
    }

    if (isAllowedLessonTargetUrl(rawUrl) && LESSON_SLUG_REGEX.test(slug)) {
      if (seenSlugs.has(slug)) {
        errors.push('DUPLICATE_IN_BATCH');
      } else {
        seenSlugs.add(slug);
      }
    }

    rows.push({
      rowNumber: entry.lineNumber,
      rawLine: entry.rawLine,
      title: title || rawUrl.trim(),
      slug,
      url: rawUrl.trim(),
      unit: rawUnit ? rawUnit.slice(0, 120) : null,
      courseSlug: isValidCourseSlug(rawCourse)
        ? rawCourse
        : defaults.courseSlug,
      type: isValidResourceType(rawType) ? rawType : defaults.type,
      accessScope: isValidLessonAccessScope(rawScope)
        ? rawScope
        : defaults.accessScope,
      valid: errors.length === 0,
      errors,
    });
  }

  const validRows = rows.filter((row) => row.valid);
  return {
    ok: validRows.length === rows.length,
    headerError: null,
    rows,
    validRows,
    validCount: validRows.length,
    invalidCount: rows.length - validRows.length,
  };
}

export function extractLessonApiErrorCode(
  payload:
    | {
        error?: string;
        issues?: Array<{ path?: string; message?: string }>;
      }
    | null
    | undefined,
): string | null {
  if (!payload) {
    return null;
  }
  if (payload.error === 'VALIDATION_ERROR' && payload.issues?.[0]?.message) {
    return payload.issues[0].message;
  }
  return payload.error ?? null;
}

export function mapLessonApiErrorToMessageKey(
  code?: string | null,
): MessageKey {
  switch (code) {
    case 'UNAUTHORIZED':
      return 'admin.lessons.error.unauthorized';
    case 'FORBIDDEN':
    case 'FORBIDDEN_ORIGIN':
      return 'admin.lessons.error.forbidden';
    case 'SLUG_ALREADY_EXISTS':
      return 'admin.lessons.error.slugExists';
    case 'COURSE_NOT_FOUND':
    case 'COURSE_REQUIRED':
    case 'INVALID_COURSE':
      return 'admin.lessons.error.courseNotFound';
    case 'LESSON_NOT_FOUND':
      return 'admin.lessons.error.lessonNotFound';
    case 'INVALID_URL':
      return 'admin.lessons.error.invalidUrl';
    case 'INVALID_TITLE':
      return 'admin.lessons.error.invalidTitle';
    case 'INVALID_SLUG':
      return 'admin.lessons.error.invalidSlug';
    case 'INVALID_BULK_ROWS':
    case 'EMPTY_INPUT':
    case 'TOO_MANY_ROWS':
      return 'admin.lessons.error.invalidBulkRows';
    case 'INVALID_ACCESS_TARGET':
      return 'admin.lessons.error.invalidAccessTarget';
    case 'INVALID_TYPE':
      return 'admin.lessons.error.invalidType';
    case 'INVALID_DESCRIPTION':
      return 'admin.lessons.error.invalidDescription';
    case 'INVALID_UNIT':
      return 'admin.lessons.error.invalidUnit';
    case 'INVALID_ACCESS_SCOPE':
      return 'admin.lessons.error.invalidAccessScope';
    case 'INVALID_SORT_ORDER':
      return 'admin.lessons.error.invalidSortOrder';
    case 'EMPTY_UPDATE':
      return 'admin.lessons.error.emptyUpdate';
    case 'DATABASE_UNAVAILABLE':
      return 'admin.lessons.error.databaseUnavailable';
    default:
      return 'admin.lessons.error.generic';
  }
}
