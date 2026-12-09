import { NextResponse } from 'next/server';
import { isAllowedRequestOrigin } from '@/lib/auth-helpers';
import { getCourses } from '@/lib/courses/queries';
import {
  createLessonRecord,
  listLessonAccessOptions,
  listLessonsForAdmin,
} from '@/lib/lessons/queries';
import { createLessonSchema } from '@/lib/lessons/validation';
import {
  isAuthError,
  NO_STORE_HEADERS,
  requireRole,
  toAuthErrorResponse,
} from '@/lib/rbac';

export async function GET() {
  try {
    await requireRole(['admin']);

    const [lessonsResult, courseList, accessOptions] = await Promise.all([
      listLessonsForAdmin(),
      getCourses(),
      listLessonAccessOptions(),
    ]);

    if (lessonsResult.status === 'error' || accessOptions.status === 'error') {
      return NextResponse.json(
        { error: 'DATABASE_UNAVAILABLE' },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      {
        lessons: lessonsResult.lessons,
        courses: courseList,
        classes: accessOptions.classes,
        students: accessOptions.students,
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    if (isAuthError(error)) {
      return toAuthErrorResponse(error);
    }
    throw error;
  }
}

export async function POST(request: Request) {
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

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'INVALID_JSON' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = createLessonSchema.safeParse(rawBody);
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

  const result = await createLessonRecord(parsed.data);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.code },
      { status: result.status, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    { lesson: result.data },
    { status: 201, headers: NO_STORE_HEADERS },
  );
}
