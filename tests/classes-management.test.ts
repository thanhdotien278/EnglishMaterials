import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppSession } from '@/lib/auth';
import * as classQueries from '@/lib/classes/queries';
import {
  assignTeacherSchema,
  createClassSchema,
  DEFAULT_AI_DAILY_QUOTA,
  extractPgError,
  generateJoinCode,
  JOIN_CODE_REGEX,
  mapClassApiErrorToMessageKey,
  mapPgUniqueErrorCode,
  updateClassSchema,
} from '@/lib/classes/validation';
import { CANONICAL_COURSES } from '@/lib/courses/catalog';
import * as courseQueries from '@/lib/courses/queries';
import {
  ForbiddenError,
  requireTeacherForClass,
  UnauthorizedError,
} from '@/lib/rbac';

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

function makeSampleClass(
  overrides: Partial<classQueries.ClassItem> = {},
): classQueries.ClassItem {
  return {
    id: 'class-ck1-51',
    courseId: 'course-ck1',
    courseSlug: 'ck1',
    courseTitleVi: 'Tiếng Anh Cơ bản 1 (CK1)',
    courseTitleEn: 'General English 1 (CK1)',
    code: 'CK1-51',
    name: 'Tiếng Anh Cơ bản 1 - K51',
    joinCode: 'ABCD-2345',
    term: 'HK1 2026-2027',
    aiDailyQuota: 5,
    isActive: true,
    createdAt: '2026-11-30T08:00:00.000Z',
    updatedAt: '2026-11-30T08:00:00.000Z',
    teachers: [
      {
        id: 'teacher-1',
        name: 'Teacher One',
        username: 'teacher_1',
        assignedAt: '2026-11-30T08:00:00.000Z',
      },
    ],
    ...overrides,
  };
}

describe('Class validation, Join Code generation, and Postgres error helpers', () => {
  it('generates unambiguous Join Codes matching JOIN_CODE_REGEX', () => {
    const generated = new Set<string>();
    for (let i = 0; i < 25; i++) {
      const code = generateJoinCode();
      expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
      expect(JOIN_CODE_REGEX.test(code)).toBe(true);
      generated.add(code);
    }
    expect(generated.size).toBeGreaterThan(20);
  });

  it('validates and normalizes createClassSchema, updateClassSchema, and assignTeacherSchema', () => {
    const validCreate = createClassSchema.parse({
      courseId: 'course-ck1',
      code: '  ck1-51  ',
      name: '  Lớp CK1 K51  ',
      term: '  HK1  ',
      joinCode: '   ',
      teacherIds: ['t-1', 't-1', 't-2'],
    });
    expect(validCreate).toEqual({
      courseId: 'course-ck1',
      code: 'CK1-51',
      name: 'Lớp CK1 K51',
      term: 'HK1',
      aiDailyQuota: DEFAULT_AI_DAILY_QUOTA,
      isActive: true,
      joinCode: undefined,
      teacherIds: ['t-1', 't-2'],
    });

    expect(
      createClassSchema.safeParse({
        courseId: 'course-ck1',
        code: 'bad code!',
        name: 'Class A',
      }).success,
    ).toBe(false);

    expect(
      createClassSchema.safeParse({
        courseId: 'course-ck1',
        code: 'CK1-51',
        name: 'Class A',
        aiDailyQuota: 101,
      }).success,
    ).toBe(false);

    expect(updateClassSchema.safeParse({}).success).toBe(false);
    expect(
      updateClassSchema.parse({ rotateJoinCode: true, aiDailyQuota: 10 }),
    ).toEqual({ rotateJoinCode: true, aiDailyQuota: 10 });

    expect(assignTeacherSchema.safeParse({ teacherId: '  ' }).success).toBe(
      false,
    );
    expect(assignTeacherSchema.parse({ teacherId: ' teacher-1 ' })).toEqual({
      teacherId: 'teacher-1',
    });
  });

  it('extracts Postgres unique errors from both direct errors and Drizzle cause wrappers', () => {
    expect(
      extractPgError({
        message: 'drizzle error',
        cause: { code: '23505', constraint: 'classes_join_code_unique' },
      }),
    ).toEqual({ code: '23505', constraint: 'classes_join_code_unique' });

    expect(
      mapPgUniqueErrorCode({
        cause: { code: '23505', constraint: 'classes_join_code_unique' },
      }),
    ).toBe('JOIN_CODE_TAKEN');
    expect(
      mapPgUniqueErrorCode({
        code: '23505',
        constraint: 'classes_code_unique',
      }),
    ).toBe('CLASS_CODE_TAKEN');
    expect(mapPgUniqueErrorCode({ code: '22001' })).toBeNull();
    expect(mapClassApiErrorToMessageKey('JOIN_CODE_TAKEN')).toBe(
      'classes.error.joinCodeTaken',
    );
  });
});

describe('requireTeacherForClass with class_teachers DB scoping', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allows admin for any class, allows assigned teacher via DB, and blocks unassigned teacher or DB errors', async () => {
    // Guest -> 401
    mockGetServerSession.mockResolvedValueOnce(null);
    await expect(requireTeacherForClass('class-1')).rejects.toBeInstanceOf(
      UnauthorizedError,
    );

    // Student -> 403
    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    await expect(requireTeacherForClass('class-1')).rejects.toBeInstanceOf(
      ForbiddenError,
    );

    // Admin bypasses class_teachers lookup
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    await expect(requireTeacherForClass('class-any')).resolves.toMatchObject({
      user: { role: 'admin' },
    });
    expect(mockGetDb).not.toHaveBeenCalled();

    // Teacher assigned in class_teachers -> allowed
    const mockLimit = vi.fn().mockResolvedValueOnce([{ classId: 'class-1' }]);
    const mockWhere = vi.fn().mockReturnValue({ limit: mockLimit });
    const mockFrom = vi.fn().mockReturnValue({ where: mockWhere });
    mockGetDb.mockReturnValue({ select: () => ({ from: mockFrom }) });

    mockGetServerSession.mockResolvedValueOnce(
      makeSession('teacher', 'teacher-1'),
    );
    await expect(requireTeacherForClass('class-1')).resolves.toMatchObject({
      user: { id: 'teacher-1', role: 'teacher' },
    });

    // Teacher NOT assigned in class_teachers -> 403
    mockLimit.mockResolvedValueOnce([]);
    mockGetServerSession.mockResolvedValueOnce(
      makeSession('teacher', 'teacher-1'),
    );
    await expect(requireTeacherForClass('class-other')).rejects.toBeInstanceOf(
      ForbiddenError,
    );

    // DB unavailable -> fail-closed 403
    mockGetDb.mockReturnValueOnce(null);
    mockGetServerSession.mockResolvedValueOnce(
      makeSession('teacher', 'teacher-1'),
    );
    await expect(requireTeacherForClass('class-1')).rejects.toBeInstanceOf(
      ForbiddenError,
    );

    // DB query throws -> fail-closed 403
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockLimit.mockRejectedValueOnce(new Error('connection lost'));
    mockGetServerSession.mockResolvedValueOnce(
      makeSession('teacher', 'teacher-1'),
    );
    await expect(requireTeacherForClass('class-1')).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    errSpy.mockRestore();
  });
});

describe('/api/teacher/classes routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('GET /api/teacher/classes enforces role scoping and hides assignable teachers from teachers', async () => {
    const { GET } = await import('@/app/api/teacher/classes/route');

    mockGetServerSession.mockResolvedValueOnce(null);
    const guestRes = await GET();
    expect(guestRes.status).toBe(401);
    expect(guestRes.headers.get('cache-control')).toBe('no-store');

    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    const studentRes = await GET();
    expect(studentRes.status).toBe(403);

    const assignedClass = makeSampleClass();
    const listSpy = vi
      .spyOn(classQueries, 'listClassesForUser')
      .mockResolvedValue({ status: 'ok', classes: [assignedClass] });
    const coursesSpy = vi
      .spyOn(courseQueries, 'getCourses')
      .mockResolvedValue([...CANONICAL_COURSES]);
    const teachersSpy = vi
      .spyOn(classQueries, 'listAssignableTeachers')
      .mockResolvedValue([
        {
          id: 'teacher-1',
          name: 'Teacher One',
          email: 't1@example.com',
          username: 'teacher_1',
        },
      ]);

    mockGetServerSession.mockResolvedValueOnce(
      makeSession('teacher', 'teacher-1'),
    );
    const teacherRes = await GET();
    expect(teacherRes.status).toBe(200);
    expect(teacherRes.headers.get('cache-control')).toBe('no-store');
    expect(listSpy).toHaveBeenCalledWith({ id: 'teacher-1', role: 'teacher' });
    expect(coursesSpy).toHaveBeenCalled();
    expect(teachersSpy).not.toHaveBeenCalled();
    expect(await teacherRes.json()).toEqual({
      classes: [assignedClass],
      courses: CANONICAL_COURSES,
      availableTeachers: [],
      canManage: false,
    });

    mockGetServerSession.mockResolvedValueOnce(makeSession('admin', 'admin-1'));
    const adminRes = await GET();
    expect(adminRes.status).toBe(200);
    expect(teachersSpy).toHaveBeenCalledTimes(1);
    const adminBody = (await adminRes.json()) as {
      canManage: boolean;
      availableTeachers: unknown[];
    };
    expect(adminBody.canManage).toBe(true);
    expect(adminBody.availableTeachers).toHaveLength(1);
  });

  it('POST /api/teacher/classes enforces origin/admin role, validates input, handles 409 conflicts, and returns 201', async () => {
    const { POST } = await import('@/app/api/teacher/classes/route');

    const badOrigin = await POST(
      new Request('http://localhost:3500/api/teacher/classes', {
        method: 'POST',
        headers: { origin: 'https://evil.example' },
        body: JSON.stringify({}),
      }),
    );
    expect(badOrigin.status).toBe(403);

    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    const teacherRes = await POST(
      new Request('http://localhost:3500/api/teacher/classes', {
        method: 'POST',
        body: JSON.stringify({
          courseId: 'course-ck1',
          code: 'CK1-51',
          name: 'Class 51',
        }),
      }),
    );
    expect(teacherRes.status).toBe(403);

    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const invalidRes = await POST(
      new Request('http://localhost:3500/api/teacher/classes', {
        method: 'POST',
        body: JSON.stringify({
          courseId: 'course-ck1',
          code: 'bad code!',
          name: 'A',
        }),
      }),
    );
    expect(invalidRes.status).toBe(400);

    const createSpy = vi.spyOn(classQueries, 'createClassRecord');
    createSpy.mockResolvedValueOnce({
      ok: false,
      status: 409,
      code: 'CLASS_CODE_TAKEN',
    });

    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const conflictRes = await POST(
      new Request('http://localhost:3500/api/teacher/classes', {
        method: 'POST',
        body: JSON.stringify({
          courseId: 'course-ck1',
          code: 'ck1-51',
          name: 'Tiếng Anh Cơ bản 1 - K51',
        }),
      }),
    );
    expect(conflictRes.status).toBe(409);
    expect(await conflictRes.json()).toEqual({ error: 'CLASS_CODE_TAKEN' });

    const created = makeSampleClass();
    createSpy.mockResolvedValueOnce({ ok: true, data: created });
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const okRes = await POST(
      new Request('http://localhost:3500/api/teacher/classes', {
        method: 'POST',
        body: JSON.stringify({
          courseId: 'course-ck1',
          code: 'ck1-51',
          name: 'Tiếng Anh Cơ bản 1 - K51',
          aiDailyQuota: 8,
          teacherIds: ['teacher-1'],
        }),
      }),
    );
    expect(okRes.status).toBe(201);
    expect(okRes.headers.get('cache-control')).toBe('no-store');
    expect(createSpy).toHaveBeenLastCalledWith({
      courseId: 'course-ck1',
      code: 'CK1-51',
      name: 'Tiếng Anh Cơ bản 1 - K51',
      term: '',
      aiDailyQuota: 8,
      isActive: true,
      joinCode: undefined,
      teacherIds: ['teacher-1'],
    });
    expect(await okRes.json()).toEqual({ class: created });
  });

  it('GET and PATCH /api/teacher/classes/[classId] enforce per-class teacher scope and admin updates', async () => {
    const { GET, PATCH } = await import(
      '@/app/api/teacher/classes/[classId]/route'
    );

    const assignCheckSpy = vi
      .spyOn(classQueries, 'isTeacherAssignedToClassInDb')
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);

    // Unassigned teacher -> 403
    mockGetServerSession.mockResolvedValueOnce(
      makeSession('teacher', 'teacher-1'),
    );
    const forbiddenGet = await GET(
      new Request('http://localhost:3500/api/teacher/classes/class-other'),
      { params: Promise.resolve({ classId: 'class-other' }) },
    );
    expect(forbiddenGet.status).toBe(403);

    // Assigned teacher -> 200 without email leak
    const detailSpy = vi
      .spyOn(classQueries, 'getClassDetailById')
      .mockResolvedValueOnce({ status: 'ok', classItem: makeSampleClass() });
    mockGetServerSession.mockResolvedValueOnce(
      makeSession('teacher', 'teacher-1'),
    );
    const okGet = await GET(
      new Request('http://localhost:3500/api/teacher/classes/class-ck1-51'),
      { params: Promise.resolve({ classId: 'class-ck1-51' }) },
    );
    expect(okGet.status).toBe(200);
    expect(assignCheckSpy).toHaveBeenCalledTimes(2);
    expect(detailSpy).toHaveBeenCalledWith('class-ck1-51', {
      includeTeacherEmail: false,
    });

    // Teacher cannot PATCH -> 403
    mockGetServerSession.mockResolvedValueOnce(
      makeSession('teacher', 'teacher-1'),
    );
    const forbiddenPatch = await PATCH(
      new Request('http://localhost:3500/api/teacher/classes/class-ck1-51', {
        method: 'PATCH',
        body: JSON.stringify({ rotateJoinCode: true }),
      }),
      { params: Promise.resolve({ classId: 'class-ck1-51' }) },
    );
    expect(forbiddenPatch.status).toBe(403);

    // Admin PATCH rotates joinCode -> 200
    const rotated = makeSampleClass({ joinCode: 'WXYZ-9876' });
    const updateSpy = vi
      .spyOn(classQueries, 'updateClassRecord')
      .mockResolvedValueOnce({ ok: true, data: rotated });
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const okPatch = await PATCH(
      new Request('http://localhost:3500/api/teacher/classes/class-ck1-51', {
        method: 'PATCH',
        body: JSON.stringify({ rotateJoinCode: true, aiDailyQuota: 10 }),
      }),
      { params: Promise.resolve({ classId: 'class-ck1-51' }) },
    );
    expect(okPatch.status).toBe(200);
    expect(updateSpy).toHaveBeenCalledWith('class-ck1-51', {
      rotateJoinCode: true,
      aiDailyQuota: 10,
    });
    expect(await okPatch.json()).toEqual({ class: rotated });
  });

  it('POST and DELETE /api/teacher/classes/[classId]/teachers manage class_teachers for admins only', async () => {
    const { POST, DELETE } = await import(
      '@/app/api/teacher/classes/[classId]/teachers/route'
    );

    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    const teacherPost = await POST(
      new Request(
        'http://localhost:3500/api/teacher/classes/class-ck1-51/teachers',
        {
          method: 'POST',
          body: JSON.stringify({ teacherId: 'teacher-2' }),
        },
      ),
      { params: Promise.resolve({ classId: 'class-ck1-51' }) },
    );
    expect(teacherPost.status).toBe(403);

    const updatedWithTeacher = makeSampleClass({
      teachers: [
        {
          id: 'teacher-1',
          name: 'Teacher One',
          username: 'teacher_1',
          assignedAt: '2026-11-30T08:00:00.000Z',
        },
        {
          id: 'teacher-2',
          name: 'Teacher Two',
          username: 'teacher_2',
          assignedAt: '2026-11-30T08:05:00.000Z',
        },
      ],
    });
    const assignSpy = vi
      .spyOn(classQueries, 'assignTeacherToClass')
      .mockResolvedValueOnce({ ok: true, data: updatedWithTeacher });

    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const adminPost = await POST(
      new Request(
        'http://localhost:3500/api/teacher/classes/class-ck1-51/teachers',
        {
          method: 'POST',
          body: JSON.stringify({ teacherId: 'teacher-2' }),
        },
      ),
      { params: Promise.resolve({ classId: 'class-ck1-51' }) },
    );
    expect(adminPost.status).toBe(200);
    expect(assignSpy).toHaveBeenCalledWith('class-ck1-51', 'teacher-2');
    expect(await adminPost.json()).toEqual({ class: updatedWithTeacher });

    const removeSpy = vi
      .spyOn(classQueries, 'removeTeacherFromClass')
      .mockResolvedValueOnce({ ok: true, data: makeSampleClass() });

    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const missingQuery = await DELETE(
      new Request(
        'http://localhost:3500/api/teacher/classes/class-ck1-51/teachers',
        { method: 'DELETE' },
      ),
      { params: Promise.resolve({ classId: 'class-ck1-51' }) },
    );
    expect(missingQuery.status).toBe(400);

    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const adminDelete = await DELETE(
      new Request(
        'http://localhost:3500/api/teacher/classes/class-ck1-51/teachers?teacherId=teacher-2',
        { method: 'DELETE' },
      ),
      { params: Promise.resolve({ classId: 'class-ck1-51' }) },
    );
    expect(adminDelete.status).toBe(200);
    expect(removeSpy).toHaveBeenCalledWith('class-ck1-51', 'teacher-2');
  });
});
