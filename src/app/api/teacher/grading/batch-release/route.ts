import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { isAllowedRequestOrigin } from '@/lib/auth-helpers';
import { batchReleaseTeacherGrades } from '@/lib/grading/workspace-service';
import { normalizeRole } from '@/lib/navigation';
import {
  isAuthError,
  NO_STORE_HEADERS,
  requireRole,
  toAuthErrorResponse,
} from '@/lib/rbac';

function safeRevalidateBatchPaths(submissionIds: readonly string[]) {
  try {
    revalidatePath('/teacher/grading');
    revalidatePath('/teacher/reports');
    revalidatePath('/my-results');
    for (const id of submissionIds) {
      revalidatePath(`/my-results/${id}`);
      revalidatePath(`/teacher/grading/${id}`);
    }
  } catch {
    // Revalidation throws outside Next.js request lifecycle (e.g. unit tests).
  }
}

export async function POST(request: Request) {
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

  const result = await batchReleaseTeacherGrades(
    { id: session.user.id, role },
    rawBody,
  );

  if (!result.ok) {
    return NextResponse.json(
      { error: result.code },
      { status: result.status, headers: NO_STORE_HEADERS },
    );
  }

  if (result.data.releasedCount > 0) {
    safeRevalidateBatchPaths(result.data.releasedSubmissionIds);
  }

  return NextResponse.json(result.data, { headers: NO_STORE_HEADERS });
}
