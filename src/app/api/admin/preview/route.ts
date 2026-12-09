import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  ADMIN_PREVIEW_COOKIE_NAME,
  ADMIN_PREVIEW_MAX_AGE_SECONDS,
  ADMIN_PREVIEW_ROLES,
  getAdminPreviewRole,
  type AdminPreviewRole,
} from '@/lib/admin-preview';
import { isAllowedRequestOrigin } from '@/lib/auth-helpers';
import {
  isAuthError,
  NO_STORE_HEADERS,
  requireRole,
  toAuthErrorResponse,
} from '@/lib/rbac';

export const dynamic = 'force-dynamic';

const previewRolePayloadSchema = z.object({
  role: z.enum(ADMIN_PREVIEW_ROLES).nullable(),
});

function applyPreviewCookie(
  response: NextResponse,
  role: AdminPreviewRole | null,
): void {
  const baseOptions = {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    secure: process.env.NODE_ENV === 'production',
  };

  if (role) {
    response.cookies.set(ADMIN_PREVIEW_COOKIE_NAME, role, {
      ...baseOptions,
      maxAge: ADMIN_PREVIEW_MAX_AGE_SECONDS,
    });
    return;
  }

  response.cookies.set(ADMIN_PREVIEW_COOKIE_NAME, '', {
    ...baseOptions,
    maxAge: 0,
  });
}

export async function GET(): Promise<NextResponse> {
  try {
    const session = await requireRole(['admin']);
    const previewRole = await getAdminPreviewRole(session);
    return NextResponse.json(
      { previewRole },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    if (isAuthError(error)) {
      return toAuthErrorResponse(error);
    }
    return NextResponse.json(
      { error: 'INTERNAL_ERROR' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!isAllowedRequestOrigin(request)) {
    return NextResponse.json(
      { error: 'FORBIDDEN_ORIGIN' },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  try {
    await requireRole(['admin']);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'INVALID_PREVIEW_ROLE' },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    const parsed = previewRolePayloadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'INVALID_PREVIEW_ROLE' },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    const response = NextResponse.json(
      { previewRole: parsed.data.role },
      { status: 200, headers: NO_STORE_HEADERS },
    );
    applyPreviewCookie(response, parsed.data.role);
    return response;
  } catch (error) {
    if (isAuthError(error)) {
      return toAuthErrorResponse(error);
    }
    return NextResponse.json(
      { error: 'INTERNAL_ERROR' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  if (!isAllowedRequestOrigin(request)) {
    return NextResponse.json(
      { error: 'FORBIDDEN_ORIGIN' },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  try {
    await requireRole(['admin']);
    const response = NextResponse.json(
      { previewRole: null },
      { status: 200, headers: NO_STORE_HEADERS },
    );
    applyPreviewCookie(response, null);
    return response;
  } catch (error) {
    if (isAuthError(error)) {
      return toAuthErrorResponse(error);
    }
    return NextResponse.json(
      { error: 'INTERNAL_ERROR' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
