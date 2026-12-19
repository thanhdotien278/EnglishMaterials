import { NextResponse } from 'next/server';
import { isAllowedRequestOrigin } from '@/lib/auth-helpers';
import { MAX_ROSTER_CSV_BYTES, parseRosterCsv } from '@/lib/classes/roster-csv';
import { importClassRoster } from '@/lib/classes/roster-import';
import {
  checkRateLimit,
  createRateLimitErrorResponse,
  RATE_LIMIT_RULES,
} from '@/lib/rate-limit';
import {
  isAuthError,
  NO_STORE_HEADERS,
  requireTeacherForClass,
  toAuthErrorResponse,
} from '@/lib/rbac';

export const maxDuration = 60;

interface RosterImportRouteContext {
  params: Promise<{ classId: string }>;
}

export async function POST(
  request: Request,
  context: RosterImportRouteContext,
) {
  if (!isAllowedRequestOrigin(request)) {
    return NextResponse.json(
      { error: 'FORBIDDEN_ORIGIN' },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const { classId } = await context.params;
  const trimmedClassId = classId.trim();
  if (!trimmedClassId) {
    return NextResponse.json(
      { error: 'CLASS_NOT_FOUND' },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  let session;
  try {
    session = await requireTeacherForClass(trimmedClassId);
  } catch (error) {
    if (isAuthError(error)) {
      return toAuthErrorResponse(error);
    }
    throw error;
  }

  const rateLimitResult = await checkRateLimit(
    RATE_LIMIT_RULES.rosterImportUser,
    `user:${session.user.id}`,
  );
  if (!rateLimitResult.ok) {
    return createRateLimitErrorResponse(rateLimitResult);
  }

  const contentLengthRaw = request.headers.get('content-length');
  if (contentLengthRaw !== null) {
    const contentLength = Number(contentLengthRaw);
    if (
      Number.isFinite(contentLength) &&
      contentLength > MAX_ROSTER_CSV_BYTES * 2
    ) {
      return NextResponse.json(
        { error: 'CSV_TOO_LARGE' },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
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

  if (
    !rawBody ||
    typeof rawBody !== 'object' ||
    typeof (rawBody as { csvText?: unknown }).csvText !== 'string'
  ) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const csvText = (rawBody as { csvText: string }).csvText;
  if (Buffer.byteLength(csvText, 'utf8') > MAX_ROSTER_CSV_BYTES) {
    return NextResponse.json(
      { error: 'CSV_TOO_LARGE' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = parseRosterCsv(csvText);
  if (!parsed.ok) {
    return NextResponse.json(
      {
        error: parsed.headerError ?? 'VALIDATION_ERROR',
        missingColumns: parsed.missingColumns,
        invalidCount: parsed.invalidCount,
      },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const result = await importClassRoster(trimmedClassId, parsed.validRows);
  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.code,
        ...(result.rowNumber !== undefined
          ? { rowNumber: result.rowNumber }
          : {}),
        ...(result.username ? { username: result.username } : {}),
      },
      { status: result.status, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    { import: result.data },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}
