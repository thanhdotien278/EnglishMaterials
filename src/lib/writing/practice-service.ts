import { randomUUID } from 'node:crypto';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { getDb } from '@/db';
import type * as schema from '@/db/schema';
import {
  assignments,
  classEnrollments,
  classes,
  classTeachers,
  courses,
  grades,
  rubrics,
  submissions,
  type AssignmentPromptConfig,
  type AssignmentStatus,
  type SubmissionContent,
  type SubmissionPracticeState,
  type SubmissionStatus,
  type SubmissionTelemetry,
} from '@/db/schema';
import { extractPgError } from '@/lib/classes/validation';
import { canAccessClass } from '@/lib/rbac';
import type { AuthenticatedRole } from '@/lib/rbac-policy';
import { countWords } from '@/lib/results/revisions';
import {
  buildEffectiveSteps,
  CANONICAL_PRACTICE_ASSIGNMENTS,
  getCanonicalPracticeTemplateById,
  getPracticeModeConfig,
  resolvePracticeModeId,
} from './practice-modes';
import {
  assembleSubmissionText,
  evaluateStrictModeFlag,
  mapPracticeZodErrorCode,
  mergeStepElapsedMonotonic,
  mergeTelemetryMonotonic,
  practiceDraftPayloadSchema,
  practiceSubmitPayloadSchema,
  sanitizeTelemetry,
  type PracticeDraftPayload,
  type PracticeDraftPayloadInput,
  type PracticeSubmitPayload,
  type PracticeSubmitPayloadInput,
} from './practice-telemetry';
import type {
  PracticeDraftSnapshot,
  PracticeHubAssignmentItem,
  PracticeHubData,
  PracticeHubModeItem,
  PracticeSubmittedSnapshot,
  PracticeWorkspaceData,
  PracticeWorkspaceState,
  SavePracticeDraftResultData,
  SubmitPracticeResultData,
} from './practice-types';

type DbLike = Pick<
  NodePgDatabase<typeof schema>,
  'select' | 'insert' | 'update' | 'transaction'
>;

type ReadExecutor = Pick<NodePgDatabase<typeof schema>, 'select'>;
type EnsureExecutor = Pick<NodePgDatabase<typeof schema>, 'select' | 'insert'>;

export type PracticeHubResult =
  | { status: 'ok'; data: PracticeHubData }
  | { status: 'db_error' };

export type PracticeWorkspaceResult =
  | { status: 'ok'; workspace: PracticeWorkspaceData }
  | { status: 'not_found' }
  | { status: 'forbidden' }
  | { status: 'db_error' };

export type SavePracticeDraftResult =
  | { ok: true; data: SavePracticeDraftResultData }
  | {
      ok: false;
      status: 400 | 403 | 404 | 409 | 503;
      code: string;
    };

export type SubmitPracticeResult =
  | { ok: true; data: SubmitPracticeResultData }
  | {
      ok: false;
      status: 400 | 403 | 404 | 409 | 503;
      code: string;
    };

const TIMEOUT_GRACE_WINDOW_SEC = 5;

function toIso(value: Date | string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toRequiredIso(value: Date | string): string {
  return toIso(value) ?? new Date(0).toISOString();
}

function sanitizePromptConfig(raw: unknown): AssignmentPromptConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  return raw as AssignmentPromptConfig;
}

function extractDraftParts(
  rawContent: unknown,
  stepCount: number,
): {
  text: string;
  title: string;
  sections: Record<string, string>;
  practiceState: SubmissionPracticeState;
} {
  if (!rawContent || typeof rawContent !== 'object') {
    return {
      text: '',
      title: '',
      sections: {},
      practiceState: { activeStepIndex: 0, stepElapsedSec: {} },
    };
  }

  const content = rawContent as Record<string, unknown>;
  const text = typeof content.text === 'string' ? content.text : '';
  const title = typeof content.title === 'string' ? content.title : '';

  const sections: Record<string, string> = {};
  if (content.sections && typeof content.sections === 'object') {
    for (const [k, v] of Object.entries(
      content.sections as Record<string, unknown>,
    )) {
      if (
        k !== '__proto__' &&
        k !== 'constructor' &&
        k !== 'prototype' &&
        typeof v === 'string'
      ) {
        sections[k] = v;
      }
    }
  }

  let activeStepIndex = 0;
  const stepElapsedSec: Record<string, number> = {};
  if (content.practiceState && typeof content.practiceState === 'object') {
    const ps = content.practiceState as {
      activeStepIndex?: unknown;
      stepElapsedSec?: unknown;
    };
    if (
      typeof ps.activeStepIndex === 'number' &&
      Number.isInteger(ps.activeStepIndex) &&
      ps.activeStepIndex >= 0
    ) {
      activeStepIndex =
        stepCount > 0 ? Math.min(ps.activeStepIndex, stepCount - 1) : 0;
    }
    if (ps.stepElapsedSec && typeof ps.stepElapsedSec === 'object') {
      for (const [k, v] of Object.entries(
        ps.stepElapsedSec as Record<string, unknown>,
      )) {
        if (
          k !== '__proto__' &&
          k !== 'constructor' &&
          k !== 'prototype' &&
          typeof v === 'number' &&
          Number.isFinite(v) &&
          v >= 0
        ) {
          stepElapsedSec[k] = Math.floor(v);
        }
      }
    }
  }

  return {
    text,
    title,
    sections,
    practiceState: { activeStepIndex, stepElapsedSec },
  };
}

function buildSubmissionContentPayload(params: {
  text: string;
  title?: string;
  sections: Record<string, string>;
  activeStepIndex: number;
  stepElapsedSec: Record<string, number>;
}): SubmissionContent {
  const cleanSections: Record<string, string> = {};
  for (const [key, value] of Object.entries(params.sections)) {
    if (typeof value === 'string' && value.length > 0) {
      cleanSections[key] = value;
    }
  }

  const content: SubmissionContent = {
    text: params.text,
    practiceState: {
      activeStepIndex: params.activeStepIndex,
      stepElapsedSec: params.stepElapsedSec,
    },
  };

  if (params.title) {
    content.title = params.title;
  }
  if (Object.keys(cleanSections).length > 0) {
    content.sections = cleanSections;
  }

  return content;
}

/**
 * Idempotently seeds the 5 canonical self-practice open assignments (`classId = null`).
 * Safely skips any template whose course or rubric is not yet present.
 */
export async function seedPracticeAssignments(db: DbLike): Promise<number> {
  const now = new Date();
  let seededCount = 0;

  await db.transaction(async (tx) => {
    const courseRows = await tx
      .select({ id: courses.id, slug: courses.slug })
      .from(courses);
    const rubricRows = await tx
      .select({ id: rubrics.id, code: rubrics.code })
      .from(rubrics);

    const courseBySlug = new Map(courseRows.map((c) => [c.slug, c.id]));
    const rubricByCode = new Map(rubricRows.map((r) => [r.code, r.id]));

    for (const template of CANONICAL_PRACTICE_ASSIGNMENTS) {
      const courseId = courseBySlug.get(template.courseSlug);
      const rubricId = rubricByCode.get(template.rubricCode);
      if (!courseId || !rubricId) {
        continue;
      }

      await tx
        .insert(assignments)
        .values({
          id: template.id,
          courseId,
          classId: null,
          rubricId,
          moduleType: template.moduleType,
          title: template.title,
          promptConfig: template.promptConfig,
          timeLimitSec: template.timeLimitSec,
          allowRevision: template.allowRevision,
          maxAttempts: template.maxAttempts,
          strictMode: template.strictMode,
          blockPaste: template.blockPaste,
          status: template.status,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: assignments.id,
          set: {
            courseId,
            rubricId,
            moduleType: template.moduleType,
            title: template.title,
            promptConfig: template.promptConfig,
            timeLimitSec: template.timeLimitSec,
            allowRevision: template.allowRevision,
            maxAttempts: template.maxAttempts,
            strictMode: template.strictMode,
            blockPaste: template.blockPaste,
            status: template.status,
            updatedAt: now,
          },
        });
      seededCount += 1;
    }
  });

  return seededCount;
}

/**
 * Lazily ensures a single canonical self-practice assignment exists in PostgreSQL
 * if the user navigates directly before `db:seed` has been re-run.
 */
export async function ensureCanonicalPracticeAssignmentInDb(
  assignmentId: string,
  db: EnsureExecutor,
): Promise<boolean> {
  const template = getCanonicalPracticeTemplateById(assignmentId);
  if (!template) {
    return false;
  }

  const existing = await db
    .select({ id: assignments.id })
    .from(assignments)
    .where(eq(assignments.id, template.id))
    .limit(1);

  if (existing[0]) {
    return true;
  }

  const [courseRows, rubricRows] = await Promise.all([
    db
      .select({ id: courses.id })
      .from(courses)
      .where(eq(courses.slug, template.courseSlug))
      .limit(1),
    db
      .select({ id: rubrics.id })
      .from(rubrics)
      .where(eq(rubrics.code, template.rubricCode))
      .limit(1),
  ]);

  const courseId = courseRows[0]?.id;
  const rubricId = rubricRows[0]?.id;
  if (!courseId || !rubricId) {
    return false;
  }

  const now = new Date();
  await db
    .insert(assignments)
    .values({
      id: template.id,
      courseId,
      classId: null,
      rubricId,
      moduleType: template.moduleType,
      title: template.title,
      promptConfig: template.promptConfig,
      timeLimitSec: template.timeLimitSec,
      allowRevision: template.allowRevision,
      maxAttempts: template.maxAttempts,
      strictMode: template.strictMode,
      blockPaste: template.blockPaste,
      status: template.status,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing({ target: assignments.id });

  return true;
}

interface SummaryLikeRow {
  id: string;
  attemptNo: number;
  status: SubmissionStatus;
}

interface AttemptEvaluationResult<T extends SummaryLikeRow> {
  eligibleDraft: T | null;
  nonDrafts: T[];
  latestNonDraft: T | null;
  latestReleased: boolean;
  hasPendingAttempt: boolean;
  workspaceState: PracticeWorkspaceState;
  attemptNo: number;
  canStartNewAttempt: boolean;
  mutationError: { status: 403 | 409; code: string } | null;
}

/**
 * Unified eligibility evaluator shared by Hub, Workspace, Draft, and Submit flows.
 * Invalidates stale drafts when assignment `maxAttempts`/`allowRevision` tightens
 * or when a prior non-draft attempt is still pending grade release.
 */
function evaluateAttemptState<T extends SummaryLikeRow>(params: {
  assignmentStatus: AssignmentStatus;
  classId: string | null;
  allowRevision: boolean;
  maxAttempts: number;
  siblings: readonly T[];
  releasedSet: Set<string>;
}): AttemptEvaluationResult<T> {
  const effectiveMaxAttempts = Math.max(1, params.maxAttempts);

  let draftRow: T | null = null;
  const nonDrafts: T[] = [];

  for (const row of params.siblings) {
    if (row.status === 'draft') {
      if (!draftRow || row.attemptNo >= draftRow.attemptNo) {
        draftRow = row;
      }
    } else {
      nonDrafts.push(row);
    }
  }

  nonDrafts.sort((a, b) => b.attemptNo - a.attemptNo);
  const latestNonDraft = nonDrafts[0] ?? null;
  const latestReleased = latestNonDraft
    ? params.releasedSet.has(latestNonDraft.id)
    : false;
  const hasPendingAttempt =
    Boolean(params.classId) &&
    nonDrafts.some((row) => !params.releasedSet.has(row.id));

  if (draftRow) {
    const draftOverMax = draftRow.attemptNo > effectiveMaxAttempts;
    const draftRevisionBlocked =
      Boolean(params.classId) && draftRow.attemptNo > 1 && !params.allowRevision;
    const draftBlockedByPending = Boolean(params.classId) && hasPendingAttempt;

    if (!draftOverMax && !draftRevisionBlocked && !draftBlockedByPending) {
      return {
        eligibleDraft: draftRow,
        nonDrafts,
        latestNonDraft,
        latestReleased,
        hasPendingAttempt,
        workspaceState:
          params.assignmentStatus === 'closed' ? 'closed' : 'ready',
        attemptNo: draftRow.attemptNo,
        canStartNewAttempt: params.assignmentStatus === 'open',
        mutationError:
          params.assignmentStatus === 'open'
            ? null
            : { status: 403, code: 'ASSIGNMENT_NOT_OPEN' },
      };
    }

    const fallbackAttemptNo = latestNonDraft?.attemptNo ?? draftRow.attemptNo;
    if (params.assignmentStatus === 'closed') {
      return {
        eligibleDraft: null,
        nonDrafts,
        latestNonDraft,
        latestReleased,
        hasPendingAttempt,
        workspaceState: 'closed',
        attemptNo: fallbackAttemptNo,
        canStartNewAttempt: false,
        mutationError: { status: 403, code: 'ASSIGNMENT_NOT_OPEN' },
      };
    }
    if (draftBlockedByPending) {
      return {
        eligibleDraft: null,
        nonDrafts,
        latestNonDraft,
        latestReleased,
        hasPendingAttempt,
        workspaceState: 'pending_review',
        attemptNo: fallbackAttemptNo,
        canStartNewAttempt: false,
        mutationError: { status: 409, code: 'PENDING_REVISION_EXISTS' },
      };
    }
    if (draftRevisionBlocked) {
      return {
        eligibleDraft: null,
        nonDrafts,
        latestNonDraft,
        latestReleased,
        hasPendingAttempt,
        workspaceState: 'submitted_locked',
        attemptNo: fallbackAttemptNo,
        canStartNewAttempt: false,
        mutationError: { status: 409, code: 'ALREADY_SUBMITTED' },
      };
    }
    return {
      eligibleDraft: null,
      nonDrafts,
      latestNonDraft,
      latestReleased,
      hasPendingAttempt,
      workspaceState: 'submitted_locked',
      attemptNo: fallbackAttemptNo,
      canStartNewAttempt: false,
      mutationError: { status: 403, code: 'MAX_ATTEMPTS_REACHED' },
    };
  }

  if (params.assignmentStatus === 'closed') {
    return {
      eligibleDraft: null,
      nonDrafts,
      latestNonDraft,
      latestReleased,
      hasPendingAttempt,
      workspaceState: 'closed',
      attemptNo: latestNonDraft?.attemptNo ?? 1,
      canStartNewAttempt: false,
      mutationError: { status: 403, code: 'ASSIGNMENT_NOT_OPEN' },
    };
  }

  if (!latestNonDraft) {
    return {
      eligibleDraft: null,
      nonDrafts,
      latestNonDraft,
      latestReleased,
      hasPendingAttempt,
      workspaceState: 'ready',
      attemptNo: 1,
      canStartNewAttempt: true,
      mutationError: null,
    };
  }

  if (!params.classId) {
    if (latestNonDraft.attemptNo < effectiveMaxAttempts) {
      return {
        eligibleDraft: null,
        nonDrafts,
        latestNonDraft,
        latestReleased,
        hasPendingAttempt,
        workspaceState: 'ready',
        attemptNo: latestNonDraft.attemptNo + 1,
        canStartNewAttempt: true,
        mutationError: null,
      };
    }
    return {
      eligibleDraft: null,
      nonDrafts,
      latestNonDraft,
      latestReleased,
      hasPendingAttempt,
      workspaceState: 'submitted_locked',
      attemptNo: latestNonDraft.attemptNo,
      canStartNewAttempt: false,
      mutationError: { status: 403, code: 'MAX_ATTEMPTS_REACHED' },
    };
  }

  if (latestNonDraft.attemptNo >= effectiveMaxAttempts) {
    return {
      eligibleDraft: null,
      nonDrafts,
      latestNonDraft,
      latestReleased,
      hasPendingAttempt,
      workspaceState: 'submitted_locked',
      attemptNo: latestNonDraft.attemptNo,
      canStartNewAttempt: false,
      mutationError: { status: 403, code: 'MAX_ATTEMPTS_REACHED' },
    };
  }

  if (!params.allowRevision) {
    return {
      eligibleDraft: null,
      nonDrafts,
      latestNonDraft,
      latestReleased,
      hasPendingAttempt,
      workspaceState: 'submitted_locked',
      attemptNo: latestNonDraft.attemptNo,
      canStartNewAttempt: false,
      mutationError: { status: 409, code: 'ALREADY_SUBMITTED' },
    };
  }

  if (hasPendingAttempt) {
    return {
      eligibleDraft: null,
      nonDrafts,
      latestNonDraft,
      latestReleased,
      hasPendingAttempt,
      workspaceState: 'pending_review',
      attemptNo: latestNonDraft.attemptNo,
      canStartNewAttempt: false,
      mutationError: { status: 409, code: 'PENDING_REVISION_EXISTS' },
    };
  }

  return {
    eligibleDraft: null,
    nonDrafts,
    latestNonDraft,
    latestReleased,
    hasPendingAttempt,
    workspaceState: 'ready',
    attemptNo: latestNonDraft.attemptNo + 1,
    canStartNewAttempt: true,
    mutationError: null,
  };
}

async function isStudentEnrolledInClassWithExecutor(
  executor: ReadExecutor,
  userId: string,
  classId: string,
): Promise<boolean> {
  const rows = await executor
    .select({ id: classEnrollments.id })
    .from(classEnrollments)
    .where(
      and(
        eq(classEnrollments.classId, classId),
        eq(classEnrollments.userId, userId),
        eq(classEnrollments.status, 'active'),
      ),
    )
    .limit(1);

  return rows.length > 0;
}

async function isTeacherAssignedToClassWithExecutor(
  executor: ReadExecutor,
  userId: string,
  classId: string,
): Promise<boolean> {
  const rows = await executor
    .select({ classId: classTeachers.classId })
    .from(classTeachers)
    .where(
      and(
        eq(classTeachers.classId, classId),
        eq(classTeachers.teacherId, userId),
      ),
    )
    .limit(1);

  return rows.length > 0;
}

/**
 * Authorizes access using the caller's active `db` / `tx` executor so DB errors
 * surface as 503 instead of 403 and no second connection is acquired inside transactions.
 * Class-scoped mutations (`mode === 'write'`) are restricted to `student` viewers.
 */
async function authorizeAssignmentAccess(
  executor: ReadExecutor,
  viewer: { id: string; role: AuthenticatedRole },
  classId: string | null,
  mode: 'read' | 'write',
): Promise<boolean> {
  if (!classId) {
    return true;
  }
  if (mode === 'write' && viewer.role !== 'student') {
    return false;
  }
  return canAccessClass(
    { id: viewer.id, role: viewer.role },
    classId,
    {
      mode: 'read',
      isStudentEnrolled: (userId, targetClassId) =>
        isStudentEnrolledInClassWithExecutor(executor, userId, targetClassId),
      isTeacherAssigned: (userId, targetClassId) =>
        isTeacherAssignedToClassWithExecutor(executor, userId, targetClassId),
    },
  );
}

interface ViewerSubmissionSummaryRow extends SummaryLikeRow {
  assignmentId: string;
  updatedAt: Date | string;
}

/**
 * Lists open class writing assignments accessible to the viewer plus the 5 canonical
 * timed self-practice modes with the viewer's draft/submission progress.
 */
export async function listWritingPracticeHubData(viewer: {
  id: string;
  role: AuthenticatedRole;
}): Promise<PracticeHubResult> {
  const db = getDb();
  if (!db) {
    return { status: 'db_error' };
  }

  try {
    let accessibleClassIds: string[] = [];

    if (viewer.role === 'student') {
      const enrollmentRows = await db
        .select({ classId: classEnrollments.classId })
        .from(classEnrollments)
        .where(
          and(
            eq(classEnrollments.userId, viewer.id),
            eq(classEnrollments.status, 'active'),
          ),
        );
      accessibleClassIds = enrollmentRows.map((row) => row.classId);
    } else if (viewer.role === 'teacher') {
      const teacherRows = await db
        .select({ classId: classTeachers.classId })
        .from(classTeachers)
        .where(eq(classTeachers.teacherId, viewer.id));
      accessibleClassIds = teacherRows.map((row) => row.classId);
    } else {
      const allClassRows = await db.select({ id: classes.id }).from(classes);
      accessibleClassIds = allClassRows.map((row) => row.id);
    }

    const classAssignmentRows =
      accessibleClassIds.length > 0
        ? await db
            .select({
              id: assignments.id,
              classId: assignments.classId,
              classCode: classes.code,
              className: classes.name,
              courseSlug: courses.slug,
              rubricTitle: rubrics.title,
              moduleType: assignments.moduleType,
              title: assignments.title,
              promptConfig: assignments.promptConfig,
              timeLimitSec: assignments.timeLimitSec,
              allowRevision: assignments.allowRevision,
              maxAttempts: assignments.maxAttempts,
              strictMode: assignments.strictMode,
              blockPaste: assignments.blockPaste,
            })
            .from(assignments)
            .innerJoin(classes, eq(assignments.classId, classes.id))
            .innerJoin(courses, eq(assignments.courseId, courses.id))
            .innerJoin(rubrics, eq(assignments.rubricId, rubrics.id))
            .where(
              and(
                inArray(assignments.classId, accessibleClassIds),
                eq(assignments.status, 'open'),
              ),
            )
            .orderBy(desc(assignments.updatedAt))
        : [];

    const canonicalIds = CANONICAL_PRACTICE_ASSIGNMENTS.map((item) => item.id);
    const trackedAssignmentIds = Array.from(
      new Set(
        viewer.role === 'student'
          ? [...canonicalIds, ...classAssignmentRows.map((row) => row.id)]
          : canonicalIds,
      ),
    );

    const viewerSubmissions =
      trackedAssignmentIds.length > 0
        ? ((await db
            .select({
              id: submissions.id,
              assignmentId: submissions.assignmentId,
              attemptNo: submissions.attemptNo,
              status: submissions.status,
              updatedAt: submissions.updatedAt,
            })
            .from(submissions)
            .where(
              and(
                eq(submissions.studentId, viewer.id),
                inArray(submissions.assignmentId, trackedAssignmentIds),
              ),
            )
            .orderBy(desc(submissions.attemptNo))) as ViewerSubmissionSummaryRow[])
        : [];

    const nonDraftIds = viewerSubmissions
      .filter((row) => row.status !== 'draft')
      .map((row) => row.id);
    const releasedRows =
      nonDraftIds.length > 0
        ? await db
            .select({ submissionId: grades.submissionId })
            .from(grades)
            .where(
              and(
                inArray(grades.submissionId, nonDraftIds),
                eq(grades.isReleased, true),
              ),
            )
        : [];
    const releasedSet = new Set(releasedRows.map((row) => row.submissionId));

    const siblingsByAssignment = new Map<string, ViewerSubmissionSummaryRow[]>();
    for (const row of viewerSubmissions) {
      const list = siblingsByAssignment.get(row.assignmentId);
      if (list) {
        list.push(row);
      } else {
        siblingsByAssignment.set(row.assignmentId, [row]);
      }
    }

    const classAssignments: PracticeHubAssignmentItem[] = classAssignmentRows
      .filter((row): row is typeof row & { classId: string } =>
        Boolean(row.classId),
      )
      .map((row) => {
        const promptConfig = sanitizePromptConfig(row.promptConfig);
        const modeId = resolvePracticeModeId(row.moduleType, promptConfig);
        const modeConfig = getPracticeModeConfig(modeId);
        const timeLimitSec =
          typeof row.timeLimitSec === 'number' && row.timeLimitSec > 0
            ? row.timeLimitSec
            : modeConfig.defaultTimeLimitSec;

        if (viewer.role !== 'student') {
          return {
            assignmentId: row.id,
            classId: row.classId,
            classCode: row.classCode,
            className: row.className,
            courseSlug: row.courseSlug,
            modeId,
            moduleType: row.moduleType,
            title: row.title,
            rubricTitle: row.rubricTitle,
            timeLimitSec,
            stepCount: modeConfig.steps.length,
            strictMode: Boolean(row.strictMode),
            blockPaste: Boolean(row.strictMode && row.blockPaste),
            allowRevision: Boolean(row.allowRevision),
            maxAttempts: row.maxAttempts,
            draftInProgress: false,
            draftUpdatedAt: null,
            submittedCount: 0,
            latestSubmissionId: null,
            latestStatus: null,
            latestIsReleased: false,
            latestAttemptNo: 0,
            canStartNewAttempt: false,
          };
        }

        const evaluation = evaluateAttemptState({
          assignmentStatus: 'open',
          classId: row.classId,
          allowRevision: Boolean(row.allowRevision),
          maxAttempts: row.maxAttempts,
          siblings: siblingsByAssignment.get(row.id) ?? [],
          releasedSet,
        });

        return {
          assignmentId: row.id,
          classId: row.classId,
          classCode: row.classCode,
          className: row.className,
          courseSlug: row.courseSlug,
          modeId,
          moduleType: row.moduleType,
          title: row.title,
          rubricTitle: row.rubricTitle,
          timeLimitSec,
          stepCount: modeConfig.steps.length,
          strictMode: Boolean(row.strictMode),
          blockPaste: Boolean(row.strictMode && row.blockPaste),
          allowRevision: Boolean(row.allowRevision),
          maxAttempts: row.maxAttempts,
          draftInProgress: Boolean(evaluation.eligibleDraft),
          draftUpdatedAt: evaluation.eligibleDraft
            ? toIso(evaluation.eligibleDraft.updatedAt)
            : null,
          submittedCount: evaluation.nonDrafts.length,
          latestSubmissionId: evaluation.latestNonDraft?.id ?? null,
          latestStatus: evaluation.latestNonDraft?.status ?? null,
          latestIsReleased: evaluation.latestReleased,
          latestAttemptNo:
            evaluation.eligibleDraft?.attemptNo ??
            evaluation.latestNonDraft?.attemptNo ??
            0,
          canStartNewAttempt: evaluation.canStartNewAttempt,
        };
      });

    const selfPracticeModes: PracticeHubModeItem[] =
      CANONICAL_PRACTICE_ASSIGNMENTS.map((template) => {
        const modeConfig = getPracticeModeConfig(template.modeId);
        const evaluation = evaluateAttemptState({
          assignmentStatus: 'open',
          classId: null,
          allowRevision: template.allowRevision,
          maxAttempts: template.maxAttempts,
          siblings: siblingsByAssignment.get(template.id) ?? [],
          releasedSet,
        });

        return {
          assignmentId: template.id,
          modeId: template.modeId,
          titleVi: modeConfig.titleVi,
          titleEn: modeConfig.titleEn,
          subtitleVi: modeConfig.subtitleVi,
          subtitleEn: modeConfig.subtitleEn,
          timeLimitSec: template.timeLimitSec,
          stepCount: modeConfig.steps.length,
          recommendedMinWords: modeConfig.recommendedMinWords,
          recommendedMaxWords: modeConfig.recommendedMaxWords,
          maxAttempts: template.maxAttempts,
          draftInProgress: Boolean(evaluation.eligibleDraft),
          draftUpdatedAt: evaluation.eligibleDraft
            ? toIso(evaluation.eligibleDraft.updatedAt)
            : null,
          submittedCount: evaluation.nonDrafts.length,
          latestSubmissionId: evaluation.latestNonDraft?.id ?? null,
          latestAttemptNo:
            evaluation.eligibleDraft?.attemptNo ??
            evaluation.latestNonDraft?.attemptNo ??
            0,
          canStartNewAttempt: evaluation.canStartNewAttempt,
        };
      });

    return {
      status: 'ok',
      data: {
        classAssignments,
        selfPracticeModes,
      },
    };
  } catch (error) {
    console.error('[writing-practice] Failed to list hub data:', error);
    return { status: 'db_error' };
  }
}

async function queryWorkspaceAssignmentRow(
  executor: ReadExecutor,
  assignmentId: string,
) {
  const rows = await executor
    .select({
      id: assignments.id,
      title: assignments.title,
      courseId: assignments.courseId,
      courseSlug: courses.slug,
      classId: assignments.classId,
      classCode: classes.code,
      className: classes.name,
      rubricId: assignments.rubricId,
      rubricCode: rubrics.code,
      rubricTitle: rubrics.title,
      moduleType: assignments.moduleType,
      promptConfig: assignments.promptConfig,
      timeLimitSec: assignments.timeLimitSec,
      allowRevision: assignments.allowRevision,
      maxAttempts: assignments.maxAttempts,
      strictMode: assignments.strictMode,
      blockPaste: assignments.blockPaste,
      status: assignments.status,
    })
    .from(assignments)
    .innerJoin(courses, eq(assignments.courseId, courses.id))
    .innerJoin(rubrics, eq(assignments.rubricId, rubrics.id))
    .leftJoin(classes, eq(assignments.classId, classes.id))
    .where(eq(assignments.id, assignmentId))
    .limit(1);

  return rows[0];
}

/**
 * Loads the timed practice workspace for `assignmentId` with server-side RBAC,
 * restored draft state, effective step configuration, and attempt eligibility.
 */
export async function getWritingPracticeWorkspace(
  viewer: { id: string; role: AuthenticatedRole },
  assignmentId: string,
): Promise<PracticeWorkspaceResult> {
  const trimmedId = typeof assignmentId === 'string' ? assignmentId.trim() : '';
  if (!trimmedId) {
    return { status: 'not_found' };
  }

  const db = getDb();
  if (!db) {
    return { status: 'db_error' };
  }

  try {
    let assignment = await queryWorkspaceAssignmentRow(db, trimmedId);
    if (!assignment && getCanonicalPracticeTemplateById(trimmedId)) {
      const ensured = await ensureCanonicalPracticeAssignmentInDb(trimmedId, db);
      if (ensured) {
        assignment = await queryWorkspaceAssignmentRow(db, trimmedId);
      }
    }

    if (!assignment) {
      return { status: 'not_found' };
    }

    const allowed = await authorizeAssignmentAccess(
      db,
      viewer,
      assignment.classId,
      'read',
    );
    if (!allowed) {
      return { status: 'forbidden' };
    }

    if (assignment.status === 'draft') {
      return { status: 'forbidden' };
    }

    const promptConfig = sanitizePromptConfig(assignment.promptConfig);
    const modeId = resolvePracticeModeId(assignment.moduleType, promptConfig);
    const modeConfig = getPracticeModeConfig(modeId);
    const effectiveTimeLimitSec =
      typeof assignment.timeLimitSec === 'number' && assignment.timeLimitSec > 0
        ? assignment.timeLimitSec
        : modeConfig.defaultTimeLimitSec;
    const effectiveSteps = buildEffectiveSteps(modeConfig, effectiveTimeLimitSec);

    const readOnlyPreview = Boolean(
      assignment.classId && viewer.role !== 'student',
    );

    const siblingRows = readOnlyPreview
      ? []
      : await db
          .select({
            id: submissions.id,
            attemptNo: submissions.attemptNo,
            content: submissions.content,
            wordCount: submissions.wordCount,
            durationSec: submissions.durationSec,
            telemetry: submissions.telemetry,
            isFlagged: submissions.isFlagged,
            status: submissions.status,
            submittedAt: submissions.submittedAt,
            updatedAt: submissions.updatedAt,
          })
          .from(submissions)
          .where(
            and(
              eq(submissions.assignmentId, assignment.id),
              eq(submissions.studentId, viewer.id),
            ),
          )
          .orderBy(desc(submissions.attemptNo));

    const nonDraftRows = siblingRows.filter((row) => row.status !== 'draft');
    let releasedSet = new Set<string>();
    if (nonDraftRows.length > 0 && assignment.classId) {
      const releasedRows = await db
        .select({ submissionId: grades.submissionId })
        .from(grades)
        .where(
          and(
            inArray(
              grades.submissionId,
              nonDraftRows.map((row) => row.id),
            ),
            eq(grades.isReleased, true),
          ),
        );
      releasedSet = new Set(releasedRows.map((row) => row.submissionId));
    }

    const evaluation = evaluateAttemptState({
      assignmentStatus: assignment.status as AssignmentStatus,
      classId: assignment.classId,
      allowRevision: Boolean(assignment.allowRevision),
      maxAttempts: assignment.maxAttempts,
      siblings: siblingRows,
      releasedSet,
    });

    let draft: PracticeDraftSnapshot | null = null;
    if (
      !readOnlyPreview &&
      evaluation.eligibleDraft &&
      evaluation.workspaceState === 'ready'
    ) {
      const draftRow = evaluation.eligibleDraft;
      const parts = extractDraftParts(draftRow.content, effectiveSteps.length);
      draft = {
        submissionId: draftRow.id,
        attemptNo: draftRow.attemptNo,
        text: parts.text,
        title: parts.title,
        sections: parts.sections,
        practiceState: parts.practiceState,
        wordCount: draftRow.wordCount,
        durationSec: Math.min(
          effectiveTimeLimitSec,
          Math.max(0, draftRow.durationSec),
        ),
        telemetry: assignment.strictMode
          ? sanitizeTelemetry(draftRow.telemetry)
          : { tabSwitches: 0, pasteEvents: [] },
        isFlagged: Boolean(draftRow.isFlagged),
        updatedAt: toRequiredIso(draftRow.updatedAt),
      };
    }

    const latestSubmitted: PracticeSubmittedSnapshot | null =
      !readOnlyPreview && evaluation.latestNonDraft
        ? {
            submissionId: evaluation.latestNonDraft.id,
            attemptNo: evaluation.latestNonDraft.attemptNo,
            status: evaluation.latestNonDraft.status,
            wordCount: evaluation.latestNonDraft.wordCount,
            durationSec: evaluation.latestNonDraft.durationSec,
            submittedAt: toIso(evaluation.latestNonDraft.submittedAt),
            isReleased: evaluation.latestReleased,
          }
        : null;

    return {
      status: 'ok',
      workspace: {
        state: evaluation.workspaceState,
        viewerId: viewer.id,
        readOnlyPreview,
        assignment: {
          id: assignment.id,
          title: assignment.title,
          courseId: assignment.courseId,
          courseSlug: assignment.courseSlug,
          classId: assignment.classId ?? null,
          classCode: assignment.classCode ?? null,
          className: assignment.className ?? null,
          rubricId: assignment.rubricId,
          rubricCode: assignment.rubricCode,
          rubricTitle: assignment.rubricTitle,
          moduleType: assignment.moduleType,
          modeId,
          promptConfig,
          timeLimitSec: effectiveTimeLimitSec,
          allowRevision: Boolean(assignment.allowRevision),
          maxAttempts: assignment.maxAttempts,
          strictMode: Boolean(assignment.strictMode),
          blockPaste: Boolean(assignment.strictMode && assignment.blockPaste),
          status: assignment.status as AssignmentStatus,
        },
        modeConfig,
        effectiveSteps,
        attemptNo: evaluation.attemptNo,
        draft,
        latestSubmitted,
      },
    };
  } catch (error) {
    console.error('[writing-practice] Failed to load workspace:', error);
    return { status: 'db_error' };
  }
}

interface TxSubmissionRow extends SummaryLikeRow {
  durationSec: number;
  telemetry: SubmissionTelemetry;
  isFlagged: boolean;
  content: SubmissionContent;
}

async function queryMutationAssignmentRow(
  executor: ReadExecutor,
  assignmentId: string,
) {
  const rows = await executor
    .select({
      id: assignments.id,
      classId: assignments.classId,
      moduleType: assignments.moduleType,
      promptConfig: assignments.promptConfig,
      timeLimitSec: assignments.timeLimitSec,
      allowRevision: assignments.allowRevision,
      maxAttempts: assignments.maxAttempts,
      strictMode: assignments.strictMode,
      status: assignments.status,
    })
    .from(assignments)
    .where(eq(assignments.id, assignmentId))
    .limit(1);

  return rows[0];
}

type PracticeMutationResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: 400 | 403 | 404 | 409 | 503;
      code: string;
    };

async function persistWritingPracticeMutation(params: {
  mode: 'draft';
  viewer: { id: string; role: AuthenticatedRole };
  assignmentId: string;
  input: PracticeDraftPayload;
}): Promise<SavePracticeDraftResult>;
async function persistWritingPracticeMutation(params: {
  mode: 'submit';
  viewer: { id: string; role: AuthenticatedRole };
  assignmentId: string;
  input: PracticeSubmitPayload;
}): Promise<SubmitPracticeResult>;
async function persistWritingPracticeMutation(params: {
  mode: 'draft' | 'submit';
  viewer: { id: string; role: AuthenticatedRole };
  assignmentId: string;
  input: PracticeDraftPayload | PracticeSubmitPayload;
}): Promise<
  PracticeMutationResult<SavePracticeDraftResultData | SubmitPracticeResultData>
> {
  const trimmedId =
    typeof params.assignmentId === 'string' ? params.assignmentId.trim() : '';
  if (!trimmedId) {
    return { ok: false, status: 404, code: 'ASSIGNMENT_NOT_FOUND' };
  }

  const isSubmit = params.mode === 'submit';
  const submitInput = isSubmit ? (params.input as PracticeSubmitPayload) : null;

  if (
    isSubmit &&
    !submitInput!.autoSubmit &&
    assembleSubmissionText(params.input.text, params.input.sections).trim()
      .length === 0
  ) {
    return { ok: false, status: 400, code: 'PRACTICE_TEXT_REQUIRED' };
  }

  const db = getDb();
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  try {
    return await db.transaction(async (tx) => {
      // Serialize per-(assignment, viewer) mutations across Attempt 1 & N+1 phantom inserts.
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext(${`writing_practice:${trimmedId}`}), hashtext(${params.viewer.id}))`,
      );

      let assignment = await queryMutationAssignmentRow(tx, trimmedId);
      if (!assignment && getCanonicalPracticeTemplateById(trimmedId)) {
        const ensured = await ensureCanonicalPracticeAssignmentInDb(
          trimmedId,
          tx,
        );
        if (ensured) {
          assignment = await queryMutationAssignmentRow(tx, trimmedId);
        }
      }

      if (!assignment) {
        return { ok: false, status: 404, code: 'ASSIGNMENT_NOT_FOUND' };
      }

      const allowed = await authorizeAssignmentAccess(
        tx,
        params.viewer,
        assignment.classId,
        'write',
      );
      if (!allowed) {
        return { ok: false, status: 403, code: 'FORBIDDEN' };
      }

      if (assignment.status !== 'open') {
        return { ok: false, status: 403, code: 'ASSIGNMENT_NOT_OPEN' };
      }

      const promptConfig = sanitizePromptConfig(assignment.promptConfig);
      const modeConfig = getPracticeModeConfig(
        resolvePracticeModeId(assignment.moduleType, promptConfig),
      );
      const effectiveTimeLimitSec =
        typeof assignment.timeLimitSec === 'number' && assignment.timeLimitSec > 0
          ? assignment.timeLimitSec
          : modeConfig.defaultTimeLimitSec;

      const siblings = (await tx
        .select({
          id: submissions.id,
          attemptNo: submissions.attemptNo,
          status: submissions.status,
          durationSec: submissions.durationSec,
          telemetry: submissions.telemetry,
          isFlagged: submissions.isFlagged,
          content: submissions.content,
        })
        .from(submissions)
        .where(
          and(
            eq(submissions.assignmentId, assignment.id),
            eq(submissions.studentId, params.viewer.id),
          ),
        )
        .orderBy(desc(submissions.attemptNo))
        .for('update')) as TxSubmissionRow[];

      const nonDraftIds = siblings
        .filter((row) => row.status !== 'draft')
        .map((row) => row.id);
      const releasedRows =
        nonDraftIds.length > 0 && assignment.classId
          ? await tx
              .select({ submissionId: grades.submissionId })
              .from(grades)
              .where(
                and(
                  inArray(grades.submissionId, nonDraftIds),
                  eq(grades.isReleased, true),
                ),
              )
          : [];
      const releasedSet = new Set(releasedRows.map((row) => row.submissionId));

      const evaluation = evaluateAttemptState({
        assignmentStatus: assignment.status as AssignmentStatus,
        classId: assignment.classId,
        allowRevision: Boolean(assignment.allowRevision),
        maxAttempts: assignment.maxAttempts,
        siblings,
        releasedSet,
      });

      if (evaluation.mutationError) {
        return {
          ok: false,
          status: evaluation.mutationError.status,
          code: evaluation.mutationError.code,
        };
      }

      const existingDraft = evaluation.eligibleDraft;
      const existingParts = existingDraft
        ? extractDraftParts(existingDraft.content, modeConfig.steps.length)
        : null;

      const clampedStepIndex = Math.max(
        0,
        Math.min(modeConfig.steps.length - 1, params.input.activeStepIndex),
      );
      const mergedStepElapsed = mergeStepElapsedMonotonic(
        existingParts?.practiceState.stepElapsedSec ?? {},
        params.input.stepElapsedSec,
      );

      const incomingTelemetry = sanitizeTelemetry(params.input.telemetry);
      const mergedTelemetry: SubmissionTelemetry = assignment.strictMode
        ? mergeTelemetryMonotonic(
            sanitizeTelemetry(existingDraft?.telemetry),
            incomingTelemetry,
          )
        : { tabSwitches: 0, pasteEvents: [] };

      const isFlagged = assignment.strictMode
        ? Boolean(existingDraft?.isFlagged) ||
          evaluateStrictModeFlag(true, mergedTelemetry)
        : false;

      const maxObservedDurationSec = Math.max(
        existingDraft?.durationSec ?? 0,
        params.input.durationSec,
      );

      let mergedDurationSec = Math.min(
        effectiveTimeLimitSec,
        maxObservedDurationSec,
      );
      let wordCount = 0;
      let content: SubmissionContent;
      let effectiveAutoSubmitted = false;

      if (isSubmit) {
        const autoSubmit = Boolean(submitInput?.autoSubmit);
        const hasIncomingText = params.input.text.trim().length > 0;
        const hasIncomingSections = Object.values(params.input.sections).some(
          (val) => val.trim().length > 0,
        );

        const resolvedRawText =
          autoSubmit &&
          !hasIncomingText &&
          existingParts &&
          existingParts.text.trim().length > 0
            ? existingParts.text
            : params.input.text;
        const resolvedSections =
          autoSubmit &&
          !hasIncomingSections &&
          existingParts &&
          Object.keys(existingParts.sections).length > 0
            ? existingParts.sections
            : params.input.sections;
        const resolvedTitle =
          params.input.title ??
          (autoSubmit && existingParts?.title ? existingParts.title : undefined);

        const resolvedText = assembleSubmissionText(
          resolvedRawText,
          resolvedSections,
        );
        const timeoutThreshold = Math.max(
          0,
          effectiveTimeLimitSec - TIMEOUT_GRACE_WINDOW_SEC,
        );
        const isAtOrNearTimeout = maxObservedDurationSec >= timeoutThreshold;

        if (
          resolvedText.trim().length === 0 &&
          !(autoSubmit && isAtOrNearTimeout)
        ) {
          return { ok: false, status: 400, code: 'PRACTICE_TEXT_REQUIRED' };
        }

        effectiveAutoSubmitted = autoSubmit && isAtOrNearTimeout;
        if (effectiveAutoSubmitted) {
          mergedDurationSec = effectiveTimeLimitSec;
        }

        wordCount = countWords(resolvedText);
        content = buildSubmissionContentPayload({
          text: resolvedText,
          title: resolvedTitle,
          sections: resolvedSections,
          activeStepIndex: clampedStepIndex,
          stepElapsedSec: mergedStepElapsed,
        });
      } else {
        const assembledText = assembleSubmissionText(
          params.input.text,
          params.input.sections,
        );
        wordCount = countWords(assembledText);
        content = buildSubmissionContentPayload({
          text: params.input.text,
          title: params.input.title,
          sections: params.input.sections,
          activeStepIndex: clampedStepIndex,
          stepElapsedSec: mergedStepElapsed,
        });
      }

      const now = new Date();
      const targetStatus: SubmissionStatus = isSubmit ? 'submitted' : 'draft';
      const submittedAt = isSubmit ? now : null;

      let submissionId: string;
      if (existingDraft) {
        submissionId = existingDraft.id;
        const updatedRows = await tx
          .update(submissions)
          .set({
            content,
            wordCount,
            durationSec: mergedDurationSec,
            telemetry: mergedTelemetry,
            isFlagged,
            status: targetStatus,
            submittedAt,
            updatedAt: now,
          })
          .where(
            and(
              eq(submissions.id, existingDraft.id),
              eq(submissions.status, 'draft'),
            ),
          )
          .returning({ id: submissions.id });

        if (updatedRows.length === 0) {
          return { ok: false, status: 409, code: 'ALREADY_SUBMITTED' };
        }
      } else {
        submissionId = randomUUID();
        await tx.insert(submissions).values({
          id: submissionId,
          assignmentId: assignment.id,
          studentId: params.viewer.id,
          classId: assignment.classId ?? null,
          attemptNo: evaluation.attemptNo,
          content,
          wordCount,
          durationSec: mergedDurationSec,
          telemetry: mergedTelemetry,
          isFlagged,
          status: targetStatus,
          submittedAt,
          createdAt: now,
          updatedAt: now,
        });
      }

      if (isSubmit) {
        return {
          ok: true,
          data: {
            submissionId,
            assignmentId: assignment.id,
            classId: assignment.classId ?? null,
            attemptNo: evaluation.attemptNo,
            wordCount,
            durationSec: mergedDurationSec,
            isFlagged,
            telemetry: mergedTelemetry,
            status: 'submitted',
            submittedAt: now.toISOString(),
            autoSubmitted: effectiveAutoSubmitted,
          },
        };
      }

      return {
        ok: true,
        data: {
          submissionId,
          attemptNo: evaluation.attemptNo,
          wordCount,
          durationSec: mergedDurationSec,
          isFlagged,
          telemetry: mergedTelemetry,
          savedAt: now.toISOString(),
        },
      };
    });
  } catch (error) {
    const pgError = extractPgError(error);
    if (pgError.code === '23505') {
      return {
        ok: false,
        status: 409,
        code: isSubmit ? 'SUBMISSION_CONFLICT' : 'DRAFT_CONFLICT',
      };
    }
    console.error(
      isSubmit
        ? '[writing-practice] Failed to submit writing:'
        : '[writing-practice] Failed to save draft:',
      error,
    );
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}

/**
 * Persists an autosaved or manual writing practice draft (`status = 'draft'`)
 * with monotonic duration/telemetry merging and `strict_mode` auto-flagging.
 */
export async function saveWritingPracticeDraft(
  viewer: { id: string; role: AuthenticatedRole },
  assignmentId: string,
  rawInput: PracticeDraftPayloadInput | PracticeDraftPayload,
  options?: { prevalidated?: boolean },
): Promise<SavePracticeDraftResult> {
  let validatedInput: PracticeDraftPayload;
  if (options?.prevalidated) {
    validatedInput = rawInput as PracticeDraftPayload;
  } else {
    const parsed = practiceDraftPayloadSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        status: 400,
        code: mapPracticeZodErrorCode(parsed.error),
      };
    }
    validatedInput = parsed.data;
  }

  return persistWritingPracticeMutation({
    mode: 'draft',
    viewer,
    assignmentId,
    input: validatedInput,
  });
}

/**
 * Finalizes a timed practice submission (`status = 'submitted'`, setting `submittedAt`),
 * promoting an active draft or creating the new attempt atomically.
 */
export async function submitWritingPractice(
  viewer: { id: string; role: AuthenticatedRole },
  assignmentId: string,
  rawInput: PracticeSubmitPayloadInput | PracticeSubmitPayload,
  options?: { prevalidated?: boolean },
): Promise<SubmitPracticeResult> {
  let validatedInput: PracticeSubmitPayload;
  if (options?.prevalidated) {
    validatedInput = rawInput as PracticeSubmitPayload;
  } else {
    const parsed = practiceSubmitPayloadSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        status: 400,
        code: mapPracticeZodErrorCode(parsed.error),
      };
    }
    validatedInput = parsed.data;
  }

  return persistWritingPracticeMutation({
    mode: 'submit',
    viewer,
    assignmentId,
    input: validatedInput,
  });
}
