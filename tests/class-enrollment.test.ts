import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppSession } from '@/lib/auth';
import * as enrollmentQueries from '@/lib/classes/enrollments';
import {
  joinClassSchema,
  mapJoinApiErrorToMessageKey,
  normalizeStudentCodeInClass,
} from '@/lib/classes/validation';
import {
  ForbiddenError,
  requireClassAccess,
  UnauthorizedError,
} from '@/lib/rbac';

const mockGetServerSession = vi.fn<() => Promise<AppSession | null>>();
const mockGetDb = vi.fn();
const mockEnforceRateLimits = vi.fn();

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
    enforceRateLimits: (...args: unknown[]) => mockEnforceRateLimits(...args),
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

function makeSampleEnrollment(
  overrides: Partial<enrollmentQueries.StudentEnrollmentItem> = {},
): enrollmentQueries.StudentEnrollmentItem {
  return {
    id: 'enr-1',
    classId: 'class-ck1-51',
    classCode: 'CK1-51',
    className: 'Tiếng Anh Cơ bản 1 - K51',
    term: 'HK1 2026-2027',
    classIsActive: true,
    courseId: 'course-ck1',
    courseSlug: 'ck1',
    courseTitleVi: 'Tiếng Anh Cơ bản 1 (CK1)',
    courseTitleEn: 'General English 1 (CK1)',
    studentCodeInClass: 'HV07',
    status: 'active',
    joinedAt: '2026-11-30T08:00:00.000Z',
    ...overrides,
  };
}

describe('Join class validation and error mapping', () => {
  it('normalizes and validates joinClassSchema fields', () => {
    expect(normalizeStudentCodeInClass('  hv07  ')).toBe('HV07');

    const valid = joinClassSchema.parse({
      joinCode: '  abcd-2345  ',
      studentCodeInClass: '  hv07 ',
    });
    expect(valid).toEqual({
      joinCode: 'ABCD-2345',
      studentCodeInClass: 'HV07',
    });

    const missingCode = joinClassSchema.safeParse({
      joinCode: '   ',
      studentCodeInClass: 'HV07',
    });
    expect(missingCode.success).toBe(false);
    if (!missingCode.success) {
      expect(missingCode.error.issues[0]?.message).toBe('JOIN_CODE_REQUIRED');
    }

    const badJoinCode = joinClassSchema.safeParse({
      joinCode: 'bad code!',
      studentCodeInClass: 'HV07',
    });
    expect(badJoinCode.success).toBe(false);
    if (!badJoinCode.success) {
      expect(badJoinCode.error.issues[0]?.message).toBe('INVALID_JOIN_CODE');
    }

    const missingStudent = joinClassSchema.safeParse({
      joinCode: 'ABCD-2345',
      studentCodeInClass: '  ',
    });
    expect(missingStudent.success).toBe(false);
    if (!missingStudent.success) {
      expect(missingStudent.error.issues[0]?.message).toBe(
        'STUDENT_CODE_REQUIRED',
      );
    }

    const badStudent = joinClassSchema.safeParse({
      joinCode: 'ABCD-2345',
      studentCodeInClass: 'HV 07!',
    });
    expect(badStudent.success).toBe(false);
    if (!badStudent.success) {
      expect(badStudent.error.issues[0]?.message).toBe('INVALID_STUDENT_CODE');
    }
  });

  it('maps join API error codes to bilingual message keys', () => {
    expect(mapJoinApiErrorToMessageKey('JOIN_CODE_NOT_FOUND')).toBe(
      'profile.joinError.notFound',
    );
    expect(mapJoinApiErrorToMessageKey('CLASS_INACTIVE')).toBe(
      'profile.joinError.classInactive',
    );
    expect(mapJoinApiErrorToMessageKey('ALREADY_ENROLLED')).toBe(
      'profile.joinError.alreadyEnrolled',
    );
    expect(mapJoinApiErrorToMessageKey('ALREADY_ENROLLED_IN_COURSE')).toBe(
      'profile.joinError.alreadyEnrolledInCourse',
    );
    expect(mapJoinApiErrorToMessageKey('INVALID_JOIN_CODE')).toBe(
      'profile.joinError.invalidJoinCode',
    );
    expect(mapJoinApiErrorToMessageKey('INVALID_STUDENT_CODE')).toBe(
      'profile.joinError.invalidStudentCode',
    );
    expect(mapJoinApiErrorToMessageKey('UNKNOWN')).toBe(
      'profile.joinError.generic',
    );
  });
});

describe('joinClassByJoinCode DB logic', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('handles missing DB, unknown join code, inactive class, duplicate enrollment, unique 23505 race, and success', async () => {
    mockGetDb.mockReturnValueOnce(null);
    await expect(
      enrollmentQueries.joinClassByJoinCode('stu-1', {
        joinCode: 'ABCD-2345',
        studentCodeInClass: 'HV07',
      }),
    ).resolves.toEqual({
      ok: false,
      status: 503,
      code: 'DATABASE_UNAVAILABLE',
    });

    const mockSelectLimit = vi.fn();
    const mockInsertValues = vi.fn();

    const dbMock = {
      select: () => ({
        from: () => ({
          innerJoin: () => ({
            where: () => ({
              limit: mockSelectLimit,
            }),
          }),
          where: () => ({
            limit: mockSelectLimit,
          }),
        }),
      }),
      insert: () => ({
        values: mockInsertValues,
      }),
    };
    mockGetDb.mockReturnValue(dbMock);

    // 1. Unknown join code -> 404
    mockSelectLimit.mockResolvedValueOnce([]);
    await expect(
      enrollmentQueries.joinClassByJoinCode('stu-1', {
        joinCode: 'XXXX-9999',
        studentCodeInClass: 'HV07',
      }),
    ).resolves.toEqual({
      ok: false,
      status: 404,
      code: 'JOIN_CODE_NOT_FOUND',
    });

    // 2. Inactive class -> 409 CLASS_INACTIVE
    const sampleClassRow = {
      id: 'class-ck1-51',
      code: 'CK1-51',
      name: 'Tiếng Anh Cơ bản 1 - K51',
      term: 'HK1 2026-2027',
      isActive: false,
      courseId: 'course-ck1',
      courseSlug: 'ck1',
      courseTitleVi: 'Tiếng Anh Cơ bản 1 (CK1)',
      courseTitleEn: 'General English 1 (CK1)',
    };
    mockSelectLimit.mockResolvedValueOnce([sampleClassRow]);
    await expect(
      enrollmentQueries.joinClassByJoinCode('stu-1', {
        joinCode: 'ABCD-2345',
        studentCodeInClass: 'HV07',
      }),
    ).resolves.toEqual({
      ok: false,
      status: 409,
      code: 'CLASS_INACTIVE',
    });

    // 3. Already enrolled -> 409 ALREADY_ENROLLED
    mockSelectLimit
      .mockResolvedValueOnce([{ ...sampleClassRow, isActive: true }])
      .mockResolvedValueOnce([{ id: 'enr-existing' }]);
    await expect(
      enrollmentQueries.joinClassByJoinCode('stu-1', {
        joinCode: 'ABCD-2345',
        studentCodeInClass: 'HV07',
      }),
    ).resolves.toEqual({
      ok: false,
      status: 409,
      code: 'ALREADY_ENROLLED',
    });

    // 4. Already actively enrolled in another class of the same course -> 409 ALREADY_ENROLLED_IN_COURSE
    mockSelectLimit
      .mockResolvedValueOnce([{ ...sampleClassRow, isActive: true }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'enr-other-ck1-class' }]);
    await expect(
      enrollmentQueries.joinClassByJoinCode('stu-1', {
        joinCode: 'ABCD-2345',
        studentCodeInClass: 'HV07',
      }),
    ).resolves.toEqual({
      ok: false,
      status: 409,
      code: 'ALREADY_ENROLLED_IN_COURSE',
    });

    // 5. Unique constraint race condition (23505) -> 409 ALREADY_ENROLLED
    mockSelectLimit
      .mockResolvedValueOnce([{ ...sampleClassRow, isActive: true }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    mockInsertValues.mockRejectedValueOnce({
      cause: { code: '23505', constraint: 'class_enrollments_class_user_uidx' },
    });
    await expect(
      enrollmentQueries.joinClassByJoinCode('stu-1', {
        joinCode: 'ABCD-2345',
        studentCodeInClass: 'HV07',
      }),
    ).resolves.toEqual({
      ok: false,
      status: 409,
      code: 'ALREADY_ENROLLED',
    });

    // 6. Success -> returns StudentEnrollmentItem without joinCode
    mockSelectLimit
      .mockResolvedValueOnce([{ ...sampleClassRow, isActive: true }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    mockInsertValues.mockResolvedValueOnce(undefined);
    const success = await enrollmentQueries.joinClassByJoinCode('stu-1', {
      joinCode: 'ABCD-2345',
      studentCodeInClass: 'HV07',
    });
    expect(success.ok).toBe(true);
    if (success.ok) {
      expect(success.data).toMatchObject({
        classId: 'class-ck1-51',
        classCode: 'CK1-51',
        className: 'Tiếng Anh Cơ bản 1 - K51',
        courseSlug: 'ck1',
        studentCodeInClass: 'HV07',
        status: 'active',
      });
      expect('joinCode' in success.data).toBe(false);
    }
  });
});

describe('requireClassAccess with DB enrollment lookup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allows enrolled student, blocks unenrolled student or DB errors, and fails closed on blank inputs', async () => {
    mockGetServerSession.mockResolvedValueOnce(null);
    await expect(requireClassAccess('class-ck1-51')).rejects.toBeInstanceOf(
      UnauthorizedError,
    );

    const mockLimit = vi.fn().mockResolvedValueOnce([{ id: 'enr-1' }]);
    const mockWhere = vi.fn().mockReturnValue({ limit: mockLimit });
    const mockFrom = vi.fn().mockReturnValue({ where: mockWhere });
    mockGetDb.mockReturnValue({ select: () => ({ from: mockFrom }) });

    mockGetServerSession.mockResolvedValueOnce(makeSession('student', 'stu-1'));
    await expect(requireClassAccess('class-ck1-51')).resolves.toMatchObject({
      user: { id: 'stu-1', role: 'student' },
    });

    mockLimit.mockResolvedValueOnce([]);
    mockGetServerSession.mockResolvedValueOnce(makeSession('student', 'stu-1'));
    await expect(requireClassAccess('class-other')).rejects.toBeInstanceOf(
      ForbiddenError,
    );

    mockGetDb.mockReturnValueOnce(null);
    mockGetServerSession.mockResolvedValueOnce(makeSession('student', 'stu-1'));
    await expect(requireClassAccess('class-ck1-51')).rejects.toBeInstanceOf(
      ForbiddenError,
    );

    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockLimit.mockRejectedValueOnce(new Error('db down'));
    mockGetServerSession.mockResolvedValueOnce(makeSession('student', 'stu-1'));
    await expect(requireClassAccess('class-ck1-51')).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    errSpy.mockRestore();
  });
});

describe('POST /api/classes/join route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEnforceRateLimits.mockResolvedValue({
      ok: true,
      count: 1,
      remaining: 9,
      resetAtMs: Date.now() + 60_000,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns 429 with Retry-After and no-store when rate limit is exceeded', async () => {
    const { POST } = await import('@/app/api/classes/join/route');
    mockGetServerSession.mockResolvedValueOnce(makeSession('student', 'stu-1'));
    mockEnforceRateLimits.mockResolvedValueOnce({
      ok: false,
      status: 429,
      code: 'RATE_LIMIT_EXCEEDED',
      retryAfterSec: 45,
    });

    const res = await POST(
      new Request('http://localhost:3500/api/classes/join', {
        method: 'POST',
        headers: { 'x-real-ip': '198.51.100.10' },
        body: JSON.stringify({
          joinCode: 'ABCD-2345',
          studentCodeInClass: 'HV07',
        }),
      }),
    );
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('45');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({
      error: 'RATE_LIMIT_EXCEEDED',
      retryAfterSec: 45,
    });
    expect(mockEnforceRateLimits).toHaveBeenCalledWith([
      expect.objectContaining({ identifier: 'user:stu-1' }),
      expect.objectContaining({ identifier: 'ip:198.51.100.10' }),
    ]);
  });

  it('enforces origin, session, validation, conflict errors, and returns 201 no-store on enrollment', async () => {
    const { POST } = await import('@/app/api/classes/join/route');

    const badOriginRes = await POST(
      new Request('http://localhost:3500/api/classes/join', {
        method: 'POST',
        headers: { origin: 'https://evil.example' },
        body: JSON.stringify({}),
      }),
    );
    expect(badOriginRes.status).toBe(403);
    expect(badOriginRes.headers.get('cache-control')).toBe('no-store');

    mockGetServerSession.mockResolvedValueOnce(null);
    const guestRes = await POST(
      new Request('http://localhost:3500/api/classes/join', {
        method: 'POST',
        body: JSON.stringify({
          joinCode: 'ABCD-2345',
          studentCodeInClass: 'HV07',
        }),
      }),
    );
    expect(guestRes.status).toBe(401);
    expect(guestRes.headers.get('cache-control')).toBe('no-store');

    mockGetServerSession.mockResolvedValue(makeSession('student', 'stu-1'));

    const invalidJsonRes = await POST(
      new Request('http://localhost:3500/api/classes/join', {
        method: 'POST',
        body: '{invalid-json',
      }),
    );
    expect(invalidJsonRes.status).toBe(400);
    expect(await invalidJsonRes.json()).toEqual({ error: 'INVALID_JSON' });

    const invalidPayloadRes = await POST(
      new Request('http://localhost:3500/api/classes/join', {
        method: 'POST',
        body: JSON.stringify({ joinCode: 'bad!', studentCodeInClass: 'HV07' }),
      }),
    );
    expect(invalidPayloadRes.status).toBe(400);
    const invalidPayloadBody = (await invalidPayloadRes.json()) as {
      error: string;
      code: string;
    };
    expect(invalidPayloadBody.error).toBe('VALIDATION_ERROR');
    expect(invalidPayloadBody.code).toBe('INVALID_JOIN_CODE');

    const joinSpy = vi
      .spyOn(enrollmentQueries, 'joinClassByJoinCode')
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        code: 'JOIN_CODE_NOT_FOUND',
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 409,
        code: 'CLASS_INACTIVE',
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 409,
        code: 'ALREADY_ENROLLED',
      })
      .mockResolvedValueOnce({
        ok: true,
        data: makeSampleEnrollment(),
      });

    const notFoundRes = await POST(
      new Request('http://localhost:3500/api/classes/join', {
        method: 'POST',
        body: JSON.stringify({
          joinCode: 'XXXX-9999',
          studentCodeInClass: 'HV07',
        }),
      }),
    );
    expect(notFoundRes.status).toBe(404);
    expect(await notFoundRes.json()).toEqual({ error: 'JOIN_CODE_NOT_FOUND' });

    const inactiveRes = await POST(
      new Request('http://localhost:3500/api/classes/join', {
        method: 'POST',
        body: JSON.stringify({
          joinCode: 'ABCD-2345',
          studentCodeInClass: 'HV07',
        }),
      }),
    );
    expect(inactiveRes.status).toBe(409);
    expect(await inactiveRes.json()).toEqual({ error: 'CLASS_INACTIVE' });

    const duplicateRes = await POST(
      new Request('http://localhost:3500/api/classes/join', {
        method: 'POST',
        body: JSON.stringify({
          joinCode: 'ABCD-2345',
          studentCodeInClass: 'HV07',
        }),
      }),
    );
    expect(duplicateRes.status).toBe(409);
    expect(await duplicateRes.json()).toEqual({ error: 'ALREADY_ENROLLED' });

    const createdRes = await POST(
      new Request('http://localhost:3500/api/classes/join', {
        method: 'POST',
        body: JSON.stringify({
          joinCode: ' abcd-2345 ',
          studentCodeInClass: ' hv07 ',
        }),
      }),
    );
    expect(createdRes.status).toBe(201);
    expect(createdRes.headers.get('cache-control')).toBe('no-store');
    expect(joinSpy).toHaveBeenLastCalledWith('stu-1', {
      joinCode: 'ABCD-2345',
      studentCodeInClass: 'HV07',
    });
    expect(await createdRes.json()).toEqual({
      enrollment: makeSampleEnrollment(),
    });
  });
});
