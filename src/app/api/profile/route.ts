import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { user } from '@/db/schema';
import { getCurrentUserProfile } from '@/lib/auth';
import { profileUpdateSchema } from '@/lib/auth-helpers';
import { normalizeLocale } from '@/lib/i18n/messages';
import { normalizeRole } from '@/lib/navigation';
import {
  isAuthError,
  NO_STORE_HEADERS,
  requireSession,
  toAuthErrorResponse,
} from '@/lib/rbac';

export async function GET() {
  try {
    await requireSession();
  } catch (error) {
    if (isAuthError(error)) {
      return toAuthErrorResponse(error);
    }
    throw error;
  }

  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json(
      { error: 'NOT_FOUND' },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json({ user: profile }, { headers: NO_STORE_HEADERS });
}

export async function PATCH(request: Request) {
  let sessionResult;
  try {
    sessionResult = await requireSession();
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

  const parsed = profileUpdateSchema.safeParse(rawBody);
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

  const db = getDb();
  if (!db) {
    return NextResponse.json(
      { error: 'DATABASE_UNAVAILABLE' },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  const [updated] = await db
    .update(user)
    .set({
      name: parsed.data.name,
      studentCode: parsed.data.studentCode,
      preferredLang: parsed.data.preferredLang,
      updatedAt: new Date(),
    })
    .where(eq(user.id, sessionResult.user.id))
    .returning({
      id: user.id,
      name: user.name,
      email: user.email,
      username: user.username,
      displayUsername: user.displayUsername,
      role: user.role,
      studentCode: user.studentCode,
      preferredLang: user.preferredLang,
      mustChangePassword: user.mustChangePassword,
    });

  if (!updated) {
    return NextResponse.json(
      { error: 'NOT_FOUND' },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  const role = normalizeRole(updated.role);

  return NextResponse.json(
    {
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        username: updated.username ?? null,
        displayUsername: updated.displayUsername ?? null,
        role: role === 'guest' ? 'student' : role,
        studentCode: updated.studentCode ?? null,
        preferredLang: normalizeLocale(updated.preferredLang),
        mustChangePassword: Boolean(updated.mustChangePassword),
      },
    },
    { headers: NO_STORE_HEADERS },
  );
}
