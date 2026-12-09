import { NextResponse } from 'next/server';
import { isAllowedRequestOrigin } from '@/lib/auth-helpers';
import { deleteLessonRecord, updateLessonRecord } from '@/lib/lessons/queries';
import { updateLessonSchema } from '@/lib/lessons/validation';
import {
  isAuthError,
  NO_STORE_HEADERS,
  requireRole,
  toAuthErrorResponse,
} from '@/lib/rbac';

interface LessonRouteContext {
  params: Promise<{ lessonId: string }>;
}

export async function PATCH(request: Request, context: LessonRouteContext) {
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

  const { lessonId } = await context.params;
  const trimmedId = lessonId.trim();
  if (!trimmedId) {
    return NextResponse.json(
      { error: 'LESSON_NOT_FOUND' },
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

  const parsed = updateLessonSchema.safeParse(rawBody);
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

  const result = await updateLessonRecord(trimmedId, parsed.data);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.code },
      { status: result.status, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    { lesson: result.data },
    { headers: NO_STORE_HEADERS },
  );
}

export async function DELETE(request: Request, context: LessonRouteContext) {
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

  const { lessonId } = await context.params;
  const trimmedId = lessonId.trim();
  if (!trimmedId) {
    return NextResponse.json(
      { error: 'LESSON_NOT_FOUND' },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  const result = await deleteLessonRecord(trimmedId);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.code },
      { status: result.status, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(result.data, { headers: NO_STORE_HEADERS });
}
