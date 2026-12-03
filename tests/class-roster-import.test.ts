import { hashPassword, verifyPassword } from 'better-auth/crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  account,
  classes,
  classEnrollments,
  user,
} from '@/db/schema';
import type { AppSession } from '@/lib/auth';
import {
  buildCredentialsCsvFilename,
  buildRosterTemplateCsv,
  generateCredentialsCsv,
  MAX_ROSTER_CSV_BYTES,
  MAX_ROSTER_IMPORT_ROWS,
  parseRosterCsv,
} from '@/lib/classes/roster-csv';
import {
  generateTemporaryPassword,
  importClassRoster,
  type RosterImportDb,
} from '@/lib/classes/roster-import';
import * as classQueries from '@/lib/classes/queries';

const mockGetServerSession = vi.fn<() => Promise<AppSession | null>>();
const mockGetDb = vi.fn();

vi.mock('@/lib/auth', () => ({
  getServerSession: () => mockGetServerSession(),
}));

vi.mock('@/db', () => ({
  getDb: () => mockGetDb(),
}));

function makeSession(
  role: 'student' | 'teacher' | 'admin',
  id = `${role}-1`,
): AppSession {
  return {
    user: {
      id,
      name: `${role} User`,
      email: `${role}@example.com`,
      username: `${role}_user`,
      displayUsername: `${role}_user`,
      role,
      studentCode: role === 'student' ? 'HV07' : null,
      preferredLang: 'vi',
      mustChangePassword: false,
    },
  };
}

type StoredClass = {
  id: string;
  code: string;
  name: string;
};

type StoredUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  username: string | null;
  displayUsername: string | null;
  role: string;
  studentCode: string | null;
  preferredLang: string;
  mustChangePassword: boolean;
  createdAt: Date;
  updatedAt: Date;
};

type StoredAccount = {
  id: string;
  accountId: string;
  providerId: string;
  userId: string;
  password: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type StoredEnrollment = {
  id: string;
  classId: string;
  userId: string;
  studentCodeInClass: string;
  status: string;
  joinedAt: Date;
};

function createFakeRosterDb(initial?: {
  classes?: StoredClass[];
  users?: StoredUser[];
  accounts?: StoredAccount[];
  enrollments?: StoredEnrollment[];
}) {
  const state = {
    classes: [...(initial?.classes ?? [])],
    users: [...(initial?.users ?? [])],
    accounts: [...(initial?.accounts ?? [])],
    enrollments: [...(initial?.enrollments ?? [])],
  };

  function flattenQueryChunks(expr: unknown): unknown[] {
    if (!expr || typeof expr !== 'object') {
      return [];
    }
    const chunks = (expr as { queryChunks?: unknown[] }).queryChunks;
    if (!Array.isArray(chunks)) {
      return [expr];
    }
    const result: unknown[] = [];
    for (const chunk of chunks) {
      if (
        chunk &&
        typeof chunk === 'object' &&
        Array.isArray((chunk as { queryChunks?: unknown[] }).queryChunks)
      ) {
        result.push(...flattenQueryChunks(chunk));
      } else {
        result.push(chunk);
      }
    }
    return result;
  }

  function extractConditionValue(
    whereExpr: unknown,
    targetColName: string,
  ): unknown {
    const flat = flattenQueryChunks(whereExpr);
    for (let i = 0; i < flat.length; i += 1) {
      const chunk = flat[i] as { name?: string };
      if (chunk?.name === targetColName) {
        for (let j = i + 1; j < flat.length; j += 1) {
          const next = flat[j] as { value?: unknown; encoder?: unknown };
          if (next && 'value' in next && next.encoder) {
            return next.value;
          }
          if (
            next &&
            'value' in next &&
            !Array.isArray(next.value) &&
            next.value !== undefined
          ) {
            return next.value;
          }
        }
      }
    }
    return undefined;
  }

  function extractInArrayValues(
    whereExpr: unknown,
    targetColName: string,
  ): unknown[] | undefined {
    const flat = flattenQueryChunks(whereExpr);
    for (let i = 0; i < flat.length; i += 1) {
      const chunk = flat[i] as { name?: string };
      if (chunk?.name === targetColName) {
        const collected: unknown[] = [];
        for (let j = i + 1; j < flat.length; j += 1) {
          const next = flat[j] as { value?: unknown; encoder?: unknown };
          if (next && 'value' in next && next.encoder) {
            if (Array.isArray(next.value)) {
              collected.push(...next.value);
            } else {
              collected.push(next.value);
            }
          }
        }
        return collected;
      }
    }
    return undefined;
  }

  function makeExecutor(txState: typeof state) {
    return {
      select: () => ({
        from: (table: unknown) => ({
          where: (whereExpr: unknown) => {
            const runFilter = () => {
              if (table === classes) {
                const id = extractConditionValue(whereExpr, 'id');
                return txState.classes.filter((item) => item.id === id);
              }
              if (table === user) {
                const usernameVal = extractConditionValue(whereExpr, 'username');
                if (typeof usernameVal === 'string') {
                  return txState.users.filter(
                    (item) => item.username === usernameVal,
                  );
                }
                const emailVal = extractConditionValue(whereExpr, 'email');
                if (typeof emailVal === 'string') {
                  return txState.users.filter((item) => item.email === emailVal);
                }
                const usernameList = extractInArrayValues(whereExpr, 'username');
                if (usernameList) {
                  return txState.users.filter(
                    (item) =>
                      item.username !== null &&
                      usernameList.includes(item.username),
                  );
                }
                const emailList = extractInArrayValues(whereExpr, 'email');
                if (emailList) {
                  return txState.users.filter((item) =>
                    emailList.includes(item.email),
                  );
                }
                return [];
              }
              if (table === classEnrollments) {
                const classId = extractConditionValue(whereExpr, 'class_id');
                const userId = extractConditionValue(whereExpr, 'user_id');
                return txState.enrollments.filter(
                  (item) => item.classId === classId && item.userId === userId,
                );
              }
              return [];
            };

            const rows = runFilter();
            return {
              limit: async (n: number) => rows.slice(0, n),
              then: (
                resolve: (value: unknown[]) => unknown,
                reject?: (reason: unknown) => unknown,
              ) => Promise.resolve(rows).then(resolve, reject),
            };
          },
        }),
      }),
      insert: (table: unknown) => ({
        values: async (values: Record<string, unknown>) => {
          if (table === user) {
            const duplicateUsername = txState.users.some(
              (item) => item.username && item.username === values.username,
            );
            const duplicateEmail = txState.users.some(
              (item) => item.email === values.email,
            );
            if (duplicateUsername || duplicateEmail) {
              throw { code: '23505', constraint: 'user_unique' };
            }
            txState.users.push(values as unknown as StoredUser);
            return;
          }
          if (table === account) {
            txState.accounts.push(values as unknown as StoredAccount);
            return;
          }
          if (table === classEnrollments) {
            const dup = txState.enrollments.some(
              (item) =>
                item.classId === values.classId && item.userId === values.userId,
            );
            if (dup) {
              throw {
                code: '23505',
                constraint: 'class_enrollments_class_user_uidx',
              };
            }
            txState.enrollments.push(values as unknown as StoredEnrollment);
          }
        },
      }),
      update: (table: unknown) => ({
        set: (updates: Record<string, unknown>) => ({
          where: async (whereExpr: unknown) => {
            if (table === classEnrollments) {
              const targetId = extractConditionValue(whereExpr, 'id');
              txState.enrollments = txState.enrollments.map((item) =>
                item.id === targetId ? { ...item, ...updates } : item,
              );
            }
          },
        }),
      }),
    };
  }

  const db = {
    ...makeExecutor(state),
    transaction: async <T>(
      callback: (tx: ReturnType<typeof makeExecutor>) => Promise<T>,
    ): Promise<T> => {
      const snapshot: typeof state = {
        classes: state.classes.map((item) => ({ ...item })),
        users: state.users.map((item) => ({ ...item })),
        accounts: state.accounts.map((item) => ({ ...item })),
        enrollments: state.enrollments.map((item) => ({ ...item })),
      };
      const result = await callback(makeExecutor(snapshot));
      state.classes = snapshot.classes;
      state.users = snapshot.users;
      state.accounts = snapshot.accounts;
      state.enrollments = snapshot.enrollments;
      return result;
    },
  };

  return {
    db: db as unknown as RosterImportDb,
    state,
  };
}

describe('Roster CSV parser, validator, and exporter', () => {
  it('parses valid UTF-8 BOM CSV with Vietnamese diacritics, quoted commas, and optional email', () => {
    const csv =
      '\uFEFFfull_name,student_code,username,email\r\n' +
      '"Nguyễn Thị Lan, Anh",hv01,CK1_51_HV01,lan.anh@example.com\r\n' +
      'Trần Văn Minh,HV02,ck1_51_hv02,\r\n';

    const result = parseRosterCsv(csv);
    expect(result.ok).toBe(true);
    expect(result.headerError).toBeNull();
    expect(result.validCount).toBe(2);
    expect(result.invalidCount).toBe(0);
    expect(result.validRows).toEqual([
      {
        rowNumber: 2,
        fullName: 'Nguyễn Thị Lan, Anh',
        studentCode: 'HV01',
        username: 'ck1_51_hv01',
        displayUsername: 'CK1_51_HV01',
        email: 'lan.anh@example.com',
      },
      {
        rowNumber: 3,
        fullName: 'Trần Văn Minh',
        studentCode: 'HV02',
        username: 'ck1_51_hv02',
        displayUsername: 'ck1_51_hv02',
        email: null,
      },
    ]);
  });

  it('supports Excel semicolon delimiter and Vietnamese header aliases', () => {
    const csv =
      'Họ và tên;Mã HV;Tên đăng nhập;Email\n' +
      'Phạm Quốc Bảo;hv09;ck1_51_hv09;bao@example.com\n';

    const result = parseRosterCsv(csv);
    expect(result.ok).toBe(true);
    expect(result.validCount).toBe(1);
    expect(result.validRows[0]).toMatchObject({
      fullName: 'Phạm Quốc Bảo',
      studentCode: 'HV09',
      username: 'ck1_51_hv09',
      email: 'bao@example.com',
    });
  });

  it('rejects empty, malformed, missing-column, duplicate-header, header-only, and oversized CSVs', () => {
    expect(parseRosterCsv('   ').headerError).toBe('EMPTY_CSV');
    expect(
      parseRosterCsv('full_name,student_code,username\n"Unclosed,HV01,u1')
        .headerError,
    ).toBe('MALFORMED_CSV');

    const missing = parseRosterCsv('full_name,email\nAn,an@example.com');
    expect(missing.ok).toBe(false);
    expect(missing.headerError).toBe('MISSING_COLUMNS');
    expect(missing.missingColumns).toEqual(['student_code', 'username']);

    expect(
      parseRosterCsv('full_name,ho_ten,student_code,username\nA,B,HV01,u1')
        .headerError,
    ).toBe('DUPLICATE_HEADER');

    expect(parseRosterCsv('full_name,student_code,username\n').headerError).toBe(
      'NO_DATA_ROWS',
    );

    const tooManyLines = [
      'full_name,student_code,username',
      ...Array.from(
        { length: MAX_ROSTER_IMPORT_ROWS + 1 },
        (_, idx) => `Student ${idx},HV${idx + 1},stu_${idx + 1}`,
      ),
    ].join('\n');
    expect(parseRosterCsv(tooManyLines).headerError).toBe('TOO_MANY_ROWS');
  });

  it('flags per-row validation errors including missing fields, invalid formats, and duplicate usernames/emails', () => {
    const csv = [
      'full_name,student_code,username,email',
      ',HV01,valid_user1,a@example.com',
      'Nguyễn Văn A,,ab,not-an-email',
      'Trần Thị B,HV02,VALID_USER1,A@EXAMPLE.COM',
      'Lê Hoàng C,HV 03,valid_user3,c@example.com',
    ].join('\n');

    const result = parseRosterCsv(csv);
    expect(result.ok).toBe(false);
    expect(result.validCount).toBe(0);
    expect(result.invalidCount).toBe(4);
    expect(result.rows[0].errors).toEqual(['MISSING_FULL_NAME']);
    expect(result.rows[1].errors).toEqual([
      'MISSING_STUDENT_CODE',
      'INVALID_USERNAME',
      'INVALID_EMAIL',
    ]);
    expect(result.rows[2].errors).toEqual([
      'DUPLICATE_USERNAME',
      'DUPLICATE_EMAIL',
    ]);
    expect(result.rows[3].errors).toEqual(['INVALID_STUDENT_CODE']);
  });

  it('generates UTF-8 BOM credentials CSV with Vietnamese support, formula neutralization, and template CSV', () => {
    const csv = generateCredentialsCsv([
      {
        rowNumber: 2,
        fullName: '=Nguyễn, "An"',
        studentCode: 'HV01',
        username: 'ck1_51_hv01',
        email: null,
        tempPassword: 'Abc23456XyZ9',
        outcome: 'created',
      },
      {
        rowNumber: 3,
        fullName: 'Trần Bình',
        studentCode: 'HV02',
        username: 'ck1_51_hv02',
        email: 'binh@example.com',
        tempPassword: null,
        outcome: 'linked',
      },
    ]);

    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines[0]).toBe('full_name,student_code,username,temp_password');
    expect(lines[1]).toBe('"\'=Nguyễn, ""An""",HV01,ck1_51_hv01,Abc23456XyZ9');
    expect(lines[2]).toBe('Trần Bình,HV02,ck1_51_hv02,');

    const filename = buildCredentialsCsvFilename(
      'CK1-51',
      new Date('2026-12-03T10:00:00Z'),
    );
    expect(filename).toBe('tai-khoan-ck1-51-2026-12-03.csv');

    const template = buildRosterTemplateCsv();
    expect(template.startsWith('\uFEFF')).toBe(true);
    expect(parseRosterCsv(template).ok).toBe(true);
  });

  it('generates temporary passwords compatible with Better Auth scrypt hashPassword/verifyPassword', async () => {
    const pw = generateTemporaryPassword(12);
    expect(pw).toHaveLength(12);
    expect(pw).toMatch(/^[A-Za-z0-9]+$/);
    const hashed = await hashPassword(pw);
    expect(hashed).not.toContain(pw);
    await expect(verifyPassword({ password: pw, hash: hashed })).resolves.toBe(
      true,
    );
  });
});

describe('importClassRoster transactional service', () => {
  it('creates Better Auth users with hashed passwords + mustChangePassword, links existing students, and is idempotent on re-run', async () => {
    const existingStudent: StoredUser = {
      id: 'stu-existing',
      name: 'Học viên Cũ',
      email: 'existing@example.com',
      emailVerified: true,
      image: null,
      username: 'existing_stu',
      displayUsername: 'existing_stu',
      role: 'student',
      studentCode: 'OLD01',
      preferredLang: 'vi',
      mustChangePassword: false,
      createdAt: new Date('2026-11-01T00:00:00Z'),
      updatedAt: new Date('2026-11-01T00:00:00Z'),
    };
    const droppedStudent: StoredUser = {
      ...existingStudent,
      id: 'stu-dropped',
      name: 'Học viên Quay lại',
      email: 'dropped@example.com',
      username: 'dropped_stu',
      displayUsername: 'dropped_stu',
    };

    const { db, state } = createFakeRosterDb({
      classes: [{ id: 'class-1', code: 'CK1-51', name: 'CK1 K51' }],
      users: [existingStudent, droppedStudent],
      accounts: [
        {
          id: 'acc-existing',
          accountId: 'stu-existing',
          providerId: 'credential',
          userId: 'stu-existing',
          password: 'original-hash-untouched',
          createdAt: new Date('2026-11-01T00:00:00Z'),
          updatedAt: new Date('2026-11-01T00:00:00Z'),
        },
      ],
      enrollments: [
        {
          id: 'enr-dropped',
          classId: 'class-1',
          userId: 'stu-dropped',
          studentCodeInClass: 'HV00',
          status: 'dropped',
          joinedAt: new Date('2026-11-01T00:00:00Z'),
        },
      ],
    });

    const parsed = parseRosterCsv(
      [
        'full_name,student_code,username,email',
        'Nguyễn Thị Hoa,HV01,CK1_51_Hoa,',
        'Học viên Cũ,HV02,existing_stu,existing@example.com',
        'Học viên Quay lại,HV03,dropped_stu,',
      ].join('\n'),
    );
    expect(parsed.ok).toBe(true);

    let seq = 0;
    const firstRun = await importClassRoster('class-1', parsed.validRows, {
      db,
      generatePasswordFn: () => `TempPass${++seq}9`,
      hashPasswordFn: async (pw) => `hashed:${pw}`,
      now: new Date('2026-12-03T12:00:00Z'),
    });

    expect(firstRun.ok).toBe(true);
    if (!firstRun.ok) {
      throw new Error('Expected firstRun to succeed');
    }

    expect(firstRun.data.createdCount).toBe(1);
    expect(firstRun.data.linkedCount).toBe(2);
    expect(firstRun.data.alreadyEnrolledCount).toBe(0);
    expect(firstRun.data.credentials).toEqual([
      {
        rowNumber: 2,
        fullName: 'Nguyễn Thị Hoa',
        studentCode: 'HV01',
        username: 'ck1_51_hoa',
        email: null,
        tempPassword: 'TempPass19',
        outcome: 'created',
      },
      {
        rowNumber: 3,
        fullName: 'Học viên Cũ',
        studentCode: 'HV02',
        username: 'existing_stu',
        email: 'existing@example.com',
        tempPassword: null,
        outcome: 'linked',
      },
      {
        rowNumber: 4,
        fullName: 'Học viên Quay lại',
        studentCode: 'HV03',
        username: 'dropped_stu',
        email: null,
        tempPassword: null,
        outcome: 'linked',
      },
    ]);

    const createdUser = state.users.find((u) => u.username === 'ck1_51_hoa');
    expect(createdUser).toMatchObject({
      name: 'Nguyễn Thị Hoa',
      email: 'ck1_51_hoa@roster.englishmaterials.local',
      username: 'ck1_51_hoa',
      displayUsername: 'CK1_51_Hoa',
      role: 'student',
      studentCode: 'HV01',
      mustChangePassword: true,
    });
    const createdAccount = state.accounts.find(
      (a) => a.userId === createdUser?.id,
    );
    expect(createdAccount).toMatchObject({
      accountId: createdUser?.id,
      providerId: 'credential',
      password: 'hashed:TempPass19',
    });

    // Existing account password was NOT modified
    expect(
      state.accounts.find((a) => a.userId === 'stu-existing')?.password,
    ).toBe('original-hash-untouched');

    // Re-running with the same CSV is idempotent (0 new users, 0 duplicate enrollments, no temp passwords)
    const secondRun = await importClassRoster('class-1', parsed.validRows, {
      db,
      generatePasswordFn: () => 'ShouldNotBeUsed1',
      hashPasswordFn: async (pw) => `hashed:${pw}`,
    });

    expect(secondRun.ok).toBe(true);
    if (!secondRun.ok) {
      throw new Error('Expected secondRun to succeed');
    }
    expect(secondRun.data.createdCount).toBe(0);
    expect(secondRun.data.linkedCount).toBe(0);
    expect(secondRun.data.alreadyEnrolledCount).toBe(3);
    expect(
      secondRun.data.credentials.every((entry) => entry.tempPassword === null),
    ).toBe(true);
    expect(state.users).toHaveLength(3);
    expect(state.enrollments).toHaveLength(3);
  });

  it('rolls back the entire transaction on USER_ROLE_CONFLICT or EMAIL_USERNAME_MISMATCH', async () => {
    const { db, state } = createFakeRosterDb({
      classes: [{ id: 'class-1', code: 'CK1-51', name: 'CK1 K51' }],
      users: [
        {
          id: 'teacher-1',
          name: 'Teacher One',
          email: 'teacher1@example.com',
          emailVerified: true,
          image: null,
          username: 'teacher_one',
          displayUsername: 'teacher_one',
          role: 'teacher',
          studentCode: null,
          preferredLang: 'vi',
          mustChangePassword: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: 'stu-2',
          name: 'Student Two',
          email: 'two@example.com',
          emailVerified: true,
          image: null,
          username: 'stu_two',
          displayUsername: 'stu_two',
          role: 'student',
          studentCode: 'HV02',
          preferredLang: 'vi',
          mustChangePassword: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    });

    const roleConflictCsv = parseRosterCsv(
      [
        'full_name,student_code,username,email',
        'New Student,HV01,new_stu_1,',
        'Teacher Conflict,HV02,teacher_one,',
      ].join('\n'),
    );
    const conflictResult = await importClassRoster(
      'class-1',
      roleConflictCsv.validRows,
      {
        db,
        hashPasswordFn: async (pw) => `hashed:${pw}`,
      },
    );

    expect(conflictResult).toEqual({
      ok: false,
      status: 409,
      code: 'USER_ROLE_CONFLICT',
      rowNumber: 3,
      username: 'teacher_one',
    });
    // Rolled back: new_stu_1 must not persist
    expect(state.users).toHaveLength(2);
    expect(state.enrollments).toHaveLength(0);

    const mismatchCsv = parseRosterCsv(
      'full_name,student_code,username,email\nMismatch,HV03,fresh_user,two@example.com',
    );
    expect(mismatchCsv.ok).toBe(true);
    const mismatchCsv2 = parseRosterCsv(
      [
        'full_name,student_code,username,email',
        'Two,HV02,stu_two,different@example.com',
      ].join('\n'),
    );
    expect(mismatchCsv2.ok).toBe(true);

    // Add a second user so username points to stu-2 and email points to stu-3
    state.users.push({
      id: 'stu-3',
      name: 'Student Three',
      email: 'three@example.com',
      emailVerified: true,
      image: null,
      username: 'stu_three',
      displayUsername: 'stu_three',
      role: 'student',
      studentCode: 'HV03',
      preferredLang: 'vi',
      mustChangePassword: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const crossCsv = parseRosterCsv(
      'full_name,student_code,username,email\nCross,HV02,stu_two,three@example.com',
    );
    const mismatchResult = await importClassRoster(
      'class-1',
      crossCsv.validRows,
      {
        db,
        hashPasswordFn: async (pw) => `hashed:${pw}`,
      },
    );
    expect(mismatchResult).toEqual({
      ok: false,
      status: 409,
      code: 'EMAIL_USERNAME_MISMATCH',
      rowNumber: 2,
      username: 'stu_two',
    });
  });

  it('returns 404 for missing class and 503 when database is unavailable', async () => {
    const parsed = parseRosterCsv(
      'full_name,student_code,username\nAn,HV01,stu_an',
    );
    const { db } = createFakeRosterDb({ classes: [] });

    await expect(
      importClassRoster('missing-class', parsed.validRows, { db }),
    ).resolves.toEqual({
      ok: false,
      status: 404,
      code: 'CLASS_NOT_FOUND',
    });

    await expect(
      importClassRoster('class-1', parsed.validRows, { db: null }),
    ).resolves.toEqual({
      ok: false,
      status: 503,
      code: 'DATABASE_UNAVAILABLE',
    });
  });
});

describe('POST /api/teacher/classes/[classId]/roster-import RBAC and HTTP contracts', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockGetServerSession.mockReset();
    mockGetDb.mockReset();
  });

  it('enforces origin check, 401 guest, 403 student/unassigned teacher, 400 validation, and 200 for assigned teacher & admin', async () => {
    const { POST } = await import(
      '@/app/api/teacher/classes/[classId]/roster-import/route'
    );

    const badOriginReq = new Request(
      'http://localhost/api/teacher/classes/class-1/roster-import',
      {
        method: 'POST',
        headers: {
          origin: 'https://evil.example',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ csvText: '' }),
      },
    );
    const badOriginRes = await POST(badOriginReq, {
      params: Promise.resolve({ classId: 'class-1' }),
    });
    expect(badOriginRes.status).toBe(403);
    expect(await badOriginRes.json()).toEqual({ error: 'FORBIDDEN_ORIGIN' });

    // Guest -> 401
    mockGetServerSession.mockResolvedValueOnce(null);
    const guestRes = await POST(
      new Request('http://localhost/api/teacher/classes/class-1/roster-import', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ csvText: '' }),
      }),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(guestRes.status).toBe(401);

    // Student -> 403
    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    const studentRes = await POST(
      new Request('http://localhost/api/teacher/classes/class-1/roster-import', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ csvText: '' }),
      }),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(studentRes.status).toBe(403);

    // Unassigned teacher -> 403
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-2'));
    vi.spyOn(classQueries, 'isTeacherAssignedToClassInDb').mockResolvedValueOnce(
      false,
    );
    const unassignedRes = await POST(
      new Request('http://localhost/api/teacher/classes/class-1/roster-import', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ csvText: '' }),
      }),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(unassignedRes.status).toBe(403);

    // Assigned teacher with invalid CSV -> 400
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    vi.spyOn(classQueries, 'isTeacherAssignedToClassInDb').mockResolvedValueOnce(
      true,
    );
    const invalidCsvRes = await POST(
      new Request('http://localhost/api/teacher/classes/class-1/roster-import', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ csvText: 'full_name\nOnly One Column' }),
      }),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(invalidCsvRes.status).toBe(400);
    expect(await invalidCsvRes.json()).toMatchObject({
      error: 'MISSING_COLUMNS',
      missingColumns: ['student_code', 'username'],
    });

    // Assigned teacher with oversized CSV -> 400 CSV_TOO_LARGE
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    vi.spyOn(classQueries, 'isTeacherAssignedToClassInDb').mockResolvedValueOnce(
      true,
    );
    const oversizedRes = await POST(
      new Request('http://localhost/api/teacher/classes/class-1/roster-import', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ csvText: 'a'.repeat(MAX_ROSTER_CSV_BYTES + 1) }),
      }),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(oversizedRes.status).toBe(400);
    expect(await oversizedRes.json()).toEqual({ error: 'CSV_TOO_LARGE' });

    // Assigned teacher with valid CSV -> 200 + Cache-Control: no-store
    const { db } = createFakeRosterDb({
      classes: [{ id: 'class-1', code: 'CK1-51', name: 'CK1 K51' }],
    });
    mockGetDb.mockReturnValue(db);
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    vi.spyOn(classQueries, 'isTeacherAssignedToClassInDb').mockResolvedValueOnce(
      true,
    );

    const validRes = await POST(
      new Request('http://localhost/api/teacher/classes/class-1/roster-import', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          csvText:
            'full_name,student_code,username,email\nNguyễn An,HV01,ck1_51_hv01,an@example.com',
        }),
      }),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(validRes.status).toBe(200);
    expect(validRes.headers.get('cache-control')).toBe('no-store');
    const validBody = (await validRes.json()) as {
      import: {
        createdCount: number;
        credentials: Array<{ username: string; tempPassword: string | null }>;
      };
    };
    expect(validBody.import.createdCount).toBe(1);
    expect(validBody.import.credentials[0].username).toBe('ck1_51_hv01');
    expect(validBody.import.credentials[0].tempPassword).toBeTruthy();

    // Admin re-running same CSV -> 200 idempotent (alreadyEnrolledCount = 1)
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const adminRes = await POST(
      new Request('http://localhost/api/teacher/classes/class-1/roster-import', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          csvText:
            'full_name,student_code,username,email\nNguyễn An,HV01,ck1_51_hv01,an@example.com',
        }),
      }),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(adminRes.status).toBe(200);
    const adminBody = (await adminRes.json()) as {
      import: { alreadyEnrolledCount: number };
    };
    expect(adminBody.import.alreadyEnrolledCount).toBe(1);
  });
});
