import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { username } from 'better-auth/plugins';
import { and, eq } from 'drizzle-orm';
import { headers } from 'next/headers';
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
          input: true,
        },
        preferredLang: {
          type: 'string',
          required: false,
          defaultValue: 'vi',
          input: true,
        },
        mustChangePassword: {
          type: 'boolean',
          required: false,
          defaultValue: false,
          input: false,
        },
      },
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
    return null;
  }

  const cacheKey = [
    process.env.DATABASE_URL?.trim() ?? '',
    process.env.BETTER_AUTH_URL?.trim() ?? '',
    process.env.BETTER_AUTH_SECRET?.trim() ?? '',
    process.env.GOOGLE_CLIENT_ID?.trim() ?? '',
  ].join('|');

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

/**
 * Reads the current authenticated session on the server without throwing on DB unavailability.
 */
export async function getServerSession(): Promise<AppSession | null> {
  try {
    const auth = getAuth();
    if (!auth) {
      return null;
    }

    const requestHeaders = await headers();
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
}

/**
 * Loads the latest user profile from PostgreSQL and checks if a credential password exists.
 */
export async function getCurrentUserProfile(): Promise<AppUserProfile | null> {
  const sessionResult = await getServerSession();
  if (!sessionResult) {
    return null;
  }

  const db = getDb();
  if (!db) {
    return null;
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
      return null;
    }

    const [credentialAccount] = await db
      .select({ id: account.id })
      .from(account)
      .where(
        and(
          eq(account.userId, row.id),
          eq(account.providerId, 'credential'),
        ),
      )
      .limit(1);

    return {
      id: row.id,
      name: row.name,
      email: row.email,
      username: row.username ?? null,
      displayUsername: row.displayUsername ?? null,
      role: normalizeSessionRole(row.role),
      studentCode: row.studentCode ?? null,
      preferredLang: normalizeLocale(row.preferredLang),
      mustChangePassword: Boolean(row.mustChangePassword),
      hasCredentialPassword: Boolean(credentialAccount),
    };
  } catch {
    return null;
  }
}
