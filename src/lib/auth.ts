import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { createAuthMiddleware } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { username } from 'better-auth/plugins';
import { and, eq, isNotNull } from 'drizzle-orm';
import { headers } from 'next/headers';
import { cache } from 'react';
import { getDb } from '@/db';
import { account, session, user, verification } from '@/db/schema';
import { MIN_PASSWORD_LENGTH, USERNAME_REGEX } from '@/lib/auth-helpers';
import { normalizeLocale, type Locale } from '@/lib/i18n/messages';
import { normalizeRole, type UserRole } from '@/lib/navigation';

export interface AppSessionUser {
  id: string;
  name: string;
  email: string;
  username: string | null;
  displayUsername: string | null;
  role: UserRole;
  studentCode: string | null;
  preferredLang: Locale;
  mustChangePassword: boolean;
}

export interface AppUserProfile extends AppSessionUser {
  hasCredentialPassword: boolean;
}

export interface AppSession {
  user: AppSessionUser;
}

export type CurrentUserProfileResult =
  | { status: 'ok'; profile: AppUserProfile }
  | { status: 'unauthenticated' }
  | { status: 'error' };

export function isGoogleOAuthConfigured(): boolean {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  return Boolean(clientId && clientSecret);
}

function createAuthInstance(db: NonNullable<ReturnType<typeof getDb>>) {
  const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

  return betterAuth({
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: {
        user,
        session,
        account,
        verification,
      },
    }),
    secret: process.env.BETTER_AUTH_SECRET?.trim() || undefined,
    baseURL: process.env.BETTER_AUTH_URL?.trim() || undefined,
    disabledPaths: ['/is-username-available'],
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
    },
    ...(googleClientId && googleClientSecret
      ? {
          socialProviders: {
            google: {
              clientId: googleClientId,
              clientSecret: googleClientSecret,
            },
          },
        }
      : {}),
    user: {
      additionalFields: {
        role: {
          type: 'string',
          required: false,
          defaultValue: 'student',
          input: false,
        },
        studentCode: {
          type: 'string',
          required: false,
          input: false,
        },
        preferredLang: {
          type: 'string',
          required: false,
          defaultValue: 'vi',
          input: false,
        },
        mustChangePassword: {
          type: 'boolean',
          required: false,
          defaultValue: false,
          input: false,
        },
      },
    },
    hooks: {
      after: createAuthMiddleware(async (ctx) => {
        if (
          ctx.path === '/change-password' &&
          ctx.context.session?.user?.id &&
          !(ctx.context.returned instanceof Error)
        ) {
          try {
            await db
              .update(user)
              .set({ mustChangePassword: false, updatedAt: new Date() })
              .where(eq(user.id, ctx.context.session.user.id));
          } catch {
            // Route handler or caller handles persistence fallback
          }
        }
      }),
    },
    plugins: [
      username({
        usernameValidator: (value) => USERNAME_REGEX.test(value),
      }),
      nextCookies(),
    ],
  });
}

export type AppAuth = ReturnType<typeof createAuthInstance>;

const globalForAuth = globalThis as unknown as {
  __appAuth?: AppAuth;
  __appAuthKey?: string;
};

/**
 * Returns a lazy singleton Better Auth instance, or null when DATABASE_URL is unset.
 */
export function getAuth(): AppAuth | null {
  const db = getDb();
  if (!db) {
    globalForAuth.__appAuth = undefined;
    globalForAuth.__appAuthKey = undefined;
    return null;
  }

  const cacheKey = JSON.stringify([
    process.env.DATABASE_URL?.trim() ?? '',
    process.env.BETTER_AUTH_URL?.trim() ?? '',
    process.env.BETTER_AUTH_SECRET?.trim() ?? '',
    process.env.GOOGLE_CLIENT_ID?.trim() ?? '',
    process.env.GOOGLE_CLIENT_SECRET?.trim() ?? '',
  ]);

  if (globalForAuth.__appAuth && globalForAuth.__appAuthKey === cacheKey) {
    return globalForAuth.__appAuth;
  }

  const instance = createAuthInstance(db);
  globalForAuth.__appAuth = instance;
  globalForAuth.__appAuthKey = cacheKey;
  return instance;
}

function normalizeSessionRole(role: unknown): UserRole {
  const normalized = normalizeRole(role);
  return normalized === 'guest' ? 'student' : normalized;
}

function toAppSessionUser(raw: Record<string, unknown>): AppSessionUser {
  return {
    id: String(raw.id),
    name: typeof raw.name === 'string' ? raw.name : '',
    email: typeof raw.email === 'string' ? raw.email : '',
    username: typeof raw.username === 'string' ? raw.username : null,
    displayUsername:
      typeof raw.displayUsername === 'string' ? raw.displayUsername : null,
    role: normalizeSessionRole(raw.role),
    studentCode: typeof raw.studentCode === 'string' ? raw.studentCode : null,
    preferredLang: normalizeLocale(raw.preferredLang),
    mustChangePassword: Boolean(raw.mustChangePassword),
  };
}

const readServerSessionCached = cache(async (): Promise<AppSession | null> => {
  try {
    const requestHeaders = await headers();
    const auth = getAuth();
    if (!auth) {
      return null;
    }

    const result = await auth.api.getSession({
      headers: requestHeaders,
    });

    if (!result?.user) {
      return null;
    }

    return {
      user: toAppSessionUser(result.user as unknown as Record<string, unknown>),
    };
  } catch {
    return null;
  }
});

/**
 * Reads the current authenticated session on the server without throwing on DB unavailability.
 * Memoized per React server render request via React.cache().
 */
export async function getServerSession(): Promise<AppSession | null> {
  return readServerSessionCached();
}

/**
 * Loads the latest user profile from PostgreSQL, distinguishing unauthenticated vs DB errors.
 */
export async function getCurrentUserProfileResult(
  existingSession?: AppSession | null,
): Promise<CurrentUserProfileResult> {
  const sessionResult =
    existingSession === undefined
      ? await getServerSession()
      : existingSession;
  if (!sessionResult) {
    return { status: 'unauthenticated' };
  }

  const db = getDb();
  if (!db) {
    return { status: 'error' };
  }

  try {
    const [row] = await db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        username: user.username,
        displayUsername: user.displayUsername,
        role: user.role,
        studentCode: user.studentCode,
        preferredLang: user.preferredLang,
        mustChangePassword: user.mustChangePassword,
      })
      .from(user)
      .where(eq(user.id, sessionResult.user.id))
      .limit(1);

    if (!row) {
      return { status: 'unauthenticated' };
    }

    const [credentialAccount] = await db
      .select({ password: account.password })
      .from(account)
      .where(
        and(
          eq(account.userId, row.id),
          eq(account.providerId, 'credential'),
          isNotNull(account.password),
        ),
      )
      .limit(1);

    return {
      status: 'ok',
      profile: {
        id: row.id,
        name: row.name,
        email: row.email,
        username: row.username ?? null,
        displayUsername: row.displayUsername ?? null,
        role: normalizeSessionRole(row.role),
        studentCode: row.studentCode ?? null,
        preferredLang: normalizeLocale(row.preferredLang),
        mustChangePassword: Boolean(row.mustChangePassword),
        hasCredentialPassword: Boolean(
          credentialAccount?.password && credentialAccount.password.length > 0,
        ),
      },
    };
  } catch {
    return { status: 'error' };
  }
}

/**
 * Loads the latest user profile from PostgreSQL or returns null when unauthenticated or unavailable.
 */
export async function getCurrentUserProfile(): Promise<AppUserProfile | null> {
  const result = await getCurrentUserProfileResult();
  return result.status === 'ok' ? result.profile : null;
}
