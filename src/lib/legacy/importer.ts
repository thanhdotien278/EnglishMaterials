import { randomUUID } from 'node:crypto';
import {
  lstatSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
} from 'node:fs';
import path from 'node:path';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import type * as schema from '@/db/schema';
import {
  assignments,
  classes,
  classEnrollments,
  courses,
  grades,
  rubrics,
  submissions,
  user,
  type AssignmentPromptConfig,
} from '@/db/schema';
import {
  CLASS_CODE_REGEX,
  DEFAULT_AI_DAILY_QUOTA,
  generateJoinCode,
  mapPgUniqueErrorCode,
} from '@/lib/classes/validation';
import { COURSE_SLUGS } from '@/lib/courses/catalog';
import {
  validateCriteriaScores,
  validateInlineAnnotations,
} from '@/lib/grading/rubric';
import { RUBRIC_CODES } from '@/lib/grading/rubrics-catalog';
import {
  MAX_LEGACY_HTML_BYTES,
  normalizeLegacyClassCode,
  parseLegacyResultHtml,
  parseOptionalIsoDate,
  type LegacyParseIssue,
  type LegacyParseOptions,
  type ParsedLegacyBatch,
} from './result-parser';

export const MAX_MANIFEST_BYTES = 1 * 1024 * 1024;
export const MAX_IMPORT_FILES = 100;
const MAX_JOIN_CODE_ATTEMPTS = 5;

export interface EntityImportCounts {
  inserted: number;
  updated: number;
  skipped: number;
}

export interface LegacyImportCounts {
  classes: EntityImportCounts;
  assignments: EntityImportCounts;
  users: EntityImportCounts;
  enrollments: EntityImportCounts;
  submissions: EntityImportCounts;
  grades: EntityImportCounts;
}

export interface BatchImportSummary {
  legacyRef: string;
  classCode: string;
  courseSlug: string;
  rubricCode: string;
  moduleType: string;
  title: string;
  studentCount: number;
  counts: LegacyImportCounts;
}

export interface LegacyImportResult {
  dryRun: boolean;
  batchesProcessed: number;
  totalStudents: number;
  totals: LegacyImportCounts;
  batches: BatchImportSummary[];
}

export class LegacyImportError extends Error {
  readonly code: string;
  readonly issues: LegacyParseIssue[];

  constructor(code: string, message: string, issues: LegacyParseIssue[] = []) {
    super(message);
    this.name = 'LegacyImportError';
    this.code = code;
    this.issues = issues;
  }
}

export type LegacyImporterDb = Pick<
  NodePgDatabase<typeof schema>,
  'transaction'
>;

export interface LegacyInputSpec {
  filePath: string;
  overrides?: LegacyParseOptions;
}

const manifestBatchEntrySchema = z.object({
  file: z.string().trim().min(1, 'MANIFEST_FILE_REQUIRED'),
  legacyRef: z.string().trim().min(1).optional(),
  classCode: z
    .string()
    .trim()
    .min(1)
    .transform(normalizeLegacyClassCode)
    .refine((v) => CLASS_CODE_REGEX.test(v), 'INVALID_CLASS_CODE')
    .optional(),
  className: z.string().trim().min(1).max(120).optional(),
  courseSlug: z.enum(COURSE_SLUGS as [string, ...string[]]).optional(),
  rubricCode: z.enum(RUBRIC_CODES as [string, ...string[]]).optional(),
  moduleType: z.enum(RUBRIC_CODES as [string, ...string[]]).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  term: z.string().trim().max(60).optional(),
  status: z.enum(['open', 'closed']).optional(),
  batchDate: z.string().trim().min(1).optional(),
});

const manifestSchema = z.object({
  batches: z.array(manifestBatchEntrySchema).min(1, 'MANIFEST_EMPTY').max(MAX_IMPORT_FILES),
});

function createEmptyCounts(): LegacyImportCounts {
  return {
    classes: { inserted: 0, updated: 0, skipped: 0 },
    assignments: { inserted: 0, updated: 0, skipped: 0 },
    users: { inserted: 0, updated: 0, skipped: 0 },
    enrollments: { inserted: 0, updated: 0, skipped: 0 },
    submissions: { inserted: 0, updated: 0, skipped: 0 },
    grades: { inserted: 0, updated: 0, skipped: 0 },
  };
}

function addCounts(target: LegacyImportCounts, delta: LegacyImportCounts): void {
  for (const key of Object.keys(target) as (keyof LegacyImportCounts)[]) {
    target[key].inserted += delta[key].inserted;
    target[key].updated += delta[key].updated;
    target[key].skipped += delta[key].skipped;
  }
}

function isWithinDirectory(candidatePath: string, baseDir: string): boolean {
  const rel = path.relative(baseDir, candidatePath);
  if (rel === '') {
    return true;
  }
  return (
    rel !== '..' &&
    !rel.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(rel)
  );
}

/**
 * Resolves a local file or directory path strictly within `allowedBaseDir`,
 * blocking null bytes, URLs, `..` traversal, and symlink escapes.
 */
export function resolveSafeLocalPath(
  rawPath: string,
  allowedBaseDir: string,
  resolveFromDir: string = allowedBaseDir,
): string {
  if (typeof rawPath !== 'string' || !rawPath.trim()) {
    throw new LegacyImportError('INVALID_PATH', 'Input path must be a non-empty string.');
  }
  const trimmed = rawPath.trim();

  if (trimmed.includes('\0') || /[\x00-\x1f\x7f]/.test(trimmed)) {
    throw new LegacyImportError(
      'INVALID_PATH',
      'Input path contains forbidden control characters.',
    );
  }

  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) {
    throw new LegacyImportError(
      'REMOTE_PATH_FORBIDDEN',
      'Remote URLs are not permitted; provide local HTML export files only.',
    );
  }

  let canonicalBase: string;
  try {
    canonicalBase = realpathSync(path.resolve(allowedBaseDir));
  } catch {
    throw new LegacyImportError(
      'INVALID_BASE_DIR',
      `Allowed base directory does not exist: ${allowedBaseDir}`,
    );
  }

  const candidate = path.resolve(resolveFromDir, trimmed);
  if (!isWithinDirectory(candidate, canonicalBase)) {
    // Also check against unresolved path.resolve(allowedBaseDir) in case baseDir itself is a symlink (e.g. /var -> /private/var)
    const rawBase = path.resolve(allowedBaseDir);
    if (!isWithinDirectory(candidate, rawBase)) {
      throw new LegacyImportError(
        'PATH_TRAVERSAL',
        `Path "${rawPath}" escapes allowed directory "${allowedBaseDir}".`,
      );
    }
  }

  let canonicalTarget: string;
  try {
    canonicalTarget = realpathSync(candidate);
  } catch {
    throw new LegacyImportError(
      'PATH_NOT_FOUND',
      `Input path does not exist: "${rawPath}".`,
    );
  }

  if (!isWithinDirectory(canonicalTarget, canonicalBase)) {
    throw new LegacyImportError(
      'PATH_TRAVERSAL',
      `Resolved path for "${rawPath}" escapes allowed directory boundary.`,
    );
  }

  return canonicalTarget;
}

function assertAllowedHtmlFile(filePath: string): void {
  const ext = path.extname(filePath).toLowerCase();
  if (ext !== '.html' && ext !== '.htm') {
    throw new LegacyImportError(
      'INVALID_FILE_TYPE',
      `Only .html/.htm files are supported, received "${path.basename(filePath)}".`,
    );
  }

  const stats = statSync(filePath);
  if (!stats.isFile()) {
    throw new LegacyImportError(
      'NOT_A_FILE',
      `Expected a regular file at "${filePath}".`,
    );
  }
  if (stats.size > MAX_LEGACY_HTML_BYTES) {
    throw new LegacyImportError(
      'FILE_TOO_LARGE',
      `File "${path.basename(filePath)}" exceeds maximum allowed size (${MAX_LEGACY_HTML_BYTES} bytes).`,
    );
  }
}

/**
 * Collects validated HTML input files from `--input` paths (files or directories) and/or `--manifest`.
 */
export function collectLegacyInputSpecs(options: {
  inputs?: readonly string[];
  manifestPath?: string;
  allowedBaseDir?: string;
  resolveFromDir?: string;
}): LegacyInputSpec[] {
  const allowedBaseDir = options.allowedBaseDir ?? process.cwd();
  const resolveFromDir = options.resolveFromDir ?? allowedBaseDir;
  const specs: LegacyInputSpec[] = [];
  const seenFiles = new Set<string>();

  const addSpec = (
    filePath: string,
    overrides?: LegacyParseOptions,
    rejectDuplicate = false,
  ) => {
    if (seenFiles.has(filePath)) {
      if (rejectDuplicate) {
        throw new LegacyImportError(
          'DUPLICATE_MANIFEST_FILE',
          `Manifest references duplicate file "${path.basename(filePath)}".`,
        );
      }
      return;
    }
    if (specs.length >= MAX_IMPORT_FILES) {
      throw new LegacyImportError(
        'TOO_MANY_FILES',
        `Import exceeds maximum of ${MAX_IMPORT_FILES} HTML files per run.`,
      );
    }
    assertAllowedHtmlFile(filePath);
    seenFiles.add(filePath);
    specs.push({ filePath, overrides });
  };

  if (options.manifestPath) {
    const resolvedManifest = resolveSafeLocalPath(
      options.manifestPath,
      allowedBaseDir,
      resolveFromDir,
    );
    if (path.extname(resolvedManifest).toLowerCase() !== '.json') {
      throw new LegacyImportError(
        'INVALID_MANIFEST_TYPE',
        'Manifest file must have a .json extension.',
      );
    }
    const manifestStat = statSync(resolvedManifest);
    if (!manifestStat.isFile()) {
      throw new LegacyImportError(
        'NOT_A_FILE',
        'Manifest path must point to a regular file.',
      );
    }
    if (manifestStat.size > MAX_MANIFEST_BYTES) {
      throw new LegacyImportError(
        'MANIFEST_TOO_LARGE',
        `Manifest exceeds maximum size (${MAX_MANIFEST_BYTES} bytes).`,
      );
    }

    let rawJson: unknown;
    try {
      const manifestText = readFileSync(resolvedManifest, 'utf8').replace(
        /^\uFEFF/,
        '',
      );
      rawJson = JSON.parse(manifestText) as unknown;
    } catch {
      throw new LegacyImportError(
        'INVALID_MANIFEST_JSON',
        'Manifest file is not valid JSON.',
      );
    }

    const parsedManifest = manifestSchema.safeParse(rawJson);
    if (!parsedManifest.success) {
      throw new LegacyImportError(
        'INVALID_MANIFEST_SCHEMA',
        'Manifest JSON failed validation.',
        parsedManifest.error.issues.map((issue) => ({
          code: 'SCHEMA_INVALID',
          path: issue.path.map(String).join('.'),
          message: issue.message,
        })),
      );
    }

    const manifestDir = path.dirname(resolvedManifest);
    for (const entry of parsedManifest.data.batches) {
      const resolvedHtml = resolveSafeLocalPath(
        entry.file,
        allowedBaseDir,
        manifestDir,
      );
      addSpec(
        resolvedHtml,
        {
          fileName: path.basename(resolvedHtml),
          legacyRef: entry.legacyRef,
          classCode: entry.classCode,
          className: entry.className,
          courseSlug: entry.courseSlug as LegacyParseOptions['courseSlug'],
          rubricCode: entry.rubricCode as LegacyParseOptions['rubricCode'],
          moduleType: entry.moduleType as LegacyParseOptions['moduleType'],
          title: entry.title,
          term: entry.term,
          status: entry.status,
          batchDate: entry.batchDate,
        },
        true,
      );
    }
  }

  for (const rawInput of options.inputs ?? []) {
    const resolved = resolveSafeLocalPath(
      rawInput,
      allowedBaseDir,
      resolveFromDir,
    );
    const stat = statSync(resolved);

    if (stat.isFile()) {
      addSpec(resolved, { fileName: path.basename(resolved) });
    } else if (stat.isDirectory()) {
      const dirEntries = readdirSync(resolved).sort();
      for (const name of dirEntries) {
        const ext = path.extname(name).toLowerCase();
        if (ext !== '.html' && ext !== '.htm') {
          continue;
        }
        const entryPath = path.join(resolved, name);
        const lstat = lstatSync(entryPath);
        if (lstat.isDirectory()) {
          continue;
        }
        const safeChild = resolveSafeLocalPath(entryPath, allowedBaseDir, resolved);
        if (statSync(safeChild).isDirectory()) {
          continue;
        }
        addSpec(safeChild, { fileName: path.basename(safeChild) });
      }
    } else {
      throw new LegacyImportError(
        'INVALID_INPUT',
        `Input path "${rawInput}" is neither a file nor a directory.`,
      );
    }
  }

  if (specs.length === 0) {
    throw new LegacyImportError(
      'NO_INPUT_FILES',
      'No legacy HTML result files found for import.',
    );
  }

  return specs;
}

function canonicalizeForJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeForJson);
  }
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const prop = (value as Record<string, unknown>)[key];
      if (prop !== undefined) {
        sorted[key] = canonicalizeForJson(prop);
      }
    }
    return sorted;
  }
  return value;
}

export function stableJson(value: unknown): string {
  return JSON.stringify(canonicalizeForJson(value));
}

function buildPromptConfig(batch: ParsedLegacyBatch): AssignmentPromptConfig {
  return {
    ...(batch.prompt ? { prompt: batch.prompt } : {}),
    metadata: {
      legacyImport: true,
      legacyRef: batch.legacyRef,
      classCode: batch.classCode,
      rubricCode: batch.rubricCode,
      ...(batch.batchDate ? { batchDate: batch.batchDate } : {}),
    },
  };
}

function validateUniqueLegacyRefs(batches: readonly ParsedLegacyBatch[]): void {
  const seenRefs = new Set<string>();
  for (const batch of batches) {
    if (seenRefs.has(batch.legacyRef)) {
      throw new LegacyImportError(
        'DUPLICATE_LEGACY_REF',
        `Duplicate legacyRef "${batch.legacyRef}" in the same import run.`,
      );
    }
    seenRefs.add(batch.legacyRef);
  }
}

function simulateDryRun(batches: readonly ParsedLegacyBatch[]): LegacyImportResult {
  const totals = createEmptyCounts();
  const summaries: BatchImportSummary[] = [];

  const seenClasses = new Set<string>();
  const seenAssignments = new Set<string>();
  const seenUsers = new Set<string>();
  const seenEnrollments = new Set<string>();

  let totalStudents = 0;

  for (const batch of batches) {
    const counts = createEmptyCounts();
    if (seenClasses.has(batch.classCode)) {
      counts.classes.skipped += 1;
    } else {
      seenClasses.add(batch.classCode);
      counts.classes.inserted += 1;
    }

    if (seenAssignments.has(batch.legacyRef)) {
      counts.assignments.skipped += 1;
    } else {
      seenAssignments.add(batch.legacyRef);
      counts.assignments.inserted += 1;
    }

    for (const student of batch.students) {
      totalStudents += 1;

      if (seenUsers.has(student.username)) {
        counts.users.skipped += 1;
      } else {
        seenUsers.add(student.username);
        counts.users.inserted += 1;
      }

      const enrollKey = `${batch.classCode}::${student.username}`;
      if (seenEnrollments.has(enrollKey)) {
        counts.enrollments.skipped += 1;
      } else {
        seenEnrollments.add(enrollKey);
        counts.enrollments.inserted += 1;
      }

      counts.submissions.inserted += 1;
      counts.grades.inserted += 1;
    }

    addCounts(totals, counts);
    summaries.push({
      legacyRef: batch.legacyRef,
      classCode: batch.classCode,
      courseSlug: batch.courseSlug,
      rubricCode: batch.rubricCode,
      moduleType: batch.moduleType,
      title: batch.title,
      studentCount: batch.students.length,
      counts,
    });
  }

  return {
    dryRun: true,
    batchesProcessed: batches.length,
    totalStudents,
    totals,
    batches: summaries,
  };
}

/**
 * Idempotently imports parsed legacy result batches into PostgreSQL inside per-batch transactions.
 * Re-running with the same batches yields 0 duplicate records and 0 inserts across all tables.
 */
export async function importLegacyBatches(
  batches: readonly ParsedLegacyBatch[],
  options: {
    db: LegacyImporterDb | null;
    dryRun?: boolean;
    now?: Date;
  },
): Promise<LegacyImportResult> {
  if (batches.length === 0) {
    throw new LegacyImportError(
      'NO_BATCHES',
      'At least one parsed legacy batch is required.',
    );
  }

  validateUniqueLegacyRefs(batches);

  // Validate all batch dates up front before dry-run or writing any batch
  for (const batch of batches) {
    if (batch.batchDate !== null && !parseOptionalIsoDate(batch.batchDate)) {
      throw new LegacyImportError(
        'INVALID_BATCH_DATE',
        `Batch "${batch.legacyRef}" has an invalid batchDate "${batch.batchDate}".`,
      );
    }
  }

  if (options.dryRun) {
    return simulateDryRun(batches);
  }

  if (!options.db) {
    throw new LegacyImportError(
      'DATABASE_UNAVAILABLE',
      'DATABASE_URL is not configured; pass --dry-run or configure PostgreSQL.',
    );
  }

  const db = options.db;
  const now = options.now ?? new Date();
  const totals = createEmptyCounts();
  const summaries: BatchImportSummary[] = [];
  let totalStudents = 0;

  for (const batch of batches) {
    const counts = createEmptyCounts();
    const parsedBatchIso = batch.batchDate
      ? parseOptionalIsoDate(batch.batchDate)
      : null;
    const batchTimestamp = parsedBatchIso ? new Date(parsedBatchIso) : now;

    await db.transaction(async (tx) => {
      const courseRows = await tx
        .select({ id: courses.id, slug: courses.slug })
        .from(courses)
        .where(eq(courses.slug, batch.courseSlug))
        .limit(1);

      const courseRow = courseRows[0];
      if (!courseRow) {
        throw new LegacyImportError(
          'COURSE_NOT_FOUND',
          `Course "${batch.courseSlug}" not found in database. Run "npm run db:seed" first.`,
        );
      }

      const rubricRows = await tx
        .select({
          id: rubrics.id,
          code: rubrics.code,
          maxScore: rubrics.maxScore,
          criteria: rubrics.criteria,
          errorCodes: rubrics.errorCodes,
        })
        .from(rubrics)
        .where(eq(rubrics.code, batch.rubricCode))
        .limit(1);

      const rubricRow = rubricRows[0];
      if (!rubricRow) {
        throw new LegacyImportError(
          'RUBRIC_NOT_FOUND',
          `Rubric "${batch.rubricCode}" not found in database. Run "npm run db:seed" first.`,
        );
      }

      // Defensive validation against the live DB rubric definition before any writes
      const validatedStudents = batch.students.map((student) => {
        const criteriaCheck = validateCriteriaScores(
          { maxScore: rubricRow.maxScore, criteria: rubricRow.criteria },
          student.criteriaScores,
        );
        if (!criteriaCheck.ok) {
          throw new LegacyImportError(
            'INVALID_CRITERIA_SCORES',
            `Student "${student.studentCode}" in "${batch.legacyRef}" failed rubric validation.`,
            criteriaCheck.errors,
          );
        }
        const annCheck = validateInlineAnnotations(student.inlineAnnotations, {
          text: student.content.text ?? '',
          rubric: { errorCodes: rubricRow.errorCodes },
        });
        if (!annCheck.ok) {
          throw new LegacyImportError(
            'INVALID_INLINE_ANNOTATIONS',
            `Student "${student.studentCode}" in "${batch.legacyRef}" failed annotation validation.`,
            annCheck.errors,
          );
        }
        return {
          ...student,
          criteriaScores: criteriaCheck.criteriaScores,
          totalScore: criteriaCheck.totalScore,
          maxScore: criteriaCheck.maxScore,
          inlineAnnotations: annCheck.inlineAnnotations,
        };
      });

      // 1. Class (find or create by unique code, using SAVEPOINT for join_code collision retries)
      const existingClasses = await tx
        .select({
          id: classes.id,
          code: classes.code,
          courseId: classes.courseId,
        })
        .from(classes)
        .where(eq(classes.code, batch.classCode))
        .limit(1);

      let classId: string;
      if (existingClasses[0]) {
        if (existingClasses[0].courseId !== courseRow.id) {
          throw new LegacyImportError(
            'CLASS_COURSE_MISMATCH',
            `Existing class "${batch.classCode}" belongs to courseId "${existingClasses[0].courseId}", not "${courseRow.id}".`,
          );
        }
        classId = existingClasses[0].id;
        counts.classes.skipped += 1;
      } else {
        classId = randomUUID();
        let insertedClass = false;
        for (let attempt = 0; attempt < MAX_JOIN_CODE_ATTEMPTS; attempt += 1) {
          try {
            await tx.transaction(async (sp) => {
              await sp.insert(classes).values({
                id: classId,
                courseId: courseRow.id,
                code: batch.classCode,
                name: batch.className,
                joinCode: generateJoinCode(),
                term: batch.term,
                aiDailyQuota: DEFAULT_AI_DAILY_QUOTA,
                isActive: true,
                createdAt: now,
                updatedAt: now,
              });
            });
            insertedClass = true;
            counts.classes.inserted += 1;
            break;
          } catch (error) {
            const uniqueCode = mapPgUniqueErrorCode(error);
            if (uniqueCode === 'JOIN_CODE_TAKEN') {
              if (attempt < MAX_JOIN_CODE_ATTEMPTS - 1) {
                continue;
              }
              throw new LegacyImportError(
                'JOIN_CODE_COLLISION',
                `Could not generate a unique join_code for class "${batch.classCode}".`,
              );
            }
            throw error;
          }
        }
        if (!insertedClass) {
          throw new LegacyImportError(
            'JOIN_CODE_COLLISION',
            `Could not generate a unique join_code for class "${batch.classCode}".`,
          );
        }
      }

      // 2. Assignment (find or upsert by unique legacy_ref)
      const promptConfig = buildPromptConfig(batch);
      const existingAssignments = await tx
        .select({
          id: assignments.id,
          courseId: assignments.courseId,
          classId: assignments.classId,
          rubricId: assignments.rubricId,
          moduleType: assignments.moduleType,
          title: assignments.title,
          promptConfig: assignments.promptConfig,
          status: assignments.status,
        })
        .from(assignments)
        .where(eq(assignments.legacyRef, batch.legacyRef))
        .limit(1);

      let assignmentId: string;
      const existingAssignment = existingAssignments[0];
      if (!existingAssignment) {
        assignmentId = randomUUID();
        await tx.insert(assignments).values({
          id: assignmentId,
          courseId: courseRow.id,
          classId,
          rubricId: rubricRow.id,
          moduleType: batch.moduleType,
          title: batch.title,
          promptConfig,
          timeLimitSec: null,
          allowRevision: false,
          maxAttempts: 1,
          strictMode: false,
          blockPaste: false,
          status: batch.status,
          legacyRef: batch.legacyRef,
          createdAt: now,
          updatedAt: now,
        });
        counts.assignments.inserted += 1;
      } else {
        assignmentId = existingAssignment.id;
        const assignmentUnchanged =
          existingAssignment.courseId === courseRow.id &&
          existingAssignment.classId === classId &&
          existingAssignment.rubricId === rubricRow.id &&
          existingAssignment.moduleType === batch.moduleType &&
          existingAssignment.title === batch.title &&
          existingAssignment.status === batch.status &&
          stableJson(existingAssignment.promptConfig) ===
            stableJson(promptConfig);

        if (assignmentUnchanged) {
          counts.assignments.skipped += 1;
        } else {
          await tx
            .update(assignments)
            .set({
              courseId: courseRow.id,
              classId,
              rubricId: rubricRow.id,
              moduleType: batch.moduleType,
              title: batch.title,
              promptConfig,
              status: batch.status,
              updatedAt: now,
            })
            .where(eq(assignments.id, assignmentId));
          counts.assignments.updated += 1;
        }
      }

      // 3. Students, Enrollments, Submissions, Grades
      for (const student of validatedStudents) {
        totalStudents += 1;

        // 3a. User (lookup by deterministic username first, then legacy email)
        const existingByUsername = await tx
          .select({ id: user.id, role: user.role })
          .from(user)
          .where(eq(user.username, student.username))
          .limit(1);

        let existingUser = existingByUsername[0];
        if (!existingUser) {
          const existingByEmail = await tx
            .select({ id: user.id, role: user.role })
            .from(user)
            .where(eq(user.email, student.email))
            .limit(1);
          existingUser = existingByEmail[0];
        }

        let studentUserId: string;
        if (existingUser) {
          if (existingUser.role !== 'student') {
            throw new LegacyImportError(
              'USER_ROLE_CONFLICT',
              `Account "${student.username}" already exists with non-student role "${existingUser.role}".`,
            );
          }
          studentUserId = existingUser.id;
          counts.users.skipped += 1;
        } else {
          studentUserId = randomUUID();
          await tx.insert(user).values({
            id: studentUserId,
            name: student.fullName,
            email: student.email,
            emailVerified: false,
            image: null,
            username: student.username,
            displayUsername: student.username,
            role: 'student',
            studentCode: student.studentCode,
            preferredLang: 'vi',
            mustChangePassword: true,
            createdAt: now,
            updatedAt: now,
          });
          counts.users.inserted += 1;
        }

        // 3b. Class enrollment (unique (class_id, user_id))
        const existingEnrollments = await tx
          .select({
            id: classEnrollments.id,
            studentCodeInClass: classEnrollments.studentCodeInClass,
            status: classEnrollments.status,
          })
          .from(classEnrollments)
          .where(
            and(
              eq(classEnrollments.classId, classId),
              eq(classEnrollments.userId, studentUserId),
            ),
          )
          .limit(1);

        const existingEnrollment = existingEnrollments[0];
        if (!existingEnrollment) {
          await tx.insert(classEnrollments).values({
            id: randomUUID(),
            classId,
            userId: studentUserId,
            studentCodeInClass: student.studentCode,
            status: 'active',
            joinedAt: batchTimestamp,
          });
          counts.enrollments.inserted += 1;
        } else if (
          existingEnrollment.studentCodeInClass === student.studentCode
        ) {
          counts.enrollments.skipped += 1;
        } else {
          await tx
            .update(classEnrollments)
            .set({ studentCodeInClass: student.studentCode })
            .where(eq(classEnrollments.id, existingEnrollment.id));
          counts.enrollments.updated += 1;
        }

        // 3c. Submission (unique (assignment_id, student_id, attempt_no = 1))
        const existingSubmissions = await tx
          .select({
            id: submissions.id,
            classId: submissions.classId,
            content: submissions.content,
            wordCount: submissions.wordCount,
            status: submissions.status,
            submittedAt: submissions.submittedAt,
          })
          .from(submissions)
          .where(
            and(
              eq(submissions.assignmentId, assignmentId),
              eq(submissions.studentId, studentUserId),
              eq(submissions.attemptNo, 1),
            ),
          )
          .limit(1);

        let submissionId: string;
        const existingSubmission = existingSubmissions[0];
        if (!existingSubmission) {
          submissionId = randomUUID();
          await tx.insert(submissions).values({
            id: submissionId,
            assignmentId,
            studentId: studentUserId,
            classId,
            attemptNo: 1,
            content: student.content,
            wordCount: student.wordCount,
            durationSec: 0,
            telemetry: { tabSwitches: 0, pasteEvents: [] },
            isFlagged: false,
            status: 'released',
            submittedAt: batchTimestamp,
            createdAt: now,
            updatedAt: now,
          });
          counts.submissions.inserted += 1;
        } else {
          submissionId = existingSubmission.id;
          const submissionUnchanged =
            existingSubmission.classId === classId &&
            existingSubmission.wordCount === student.wordCount &&
            existingSubmission.status === 'released' &&
            existingSubmission.submittedAt !== null &&
            stableJson(existingSubmission.content) ===
              stableJson(student.content);

          if (submissionUnchanged) {
            counts.submissions.skipped += 1;
          } else {
            await tx
              .update(submissions)
              .set({
                classId,
                content: student.content,
                wordCount: student.wordCount,
                status: 'released',
                submittedAt: existingSubmission.submittedAt ?? batchTimestamp,
                updatedAt: now,
              })
              .where(eq(submissions.id, submissionId));
            counts.submissions.updated += 1;
          }
        }

        // 3d. Grade (unique (submission_id, grader_type = 'teacher'), is_released = true, released_at NOT NULL)
        const existingGrades = await tx
          .select({
            id: grades.id,
            graderId: grades.graderId,
            totalScore: grades.totalScore,
            maxScore: grades.maxScore,
            criteriaScores: grades.criteriaScores,
            inlineAnnotations: grades.inlineAnnotations,
            modelRewrite: grades.modelRewrite,
            overallFeedback: grades.overallFeedback,
            isReleased: grades.isReleased,
            releasedAt: grades.releasedAt,
          })
          .from(grades)
          .where(
            and(
              eq(grades.submissionId, submissionId),
              eq(grades.graderType, 'teacher'),
            ),
          )
          .limit(1);

        const existingGrade = existingGrades[0];
        if (!existingGrade) {
          // Ensure grades_submission_released_uidx is satisfied if an AI grade was previously released
          await tx
            .update(grades)
            .set({ isReleased: false, releasedAt: null, updatedAt: now })
            .where(
              and(
                eq(grades.submissionId, submissionId),
                eq(grades.graderType, 'ai'),
                eq(grades.isReleased, true),
              ),
            );

          await tx.insert(grades).values({
            id: randomUUID(),
            submissionId,
            graderType: 'teacher',
            graderId: null,
            totalScore: student.totalScore,
            maxScore: student.maxScore,
            criteriaScores: student.criteriaScores,
            inlineAnnotations: student.inlineAnnotations,
            modelRewrite: student.modelRewrite,
            overallFeedback: student.overallFeedback,
            isReleased: true,
            releasedAt: batchTimestamp,
            createdAt: now,
            updatedAt: now,
          });
          counts.grades.inserted += 1;
        } else if (existingGrade.graderId !== null) {
          // Preserve live LMS grades edited by a specific teacher instead of clobbering on re-import
          counts.grades.skipped += 1;
        } else {
          const gradeUnchanged =
            Number(existingGrade.totalScore) === student.totalScore &&
            Number(existingGrade.maxScore) === student.maxScore &&
            existingGrade.modelRewrite === student.modelRewrite &&
            existingGrade.overallFeedback === student.overallFeedback &&
            existingGrade.isReleased === true &&
            existingGrade.releasedAt !== null &&
            stableJson(existingGrade.criteriaScores) ===
              stableJson(student.criteriaScores) &&
            stableJson(existingGrade.inlineAnnotations) ===
              stableJson(student.inlineAnnotations);

          if (gradeUnchanged) {
            counts.grades.skipped += 1;
          } else {
            await tx
              .update(grades)
              .set({ isReleased: false, releasedAt: null, updatedAt: now })
              .where(
                and(
                  eq(grades.submissionId, submissionId),
                  eq(grades.graderType, 'ai'),
                  eq(grades.isReleased, true),
                ),
              );

            await tx
              .update(grades)
              .set({
                totalScore: student.totalScore,
                maxScore: student.maxScore,
                criteriaScores: student.criteriaScores,
                inlineAnnotations: student.inlineAnnotations,
                modelRewrite: student.modelRewrite,
                overallFeedback: student.overallFeedback,
                isReleased: true,
                releasedAt: existingGrade.releasedAt ?? batchTimestamp,
                updatedAt: now,
              })
              .where(eq(grades.id, existingGrade.id));
            counts.grades.updated += 1;
          }
        }
      }
    });

    addCounts(totals, counts);
    summaries.push({
      legacyRef: batch.legacyRef,
      classCode: batch.classCode,
      courseSlug: batch.courseSlug,
      rubricCode: batch.rubricCode,
      moduleType: batch.moduleType,
      title: batch.title,
      studentCount: batch.students.length,
      counts,
    });
  }

  return {
    dryRun: false,
    batchesProcessed: batches.length,
    totalStudents,
    totals,
    batches: summaries,
  };
}

/**
 * End-to-end helper: safely collects local HTML files (via `--input` and/or `--manifest`),
 * parses & validates every file, then executes idempotent import (or dry-run).
 */
export async function importLegacyFiles(options: {
  inputs?: readonly string[];
  manifestPath?: string;
  allowedBaseDir?: string;
  resolveFromDir?: string;
  dryRun?: boolean;
  db: LegacyImporterDb | null;
  now?: Date;
}): Promise<LegacyImportResult> {
  const specs = collectLegacyInputSpecs({
    inputs: options.inputs,
    manifestPath: options.manifestPath,
    allowedBaseDir: options.allowedBaseDir,
    resolveFromDir: options.resolveFromDir,
  });

  const parsedBatches: ParsedLegacyBatch[] = [];
  for (const spec of specs) {
    const html = readFileSync(spec.filePath, 'utf8');
    const parsed = parseLegacyResultHtml(html, spec.overrides);
    if (!parsed.ok) {
      throw new LegacyImportError(
        'PARSE_FAILED',
        `Failed to parse legacy HTML file "${path.basename(spec.filePath)}".`,
        parsed.errors,
      );
    }
    parsedBatches.push(parsed.batch);
  }

  return importLegacyBatches(parsedBatches, {
    db: options.db,
    dryRun: options.dryRun,
    now: options.now,
  });
}
