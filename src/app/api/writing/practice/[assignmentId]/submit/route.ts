import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { isAllowedRequestOrigin } from '@/lib/auth-helpers';
import { normalizeRole } from '@/lib/navigation';
import {
  isAuthError,
  NO_STORE_HEADERS,
  requireSession,
  toAuthErrorResponse,
} from '@/lib/rbac';
import type { AuthenticatedRole } from '@/lib/rbac-policy';
import { submitWritingPractice } from '@/lib/writing/practice-service';
import { practiceSubmitPayloadSchema } from '@/lib/writing/practice-telemetry';

interface PracticeRouteContext {
  params: Promise<{ assignmentId: string }>;
}

export async function POST(request: Request, context: PracticeRouteContext) {
  if (!isAllowedRequestOrigin(request)) {
    return NextResponse.json(
      { error: 'FORBIDDEN_ORIGIN' },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  let session;
  try {
    session = await requireSession();
  } catch (error) {
    if (isAuthError(error)) {
      return toAuthErrorResponse(error);
    }
    throw error;
  }

  const role = normalizeRole(session.user.role);
  if (role === 'guest') {
    return NextResponse.json(
      { error: 'UNAUTHORIZED' },
      { status: 401, headers: NO_STORE_HEADERS },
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

  const parsed = practiceSubmitPayloadSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstMsg = parsed.error.issues[0]?.message;
    const safeCode =
      firstMsg === 'PRACTICE_TEXT_TOO_LONG' ||
      firstMsg === 'PRACTICE_TITLE_TOO_LONG'
        ? firstMsg
        : 'VALIDATION_ERROR';
    return NextResponse.json(
      {
        error: safeCode,
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const { assignmentId } = await context.params;
  const result = await submitWritingPractice(
    { id: session.user.id, role: role as AuthenticatedRole },
    assignmentId,
    parsed.data,
  );

  if (!result.ok) {
    return NextResponse.json(
      { error: result.code },
      { status: result.status, headers: NO_STORE_HEADERS },
    );
  }

  try {
    revalidatePath('/writing/practice');
    revalidatePath(`/writing/practice/${encodeURIComponent(assignmentId.trim())}`);
    revalidatePath('/my-results');
    revalidatePath('/teacher/grading');
  } catch {
    // Ignore outside Next.js request context (e.g. unit test runtimes).
  }

  return NextResponse.json(
    { submission: result.data },
    { status: 201, headers: NO_STORE_HEADERS },
  );
}
