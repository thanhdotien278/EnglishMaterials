import { NextResponse } from 'next/server';
import { isAllowedRequestOrigin } from '@/lib/auth-helpers';
import {
  isAuthError,
  NO_STORE_HEADERS,
  requireRole,
  toAuthErrorResponse,
} from '@/lib/rbac';
import {
  listSystemSettingsForAdmin,
  upsertSystemSetting,
} from '@/lib/settings/queries';
import { validateSettingUpdate } from '@/lib/settings/schema';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireRole(['admin']);

    const result = await listSystemSettingsForAdmin();
    if (result.status === 'error') {
      return NextResponse.json(
        { error: 'DATABASE_UNAVAILABLE' },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      { settings: result.settings },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    if (isAuthError(error)) {
      return toAuthErrorResponse(error);
    }
    throw error;
  }
}

export async function PATCH(request: Request) {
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

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'INVALID_JSON' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return NextResponse.json(
      {
        error: 'VALIDATION_ERROR',
        issues: [{ path: 'body', message: 'INVALID_SETTING_VALUE' }],
      },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const body = rawBody as { key?: unknown; value?: unknown };
  const validation = validateSettingUpdate(body.key, body.value);
  if (!validation.ok) {
    return NextResponse.json(
      {
        error: 'VALIDATION_ERROR',
        issues: [
          {
            path: validation.code === 'UNKNOWN_SETTING_KEY' ? 'key' : 'value',
            message: validation.code,
          },
        ],
      },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const result = await upsertSystemSetting(
    validation.key,
    validation.value,
    session.user.id,
  );
  if (!result.ok) {
    return NextResponse.json(
      { error: result.code },
      { status: result.status, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    {
      setting: result.setting,
      settings: result.settings,
    },
    { headers: NO_STORE_HEADERS },
  );
}
