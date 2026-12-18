import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { user } from '@/db/schema';
import { getAuth } from '@/lib/auth';
import {
  changePasswordSchema,
  isAllowedRequestOrigin,
} from '@/lib/auth-helpers';
import {
  checkRateLimit,
  createRateLimitErrorResponse,
  RATE_LIMIT_RULES,
} from '@/lib/rate-limit';
import {
  isAuthError,
  NO_STORE_HEADERS,
  requireSession,
  toAuthErrorResponse,
} from '@/lib/rbac';

function extractErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null) {
    const record = error as {
      code?: unknown;
      body?: { code?: unknown };
    };
    if (typeof record.body?.code === 'string') {
      return record.body.code;
    }
    if (typeof record.code === 'string') {
      return record.code;
    }
  }
  return 'PASSWORD_CHANGE_FAILED';
}

export async function POST(request: Request) {
  if (!isAllowedRequestOrigin(request)) {
    return NextResponse.json(
      { error: 'FORBIDDEN_ORIGIN' },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  let sessionResult;
  try {
    sessionResult = await requireSession();
  } catch (error) {
    if (isAuthError(error)) {
      return toAuthErrorResponse(error);
    }
    throw error;
  }

  const rateLimitResult = await checkRateLimit(
    RATE_LIMIT_RULES.passwordChangeUser,
    `user:${sessionResult.user.id}`,
  );
  if (!rateLimitResult.ok) {
    return createRateLimitErrorResponse(rateLimitResult);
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

  const parsed = changePasswordSchema.safeParse(rawBody);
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

  const auth = getAuth();
  const db = getDb();
  if (!auth || !db) {
    return NextResponse.json(
      { error: 'SERVICE_UNAVAILABLE' },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  try {
    await auth.api.changePassword({
      body: {
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
        revokeOtherSessions: true,
      },
      headers: request.headers,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: 'PASSWORD_CHANGE_FAILED',
        code: extractErrorCode(error),
      },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  try {
    await db
      .update(user)
      .set({
        mustChangePassword: false,
        updatedAt: new Date(),
      })
      .where(eq(user.id, sessionResult.user.id));
  } catch {
    return NextResponse.json(
      { error: 'DATABASE_UNAVAILABLE' },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    { ok: true, mustChangePassword: false },
    { headers: NO_STORE_HEADERS },
  );
}
