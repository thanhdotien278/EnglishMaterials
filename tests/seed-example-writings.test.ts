import { verifyPassword } from 'better-auth/crypto';
import { describe, expect, it } from 'vitest';
import {
  account,
  assignments,
  classEnrollments,
  classes,
  classTeachers,
  courses,
  rubrics,
  submissions,
  user,
} from '@/db/schema';
import { DEMO_USER_PASSWORD } from '@/db/seed';
import {
  EXAMPLE_ASSIGNMENT_A1_ID,
  EXAMPLE_ASSIGNMENT_A2_ID,
  EXAMPLE_CLASS_CODE,
  EXAMPLE_CLASS_ID,
  EXAMPLE_STUDENTS,
  EXAMPLE_SUBMISSIONS,
  seedExampleWritings,
} from '../scripts/seed-example-writings';

function createMockDb() {
  const tables = {
    users: new Map<string, Record<string, unknown>>(),
    accounts: new Map<string, Record<string, unknown>>(),
    courses: new Map<string, Record<string, unknown>>(),
    rubrics: new Map<string, Record<string, unknown>>(),
    classes: new Map<string, Record<string, unknown>>(),
    classTeachers: new Map<string, Record<string, unknown>>(),
    classEnrollments: new Map<string, Record<string, unknown>>(),
    assignments: new Map<string, Record<string, unknown>>(),
    submissions: new Map<string, Record<string, unknown>>(),
  };
  let transactionCalls = 0;

  const hasConflict = (
    map: Map<string, Record<string, unknown>>,
    row: Record<string, unknown>,
    keys: string[],
  ) => {
    for (const existing of map.values()) {
      for (const k of keys) {
        if (row[k] != null && existing[k] === row[k]) {
          return true;
        }
      }
    }
    return false;
  };

  const hasSubmissionConflict = (row: Record<string, unknown>) => {
    for (const existing of tables.submissions.values()) {
      if (
        existing.id === row.id ||
        (existing.assignmentId === row.assignmentId &&
          existing.studentId === row.studentId &&
          existing.attemptNo === row.attemptNo)
      ) {
        return true;
      }
    }
    return false;
  };

  const tx = {
    select: () => ({
      from: (table: unknown) => ({
        where: () => ({
          limit: async () => {
            if (table === user) {
              for (const existing of tables.users.values()) {
                if (existing.email === 'teacher.demo@example.com') {
                  return [{ id: existing.id }];
                }
              }
            }
            return [];
          },
        }),
      }),
    }),
    insert: (table: unknown) => ({
      values: (row: Record<string, unknown>) => ({
        onConflictDoUpdate: async () => {
          if (table === courses) {
            tables.courses.set(String(row.slug), { ...row });
          } else if (table === rubrics) {
            tables.rubrics.set(String(row.code), { ...row });
          } else if (table === classes) {
            tables.classes.set(String(row.id), { ...row });
          } else if (table === assignments) {
            tables.assignments.set(String(row.id), { ...row });
          }
        },
        onConflictDoNothing: () => {
          if (table === user) {
            const conflicted = hasConflict(tables.users, row, [
              'id',
              'email',
              'username',
            ]);
            if (!conflicted) {
              tables.users.set(String(row.id), { ...row });
            }
            return {
              returning: async () =>
                conflicted ? [] : [{ id: String(row.id) }],
            };
          }
          if (table === account) {
            const conflicted = hasConflict(tables.accounts, row, [
              'id',
              'accountId',
            ]);
            if (!conflicted) {
              tables.accounts.set(String(row.id), { ...row });
            }
            return Promise.resolve();
          }
          if (table === classTeachers) {
            const key = `${row.classId}:${row.teacherId}`;
            if (!tables.classTeachers.has(key)) {
              tables.classTeachers.set(key, { ...row });
            }
            return Promise.resolve();
          }
          if (table === classEnrollments) {
            const key = `${row.classId}:${row.userId}`;
            if (!tables.classEnrollments.has(key)) {
              tables.classEnrollments.set(key, { ...row });
            }
            return Promise.resolve();
          }
          if (table === submissions) {
            const conflicted = hasSubmissionConflict(row);
            if (!conflicted) {
              tables.submissions.set(String(row.id), { ...row });
            }
            return {
              returning: async () =>
                conflicted ? [] : [{ id: String(row.id) }],
            };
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
    select: tx.select,
  };

  return {
    db,
    tables,
    getTransactionCalls: () => transactionCalls,
  };
}

describe('seedExampleWritings (scripts/seed-example-writings.ts)', () => {
  it('defines 5 unique students with 2-3 valid submissions each', () => {
    expect(EXAMPLE_STUDENTS).toHaveLength(5);
    expect(new Set(EXAMPLE_STUDENTS.map((s) => s.id)).size).toBe(5);
    expect(new Set(EXAMPLE_STUDENTS.map((s) => s.email)).size).toBe(5);
    expect(new Set(EXAMPLE_STUDENTS.map((s) => s.username)).size).toBe(5);
    expect(new Set(EXAMPLE_STUDENTS.map((s) => s.studentCode)).size).toBe(5);

    expect(EXAMPLE_SUBMISSIONS).toHaveLength(14);
    const attemptKeys = new Set<string>();
    const countsByStudent = new Map<string, number>();

    for (const sub of EXAMPLE_SUBMISSIONS) {
      expect([EXAMPLE_ASSIGNMENT_A1_ID, EXAMPLE_ASSIGNMENT_A2_ID]).toContain(
        sub.assignmentId,
      );
      expect(sub.text.trim().length).toBeGreaterThan(0);
      const attemptKey = `${sub.assignmentId}:${sub.studentId}:${sub.attemptNo}`;
      expect(attemptKeys.has(attemptKey)).toBe(false);
      attemptKeys.add(attemptKey);
      countsByStudent.set(
        sub.studentId,
        (countsByStudent.get(sub.studentId) ?? 0) + 1,
      );
    }

    for (const st of EXAMPLE_STUDENTS) {
      const count = countsByStudent.get(st.id) ?? 0;
      expect(count).toBeGreaterThanOrEqual(2);
      expect(count).toBeLessThanOrEqual(3);
    }
  });

  it('refuses to run in production without opening a transaction', async () => {
    const mock = createMockDb();

    await expect(
      seedExampleWritings(
        mock.db as unknown as Parameters<typeof seedExampleWritings>[0],
        { nodeEnv: 'production' },
      ),
    ).rejects.toThrow('NODE_ENV is production');

    expect(mock.getTransactionCalls()).toBe(0);
    expect(mock.tables.submissions.size).toBe(0);
  });

  it('seeds 5 students, class, 2 assignments, and 14 submitted essays idempotently', async () => {
    const mock = createMockDb();

    const first = await seedExampleWritings(
      mock.db as unknown as Parameters<typeof seedExampleWritings>[0],
      { nodeEnv: 'development' },
    );

    expect(first).toEqual({
      studentsCount: 5,
      createdStudents: 5,
      skippedStudents: 0,
      assignmentsCount: 2,
      createdSubmissions: 14,
      skippedSubmissions: 0,
    });

    expect(mock.tables.classes.get(EXAMPLE_CLASS_ID)?.code).toBe(
      EXAMPLE_CLASS_CODE,
    );
    expect(mock.tables.assignments.size).toBe(2);
    expect(mock.tables.classEnrollments.size).toBe(5);
    expect(mock.tables.submissions.size).toBe(14);

    for (const st of EXAMPLE_STUDENTS) {
      const seededAcc = mock.tables.accounts.get(st.accountId);
      expect(seededAcc).toBeDefined();
      expect(
        await verifyPassword({
          hash: String(seededAcc!.password),
          password: DEMO_USER_PASSWORD,
        }),
      ).toBe(true);
    }

    for (const sub of mock.tables.submissions.values()) {
      expect(sub.status).toBe('submitted');
      expect(sub.submittedAt).toBeInstanceOf(Date);
      expect(Number(sub.wordCount)).toBeGreaterThan(0);
    }

    // Simulate grading one submission, then re-run seed to ensure no overwrite/duplication
    const firstSub = mock.tables.submissions.get('sub-dh-hp2-01')!;
    firstSub.status = 'ai_graded';

    const second = await seedExampleWritings(
      mock.db as unknown as Parameters<typeof seedExampleWritings>[0],
      { nodeEnv: 'development' },
    );

    expect(second).toEqual({
      studentsCount: 5,
      createdStudents: 0,
      skippedStudents: 5,
      assignmentsCount: 2,
      createdSubmissions: 0,
      skippedSubmissions: 14,
    });
    expect(mock.tables.submissions.size).toBe(14);
    expect(mock.tables.submissions.get('sub-dh-hp2-01')?.status).toBe(
      'ai_graded',
    );
  });
});
