import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import {
  assignments,
  grades,
  submissions,
  type AssignmentStatus,
  type SubmissionContent,
  type SubmissionStatus,
} from '@/db/schema';
import { extractPgError } from '@/lib/classes/validation';
import {
  countWords,
  createRevisionSchema,
  KNOWN_REVISION_VALIDATION_CODES,
  type CreateRevisionInput,
} from './revisions';

export interface CreatedRevisionSubmission {
  submissionId: string;
  assignmentId: string;
  classId: string | null;
  attemptNo: number;
  wordCount: number;
  status: 'submitted';
  submittedAt: string;
}

export type CreateRevisionErrorCode =
  | 'VALIDATION_ERROR'
  | 'REVISION_TEXT_REQUIRED'
  | 'REVISION_TEXT_TOO_LONG'
  | 'REVISION_TITLE_TOO_LONG'
  | 'FORBIDDEN'
  | 'SUBMISSION_NOT_FOUND'
  | 'ASSIGNMENT_NOT_AVAILABLE'
  | 'REVISION_NOT_ALLOWED'
  | 'MAX_ATTEMPTS_REACHED'
  | 'SUBMISSION_NOT_RELEASED'
  | 'PENDING_REVISION_EXISTS'
  | 'REVISION_CONFLICT'
  | 'DATABASE_UNAVAILABLE';

export type CreateSubmissionRevisionResult =
  | {
      ok: true;
      data: CreatedRevisionSubmission;
    }
  | {
      ok: false;
      status: 400 | 403 | 404 | 409 | 503;
      code: CreateRevisionErrorCode;
    };

interface SourceSubmissionRow {
  submissionId: string;
  studentId: string;
  assignmentId: string;
  submissionClassId: string | null;
  assignmentClassId: string | null;
  attemptNo: number;
  submissionStatus: SubmissionStatus;
  allowRevision: boolean;
  maxAttempts: number;
  assignmentStatus: AssignmentStatus;
  gradeId: string | null;
  gradeIsReleased: boolean | null;
}

interface SiblingAttemptRow {
  submissionId: string;
  attemptNo: number;
  submissionStatus: SubmissionStatus;
  gradeId: string | null;
  gradeIsReleased: boolean | null;
}

/**
 * Creates a new revision attempt (Attempt N+1) for a student's released submission
 * inside a PostgreSQL transaction with strict anti-IDOR and policy enforcement.
 */
export async function createSubmissionRevision(
  submissionId: string,
  studentId: string,
  input: CreateRevisionInput,
): Promise<CreateSubmissionRevisionResult> {
  const trimmedSubmissionId =
    typeof submissionId === 'string' ? submissionId.trim() : '';
  const trimmedStudentId = typeof studentId === 'string' ? studentId.trim() : '';

  if (!trimmedSubmissionId) {
    return { ok: false, status: 404, code: 'SUBMISSION_NOT_FOUND' };
  }
  if (!trimmedStudentId) {
    return { ok: false, status: 403, code: 'FORBIDDEN' };
  }

  const parsedInput = createRevisionSchema.safeParse(input);
  if (!parsedInput.success) {
    const rawCode = parsedInput.error.issues[0]?.message;
    const code: CreateRevisionErrorCode =
      rawCode &&
      KNOWN_REVISION_VALIDATION_CODES.has(
        rawCode as
          | 'REVISION_TEXT_REQUIRED'
          | 'REVISION_TEXT_TOO_LONG'
          | 'REVISION_TITLE_TOO_LONG',
      )
        ? (rawCode as CreateRevisionErrorCode)
        : 'VALIDATION_ERROR';
    return { ok: false, status: 400, code };
  }
  const validatedInput = parsedInput.data;

  const db = getDb();
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  try {
    return await db.transaction(async (tx) => {
      const sourceRows = (await tx
        .select({
          submissionId: submissions.id,
          studentId: submissions.studentId,
          assignmentId: submissions.assignmentId,
          submissionClassId: submissions.classId,
          assignmentClassId: assignments.classId,
          attemptNo: submissions.attemptNo,
          submissionStatus: submissions.status,
          allowRevision: assignments.allowRevision,
          maxAttempts: assignments.maxAttempts,
          assignmentStatus: assignments.status,
          gradeId: grades.id,
          gradeIsReleased: grades.isReleased,
        })
        .from(submissions)
        .innerJoin(assignments, eq(submissions.assignmentId, assignments.id))
        .leftJoin(
          grades,
          and(eq(grades.submissionId, submissions.id), eq(grades.isReleased, true)),
        )
        .where(eq(submissions.id, trimmedSubmissionId))
        .limit(1)) as SourceSubmissionRow[];

      const source = sourceRows[0];
      if (!source) {
        return { ok: false, status: 404, code: 'SUBMISSION_NOT_FOUND' };
      }

      // Strict ownership check (anti-IDOR) before checking assignment or grade state.
      if (source.studentId !== trimmedStudentId) {
        return { ok: false, status: 403, code: 'FORBIDDEN' };
      }

      if (source.submissionStatus === 'draft') {
        return { ok: false, status: 404, code: 'SUBMISSION_NOT_FOUND' };
      }

      if (source.assignmentStatus === 'draft') {
        return { ok: false, status: 403, code: 'ASSIGNMENT_NOT_AVAILABLE' };
      }

      if (!source.allowRevision) {
        return { ok: false, status: 403, code: 'REVISION_NOT_ALLOWED' };
      }

      const isSourceReleased = Boolean(
        source.gradeId && source.gradeIsReleased === true,
      );
      if (!isSourceReleased) {
        return { ok: false, status: 409, code: 'SUBMISSION_NOT_RELEASED' };
      }

      const siblingRows = (await tx
        .select({
          submissionId: submissions.id,
          attemptNo: submissions.attemptNo,
          submissionStatus: submissions.status,
          gradeId: grades.id,
          gradeIsReleased: grades.isReleased,
        })
        .from(submissions)
        .leftJoin(
          grades,
          and(eq(grades.submissionId, submissions.id), eq(grades.isReleased, true)),
        )
        .where(
          and(
            eq(submissions.assignmentId, source.assignmentId),
            eq(submissions.studentId, trimmedStudentId),
          ),
        )
        .orderBy(desc(submissions.attemptNo))) as SiblingAttemptRow[];

      const nonDraftSiblings = siblingRows.filter(
        (row) => row.submissionStatus !== 'draft',
      );
      const maxAttempts = Math.max(1, source.maxAttempts ?? 1);
      const latestAttemptNo = nonDraftSiblings.reduce(
        (max, row) => Math.max(max, row.attemptNo),
        source.attemptNo,
      );

      if (latestAttemptNo >= maxAttempts) {
        return { ok: false, status: 403, code: 'MAX_ATTEMPTS_REACHED' };
      }

      const hasPendingAttempt = nonDraftSiblings.some(
        (row) => !(row.gradeId && row.gradeIsReleased === true),
      );
      if (hasPendingAttempt) {
        return { ok: false, status: 409, code: 'PENDING_REVISION_EXISTS' };
      }

      if (source.attemptNo < latestAttemptNo) {
        return { ok: false, status: 409, code: 'REVISION_CONFLICT' };
      }

      const nextAttemptNo = latestAttemptNo + 1;
      const resolvedClassId =
        source.submissionClassId ?? source.assignmentClassId ?? null;
      const wordCount = countWords(validatedInput.text);
      const now = new Date();
      const content: SubmissionContent = validatedInput.title
        ? { text: validatedInput.text, title: validatedInput.title }
        : { text: validatedInput.text };

      const existingDraft = siblingRows.find(
        (row) =>
          row.submissionStatus === 'draft' && row.attemptNo === nextAttemptNo,
      );

      let resultSubmissionId: string;
      if (existingDraft) {
        resultSubmissionId = existingDraft.submissionId;
        await tx
          .update(submissions)
          .set({
            content,
            wordCount,
            classId: resolvedClassId,
            status: 'submitted',
            submittedAt: now,
            updatedAt: now,
          })
          .where(eq(submissions.id, existingDraft.submissionId));
      } else {
        resultSubmissionId = randomUUID();
        await tx.insert(submissions).values({
          id: resultSubmissionId,
          assignmentId: source.assignmentId,
          studentId: trimmedStudentId,
          classId: resolvedClassId,
          attemptNo: nextAttemptNo,
          content,
          wordCount,
          durationSec: 0,
          status: 'submitted',
          submittedAt: now,
          createdAt: now,
          updatedAt: now,
        });
      }

      return {
        ok: true,
        data: {
          submissionId: resultSubmissionId,
          assignmentId: source.assignmentId,
          classId: resolvedClassId,
          attemptNo: nextAttemptNo,
          wordCount,
          status: 'submitted',
          submittedAt: now.toISOString(),
        },
      };
    });
  } catch (error) {
    const pgError = extractPgError(error);
    if (
      pgError.code === '23505' &&
      (!pgError.constraint ||
        pgError.constraint.includes('submissions_assignment_student_attempt'))
    ) {
      return { ok: false, status: 409, code: 'REVISION_CONFLICT' };
    }
    console.error('[results] Failed to create submission revision:', error);
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}
