import { NextResponse } from 'next/server';
import { isAllowedRequestOrigin } from '@/lib/auth-helpers';
import { updateAssignmentSchema } from '@/lib/grading/queue';
import {
  getAssignmentScopeById,
  updateAssignmentRecord,
} from '@/lib/grading/queue-queries';
import { normalizeRole } from '@/lib/navigation';
import {
  isAuthError,
  NO_STORE_HEADERS,
  requireRole,
  requireTeacherForClass,
  toAuthErrorResponse,
} from '@/lib/rbac';

interface AssignmentRouteContext {
  params: Promise<{ assignmentId: string }>;
}

export async function PATCH(
  request: Request,
  context: AssignmentRouteContext,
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

  const { assignmentId } = await context.params;
  const trimmedId = assignmentId.trim();
  if (!trimmedId) {
    return NextResponse.json(
      { error: 'ASSIGNMENT_NOT_FOUND' },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  const scope = await getAssignmentScopeById(trimmedId);
  if (scope.status === 'db_error') {
    return NextResponse.json(
      { error: 'DATABASE_UNAVAILABLE' },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
  if (!scope.assignment) {
    return NextResponse.json(
      { error: 'ASSIGNMENT_NOT_FOUND' },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  if (scope.assignment.classId) {
    try {
      await requireTeacherForClass(scope.assignment.classId);
    } catch (error) {
      if (isAuthError(error)) {
        return toAuthErrorResponse(error);
      }
      throw error;
    }
  } else {
    if (normalizeRole(session.user.role) !== 'admin') {
      return NextResponse.json(
        { error: 'FORBIDDEN' },
        { status: 403, headers: NO_STORE_HEADERS },
      );
    }
    return NextResponse.json(
      { error: 'ASSIGNMENT_NOT_FOUND' },
      { status: 404, headers: NO_STORE_HEADERS },
    );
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

  const parsed = updateAssignmentSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'VALIDATION_ERROR',
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const result = await updateAssignmentRecord(trimmedId, parsed.data);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.code },
      { status: result.status, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    { assignment: result.data },
    { headers: NO_STORE_HEADERS },
  );
}
