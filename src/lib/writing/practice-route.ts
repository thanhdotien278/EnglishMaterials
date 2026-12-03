import { NextResponse } from 'next/server';
import type { z } from 'zod';
import { isAllowedRequestOrigin } from '@/lib/auth-helpers';
import { normalizeRole } from '@/lib/navigation';
import {
  isAuthError,
  NO_STORE_HEADERS,
  requireSession,
  toAuthErrorResponse,
} from '@/lib/rbac';
import type { AuthenticatedRole } from '@/lib/rbac-policy';
import { mapPracticeZodErrorCode } from './practice-telemetry';

export type ParsedPracticeRouteRequest<T> =
  | {
      ok: true;
      viewer: { id: string; role: AuthenticatedRole };
      data: T;
    }
  | {
      ok: false;
      response: NextResponse;
    };

/**
 * Shared origin, session, role, JSON, and Zod parser for writing practice mutation routes.
 */
export async function parseWritingPracticeRouteRequest<T>(
  request: Request,
  schema: z.ZodType<T>,
): Promise<ParsedPracticeRouteRequest<T>> {
  if (!isAllowedRequestOrigin(request)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'FORBIDDEN_ORIGIN' },
        { status: 403, headers: NO_STORE_HEADERS },
      ),
    };
  }

  let session;
  try {
    session = await requireSession();
  } catch (error) {
    if (isAuthError(error)) {
      return { ok: false, response: toAuthErrorResponse(error) };
    }
    throw error;
  }

  const role = normalizeRole(session.user.role);
  if (role === 'guest') {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'UNAUTHORIZED' },
        { status: 401, headers: NO_STORE_HEADERS },
      ),
    };
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'INVALID_JSON' },
        { status: 400, headers: NO_STORE_HEADERS },
      ),
    };
  }

  const parsed = schema.safeParse(rawBody);
  if (!parsed.success) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: mapPracticeZodErrorCode(parsed.error),
          issues: parsed.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        },
        { status: 400, headers: NO_STORE_HEADERS },
      ),
    };
  }

  return {
    ok: true,
    viewer: { id: session.user.id, role: role as AuthenticatedRole },
    data: parsed.data,
  };
}
