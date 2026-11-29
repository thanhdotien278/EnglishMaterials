import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { user } from '@/db/schema';
import { getAuth, getServerSession } from '@/lib/auth';
import { changePasswordSchema } from '@/lib/auth-helpers';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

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
  const sessionResult = await getServerSession();
  if (!sessionResult) {
    return NextResponse.json(
      { error: 'UNAUTHORIZED' },
      { status: 401, headers: NO_STORE_HEADERS },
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
        revokeOtherSessions: false,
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

  await db
    .update(user)
    .set({
      mustChangePassword: false,
      updatedAt: new Date(),
    })
    .where(eq(user.id, sessionResult.user.id));

  return NextResponse.json(
    { ok: true, mustChangePassword: false },
    { headers: NO_STORE_HEADERS },
  );
}
