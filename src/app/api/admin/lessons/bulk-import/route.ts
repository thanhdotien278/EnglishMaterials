import { NextResponse } from 'next/server';
import { isAllowedRequestOrigin } from '@/lib/auth-helpers';
import { bulkImportLessons } from '@/lib/lessons/queries';
import { bulkImportLessonsSchema } from '@/lib/lessons/validation';
import {
  isAuthError,
  NO_STORE_HEADERS,
  requireRole,
  toAuthErrorResponse,
} from '@/lib/rbac';

export const maxDuration = 60;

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

  const parsed = bulkImportLessonsSchema.safeParse(rawBody);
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

  const result = await bulkImportLessons(parsed.data);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.code, details: result.details },
      { status: result.status, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    { import: result.data },
    { status: 201, headers: NO_STORE_HEADERS },
  );
}
