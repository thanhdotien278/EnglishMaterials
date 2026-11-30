import { NextResponse } from 'next/server';
import { isAllowedRequestOrigin } from '@/lib/auth-helpers';
import { getClassDetailById, updateClassRecord } from '@/lib/classes/queries';
import { updateClassSchema } from '@/lib/classes/validation';
import { normalizeRole } from '@/lib/navigation';
import {
  isAuthError,
  NO_STORE_HEADERS,
  requireRole,
  requireTeacherForClass,
  toAuthErrorResponse,
} from '@/lib/rbac';

interface ClassRouteContext {
  params: Promise<{ classId: string }>;
}

export async function GET(_request: Request, context: ClassRouteContext) {
  const { classId } = await context.params;
  const trimmedId = classId.trim();

  try {
    const session = await requireTeacherForClass(trimmedId);
    const detail = await getClassDetailById(trimmedId, {
      includeTeacherEmail: normalizeRole(session.user.role) === 'admin',
    });

    if (detail.status === 'error') {
      return NextResponse.json(
        { error: 'DATABASE_UNAVAILABLE' },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }

    if (!detail.classItem) {
      return NextResponse.json(
        { error: 'CLASS_NOT_FOUND' },
        { status: 404, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      { class: detail.classItem },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    if (isAuthError(error)) {
      return toAuthErrorResponse(error);
    }
    throw error;
  }
}

export async function PATCH(request: Request, context: ClassRouteContext) {
  if (!isAllowedRequestOrigin(request)) {
    return NextResponse.json(
      { error: 'FORBIDDEN_ORIGIN' },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  try {
    await requireRole(['admin']);
  } catch (error) {
    if (isAuthError(error)) {
      return toAuthErrorResponse(error);
    }
    throw error;
  }

  const { classId } = await context.params;
  const trimmedId = classId.trim();
  if (!trimmedId) {
    return NextResponse.json(
      { error: 'CLASS_NOT_FOUND' },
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

  const parsed = updateClassSchema.safeParse(rawBody);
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

  const result = await updateClassRecord(trimmedId, parsed.data);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.code },
      { status: result.status, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    { class: result.data },
    { headers: NO_STORE_HEADERS },
  );
}
