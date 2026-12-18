import { NextResponse } from 'next/server';
import { isAllowedRequestOrigin } from '@/lib/auth-helpers';
import { joinClassByJoinCode } from '@/lib/classes/enrollments';
import { joinClassSchema } from '@/lib/classes/validation';
import {
  createRateLimitErrorResponse,
  enforceRateLimits,
  extractClientIp,
  RATE_LIMIT_RULES,
} from '@/lib/rate-limit';
import {
  isAuthError,
  NO_STORE_HEADERS,
  requireSession,
  toAuthErrorResponse,
} from '@/lib/rbac';

export async function POST(request: Request) {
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

  const clientIp = extractClientIp(request);
  const rateLimitResult = await enforceRateLimits([
    {
      rule: RATE_LIMIT_RULES.classesJoinUser,
      identifier: `user:${session.user.id}`,
    },
    ...(clientIp
      ? [
          {
            rule: RATE_LIMIT_RULES.classesJoinIp,
            identifier: `ip:${clientIp}`,
          },
        ]
      : []),
  ]);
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

  const parsed = joinClassSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: 'VALIDATION_ERROR',
        code: firstIssue?.message ?? 'VALIDATION_ERROR',
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const result = await joinClassByJoinCode(session.user.id, parsed.data);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.code },
      { status: result.status, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    { enrollment: result.data },
    { status: 201, headers: NO_STORE_HEADERS },
  );
}
