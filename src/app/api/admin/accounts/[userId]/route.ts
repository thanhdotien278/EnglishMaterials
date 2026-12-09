import { NextResponse } from 'next/server';
import { updateAdminAccount } from '@/lib/admin/accounts-service';
import { updateAdminAccountSchema } from '@/lib/admin/accounts-validation';
import { isAllowedRequestOrigin } from '@/lib/auth-helpers';
import {
  isAuthError,
  NO_STORE_HEADERS,
  requireRole,
  toAuthErrorResponse,
} from '@/lib/rbac';

interface RouteContext {
  params: Promise<{ userId: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  if (!isAllowedRequestOrigin(request)) {
    return NextResponse.json(
      { error: 'FORBIDDEN_ORIGIN' },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  let session;
  try {
    session = await requireRole(['admin']);
  } catch (error) {
    if (isAuthError(error)) {
      return toAuthErrorResponse(error);
    }
    throw error;
  }

  const { userId } = await context.params;
  const trimmedUserId = userId?.trim();
  if (!trimmedUserId) {
    return NextResponse.json(
      { error: 'ACCOUNT_NOT_FOUND' },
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

  const parsed = updateAdminAccountSchema.safeParse(rawBody);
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

  const result = await updateAdminAccount(
    trimmedUserId,
    parsed.data,
    session.user.id,
  );
  if (!result.ok) {
    return NextResponse.json(
      { error: result.code },
      { status: result.status, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    { account: result.data },
    { headers: NO_STORE_HEADERS },
  );
}
