import { NextResponse } from 'next/server';
import { resetAdminAccountPassword } from '@/lib/admin/accounts-service';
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

export async function POST(request: Request, context: RouteContext) {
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

  const { userId } = await context.params;
  const trimmedUserId = userId?.trim();
  if (!trimmedUserId) {
    return NextResponse.json(
      { error: 'ACCOUNT_NOT_FOUND' },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  const result = await resetAdminAccountPassword(trimmedUserId);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.code },
      { status: result.status, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(result.data, { headers: NO_STORE_HEADERS });
}
