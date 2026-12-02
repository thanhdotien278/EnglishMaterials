import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { isAllowedRequestOrigin } from '@/lib/auth-helpers';
import {
  getTeacherSubmissionDetail,
  saveTeacherGrade,
} from '@/lib/grading/workspace-service';
import { normalizeRole } from '@/lib/navigation';
import {
  isAuthError,
  NO_STORE_HEADERS,
  requireRole,
  toAuthErrorResponse,
} from '@/lib/rbac';

function safeRevalidateGradingPaths(submissionId: string) {
  try {
    revalidatePath('/teacher/grading');
    revalidatePath('/teacher/reports');
    revalidatePath(`/teacher/grading/${submissionId}`);
    revalidatePath('/my-results');
    revalidatePath(`/my-results/${submissionId}`);
  } catch {
    // Revalidation throws outside Next.js request lifecycle (e.g. unit tests).
  }
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ submissionId: string }> },
) {
  try {
    const session = await requireRole(['teacher', 'admin']);
    const role =
      normalizeRole(session.user.role) === 'admin' ? 'admin' : 'teacher';
    const { submissionId } = await context.params;

    const result = await getTeacherSubmissionDetail(
      { id: session.user.id, role },
      submissionId,
    );

    if (result.status === 'not_found') {
      return NextResponse.json(
        { error: 'SUBMISSION_NOT_FOUND' },
        { status: 404, headers: NO_STORE_HEADERS },
      );
    }

    if (result.status === 'forbidden') {
      return NextResponse.json(
        { error: 'FORBIDDEN' },
        { status: 403, headers: NO_STORE_HEADERS },
      );
    }

    if (result.status === 'db_error') {
      return NextResponse.json(
        { error: 'DATABASE_UNAVAILABLE' },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      { detail: result.detail },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    if (isAuthError(error)) {
      return toAuthErrorResponse(error);
    }
    throw error;
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ submissionId: string }> },
) {
  if (!isAllowedRequestOrigin(request)) {
    return NextResponse.json(
      { error: 'FORBIDDEN_ORIGIN' },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  let session;
  try {
    session = await requireRole(['teacher', 'admin']);
  } catch (error) {
    if (isAuthError(error)) {
      return toAuthErrorResponse(error);
    }
    throw error;
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'INVALID_JSON' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const role =
    normalizeRole(session.user.role) === 'admin' ? 'admin' : 'teacher';
  const { submissionId } = await context.params;

  const result = await saveTeacherGrade(
    { id: session.user.id, role },
    submissionId,
    rawBody,
  );

  if (!result.ok) {
    return NextResponse.json(
      result.issues
        ? { error: result.code, issues: result.issues }
        : { error: result.code },
      { status: result.status, headers: NO_STORE_HEADERS },
    );
  }

  safeRevalidateGradingPaths(submissionId);

  return NextResponse.json(result.data, { headers: NO_STORE_HEADERS });
}
