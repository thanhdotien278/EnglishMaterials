import { NextResponse } from 'next/server';
import { isAllowedRequestOrigin } from '@/lib/auth-helpers';
import {
  createClassRecord,
  listAssignableTeachers,
  listClassesForUser,
} from '@/lib/classes/queries';
import { createClassSchema } from '@/lib/classes/validation';
import { getCourses } from '@/lib/courses/queries';
import { normalizeRole } from '@/lib/navigation';
import {
  isAuthError,
  NO_STORE_HEADERS,
  requireRole,
  toAuthErrorResponse,
} from '@/lib/rbac';

export async function GET() {
  try {
    const session = await requireRole(['teacher', 'admin']);
    const role =
      normalizeRole(session.user.role) === 'admin' ? 'admin' : 'teacher';

    const [classListResult, courseList, availableTeachers] = await Promise.all([
      listClassesForUser({ id: session.user.id, role }),
      getCourses(),
      role === 'admin' ? listAssignableTeachers() : Promise.resolve([]),
    ]);

    if (classListResult.status === 'error') {
      return NextResponse.json(
        { error: 'DATABASE_UNAVAILABLE' },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      {
        classes: classListResult.classes,
        courses: courseList,
        availableTeachers,
        canManage: role === 'admin',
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

  const parsed = createClassSchema.safeParse(rawBody);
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

  const result = await createClassRecord(parsed.data);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.code },
      { status: result.status, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    { class: result.data },
    { status: 201, headers: NO_STORE_HEADERS },
  );
}
