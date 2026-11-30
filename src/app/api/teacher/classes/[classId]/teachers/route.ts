import { NextResponse } from 'next/server';
import { isAllowedRequestOrigin } from '@/lib/auth-helpers';
import {
  assignTeacherToClass,
  removeTeacherFromClass,
} from '@/lib/classes/queries';
import { assignTeacherSchema } from '@/lib/classes/validation';
import {
  isAuthError,
  NO_STORE_HEADERS,
  requireRole,
  toAuthErrorResponse,
} from '@/lib/rbac';

interface ClassTeachersRouteContext {
  params: Promise<{ classId: string }>;
}

export async function POST(
  request: Request,
  context: ClassTeachersRouteContext,
) {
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
  const trimmedClassId = classId.trim();
  if (!trimmedClassId) {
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

  const parsed = assignTeacherSchema.safeParse(rawBody);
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

  const result = await assignTeacherToClass(
    trimmedClassId,
    parsed.data.teacherId,
  );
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

export async function DELETE(
  request: Request,
  context: ClassTeachersRouteContext,
) {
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
  const trimmedClassId = classId.trim();
  if (!trimmedClassId) {
    return NextResponse.json(
      { error: 'CLASS_NOT_FOUND' },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  const teacherId =
    new URL(request.url).searchParams.get('teacherId')?.trim() ?? '';
  if (!teacherId) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const result = await removeTeacherFromClass(trimmedClassId, teacherId);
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
