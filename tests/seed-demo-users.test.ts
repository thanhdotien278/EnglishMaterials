import { verifyPassword } from 'better-auth/crypto';
import { describe, expect, it } from 'vitest';
import { account, user } from '@/db/schema';
import {
  DEMO_USER_PASSWORD,
  DEMO_USERS,
  seedDemoUsers,
  shouldSeedDemoUsers,
} from '@/db/seed';

interface MockUserRow {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  username: string | null;
  displayUsername: string | null;
  role: string;
  studentCode: string | null;
  preferredLang: string;
  mustChangePassword: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface MockAccountRow {
  id: string;
  accountId: string;
  providerId: string;
  userId: string;
  password: string;
  createdAt: Date;
  updatedAt: Date;
}

function createMockTransactionalDb() {
  const users = new Map<string, MockUserRow>();
  const accounts = new Map<string, MockAccountRow>();
  let transactionCalls = 0;

  const hasUserConflict = (candidate: MockUserRow) => {
    for (const existing of users.values()) {
      if (
        existing.id === candidate.id ||
        existing.email === candidate.email ||
        (candidate.username && existing.username === candidate.username)
      ) {
        return true;
      }
    }
    return false;
  };

  const hasAccountConflict = (candidate: MockAccountRow) => {
    for (const existing of accounts.values()) {
      if (
        existing.id === candidate.id ||
        (existing.providerId === candidate.providerId &&
          existing.accountId === candidate.accountId)
      ) {
        return true;
      }
    }
    return false;
  };

  const tx = {
    insert: (table: unknown) => ({
      values: (row: Record<string, unknown>) => ({
        onConflictDoNothing: () => {
          if (table === user) {
            const candidate = row as unknown as MockUserRow;
            const conflicted = hasUserConflict(candidate);
            if (!conflicted) {
              users.set(candidate.id, { ...candidate });
            }
            return {
              returning: async () =>
                conflicted ? [] : [{ id: candidate.id }],
            };
          }

          if (table === account) {
            const candidate = row as unknown as MockAccountRow;
            if (!hasAccountConflict(candidate)) {
              accounts.set(candidate.id, { ...candidate });
            }
          }
          return Promise.resolve();
        },
      }),
    }),
  };

  const db = {
    transaction: async (callback: (txArg: typeof tx) => Promise<void>) => {
      transactionCalls += 1;
      await callback(tx);
    },
  };

  return {
    db,
    users,
    accounts,
    getTransactionCalls: () => transactionCalls,
  };
}

describe('demo user opt-in seeding (src/db/seed.ts)', () => {
  it('remains disabled by default and enables only with --with-demo or SEED_DEMO_USERS=true', () => {
    expect(shouldSeedDemoUsers([], {})).toBe(false);
    expect(shouldSeedDemoUsers([], { SEED_DEMO_USERS: 'false' })).toBe(false);
    expect(shouldSeedDemoUsers([], { SEED_DEMO_USERS: '1' })).toBe(false);
    expect(shouldSeedDemoUsers(['--with-demo'], {})).toBe(true);
    expect(shouldSeedDemoUsers([], { SEED_DEMO_USERS: 'true' })).toBe(true);
    expect(shouldSeedDemoUsers([], { SEED_DEMO_USERS: ' TRUE ' })).toBe(true);
  });

  it('refuses to run in production without opening a transaction', async () => {
    const mock = createMockTransactionalDb();

    await expect(
      seedDemoUsers(
        mock.db as unknown as Parameters<typeof seedDemoUsers>[0],
        { nodeEnv: 'production' },
      ),
    ).rejects.toThrow('NODE_ENV is production');

    expect(mock.getTransactionCalls()).toBe(0);
    expect(mock.users.size).toBe(0);
    expect(mock.accounts.size).toBe(0);
  });

  it('seeds admin, teacher, and student idempotently without duplicating or overwriting modified users', async () => {
    const mock = createMockTransactionalDb();

    const first = await seedDemoUsers(
      mock.db as unknown as Parameters<typeof seedDemoUsers>[0],
      { nodeEnv: 'development' },
    );

    expect(first).toEqual({ createdCount: 3, skippedCount: 0 });
    expect(mock.users.size).toBe(3);
    expect(mock.accounts.size).toBe(3);

    for (const demo of DEMO_USERS) {
      const seededUser = mock.users.get(demo.id);
      const seededAccount = mock.accounts.get(demo.accountId);

      expect(seededUser).toBeDefined();
      expect(seededUser?.role).toBe(demo.role);
      expect(seededUser?.email).toBe(demo.email);
      expect(seededUser?.username).toBe(demo.username);
      expect(seededAccount).toBeDefined();
      expect(seededAccount?.providerId).toBe('credential');
      expect(seededAccount?.accountId).toBe(demo.id);
      expect(seededAccount?.userId).toBe(demo.id);
      expect(
        await verifyPassword({
          hash: seededAccount!.password,
          password: DEMO_USER_PASSWORD,
        }),
      ).toBe(true);
    }

    // Simulate a user modified after initial seeding
    const existingAdmin = mock.users.get('demo-admin')!;
    existingAdmin.name = 'Custom Local Admin';
    const existingAdminAccount = mock.accounts.get('demo-account-admin')!;
    existingAdminAccount.password = 'custom-rotated-hash';

    const second = await seedDemoUsers(
      mock.db as unknown as Parameters<typeof seedDemoUsers>[0],
      { nodeEnv: 'development' },
    );

    expect(second).toEqual({ createdCount: 0, skippedCount: 3 });
    expect(mock.users.size).toBe(3);
    expect(mock.accounts.size).toBe(3);
    expect(mock.users.get('demo-admin')?.name).toBe('Custom Local Admin');
    expect(mock.accounts.get('demo-account-admin')?.password).toBe(
      'custom-rotated-hash',
    );
  });
});
