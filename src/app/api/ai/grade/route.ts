import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { getAiGradingErrorMessages } from '@/lib/ai/grading';
import { gradeSubmissionWithAi } from '@/lib/ai/grading-service';
import { isAllowedRequestOrigin } from '@/lib/auth-helpers';
import { normalizeRole } from '@/lib/navigation';
import {
  createRateLimitErrorResponse,
  enforceRateLimits,
  RATE_LIMIT_RULES,
} from '@/lib/rate-limit';
import { isAuthError, NO_STORE_HEADERS, requireSession } from '@/lib/rbac';
import type { AuthenticatedRole } from '@/lib/rbac-policy';

export const maxDuration = 60;

function safeRevalidateAiGradePaths(submissionId: string) {
  try {
    revalidatePath('/teacher/grading');
    revalidatePath(`/teacher/grading/${encodeURIComponent(submissionId)}`);
    revalidatePath('/teacher/reports');
    revalidatePath('/my-results');
    revalidatePath(`/my-results/${encodeURIComponent(submissionId)}`);
  } catch {
    // Revalidation throws outside Next.js request lifecycle (e.g. unit tests).
  }
}

export async function POST(request: Request) {
  if (!isAllowedRequestOrigin(request)) {
    return NextResponse.json(
      {
        error: 'FORBIDDEN_ORIGIN',
        message: getAiGradingErrorMessages('FORBIDDEN_ORIGIN'),
      },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  let session;
  try {
    session = await requireSession();
  } catch (error) {
    if (isAuthError(error)) {
      return NextResponse.json(
        {
          error: error.code,
          message: getAiGradingErrorMessages(error.code),
        },
        { status: error.status, headers: NO_STORE_HEADERS },
      );
    }
    throw error;
  }

  const role = normalizeRole(session.user.role);
  if (role === 'guest') {
    return NextResponse.json(
      {
        error: 'UNAUTHORIZED',
        message: getAiGradingErrorMessages('UNAUTHORIZED'),
      },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  const isStaff = role === 'teacher' || role === 'admin';
  const rateLimitResult = await enforceRateLimits([
    {
      rule: isStaff
        ? RATE_LIMIT_RULES.aiGradeBurstStaff
        : RATE_LIMIT_RULES.aiGradeBurstStudent,
      identifier: `user:${session.user.id}`,
    },
    {
      rule: isStaff
        ? RATE_LIMIT_RULES.aiGradeMinuteStaff
        : RATE_LIMIT_RULES.aiGradeMinuteStudent,
      identifier: `user:${session.user.id}`,
    },
  ]);
  if (!rateLimitResult.ok) {
    return createRateLimitErrorResponse(rateLimitResult, {
      message: getAiGradingErrorMessages(rateLimitResult.code),
    });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      {
        error: 'INVALID_JSON',
        message: getAiGradingErrorMessages('INVALID_JSON'),
      },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const result = await gradeSubmissionWithAi(
    { id: session.user.id, role: role as AuthenticatedRole },
    rawBody,
  );

  if (!result.ok) {
    const headers: Record<string, string> = { ...NO_STORE_HEADERS };
    if (result.status === 429 && typeof result.retryAfterSec === 'number') {
      headers['Retry-After'] = String(result.retryAfterSec);
    }

    return NextResponse.json(
      {
        error: result.code,
        message: result.messages,
        ...(result.quota !== undefined ? { quota: result.quota } : {}),
        ...(result.used !== undefined ? { used: result.used } : {}),
        ...(result.remaining !== undefined
          ? { remaining: result.remaining }
          : {}),
        ...(result.retryAfterSec !== undefined
          ? { retryAfterSec: result.retryAfterSec }
          : {}),
        ...(result.issues ? { issues: result.issues } : {}),
      },
      { status: result.status, headers },
    );
  }

  safeRevalidateAiGradePaths(result.data.submissionId);

  return NextResponse.json(result.data, {
    status: 200,
    headers: NO_STORE_HEADERS,
  });
}
