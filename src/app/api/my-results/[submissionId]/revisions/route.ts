import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { isAllowedRequestOrigin } from '@/lib/auth-helpers';
import {
  isAuthError,
  NO_STORE_HEADERS,
  requireSession,
  toAuthErrorResponse,
} from '@/lib/rbac';
import { createSubmissionRevision } from '@/lib/results/revision-service';
import {
  createRevisionSchema,
  KNOWN_REVISION_VALIDATION_CODES,
} from '@/lib/results/revisions';

interface RevisionRouteContext {
  params: Promise<{ submissionId: string }>;
}

export async function POST(request: Request, context: RevisionRouteContext) {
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

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'INVALID_JSON' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = createRevisionSchema.safeParse(rawBody);
  if (!parsed.success) {
    const rawCode = parsed.error.issues[0]?.message;
    const safeCode =
      rawCode &&
      KNOWN_REVISION_VALIDATION_CODES.has(
        rawCode as
          | 'REVISION_TEXT_REQUIRED'
          | 'REVISION_TEXT_TOO_LONG'
          | 'REVISION_TITLE_TOO_LONG',
      )
        ? rawCode
        : 'VALIDATION_ERROR';
    return NextResponse.json(
      {
        error: 'VALIDATION_ERROR',
        code: safeCode,
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const { submissionId } = await context.params;
  const result = await createSubmissionRevision(
    submissionId,
    session.user.id,
    parsed.data,
  );

  if (!result.ok) {
    return NextResponse.json(
      { error: result.code },
      { status: result.status, headers: NO_STORE_HEADERS },
    );
  }

  try {
    revalidatePath('/my-results');
    revalidatePath(`/my-results/${encodeURIComponent(submissionId.trim())}`);
  } catch {
    // Ignore outside Next.js request context (e.g. unit test runtimes).
  }

  return NextResponse.json(
    {
      submissionId: result.data.submissionId,
      attemptNo: result.data.attemptNo,
      submission: result.data,
    },
    { status: 201, headers: NO_STORE_HEADERS },
  );
}
