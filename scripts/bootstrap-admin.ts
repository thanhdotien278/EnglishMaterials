import { randomUUID } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { hashPassword } from 'better-auth/crypto';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { getDb, getPool } from '@/db';
import * as schema from '@/db/schema';
import { account, user } from '@/db/schema';
import { MAX_PASSWORD_LENGTH, USERNAME_REGEX } from '@/lib/auth-helpers';

export const MIN_ADMIN_PASSWORD_LENGTH = 12;

export interface BootstrapAdminInput {
  email: string;
  password: string;
  name?: string;
  username?: string;
}

export type BootstrapAdminResult =
  | {
      status: 'created';
      userId: string;
      email: string;
      username: string | null;
    }
  | {
      status: 'already_exists';
      userId: string;
      email: string;
      role: string;
    };

const bootstrapAdminSchema = z.object({
  email: z.string().trim().toLowerCase().email('INVALID_ADMIN_EMAIL'),
  password: z
    .string()
    .min(MIN_ADMIN_PASSWORD_LENGTH, 'ADMIN_PASSWORD_TOO_SHORT')
    .max(MAX_PASSWORD_LENGTH, 'ADMIN_PASSWORD_TOO_LONG'),
  name: z
    .string()
    .trim()
    .transform((value) => (value.length > 0 ? value : 'Administrator'))
    .refine(
      (value) => value.length >= 2 && value.length <= 100,
      'INVALID_ADMIN_NAME',
    ),
  username: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined))
    .refine(
      (value) => value === undefined || USERNAME_REGEX.test(value),
      'INVALID_ADMIN_USERNAME',
    ),
});

/**
 * Idempotently creates the initial production admin user without overwriting existing accounts.
 */
export async function bootstrapAdminUser(
  db: Pick<NodePgDatabase<typeof schema>, 'transaction'>,
  rawInput: BootstrapAdminInput,
): Promise<BootstrapAdminResult> {
  const parsed = bootstrapAdminSchema.safeParse({
    email: rawInput.email,
    password: rawInput.password,
    name: rawInput.name ?? 'Administrator',
    username: rawInput.username,
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? 'INVALID_ADMIN_INPUT');
  }

  const { email, password, name, username } = parsed.data;
  const passwordHash = await hashPassword(password);
  const now = new Date();

  return db.transaction(async (tx) => {
    const [existingByEmail] = await tx
      .select({ id: user.id, email: user.email, role: user.role })
      .from(user)
      .where(eq(user.email, email))
      .limit(1);

    if (existingByEmail) {
      return {
        status: 'already_exists',
        userId: existingByEmail.id,
        email: existingByEmail.email,
        role: existingByEmail.role,
      };
    }

    if (username) {
      const [existingByUsername] = await tx
        .select({ id: user.id })
        .from(user)
        .where(eq(user.username, username))
        .limit(1);

      if (existingByUsername) {
        throw new Error('USERNAME_ALREADY_TAKEN');
      }
    }

    const userId = randomUUID();
    const accountId = randomUUID();

    await tx.insert(user).values({
      id: userId,
      name,
      email,
      emailVerified: true,
      username: username ?? null,
      displayUsername: username ?? null,
      role: 'admin',
      studentCode: null,
      preferredLang: 'vi',
      mustChangePassword: false,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    await tx.insert(account).values({
      id: accountId,
      accountId: userId,
      providerId: 'credential',
      userId,
      password: passwordHash,
      createdAt: now,
      updatedAt: now,
    });

    return {
      status: 'created',
      userId,
      email,
      username: username ?? null,
    };
  });
}

function isExecutedAsCli(): boolean {
  if (typeof process === 'undefined' || !Array.isArray(process.argv)) {
    return false;
  }
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  try {
    return import.meta.url === pathToFileURL(realpathSync(entry)).href;
  } catch {
    return import.meta.url === pathToFileURL(entry).href;
  }
}

async function runCli() {
  try {
    process.loadEnvFile?.();
  } catch {}

  const db = getDb();
  if (!db) {
    console.error(
      'DATABASE_URL is not configured; cannot run admin:bootstrap.',
    );
    process.exitCode = 1;
    return;
  }

  const email = process.env.ADMIN_EMAIL ?? '';
  const password = process.env.ADMIN_PASSWORD ?? '';
  const name = process.env.ADMIN_NAME;
  const username = process.env.ADMIN_USERNAME;

  if (!email.trim() || !password) {
    console.error(
      'ADMIN_EMAIL and ADMIN_PASSWORD (min 12 chars) are required to bootstrap an admin.',
    );
    process.exitCode = 1;
    return;
  }

  try {
    const result = await bootstrapAdminUser(db, {
      email,
      password,
      name,
      username,
    });
    if (result.status === 'already_exists') {
      console.log(
        `Admin bootstrap skipped: account ${result.email} already exists (role=${result.role}).`,
      );
    } else {
      console.log(
        `Bootstrapped admin account ${result.email}${result.username ? ` (@${result.username})` : ''}.`,
      );
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNKNOWN_ERROR';
    console.error(`Failed to bootstrap admin account: ${message}`);
    process.exitCode = 1;
  } finally {
    await getPool()
      ?.end()
      .catch(() => {});
  }
}

if (isExecutedAsCli()) {
  void runCli();
}
