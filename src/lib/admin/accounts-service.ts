import { randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { getDb } from '@/db';
import * as schema from '@/db/schema';
import {
  account,
  classEnrollments,
  classTeachers,
  session,
  user,
} from '@/db/schema';
import { generateTemporaryPassword } from '@/lib/classes/roster-import';
import { extractPgError } from '@/lib/classes/validation';
import type {
  AccountRole,
  AdminAccountListQuery,
  AdminAccountListResponse,
  AdminAccountRecord,
  AdminAccountsSummary,
  CreateAdminAccountInput,
  UpdateAdminAccountInput,
} from './accounts-validation';

export type AdminAccountsDb = Pick<
  NodePgDatabase<typeof schema>,
  'select' | 'transaction'
>;

export type AdminAccountServiceErrorCode =
  | 'DATABASE_UNAVAILABLE'
  | 'ACCOUNT_NOT_FOUND'
  | 'EMAIL_TAKEN'
  | 'USERNAME_TAKEN'
  | 'SELF_DEACTIVATE_FORBIDDEN'
  | 'SELF_ROLE_CHANGE_FORBIDDEN'
  | 'LAST_ADMIN_PROTECTED'
  | 'CONFLICT';

export type AdminAccountServiceResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: 404 | 409 | 503;
      code: AdminAccountServiceErrorCode;
    };

class AccountConflictError extends Error {
  readonly status: 404 | 409;
  readonly code: AdminAccountServiceErrorCode;

  constructor(status: 404 | 409, code: AdminAccountServiceErrorCode) {
    super(code);
    this.name = 'AccountConflictError';
    this.status = status;
    this.code = code;
  }
}

function escapeIlikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function normalizeAccountRole(role: string): AccountRole {
  if (role === 'admin' || role === 'teacher') {
    return role;
  }
  return 'student';
}

function toIsoString(value: Date | string): string {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function mapUserRowToRecord(
  row: {
    id: string;
    name: string;
    email: string;
    username: string | null;
    role: string;
    studentCode: string | null;
    preferredLang: string;
    isActive: boolean;
    mustChangePassword: boolean;
    createdAt: Date | string;
    updatedAt: Date | string;
  },
  enrolledClassCount = 0,
  teachingClassCount = 0,
): AdminAccountRecord {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    username: row.username ?? null,
    role: normalizeAccountRole(row.role),
    studentCode: row.studentCode ?? null,
    preferredLang: row.preferredLang === 'en' ? 'en' : 'vi',
    isActive: Boolean(row.isActive),
    mustChangePassword: Boolean(row.mustChangePassword),
    enrolledClassCount,
    teachingClassCount,
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

function buildFilterWhere(query: AdminAccountListQuery): SQL | undefined {
  const conditions: SQL[] = [];

  if (query.role !== 'all') {
    conditions.push(eq(user.role, query.role));
  }
  if (query.status === 'active') {
    conditions.push(eq(user.isActive, true));
  } else if (query.status === 'inactive') {
    conditions.push(eq(user.isActive, false));
  }

  if (query.search) {
    const pattern = `%${escapeIlikePattern(query.search)}%`;
    const searchCond = or(
      ilike(user.name, pattern),
      ilike(user.email, pattern),
      ilike(user.username, pattern),
      ilike(user.studentCode, pattern),
    );
    if (searchCond) {
      conditions.push(searchCond);
    }
  }

  if (conditions.length === 0) {
    return undefined;
  }
  return and(...conditions);
}

export async function listAdminAccounts(
  query: AdminAccountListQuery,
  dbArg?: AdminAccountsDb | null,
): Promise<AdminAccountServiceResult<AdminAccountListResponse>> {
  const db = dbArg ?? getDb();
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  try {
    const whereClause = buildFilterWhere(query);

    const [summaryRow] = await db
      .select({
        total: count(),
        active: sql<number>`coalesce(sum(case when ${user.isActive} then 1 else 0 end), 0)::int`,
        inactive: sql<number>`coalesce(sum(case when not ${user.isActive} then 1 else 0 end), 0)::int`,
        adminCount: sql<number>`coalesce(sum(case when ${user.role} = 'admin' then 1 else 0 end), 0)::int`,
        teacherCount: sql<number>`coalesce(sum(case when ${user.role} = 'teacher' then 1 else 0 end), 0)::int`,
        studentCount: sql<number>`coalesce(sum(case when ${user.role} = 'student' then 1 else 0 end), 0)::int`,
      })
      .from(user);

    const [filteredCountRow] = await db
      .select({ total: count() })
      .from(user)
      .where(whereClause);

    const total = Number(filteredCountRow?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / query.pageSize));
    const safePage = Math.min(query.page, totalPages);
    const offset = (safePage - 1) * query.pageSize;

    const rows = await db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        username: user.username,
        role: user.role,
        studentCode: user.studentCode,
        preferredLang: user.preferredLang,
        isActive: user.isActive,
        mustChangePassword: user.mustChangePassword,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      })
      .from(user)
      .where(whereClause)
      .orderBy(desc(user.createdAt), asc(user.name))
      .limit(query.pageSize)
      .offset(offset);

    const userIds = rows.map((row) => row.id);
    const enrollmentCountByUser = new Map<string, number>();
    const teachingCountByUser = new Map<string, number>();

    if (userIds.length > 0) {
      const [enrollmentCounts, teachingCounts] = await Promise.all([
        db
          .select({
            userId: classEnrollments.userId,
            total: count(),
          })
          .from(classEnrollments)
          .where(
            and(
              inArray(classEnrollments.userId, userIds),
              eq(classEnrollments.status, 'active'),
            ),
          )
          .groupBy(classEnrollments.userId),
        db
          .select({
            teacherId: classTeachers.teacherId,
            total: count(),
          })
          .from(classTeachers)
          .where(inArray(classTeachers.teacherId, userIds))
          .groupBy(classTeachers.teacherId),
      ]);

      for (const item of enrollmentCounts) {
        enrollmentCountByUser.set(item.userId, Number(item.total));
      }
      for (const item of teachingCounts) {
        teachingCountByUser.set(item.teacherId, Number(item.total));
      }
    }

    const summary: AdminAccountsSummary = {
      total: Number(summaryRow?.total ?? 0),
      active: Number(summaryRow?.active ?? 0),
      inactive: Number(summaryRow?.inactive ?? 0),
      adminCount: Number(summaryRow?.adminCount ?? 0),
      teacherCount: Number(summaryRow?.teacherCount ?? 0),
      studentCount: Number(summaryRow?.studentCount ?? 0),
    };

    return {
      ok: true,
      data: {
        items: rows.map((row) =>
          mapUserRowToRecord(
            row,
            enrollmentCountByUser.get(row.id) ?? 0,
            teachingCountByUser.get(row.id) ?? 0,
          ),
        ),
        total,
        page: safePage,
        pageSize: query.pageSize,
        totalPages,
        summary,
      },
    };
  } catch {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}

export async function createAdminAccount(
  input: CreateAdminAccountInput,
  dbArg?: AdminAccountsDb | null,
): Promise<
  AdminAccountServiceResult<{
    account: AdminAccountRecord;
    temporaryPassword: string;
  }>
> {
  const db = dbArg ?? getDb();
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const normalizedUsername = input.username?.trim() || null;
  const temporaryPassword = generateTemporaryPassword(12);
  const passwordHash = await hashPassword(temporaryPassword);

  try {
    const created = await db.transaction(async (tx) => {
      const [existingEmail] = await tx
        .select({ id: user.id })
        .from(user)
        .where(eq(user.email, normalizedEmail))
        .limit(1);

      if (existingEmail) {
        throw new AccountConflictError(409, 'EMAIL_TAKEN');
      }

      if (normalizedUsername) {
        const [existingUsername] = await tx
          .select({ id: user.id })
          .from(user)
          .where(eq(user.username, normalizedUsername))
          .limit(1);
        if (existingUsername) {
          throw new AccountConflictError(409, 'USERNAME_TAKEN');
        }
      }

      const now = new Date();
      const userId = randomUUID();
      const [insertedUser] = await tx
        .insert(user)
        .values({
          id: userId,
          name: input.name.trim(),
          email: normalizedEmail,
          emailVerified: false,
          username: normalizedUsername,
          displayUsername: normalizedUsername,
          role: input.role,
          studentCode: input.studentCode ?? null,
          preferredLang: 'vi',
          mustChangePassword: true,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        })
        .returning({
          id: user.id,
          name: user.name,
          email: user.email,
          username: user.username,
          role: user.role,
          studentCode: user.studentCode,
          preferredLang: user.preferredLang,
          isActive: user.isActive,
          mustChangePassword: user.mustChangePassword,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
        });

      await tx.insert(account).values({
        id: randomUUID(),
        accountId: userId,
        providerId: 'credential',
        userId,
        password: passwordHash,
        createdAt: now,
        updatedAt: now,
      });

      return mapUserRowToRecord(insertedUser, 0, 0);
    });

    return {
      ok: true,
      data: {
        account: created,
        temporaryPassword,
      },
    };
  } catch (error) {
    if (error instanceof AccountConflictError) {
      return { ok: false, status: error.status, code: error.code };
    }
    const pgErr = extractPgError(error);
    if (pgErr?.code === '23505') {
      const constraint = pgErr.constraint ?? '';
      if (constraint.includes('username')) {
        return { ok: false, status: 409, code: 'USERNAME_TAKEN' };
      }
      if (constraint.includes('email')) {
        return { ok: false, status: 409, code: 'EMAIL_TAKEN' };
      }
      return { ok: false, status: 409, code: 'CONFLICT' };
    }
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}

export async function updateAdminAccount(
  targetUserId: string,
  patch: UpdateAdminAccountInput,
  actorUserId: string,
  dbArg?: AdminAccountsDb | null,
): Promise<AdminAccountServiceResult<AdminAccountRecord>> {
  const db = dbArg ?? getDb();
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  try {
    const updated = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({
          id: user.id,
          name: user.name,
          email: user.email,
          username: user.username,
          role: user.role,
          studentCode: user.studentCode,
          preferredLang: user.preferredLang,
          isActive: user.isActive,
          mustChangePassword: user.mustChangePassword,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
        })
        .from(user)
        .where(eq(user.id, targetUserId))
        .limit(1);

      if (!existing) {
        throw new AccountConflictError(404, 'ACCOUNT_NOT_FOUND');
      }

      if (targetUserId === actorUserId) {
        if (patch.isActive === false) {
          throw new AccountConflictError(409, 'SELF_DEACTIVATE_FORBIDDEN');
        }
        if (patch.role !== undefined && patch.role !== 'admin') {
          throw new AccountConflictError(409, 'SELF_ROLE_CHANGE_FORBIDDEN');
        }
      }

      const nextRole = patch.role ?? normalizeAccountRole(existing.role);
      const nextActive =
        patch.isActive !== undefined
          ? patch.isActive
          : Boolean(existing.isActive);

      const wasActiveAdmin =
        existing.role === 'admin' && Boolean(existing.isActive);
      const staysActiveAdmin = nextRole === 'admin' && nextActive;

      if (wasActiveAdmin && !staysActiveAdmin) {
        const [otherAdminRow] = await tx
          .select({ total: count() })
          .from(user)
          .where(
            and(
              eq(user.role, 'admin'),
              eq(user.isActive, true),
              ne(user.id, targetUserId),
            ),
          );

        if (Number(otherAdminRow?.total ?? 0) === 0) {
          throw new AccountConflictError(409, 'LAST_ADMIN_PROTECTED');
        }
      }

      const [saved] = await tx
        .update(user)
        .set({
          ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
          ...(patch.role !== undefined ? { role: patch.role } : {}),
          ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
          ...(patch.studentCode !== undefined
            ? { studentCode: patch.studentCode }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(user.id, targetUserId))
        .returning({
          id: user.id,
          name: user.name,
          email: user.email,
          username: user.username,
          role: user.role,
          studentCode: user.studentCode,
          preferredLang: user.preferredLang,
          isActive: user.isActive,
          mustChangePassword: user.mustChangePassword,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
        });

      if (patch.isActive === false) {
        await tx.delete(session).where(eq(session.userId, targetUserId));
      }

      const [enrollmentCountRow, teachingCountRow] = await Promise.all([
        tx
          .select({ total: count() })
          .from(classEnrollments)
          .where(
            and(
              eq(classEnrollments.userId, targetUserId),
              eq(classEnrollments.status, 'active'),
            ),
          ),
        tx
          .select({ total: count() })
          .from(classTeachers)
          .where(eq(classTeachers.teacherId, targetUserId)),
      ]);

      return mapUserRowToRecord(
        saved,
        Number(enrollmentCountRow[0]?.total ?? 0),
        Number(teachingCountRow[0]?.total ?? 0),
      );
    });

    return { ok: true, data: updated };
  } catch (error) {
    if (error instanceof AccountConflictError) {
      return { ok: false, status: error.status, code: error.code };
    }
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}

export async function resetAdminAccountPassword(
  targetUserId: string,
  dbArg?: AdminAccountsDb | null,
): Promise<
  AdminAccountServiceResult<{
    userId: string;
    name: string;
    email: string;
    username: string | null;
    temporaryPassword: string;
  }>
> {
  const db = dbArg ?? getDb();
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  const temporaryPassword = generateTemporaryPassword(12);
  const passwordHash = await hashPassword(temporaryPassword);

  try {
    const result = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({
          id: user.id,
          name: user.name,
          email: user.email,
          username: user.username,
        })
        .from(user)
        .where(eq(user.id, targetUserId))
        .limit(1);

      if (!existing) {
        throw new AccountConflictError(404, 'ACCOUNT_NOT_FOUND');
      }

      const now = new Date();
      const [existingCredential] = await tx
        .select({ id: account.id })
        .from(account)
        .where(
          and(
            eq(account.userId, targetUserId),
            eq(account.providerId, 'credential'),
          ),
        )
        .limit(1);

      if (existingCredential) {
        await tx
          .update(account)
          .set({ password: passwordHash, updatedAt: now })
          .where(eq(account.id, existingCredential.id));
      } else {
        await tx.insert(account).values({
          id: randomUUID(),
          accountId: targetUserId,
          providerId: 'credential',
          userId: targetUserId,
          password: passwordHash,
          createdAt: now,
          updatedAt: now,
        });
      }

      await tx
        .update(user)
        .set({ mustChangePassword: true, updatedAt: now })
        .where(eq(user.id, targetUserId));

      await tx.delete(session).where(eq(session.userId, targetUserId));

      return {
        userId: existing.id,
        name: existing.name,
        email: existing.email,
        username: existing.username ?? null,
        temporaryPassword,
      };
    });

    return { ok: true, data: result };
  } catch (error) {
    if (error instanceof AccountConflictError) {
      return { ok: false, status: error.status, code: error.code };
    }
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}
