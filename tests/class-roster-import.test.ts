import { hashPassword, verifyPassword } from 'better-auth/crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { account, classes, classEnrollments, user } from '@/db/schema';
import type { AppSession } from '@/lib/auth';
import * as classQueries from '@/lib/classes/queries';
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

const mockGetServerSession = vi.fn<() => Promise<AppSession | null>>();
const mockGetDb = vi.fn();
const mockCheckRateLimit = vi.fn();

vi.mock('@/lib/auth', () => ({
  getServerSession: () => mockGetServerSession(),
}));

vi.mock('@/db', () => ({
  getDb: () => mockGetDb(),
}));

vi.mock('@/lib/rate-limit', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/rate-limit')>();
  return {
    ...actual,
    checkRateLimit: (...args: unknown[]) => mockCheckRateLimit(...args),
  };
});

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
  courseId?: string;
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
    if (Array.isArray(expr)) {
      const flattened: unknown[] = [];
      for (const item of expr) {
        flattened.push(...flattenQueryChunks(item));
      }
      return flattened;
    }
    if (
      typeof expr === 'string' ||
      typeof expr === 'number' ||
      typeof expr === 'boolean'
    ) {
      return [{ primitiveValue: expr }];
    }
    if (!expr || typeof expr !== 'object') {
      return [];
    }
    const chunks = (expr as { queryChunks?: unknown[] }).queryChunks;
    if (!Array.isArray(chunks)) {
      return [expr];
    }
    const result: unknown[] = [];
    for (const chunk of chunks) {
      if (Array.isArray(chunk)) {
        result.push(...flattenQueryChunks(chunk));
      } else if (
        chunk &&
        typeof chunk === 'object' &&
        Array.isArray((chunk as { queryChunks?: unknown[] }).queryChunks)
      ) {
        result.push(...flattenQueryChunks(chunk));
      } else if (
        typeof chunk === 'string' ||
        typeof chunk === 'number' ||
        typeof chunk === 'boolean'
      ) {
        result.push({ primitiveValue: chunk });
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
          const next = flat[j] as {
            value?: unknown;
            encoder?: unknown;
            primitiveValue?: unknown;
          };
          if (next && 'primitiveValue' in next) {
            return next.primitiveValue;
          }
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
          const next = flat[j] as {
            name?: string;
            value?: unknown;
            encoder?: unknown;
            primitiveValue?: unknown;
          };
          if (next && typeof next.name === 'string') {
            break;
          }
          if (next && 'primitiveValue' in next) {
            collected.push(next.primitiveValue);
            continue;
          }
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
                const courseId = extractConditionValue(whereExpr, 'course_id');
                if (typeof courseId === 'string') {
                  return txState.classes.filter(
                    (item) => item.courseId === courseId,
                  );
                }
                const id = extractConditionValue(whereExpr, 'id');
                return txState.classes.filter((item) => item.id === id);
              }
              if (table === user) {
                const usernameList = extractInArrayValues(
                  whereExpr,
                  'username',
                );
                if (usernameList) {
                  const normalized = new Set(
                    usernameList.map((v) => String(v).toLowerCase()),
                  );
                  return txState.users.filter(
                    (item) =>
                      item.username !== null &&
                      normalized.has(item.username.toLowerCase()),
                  );
                }
                const emailList = extractInArrayValues(whereExpr, 'email');
                if (emailList) {
                  const normalized = new Set(
                    emailList.map((v) => String(v).toLowerCase()),
                  );
                  return txState.users.filter((item) =>
                    normalized.has(item.email.toLowerCase()),
                  );
                }
                const usernameVal = extractConditionValue(
                  whereExpr,
                  'username',
                );
                if (typeof usernameVal === 'string') {
                  return txState.users.filter(
                    (item) =>
                      item.username?.toLowerCase() ===
                      usernameVal.toLowerCase(),
                  );
                }
                const emailVal = extractConditionValue(whereExpr, 'email');
                if (typeof emailVal === 'string') {
                  return txState.users.filter(
                    (item) =>
                      item.email.toLowerCase() === emailVal.toLowerCase(),
                  );
                }
                return [];
              }
              if (table === classEnrollments) {
                const classIdList = extractInArrayValues(whereExpr, 'class_id');
                const classId = extractConditionValue(whereExpr, 'class_id');
                const matchesClass = (item: StoredEnrollment) =>
                  classIdList
                    ? classIdList.includes(item.classId)
                    : item.classId === classId;
                const userIdList = extractInArrayValues(whereExpr, 'user_id');
                if (userIdList) {
                  return txState.enrollments.filter(
                    (item) =>
                      matchesClass(item) && userIdList.includes(item.userId),
                  );
                }
                const userId = extractConditionValue(whereExpr, 'user_id');
                return txState.enrollments.filter(
                  (item) => matchesClass(item) && item.userId === userId,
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
        values: async (
          values: Record<string, unknown> | Array<Record<string, unknown>>,
        ) => {
          const rowsToInsert = Array.isArray(values) ? values : [values];
          for (const row of rowsToInsert) {
            if (table === user) {
              const duplicateUsername = txState.users.some(
                (item) =>
                  item.username &&
                  typeof row.username === 'string' &&
                  item.username.toLowerCase() === row.username.toLowerCase(),
              );
              const duplicateEmail = txState.users.some(
                (item) =>
                  typeof row.email === 'string' &&
                  item.email.toLowerCase() === row.email.toLowerCase(),
              );
              if (duplicateUsername || duplicateEmail) {
                throw { code: '23505', constraint: 'user_unique' };
              }
              txState.users.push(row as unknown as StoredUser);
              continue;
            }
            if (table === account) {
              txState.accounts.push(row as unknown as StoredAccount);
              continue;
            }
            if (table === classEnrollments) {
              const dup = txState.enrollments.some(
                (item) =>
                  item.classId === row.classId && item.userId === row.userId,
              );
              if (dup) {
                throw {
                  code: '23505',
                  constraint: 'class_enrollments_class_user_uidx',
                };
              }
              txState.enrollments.push(row as unknown as StoredEnrollment);
            }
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

  it('supports Excel semicolon delimiter with leading blank lines, Vietnamese aliases, and ignores prototype header names', () => {
    const csv =
      '\r\n  \r\nHọ và tên;Mã HV;Tên đăng nhập;Email;constructor\n' +
      'Phạm Quốc Bảo;hv09;ck1_51_hv09;bao@example.com;ignored\n';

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

  it('rejects empty, invalid-UTF8 encoding, malformed, missing-column, duplicate-header, header-only, and oversized CSVs', () => {
    expect(parseRosterCsv('   ').headerError).toBe('EMPTY_CSV');
    expect(
      parseRosterCsv('full_name,student_code,username\nNguy\uFFFDn An,HV01,u1')
        .headerError,
    ).toBe('ENCODING_ERROR');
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

    expect(
      parseRosterCsv('full_name,student_code,username\n').headerError,
    ).toBe('NO_DATA_ROWS');

    const tooManyLines = [
      'full_name,student_code,username',
      ...Array.from(
        { length: MAX_ROSTER_IMPORT_ROWS + 1 },
        (_, idx) => `Student ${idx},HV${idx + 1},stu_${idx + 1}`,
      ),
    ].join('\n');
    expect(parseRosterCsv(tooManyLines).headerError).toBe('TOO_MANY_ROWS');
  });

  it('flags per-row validation errors including missing fields, column shifts, control chars, duplicate student_code/username/email, and reserved email domain', () => {
    const csv = [
      'full_name,student_code,username,email',
      ',HV01,valid_user1,a@example.com',
      'Nguyễn Văn A,,ab,not-an-email',
      'Trần Thị B,hv01,VALID_USER1,A@EXAMPLE.COM',
      'Lê Hoàng C,HV 03,valid_user3,u3@roster.englishmaterials.local',
      'Nguyễn,Văn D,HV04,valid_user4,d@example.com',
      '"Phạm\nThị E",HV05,valid_user5,',
    ].join('\n');

    const result = parseRosterCsv(csv);
    expect(result.ok).toBe(false);
    expect(result.validCount).toBe(0);
    expect(result.invalidCount).toBe(6);
    expect(result.rows[0].errors).toEqual(['MISSING_FULL_NAME']);
    expect(result.rows[1].errors).toEqual([
      'MISSING_STUDENT_CODE',
      'INVALID_USERNAME',
      'INVALID_EMAIL',
    ]);
    expect(result.rows[2].errors).toEqual([
      'DUPLICATE_STUDENT_CODE',
      'DUPLICATE_USERNAME',
      'DUPLICATE_EMAIL',
    ]);
    expect(result.rows[3].errors).toEqual([
      'INVALID_STUDENT_CODE',
      'INVALID_EMAIL',
    ]);
    expect(result.rows[4].errors).toContain('COLUMN_COUNT_MISMATCH');
    expect(result.rows[5].errors).toEqual(['INVALID_FULL_NAME']);
  });

  it('generates UTF-8 BOM credentials CSV with Vietnamese support, whitespace+formula neutralization, and template CSV', () => {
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
        fullName: ' \t=1+1',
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
    expect(lines[2]).toBe(
      "'\t=1+1".length > 0 ? "' \t=1+1,HV02,ck1_51_hv02," : '',
    );

    const filename = buildCredentialsCsvFilename(
      'CK1-51',
      new Date('2026-12-03T10:00:00Z'),
    );
    expect(filename).toBe('tai-khoan-ck1-51-2026-12-03.csv');

    const template = buildRosterTemplateCsv();
    expect(template.startsWith('\uFEFF')).toBe(true);
    expect(parseRosterCsv(template).ok).toBe(true);
  });

  it('generates temporary passwords safely even on NaN/Infinity lengths and matches Better Auth scrypt verification', async () => {
    expect(generateTemporaryPassword(Number.NaN)).toHaveLength(12);
    expect(generateTemporaryPassword(Number.POSITIVE_INFINITY)).toHaveLength(
      12,
    );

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
  it('creates Better Auth users with hashed passwords, skips hashing for existing users, updates studentCodeInClass, and is idempotent', async () => {
    const existingStudent: StoredUser = {
      id: 'stu-existing',
      name: 'Học viên Cũ',
      email: 'Existing@Example.com',
      emailVerified: true,
      image: null,
      username: 'Existing_Stu',
      displayUsername: 'Existing_Stu',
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
    const googleOnlyStudent: StoredUser = {
      ...existingStudent,
      id: 'stu-google',
      name: 'Google Student',
      email: 'google.stu@example.com',
      username: null,
      displayUsername: null,
    };

    const { db, state } = createFakeRosterDb({
      classes: [{ id: 'class-1', code: 'CK1-51', name: 'CK1 K51' }],
      users: [existingStudent, droppedStudent, googleOnlyStudent],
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
        'Google Student,HV04,unused_csv_username,google.stu@example.com',
      ].join('\n'),
    );
    expect(parsed.ok).toBe(true);

    let seq = 0;
    const generatePasswordSpy = vi.fn(() => `TempPass${++seq}9`);
    const hashPasswordSpy = vi.fn(async (pw: string) => `hashed:${pw}`);

    const firstRun = await importClassRoster('class-1', parsed.validRows, {
      db,
      generatePasswordFn: generatePasswordSpy,
      hashPasswordFn: hashPasswordSpy,
      now: new Date('2026-12-03T12:00:00Z'),
    });

    expect(firstRun.ok).toBe(true);
    if (!firstRun.ok) {
      throw new Error('Expected firstRun to succeed');
    }

    // Pre-check skipped existing/dropped/google users -> only 1 password generated & hashed
    expect(generatePasswordSpy).toHaveBeenCalledTimes(1);
    expect(hashPasswordSpy).toHaveBeenCalledTimes(1);

    expect(firstRun.data.createdCount).toBe(1);
    expect(firstRun.data.linkedCount).toBe(3);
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
        username: 'Existing_Stu',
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
      {
        rowNumber: 5,
        fullName: 'Google Student',
        studentCode: 'HV04',
        username: '',
        email: 'google.stu@example.com',
        tempPassword: null,
        outcome: 'linked',
      },
    ]);

    expect(state.enrollments.find((e) => e.id === 'enr-dropped')).toMatchObject(
      {
        status: 'active',
        studentCodeInClass: 'HV03',
      },
    );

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
    expect(
      state.accounts.find((a) => a.userId === 'stu-existing')?.password,
    ).toBe('original-hash-untouched');

    // Re-running with updated studentCode for active enrollment updates studentCodeInClass and hashes 0 passwords
    generatePasswordSpy.mockClear();
    hashPasswordSpy.mockClear();
    const updatedCodeCsv = parseRosterCsv(
      [
        'full_name,student_code,username,email',
        'Nguyễn Thị Hoa,HV01-NEW,CK1_51_Hoa,',
        'Học viên Cũ,HV02,existing_stu,existing@example.com',
        'Học viên Quay lại,HV03,dropped_stu,',
      ].join('\n'),
    );
    const secondRun = await importClassRoster(
      'class-1',
      updatedCodeCsv.validRows,
      {
        db,
        generatePasswordFn: generatePasswordSpy,
        hashPasswordFn: hashPasswordSpy,
      },
    );

    expect(secondRun.ok).toBe(true);
    if (!secondRun.ok) {
      throw new Error('Expected secondRun to succeed');
    }
    expect(generatePasswordSpy).toHaveBeenCalledTimes(0);
    expect(hashPasswordSpy).toHaveBeenCalledTimes(0);
    expect(secondRun.data.createdCount).toBe(0);
    expect(secondRun.data.linkedCount).toBe(0);
    expect(secondRun.data.alreadyEnrolledCount).toBe(3);
    expect(
      secondRun.data.credentials.every((entry) => entry.tempPassword === null),
    ).toBe(true);
    expect(
      state.enrollments.find((e) => e.userId === createdUser?.id)
        ?.studentCodeInClass,
    ).toBe('HV01-NEW');
    expect(state.users).toHaveLength(4);
    expect(state.enrollments).toHaveLength(4);
  });

  it('handles placeholder email collisions with random hex suffix', async () => {
    const { db, state } = createFakeRosterDb({
      classes: [{ id: 'class-1', code: 'CK1-51', name: 'CK1 K51' }],
      users: [
        {
          id: 'stu-collision',
          name: 'Other User',
          email: 'ck1_51_hv01@roster.englishmaterials.local',
          emailVerified: false,
          image: null,
          username: 'other_username',
          displayUsername: 'other_username',
          role: 'student',
          studentCode: 'HV99',
          preferredLang: 'vi',
          mustChangePassword: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    });

    const parsed = parseRosterCsv(
      'full_name,student_code,username\nNguyễn An,HV01,ck1_51_hv01',
    );
    const result = await importClassRoster('class-1', parsed.validRows, {
      db,
      generatePasswordFn: () => 'TempPass1234',
      hashPasswordFn: async (pw) => `hashed:${pw}`,
    });

    expect(result.ok).toBe(true);
    const created = state.users.find((u) => u.username === 'ck1_51_hv01');
    expect(created?.email).toMatch(
      /^ck1_51_hv01\.[0-9a-f]{6}@roster\.englishmaterials\.local$/,
    );
  });

  it('rolls back on USER_ROLE_CONFLICT and bidirectional EMAIL_USERNAME_MISMATCH', async () => {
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
    await expect(
      importClassRoster('class-1', roleConflictCsv.validRows, {
        db,
        hashPasswordFn: async (pw) => `hashed:${pw}`,
      }),
    ).resolves.toEqual({
      ok: false,
      status: 409,
      code: 'USER_ROLE_CONFLICT',
      rowNumber: 3,
      username: 'teacher_one',
    });
    expect(state.users).toHaveLength(2);
    expect(state.enrollments).toHaveLength(0);

    // Same-course active enrollment conflict -> 409 COURSE_ENROLLMENT_CONFLICT + rollback,
    // while enrolling the same student into a different course succeeds
    const { db: multiClassDb, state: multiClassState } = createFakeRosterDb({
      classes: [
        {
          id: 'class-ck1-1',
          code: 'CK1-0001',
          name: 'CK1 - 0001',
          courseId: 'course-ck1',
        },
        {
          id: 'class-ck1-2',
          code: 'CK1-0002',
          name: 'CK1 - 0002',
          courseId: 'course-ck1',
        },
        {
          id: 'class-ch-1',
          code: 'CH-0001',
          name: 'CH - 0001',
          courseId: 'course-ch',
        },
      ],
      users: [
        {
          id: 'stu-ck1',
          name: 'Student CK1',
          email: 'ck1@example.com',
          emailVerified: true,
          image: null,
          username: 'stu_ck1',
          displayUsername: 'stu_ck1',
          role: 'student',
          studentCode: 'HV01',
          preferredLang: 'vi',
          mustChangePassword: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
      enrollments: [
        {
          id: 'enr-ck1-1',
          classId: 'class-ck1-1',
          userId: 'stu-ck1',
          studentCodeInClass: 'HV01',
          status: 'active',
          joinedAt: new Date(),
        },
      ],
    });

    const sameCourseConflictCsv = parseRosterCsv(
      'full_name,student_code,username,email\nStudent CK1,HV01,stu_ck1,ck1@example.com',
    );
    await expect(
      importClassRoster('class-ck1-2', sameCourseConflictCsv.validRows, {
        db: multiClassDb,
        hashPasswordFn: async (pw) => `hashed:${pw}`,
      }),
    ).resolves.toEqual({
      ok: false,
      status: 409,
      code: 'COURSE_ENROLLMENT_CONFLICT',
      rowNumber: 2,
      username: 'stu_ck1',
    });
    expect(multiClassState.enrollments).toHaveLength(1);

    await expect(
      importClassRoster('class-ch-1', sameCourseConflictCsv.validRows, {
        db: multiClassDb,
        hashPasswordFn: async (pw) => `hashed:${pw}`,
      }),
    ).resolves.toMatchObject({
      ok: true,
      data: {
        classId: 'class-ch-1',
        linkedCount: 1,
      },
    });
    expect(multiClassState.enrollments).toHaveLength(2);

    // One-way mismatch 1: new username paired with email belonging to stu_two
    const oneWayEmailMatch = parseRosterCsv(
      'full_name,student_code,username,email\nMismatch,HV03,fresh_user,two@example.com',
    );
    await expect(
      importClassRoster('class-1', oneWayEmailMatch.validRows, {
        db,
        hashPasswordFn: async (pw) => `hashed:${pw}`,
      }),
    ).resolves.toEqual({
      ok: false,
      status: 409,
      code: 'EMAIL_USERNAME_MISMATCH',
      rowNumber: 2,
      username: 'fresh_user',
    });

    // One-way mismatch 2: existing username stu_two paired with non-placeholder different email
    const oneWayUsernameMatch = parseRosterCsv(
      'full_name,student_code,username,email\nTwo,HV02,stu_two,different@example.com',
    );
    await expect(
      importClassRoster('class-1', oneWayUsernameMatch.validRows, {
        db,
        hashPasswordFn: async (pw) => `hashed:${pw}`,
      }),
    ).resolves.toEqual({
      ok: false,
      status: 409,
      code: 'EMAIL_USERNAME_MISMATCH',
      rowNumber: 2,
      username: 'stu_two',
    });

    // Two-way mismatch: username points to stu-2 and email points to stu-3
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
    await expect(
      importClassRoster('class-1', crossCsv.validRows, {
        db,
        hashPasswordFn: async (pw) => `hashed:${pw}`,
      }),
    ).resolves.toEqual({
      ok: false,
      status: 409,
      code: 'EMAIL_USERNAME_MISMATCH',
      rowNumber: 2,
      username: 'stu_two',
    });
  });

  it('maps Postgres 23505/40P01/23503/unexpected transaction errors and missing class/DB accurately', async () => {
    const parsed = parseRosterCsv(
      'full_name,student_code,username\nAn,HV01,stu_an',
    );
    const { db } = createFakeRosterDb({
      classes: [{ id: 'class-1', code: 'CK1-51', name: 'CK1 K51' }],
    });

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

    const makeThrowingDb = (thrownError: unknown): RosterImportDb =>
      ({
        select: db.select,
        transaction: async () => {
          throw thrownError;
        },
      }) as unknown as RosterImportDb;

    await expect(
      importClassRoster('class-1', parsed.validRows, {
        db: makeThrowingDb({ code: '23505', constraint: 'user_unique' }),
        hashPasswordFn: async (pw) => `hashed:${pw}`,
      }),
    ).resolves.toEqual({ ok: false, status: 409, code: 'CONFLICT' });

    await expect(
      importClassRoster('class-1', parsed.validRows, {
        db: makeThrowingDb({ code: '40P01' }),
        hashPasswordFn: async (pw) => `hashed:${pw}`,
      }),
    ).resolves.toEqual({ ok: false, status: 409, code: 'CONFLICT' });

    await expect(
      importClassRoster('class-1', parsed.validRows, {
        db: makeThrowingDb({ code: '23503' }),
        hashPasswordFn: async (pw) => `hashed:${pw}`,
      }),
    ).resolves.toEqual({ ok: false, status: 404, code: 'CLASS_NOT_FOUND' });

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(
      importClassRoster('class-1', parsed.validRows, {
        db: makeThrowingDb(new Error('Connection lost')),
        hashPasswordFn: async (pw) => `hashed:${pw}`,
      }),
    ).resolves.toEqual({
      ok: false,
      status: 503,
      code: 'DATABASE_UNAVAILABLE',
    });
    errorSpy.mockRestore();
  });
});

describe('POST /api/teacher/classes/[classId]/roster-import RBAC and HTTP contracts', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockGetServerSession.mockReset();
    mockGetDb.mockReset();
    mockCheckRateLimit.mockReset();
    mockCheckRateLimit.mockResolvedValue({
      ok: true,
      count: 1,
      remaining: 2,
      resetAtMs: Date.now() + 60_000,
    });
  });

  it('enforces origin check, 401/403 RBAC, 400 validation & Content-Length limit, 409/503 error mapping, and 200 idempotent success', async () => {
    const { POST } =
      await import('@/app/api/teacher/classes/[classId]/roster-import/route');

    const badOriginRes = await POST(
      new Request(
        'http://localhost/api/teacher/classes/class-1/roster-import',
        {
          method: 'POST',
          headers: {
            origin: 'https://evil.example',
            'content-type': 'application/json',
          },
          body: JSON.stringify({ csvText: '' }),
        },
      ),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(badOriginRes.status).toBe(403);
    expect(await badOriginRes.json()).toEqual({ error: 'FORBIDDEN_ORIGIN' });

    mockGetServerSession.mockResolvedValueOnce(null);
    const guestRes = await POST(
      new Request(
        'http://localhost/api/teacher/classes/class-1/roster-import',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ csvText: '' }),
        },
      ),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(guestRes.status).toBe(401);

    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    const studentRes = await POST(
      new Request(
        'http://localhost/api/teacher/classes/class-1/roster-import',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ csvText: '' }),
        },
      ),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(studentRes.status).toBe(403);

    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-2'));
    vi.spyOn(
      classQueries,
      'isTeacherAssignedToClassInDb',
    ).mockResolvedValueOnce(false);
    const unassignedRes = await POST(
      new Request(
        'http://localhost/api/teacher/classes/class-1/roster-import',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ csvText: '' }),
        },
      ),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(unassignedRes.status).toBe(403);

    // Content-Length pre-check rejects before parsing JSON body
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    vi.spyOn(
      classQueries,
      'isTeacherAssignedToClassInDb',
    ).mockResolvedValueOnce(true);
    const contentLengthRes = await POST(
      new Request(
        'http://localhost/api/teacher/classes/class-1/roster-import',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'content-length': String(MAX_ROSTER_CSV_BYTES * 3),
          },
          body: 'not-even-read',
        },
      ),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(contentLengthRes.status).toBe(400);
    expect(await contentLengthRes.json()).toEqual({ error: 'CSV_TOO_LARGE' });

    // Invalid JSON -> 400 INVALID_JSON
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    vi.spyOn(
      classQueries,
      'isTeacherAssignedToClassInDb',
    ).mockResolvedValueOnce(true);
    const invalidJsonRes = await POST(
      new Request(
        'http://localhost/api/teacher/classes/class-1/roster-import',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: '{invalid-json',
        },
      ),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(invalidJsonRes.status).toBe(400);
    expect(await invalidJsonRes.json()).toEqual({ error: 'INVALID_JSON' });

    // Missing columns -> 400 MISSING_COLUMNS
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    vi.spyOn(
      classQueries,
      'isTeacherAssignedToClassInDb',
    ).mockResolvedValueOnce(true);
    const invalidCsvRes = await POST(
      new Request(
        'http://localhost/api/teacher/classes/class-1/roster-import',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ csvText: 'full_name\nOnly One Column' }),
        },
      ),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(invalidCsvRes.status).toBe(400);
    expect(await invalidCsvRes.json()).toMatchObject({
      error: 'MISSING_COLUMNS',
      missingColumns: ['student_code', 'username'],
    });

    // Oversized CSV string -> 400 CSV_TOO_LARGE
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    vi.spyOn(
      classQueries,
      'isTeacherAssignedToClassInDb',
    ).mockResolvedValueOnce(true);
    const oversizedRes = await POST(
      new Request(
        'http://localhost/api/teacher/classes/class-1/roster-import',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            csvText: 'a'.repeat(MAX_ROSTER_CSV_BYTES + 1),
          }),
        },
      ),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(oversizedRes.status).toBe(400);
    expect(await oversizedRes.json()).toEqual({ error: 'CSV_TOO_LARGE' });

    // Service error (!result.ok): 503 DATABASE_UNAVAILABLE when DB is null
    mockGetDb.mockReturnValue(null);
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    vi.spyOn(
      classQueries,
      'isTeacherAssignedToClassInDb',
    ).mockResolvedValueOnce(true);
    const dbDownRes = await POST(
      new Request(
        'http://localhost/api/teacher/classes/class-1/roster-import',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            csvText:
              'full_name,student_code,username\nNguyễn An,HV01,ck1_51_hv01',
          }),
        },
      ),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(dbDownRes.status).toBe(503);
    expect(dbDownRes.headers.get('cache-control')).toBe('no-store');
    expect(await dbDownRes.json()).toEqual({ error: 'DATABASE_UNAVAILABLE' });

    // Service error (!result.ok): 409 USER_ROLE_CONFLICT preserves rowNumber & username
    const { db } = createFakeRosterDb({
      classes: [{ id: 'class-1', code: 'CK1-51', name: 'CK1 K51' }],
      users: [
        {
          id: 'teacher-1',
          name: 'Teacher One',
          email: 't1@example.com',
          emailVerified: true,
          image: null,
          username: 'teacher_1',
          displayUsername: 'teacher_1',
          role: 'teacher',
          studentCode: null,
          preferredLang: 'vi',
          mustChangePassword: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    });
    mockGetDb.mockReturnValue(db);
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    vi.spyOn(
      classQueries,
      'isTeacherAssignedToClassInDb',
    ).mockResolvedValueOnce(true);
    const conflictRes = await POST(
      new Request(
        'http://localhost/api/teacher/classes/class-1/roster-import',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            csvText: 'full_name,student_code,username\nTeacher,HV01,teacher_1',
          }),
        },
      ),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(conflictRes.status).toBe(409);
    expect(conflictRes.headers.get('cache-control')).toBe('no-store');
    expect(await conflictRes.json()).toEqual({
      error: 'USER_ROLE_CONFLICT',
      rowNumber: 2,
      username: 'teacher_1',
    });

    // Assigned teacher with valid CSV -> 200 + Cache-Control: no-store
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    vi.spyOn(
      classQueries,
      'isTeacherAssignedToClassInDb',
    ).mockResolvedValueOnce(true);
    const validRes = await POST(
      new Request(
        'http://localhost/api/teacher/classes/class-1/roster-import',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            csvText:
              'full_name,student_code,username,email\nNguyễn An,HV01,ck1_51_hv01,an@example.com',
          }),
        },
      ),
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
      new Request(
        'http://localhost/api/teacher/classes/class-1/roster-import',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            csvText:
              'full_name,student_code,username,email\nNguyễn An,HV01,ck1_51_hv01,an@example.com',
          }),
        },
      ),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(adminRes.status).toBe(200);
    const adminBody = (await adminRes.json()) as {
      import: { alreadyEnrolledCount: number };
    };
    expect(adminBody.import.alreadyEnrolledCount).toBe(1);
  });

  it('returns 429 with Retry-After and no-store when roster import rate limit is exceeded', async () => {
    const { POST } =
      await import('@/app/api/teacher/classes/[classId]/roster-import/route');
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    vi.spyOn(
      classQueries,
      'isTeacherAssignedToClassInDb',
    ).mockResolvedValueOnce(true);
    mockCheckRateLimit.mockResolvedValueOnce({
      ok: false,
      status: 429,
      code: 'RATE_LIMIT_EXCEEDED',
      retryAfterSec: 60,
    });

    const res = await POST(
      new Request(
        'http://localhost/api/teacher/classes/class-1/roster-import',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ csvText: '' }),
        },
      ),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('60');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({
      error: 'RATE_LIMIT_EXCEEDED',
      retryAfterSec: 60,
    });
    expect(mockCheckRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'roster-import-user' }),
      'user:t-1',
    );
  });
});
