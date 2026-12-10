import { verifyPassword } from 'better-auth/crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  bootstrapAdminUser,
  MIN_ADMIN_PASSWORD_LENGTH,
} from '../scripts/bootstrap-admin';
import robots from '@/app/robots';
import { maxDuration as adminAiTestMaxDuration } from '@/app/api/admin/settings/ai-test/route';
import { maxDuration as adminBulkImportMaxDuration } from '@/app/api/admin/lessons/bulk-import/route';
import { maxDuration as aiGradeMaxDuration } from '@/app/api/ai/grade/route';
import { maxDuration as rosterImportMaxDuration } from '@/app/api/teacher/classes/[classId]/roster-import/route';
import { account, user } from '@/db/schema';

interface StoredUser {
  id: string;
  name: string;
  email: string;
  username: string | null;
  role: string;
  isActive: boolean;
}

interface StoredAccount {
  id: string;
  userId: string;
  providerId: string;
  password: string;
}

function createMockBootstrapDb() {
  const users: StoredUser[] = [];
  const accounts: StoredAccount[] = [];

  const tx = {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => {
            const callIdx = tx._lastWhereEmail ?? tx._lastWhereUsername;
            if (callIdx?.kind === 'email') {
              const found = users.find((u) => u.email === callIdx.value);
              return found ? [found] : [];
            }
            if (callIdx?.kind === 'username') {
              const found = users.find((u) => u.username === callIdx.value);
              return found ? [{ id: found.id }] : [];
            }
            return [];
          },
        }),
      }),
    }),
    _lastWhereEmail: null as { kind: 'email'; value: string } | null,
    _lastWhereUsername: null as { kind: 'username'; value: string } | null,
    insert: (table: unknown) => ({
      values: async (row: Record<string, unknown>) => {
        if (table === user) {
          users.push({
            id: String(row.id),
            name: String(row.name),
            email: String(row.email),
            username: (row.username as string | null) ?? null,
            role: String(row.role),
            isActive: Boolean(row.isActive),
          });
        } else if (table === account) {
          accounts.push({
            id: String(row.id),
            userId: String(row.userId),
            providerId: String(row.providerId),
            password: String(row.password),
          });
        }
      },
    }),
  };

  let selectCall = 0;
  let currentInput: { email: string; username?: string } = { email: '' };

  const db = {
    setLookupContext: (email: string, username?: string) => {
      currentInput = { email: email.trim().toLowerCase(), username };
      selectCall = 0;
    },
    transaction: async <T,>(
      callback: (txArg: typeof tx) => Promise<T>,
    ): Promise<T> => {
      const wrappedTx = {
        ...tx,
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => {
                selectCall += 1;
                if (selectCall === 1) {
                  const found = users.find(
                    (u) => u.email === currentInput.email,
                  );
                  return found ? [found] : [];
                }
                const found = users.find(
                  (u) => u.username === currentInput.username,
                );
                return found ? [{ id: found.id }] : [];
              },
            }),
          }),
        }),
      };
      return callback(wrappedTx);
    },
  };

  return { db, users, accounts };
}

describe('production readiness: admin bootstrap, robots.txt, and route timeouts', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('validates inputs and idempotently bootstraps an admin account without overwriting existing users', async () => {
    const { db, users, accounts } = createMockBootstrapDb();

    await expect(
      bootstrapAdminUser(
        db as unknown as Parameters<typeof bootstrapAdminUser>[0],
        {
          email: 'not-an-email',
          password: 'ValidLongPassword123!',
        },
      ),
    ).rejects.toThrow('INVALID_ADMIN_EMAIL');

    await expect(
      bootstrapAdminUser(
        db as unknown as Parameters<typeof bootstrapAdminUser>[0],
        {
          email: 'admin@levienlanhuong.com',
          password: 'a'.repeat(MIN_ADMIN_PASSWORD_LENGTH - 1),
        },
      ),
    ).rejects.toThrow('ADMIN_PASSWORD_TOO_SHORT');

    db.setLookupContext('Admin@LeVienLanHuong.com', 'site_admin');
    const created = await bootstrapAdminUser(
      db as unknown as Parameters<typeof bootstrapAdminUser>[0],
      {
        email: '  Admin@LeVienLanHuong.com ',
        password: 'StrongAdminPassword!123',
        name: 'System Admin',
        username: 'site_admin',
      },
    );

    expect(created).toMatchObject({
      status: 'created',
      email: 'admin@levienlanhuong.com',
      username: 'site_admin',
    });
    expect(users).toHaveLength(1);
    expect(users[0]?.role).toBe('admin');
    expect(users[0]?.isActive).toBe(true);
    expect(accounts).toHaveLength(1);
    expect(
      await verifyPassword({
        hash: accounts[0]!.password,
        password: 'StrongAdminPassword!123',
      }),
    ).toBe(true);

    db.setLookupContext('admin@levienlanhuong.com', 'site_admin');
    const secondRun = await bootstrapAdminUser(
      db as unknown as Parameters<typeof bootstrapAdminUser>[0],
      {
        email: 'admin@levienlanhuong.com',
        password: 'AnotherStrongPassword!456',
      },
    );
    expect(secondRun).toMatchObject({
      status: 'already_exists',
      email: 'admin@levienlanhuong.com',
      role: 'admin',
    });
    expect(users).toHaveLength(1);
    expect(accounts).toHaveLength(1);
  });

  it('serves restrictive robots.txt for private routes and blocks all crawlers when staging auth is enabled', () => {
    vi.stubEnv('STAGING_BASIC_AUTH_USER', '');
    vi.stubEnv('STAGING_BASIC_AUTH_PASSWORD', '');
    const prodRobots = robots();
    const prodRules = Array.isArray(prodRobots.rules)
      ? prodRobots.rules[0]
      : prodRobots.rules;
    expect(prodRules?.allow).toBe('/');
    expect(prodRules?.disallow).toEqual(
      expect.arrayContaining([
        '/admin/',
        '/teacher/',
        '/api/',
        '/courses/open/',
      ]),
    );

    vi.stubEnv('STAGING_BASIC_AUTH_USER', 'preview');
    vi.stubEnv('STAGING_BASIC_AUTH_PASSWORD', 'secret');
    const stagingRobots = robots();
    const stagingRules = Array.isArray(stagingRobots.rules)
      ? stagingRobots.rules[0]
      : stagingRobots.rules;
    expect(stagingRules).toEqual({ userAgent: '*', disallow: '/' });
  });

  it('configures maxDuration=60 on long-running AI and bulk import API routes', () => {
    expect(aiGradeMaxDuration).toBe(60);
    expect(adminAiTestMaxDuration).toBe(60);
    expect(rosterImportMaxDuration).toBe(60);
    expect(adminBulkImportMaxDuration).toBe(60);
  });
});
