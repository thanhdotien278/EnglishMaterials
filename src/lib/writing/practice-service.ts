import { randomUUID } from 'node:crypto';
import { and, desc, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { getDb } from '@/db';
import type * as schema from '@/db/schema';
import {
  assignments,
  classes,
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
import {
  isStudentEnrolledInClassInDb,
  listEnrollmentsForUser,
} from '@/lib/classes/enrollments';
import {
  isTeacherAssignedToClassInDb,
  listClassesForUser,
} from '@/lib/classes/queries';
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
  mergeStepElapsedMonotonic,
  mergeTelemetryMonotonic,
  practiceDraftPayloadSchema,
  practiceSubmitPayloadSchema,
  sanitizeTelemetry,
  type PracticeDraftPayloadInput,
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
  db: Pick<NodePgDatabase<typeof schema>, 'select' | 'insert'>,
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

interface ViewerSubmissionSummaryRow {
  id: string;
  assignmentId: string;
  attemptNo: number;
  status: SubmissionStatus;
  updatedAt: Date | string;
}

function summarizeSubmissionsByAssignment(
  rows: readonly ViewerSubmissionSummaryRow[],
): Map<
  string,
  {
    draft: ViewerSubmissionSummaryRow | null;
    submittedCount: number;
    latestNonDraft: ViewerSubmissionSummaryRow | null;
  }
> {
  const grouped = new Map<
    string,
    {
      draft: ViewerSubmissionSummaryRow | null;
      submittedCount: number;
      latestNonDraft: ViewerSubmissionSummaryRow | null;
    }
  >();

  for (const row of rows) {
    const entry = grouped.get(row.assignmentId) ?? {
      draft: null,
      submittedCount: 0,
      latestNonDraft: null,
    };

    if (row.status === 'draft') {
      if (!entry.draft || row.attemptNo >= entry.draft.attemptNo) {
        entry.draft = row;
      }
    } else {
      entry.submittedCount += 1;
      if (
        !entry.latestNonDraft ||
        row.attemptNo > entry.latestNonDraft.attemptNo
      ) {
        entry.latestNonDraft = row;
      }
    }

    grouped.set(row.assignmentId, entry);
  }

  return grouped;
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
      const enrollments = await listEnrollmentsForUser(viewer.id);
      accessibleClassIds = enrollments
        .filter((item) => item.status === 'active')
        .map((item) => item.classId);
    } else {
      const classResult = await listClassesForUser({
        id: viewer.id,
        role: viewer.role,
      });
      if (classResult.status === 'error') {
        return { status: 'db_error' };
      }
      accessibleClassIds = classResult.classes.map((item) => item.id);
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
      new Set([
        ...canonicalIds,
        ...classAssignmentRows.map((row) => row.id),
      ]),
    );

    const viewerSubmissions =
      trackedAssignmentIds.length > 0
        ? await db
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
            .orderBy(desc(submissions.attemptNo))
        : [];

    const summaryByAssignment =
      summarizeSubmissionsByAssignment(viewerSubmissions);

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
        const summary = summaryByAssignment.get(row.id);
        const latestAttemptNo =
          summary?.draft?.attemptNo ?? summary?.latestNonDraft?.attemptNo ?? 0;
        const canStartNewAttempt = Boolean(
          summary?.draft ||
            !summary?.latestNonDraft ||
            (row.allowRevision &&
              summary.latestNonDraft.status === 'released' &&
              summary.latestNonDraft.attemptNo < row.maxAttempts),
        );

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
          draftInProgress: Boolean(summary?.draft),
          draftUpdatedAt: summary?.draft ? toIso(summary.draft.updatedAt) : null,
          submittedCount: summary?.submittedCount ?? 0,
          latestSubmissionId: summary?.latestNonDraft?.id ?? null,
          latestStatus: summary?.latestNonDraft?.status ?? null,
          latestAttemptNo,
          canStartNewAttempt,
        };
      });

    const selfPracticeModes: PracticeHubModeItem[] =
      CANONICAL_PRACTICE_ASSIGNMENTS.map((template) => {
        const modeConfig = getPracticeModeConfig(template.modeId);
        const summary = summaryByAssignment.get(template.id);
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
          draftInProgress: Boolean(summary?.draft),
          draftUpdatedAt: summary?.draft ? toIso(summary.draft.updatedAt) : null,
          submittedCount: summary?.submittedCount ?? 0,
          latestSubmissionId: summary?.latestNonDraft?.id ?? null,
          latestAttemptNo:
            summary?.draft?.attemptNo ?? summary?.latestNonDraft?.attemptNo ?? 0,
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

async function authorizeAssignmentAccess(
  viewer: { id: string; role: AuthenticatedRole },
  classId: string | null,
): Promise<boolean> {
  if (!classId) {
    return true;
  }
  return canAccessClass(
    { id: viewer.id, role: viewer.role },
    classId,
    {
      mode: 'read',
      isStudentEnrolled: isStudentEnrolledInClassInDb,
      isTeacherAssigned: isTeacherAssignedToClassInDb,
    },
  );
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
    await ensureCanonicalPracticeAssignmentInDb(trimmedId, db);

    const rows = await db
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
      .where(eq(assignments.id, trimmedId))
      .limit(1);

    const assignment = rows[0];
    if (!assignment) {
      return { status: 'not_found' };
    }

    const allowed = await authorizeAssignmentAccess(viewer, assignment.classId);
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

    const siblingRows = await db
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

    const draftRow = siblingRows.find((row) => row.status === 'draft') ?? null;
    const nonDraftRows = siblingRows.filter((row) => row.status !== 'draft');
    const latestNonDraft = nonDraftRows[0] ?? null;

    let latestReleased = false;
    let hasPendingAttempt = false;
    if (nonDraftRows.length > 0) {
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
      const releasedSet = new Set(releasedRows.map((row) => row.submissionId));
      latestReleased = latestNonDraft ? releasedSet.has(latestNonDraft.id) : false;
      hasPendingAttempt = nonDraftRows.some((row) => !releasedSet.has(row.id));
    }

    let state: PracticeWorkspaceState = 'ready';
    let attemptNo = 1;

    if (assignment.status === 'closed') {
      state = 'closed';
      attemptNo = draftRow?.attemptNo ?? latestNonDraft?.attemptNo ?? 1;
    } else if (draftRow) {
      state = 'ready';
      attemptNo = draftRow.attemptNo;
    } else if (!latestNonDraft) {
      state = 'ready';
      attemptNo = 1;
    } else if (!assignment.classId) {
      // Self-practice allows restarting up to maxAttempts without waiting on teacher review.
      if (latestNonDraft.attemptNo < assignment.maxAttempts) {
        state = 'ready';
        attemptNo = latestNonDraft.attemptNo + 1;
      } else {
        state = 'submitted_locked';
        attemptNo = latestNonDraft.attemptNo;
      }
    } else {
      if (
        !assignment.allowRevision ||
        latestNonDraft.attemptNo >= assignment.maxAttempts
      ) {
        state = 'submitted_locked';
        attemptNo = latestNonDraft.attemptNo;
      } else if (hasPendingAttempt) {
        state = 'pending_review';
        attemptNo = latestNonDraft.attemptNo;
      } else {
        state = 'ready';
        attemptNo = latestNonDraft.attemptNo + 1;
      }
    }

    let draft: PracticeDraftSnapshot | null = null;
    if (draftRow && state === 'ready') {
      const parts = extractDraftParts(draftRow.content, effectiveSteps.length);
      draft = {
        submissionId: draftRow.id,
        attemptNo: draftRow.attemptNo,
        text: parts.text,
        title: parts.title,
        sections: parts.sections,
        practiceState: parts.practiceState,
        wordCount: draftRow.wordCount,
        durationSec: Math.min(effectiveTimeLimitSec, Math.max(0, draftRow.durationSec)),
        telemetry: assignment.strictMode
          ? sanitizeTelemetry(draftRow.telemetry)
          : { tabSwitches: 0, pasteEvents: [] },
        isFlagged: Boolean(draftRow.isFlagged),
        updatedAt: toRequiredIso(draftRow.updatedAt),
      };
    }

    const latestSubmitted: PracticeSubmittedSnapshot | null = latestNonDraft
      ? {
          submissionId: latestNonDraft.id,
          attemptNo: latestNonDraft.attemptNo,
          status: latestNonDraft.status,
          wordCount: latestNonDraft.wordCount,
          durationSec: latestNonDraft.durationSec,
          submittedAt: toIso(latestNonDraft.submittedAt),
          isReleased: latestReleased,
        }
      : null;

    return {
      status: 'ok',
      workspace: {
        state,
        viewerId: viewer.id,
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
        attemptNo,
        draft,
        latestSubmitted,
      },
    };
  } catch (error) {
    console.error('[writing-practice] Failed to load workspace:', error);
    return { status: 'db_error' };
  }
}

interface TxSubmissionRow {
  id: string;
  attemptNo: number;
  status: SubmissionStatus;
  durationSec: number;
  telemetry: SubmissionTelemetry;
  content: SubmissionContent;
}

function resolveNextAttemptEligibility(params: {
  classId: string | null;
  allowRevision: boolean;
  maxAttempts: number;
  siblings: readonly TxSubmissionRow[];
  releasedSet: Set<string>;
}):
  | { ok: true; draft: TxSubmissionRow | null; attemptNo: number }
  | { ok: false; status: 403 | 409; code: string } {
  const draft = params.siblings.find((row) => row.status === 'draft') ?? null;
  if (draft) {
    return { ok: true, draft, attemptNo: draft.attemptNo };
  }

  const nonDrafts = params.siblings.filter((row) => row.status !== 'draft');
  const latestNonDraft = nonDrafts[0] ?? null;
  if (!latestNonDraft) {
    return { ok: true, draft: null, attemptNo: 1 };
  }

  const maxAttempts = Math.max(1, params.maxAttempts);
  if (latestNonDraft.attemptNo >= maxAttempts) {
    return { ok: false, status: 403, code: 'MAX_ATTEMPTS_REACHED' };
  }

  if (params.classId) {
    if (!params.allowRevision) {
      return { ok: false, status: 409, code: 'ALREADY_SUBMITTED' };
    }
    const hasPending = nonDrafts.some((row) => !params.releasedSet.has(row.id));
    if (hasPending) {
      return { ok: false, status: 409, code: 'PENDING_REVISION_EXISTS' };
    }
  }

  return { ok: true, draft: null, attemptNo: latestNonDraft.attemptNo + 1 };
}

/**
 * Persists an autosaved or manual writing practice draft (`status = 'draft'`)
 * with monotonic duration/telemetry merging and `strict_mode` auto-flagging.
 */
export async function saveWritingPracticeDraft(
  viewer: { id: string; role: AuthenticatedRole },
  assignmentId: string,
  rawInput: PracticeDraftPayloadInput,
): Promise<SavePracticeDraftResult> {
  const trimmedId = typeof assignmentId === 'string' ? assignmentId.trim() : '';
  if (!trimmedId) {
    return { ok: false, status: 404, code: 'ASSIGNMENT_NOT_FOUND' };
  }

  const parsed = practiceDraftPayloadSchema.safeParse(rawInput);
  if (!parsed.success) {
    const firstMsg = parsed.error.issues[0]?.message;
    return {
      ok: false,
      status: 400,
      code:
        firstMsg === 'PRACTICE_TEXT_TOO_LONG' ||
        firstMsg === 'PRACTICE_TITLE_TOO_LONG'
          ? firstMsg
          : 'VALIDATION_ERROR',
    };
  }
  const input = parsed.data;

  const db = getDb();
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  try {
    await ensureCanonicalPracticeAssignmentInDb(trimmedId, db);

    return await db.transaction(async (tx) => {
      const assignmentRows = await tx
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
        .where(eq(assignments.id, trimmedId))
        .limit(1);

      const assignment = assignmentRows[0];
      if (!assignment) {
        return { ok: false, status: 404, code: 'ASSIGNMENT_NOT_FOUND' };
      }

      const allowed = await authorizeAssignmentAccess(viewer, assignment.classId);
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
          content: submissions.content,
        })
        .from(submissions)
        .where(
          and(
            eq(submissions.assignmentId, assignment.id),
            eq(submissions.studentId, viewer.id),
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

      const eligibility = resolveNextAttemptEligibility({
        classId: assignment.classId,
        allowRevision: Boolean(assignment.allowRevision),
        maxAttempts: assignment.maxAttempts,
        siblings,
        releasedSet,
      });

      if (!eligibility.ok) {
        return { ok: false, status: eligibility.status, code: eligibility.code };
      }

      const existingDraft = eligibility.draft;
      const existingParts = existingDraft
        ? extractDraftParts(existingDraft.content, modeConfig.steps.length)
        : null;

      const clampedStepIndex = Math.max(
        0,
        Math.min(modeConfig.steps.length - 1, input.activeStepIndex),
      );
      const mergedStepElapsed = mergeStepElapsedMonotonic(
        existingParts?.practiceState.stepElapsedSec ?? {},
        input.stepElapsedSec,
      );

      const mergedDurationSec = Math.min(
        effectiveTimeLimitSec,
        Math.max(existingDraft?.durationSec ?? 0, input.durationSec),
      );

      const incomingTelemetry = sanitizeTelemetry(input.telemetry);
      const mergedTelemetry: SubmissionTelemetry = assignment.strictMode
        ? mergeTelemetryMonotonic(
            sanitizeTelemetry(existingDraft?.telemetry),
            incomingTelemetry,
          )
        : { tabSwitches: 0, pasteEvents: [] };

      const isFlagged = evaluateStrictModeFlag(
        Boolean(assignment.strictMode),
        mergedTelemetry,
      );

      const assembledText = assembleSubmissionText(input.text, input.sections);
      const wordCount = countWords(assembledText);
      const content = buildSubmissionContentPayload({
        text: input.text,
        title: input.title,
        sections: input.sections,
        activeStepIndex: clampedStepIndex,
        stepElapsedSec: mergedStepElapsed,
      });
      const now = new Date();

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
            status: 'draft',
            submittedAt: null,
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
          studentId: viewer.id,
          classId: assignment.classId ?? null,
          attemptNo: eligibility.attemptNo,
          content,
          wordCount,
          durationSec: mergedDurationSec,
          telemetry: mergedTelemetry,
          isFlagged,
          status: 'draft',
          submittedAt: null,
          createdAt: now,
          updatedAt: now,
        });
      }

      return {
        ok: true,
        data: {
          submissionId,
          attemptNo: eligibility.attemptNo,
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
      return { ok: false, status: 409, code: 'DRAFT_CONFLICT' };
    }
    console.error('[writing-practice] Failed to save draft:', error);
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}

/**
 * Finalizes a timed practice submission (`status = 'submitted'`, setting `submittedAt`),
 * promoting an active draft or creating the new attempt atomically.
 */
export async function submitWritingPractice(
  viewer: { id: string; role: AuthenticatedRole },
  assignmentId: string,
  rawInput: PracticeSubmitPayloadInput,
): Promise<SubmitPracticeResult> {
  const trimmedId = typeof assignmentId === 'string' ? assignmentId.trim() : '';
  if (!trimmedId) {
    return { ok: false, status: 404, code: 'ASSIGNMENT_NOT_FOUND' };
  }

  const parsed = practiceSubmitPayloadSchema.safeParse(rawInput);
  if (!parsed.success) {
    const firstMsg = parsed.error.issues[0]?.message;
    return {
      ok: false,
      status: 400,
      code:
        firstMsg === 'PRACTICE_TEXT_TOO_LONG' ||
        firstMsg === 'PRACTICE_TITLE_TOO_LONG'
          ? firstMsg
          : 'VALIDATION_ERROR',
    };
  }
  const input = parsed.data;

  const finalText = assembleSubmissionText(input.text, input.sections);
  if (!input.autoSubmit && finalText.trim().length === 0) {
    return { ok: false, status: 400, code: 'PRACTICE_TEXT_REQUIRED' };
  }

  const db = getDb();
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  try {
    await ensureCanonicalPracticeAssignmentInDb(trimmedId, db);

    return await db.transaction(async (tx) => {
      const assignmentRows = await tx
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
        .where(eq(assignments.id, trimmedId))
        .limit(1);

      const assignment = assignmentRows[0];
      if (!assignment) {
        return { ok: false, status: 404, code: 'ASSIGNMENT_NOT_FOUND' };
      }

      const allowed = await authorizeAssignmentAccess(viewer, assignment.classId);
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
          content: submissions.content,
        })
        .from(submissions)
        .where(
          and(
            eq(submissions.assignmentId, assignment.id),
            eq(submissions.studentId, viewer.id),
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

      const eligibility = resolveNextAttemptEligibility({
        classId: assignment.classId,
        allowRevision: Boolean(assignment.allowRevision),
        maxAttempts: assignment.maxAttempts,
        siblings,
        releasedSet,
      });

      if (!eligibility.ok) {
        return { ok: false, status: eligibility.status, code: eligibility.code };
      }

      const existingDraft = eligibility.draft;
      const existingParts = existingDraft
        ? extractDraftParts(existingDraft.content, modeConfig.steps.length)
        : null;

      const clampedStepIndex = Math.max(
        0,
        Math.min(modeConfig.steps.length - 1, input.activeStepIndex),
      );
      const mergedStepElapsed = mergeStepElapsedMonotonic(
        existingParts?.practiceState.stepElapsedSec ?? {},
        input.stepElapsedSec,
      );

      const mergedDurationSec = Math.min(
        effectiveTimeLimitSec,
        Math.max(
          existingDraft?.durationSec ?? 0,
          input.autoSubmit
            ? Math.max(input.durationSec, effectiveTimeLimitSec)
            : input.durationSec,
        ),
      );

      const incomingTelemetry = sanitizeTelemetry(input.telemetry);
      const mergedTelemetry: SubmissionTelemetry = assignment.strictMode
        ? mergeTelemetryMonotonic(
            sanitizeTelemetry(existingDraft?.telemetry),
            incomingTelemetry,
          )
        : { tabSwitches: 0, pasteEvents: [] };

      const isFlagged = evaluateStrictModeFlag(
        Boolean(assignment.strictMode),
        mergedTelemetry,
      );

      const wordCount = countWords(finalText);
      const content = buildSubmissionContentPayload({
        text: finalText,
        title: input.title,
        sections: input.sections,
        activeStepIndex: clampedStepIndex,
        stepElapsedSec: mergedStepElapsed,
      });
      const now = new Date();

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
            status: 'submitted',
            submittedAt: now,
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
          studentId: viewer.id,
          classId: assignment.classId ?? null,
          attemptNo: eligibility.attemptNo,
          content,
          wordCount,
          durationSec: mergedDurationSec,
          telemetry: mergedTelemetry,
          isFlagged,
          status: 'submitted',
          submittedAt: now,
          createdAt: now,
          updatedAt: now,
        });
      }

      return {
        ok: true,
        data: {
          submissionId,
          assignmentId: assignment.id,
          classId: assignment.classId ?? null,
          attemptNo: eligibility.attemptNo,
          wordCount,
          durationSec: mergedDurationSec,
          isFlagged,
          telemetry: mergedTelemetry,
          status: 'submitted',
          submittedAt: now.toISOString(),
          autoSubmitted: input.autoSubmit,
        },
      };
    });
  } catch (error) {
    const pgError = extractPgError(error);
    if (pgError.code === '23505') {
      return { ok: false, status: 409, code: 'SUBMISSION_CONFLICT' };
    }
    console.error('[writing-practice] Failed to submit writing:', error);
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}
