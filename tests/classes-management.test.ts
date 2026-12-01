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
      updateClassSchema.safeParse({
        joinCode: 'ABCD-2345',
        rotateJoinCode: true,
      }).success,
    ).toBe(false);
    expect(
      updateClassSchema.parse({ rotateJoinCode: true, aiDailyQuota: 10 }),
    ).toEqual({ rotateJoinCode: true, aiDailyQuota: 10 });

    // JOIN_CODE_REGEX rejects all-hyphen or leading/trailing hyphen codes
    expect(JOIN_CODE_REGEX.test('----')).toBe(false);
    expect(JOIN_CODE_REGEX.test('-AB1')).toBe(false);
    expect(JOIN_CODE_REGEX.test('AB1-')).toBe(false);
    expect(JOIN_CODE_REGEX.test('CK1-51')).toBe(true);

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

  it('enforces CSRF Origin checks on PATCH/POST/DELETE, admin-only on DELETE, and HTTP error/admin branches', async () => {
    const { GET: listGet } = await import('@/app/api/teacher/classes/route');
    const { GET: detailGet, PATCH } = await import(
      '@/app/api/teacher/classes/[classId]/route'
    );
    const { POST: teacherPost, DELETE: teacherDelete } = await import(
      '@/app/api/teacher/classes/[classId]/teachers/route'
    );

    // CSRF Origin checks on PATCH, POST .../teachers, DELETE .../teachers
    const evilPatch = await PATCH(
      new Request('http://localhost:3500/api/teacher/classes/class-1', {
        method: 'PATCH',
        headers: { origin: 'https://evil.example' },
        body: JSON.stringify({ aiDailyQuota: 5 }),
      }),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(evilPatch.status).toBe(403);
    expect(evilPatch.headers.get('cache-control')).toBe('no-store');
    expect(await evilPatch.json()).toEqual({ error: 'FORBIDDEN_ORIGIN' });

    const evilAssign = await teacherPost(
      new Request('http://localhost:3500/api/teacher/classes/class-1/teachers', {
        method: 'POST',
        headers: { origin: 'https://evil.example' },
        body: JSON.stringify({ teacherId: 'teacher-2' }),
      }),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(evilAssign.status).toBe(403);
    expect(await evilAssign.json()).toEqual({ error: 'FORBIDDEN_ORIGIN' });

    const evilDelete = await teacherDelete(
      new Request(
        'http://localhost:3500/api/teacher/classes/class-1/teachers?teacherId=teacher-2',
        {
          method: 'DELETE',
          headers: { origin: 'https://evil.example' },
        },
      ),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(evilDelete.status).toBe(403);
    expect(await evilDelete.json()).toEqual({ error: 'FORBIDDEN_ORIGIN' });

    // DELETE .../teachers rejects guest (401), student (403), and teacher (403)
    mockGetServerSession.mockResolvedValueOnce(null);
    const guestDelete = await teacherDelete(
      new Request(
        'http://localhost:3500/api/teacher/classes/class-1/teachers?teacherId=teacher-2',
        { method: 'DELETE' },
      ),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(guestDelete.status).toBe(401);

    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    const studentDelete = await teacherDelete(
      new Request(
        'http://localhost:3500/api/teacher/classes/class-1/teachers?teacherId=teacher-2',
        { method: 'DELETE' },
      ),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(studentDelete.status).toBe(403);

    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    const unauthTeacherDelete = await teacherDelete(
      new Request(
        'http://localhost:3500/api/teacher/classes/class-1/teachers?teacherId=teacher-2',
        { method: 'DELETE' },
      ),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(unauthTeacherDelete.status).toBe(403);

    // GET /api/teacher/classes -> 503 when listClassesForUser returns error
    vi.spyOn(classQueries, 'listClassesForUser').mockResolvedValueOnce({
      status: 'error',
    });
    vi.spyOn(classQueries, 'listAssignableTeachers').mockResolvedValueOnce([]);
    vi.spyOn(courseQueries, 'getCourses').mockResolvedValue([...CANONICAL_COURSES]);
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const listErrRes = await listGet();
    expect(listErrRes.status).toBe(503);
    expect(listErrRes.headers.get('cache-control')).toBe('no-store');
    expect(await listErrRes.json()).toEqual({ error: 'DATABASE_UNAVAILABLE' });

    // GET /api/teacher/classes/[classId] admin branches: 200 with includeTeacherEmail=true, 404, 503
    const detailSpy = vi
      .spyOn(classQueries, 'getClassDetailById')
      .mockResolvedValueOnce({ status: 'ok', classItem: makeSampleClass() })
      .mockResolvedValueOnce({ status: 'ok', classItem: null })
      .mockResolvedValueOnce({ status: 'error' });

    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const adminDetailOk = await detailGet(
      new Request('http://localhost:3500/api/teacher/classes/class-ck1-51'),
      { params: Promise.resolve({ classId: 'class-ck1-51' }) },
    );
    expect(adminDetailOk.status).toBe(200);
    expect(detailSpy).toHaveBeenNthCalledWith(1, 'class-ck1-51', {
      includeTeacherEmail: true,
    });

    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const adminDetail404 = await detailGet(
      new Request('http://localhost:3500/api/teacher/classes/missing-id'),
      { params: Promise.resolve({ classId: 'missing-id' }) },
    );
    expect(adminDetail404.status).toBe(404);
    expect(await adminDetail404.json()).toEqual({ error: 'CLASS_NOT_FOUND' });

    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const adminDetail503 = await detailGet(
      new Request('http://localhost:3500/api/teacher/classes/class-ck1-51'),
      { params: Promise.resolve({ classId: 'class-ck1-51' }) },
    );
    expect(adminDetail503.status).toBe(503);
    expect(await adminDetail503.json()).toEqual({
      error: 'DATABASE_UNAVAILABLE',
    });

    // PATCH validation errors (INVALID_JSON, conflicting joinCode+rotateJoinCode) & !result.ok propagation
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const badPatchJson = await PATCH(
      new Request('http://localhost:3500/api/teacher/classes/class-ck1-51', {
        method: 'PATCH',
        body: '{invalid',
      }),
      { params: Promise.resolve({ classId: 'class-ck1-51' }) },
    );
    expect(badPatchJson.status).toBe(400);
    expect(await badPatchJson.json()).toEqual({ error: 'INVALID_JSON' });

    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const conflictPatchBody = await PATCH(
      new Request('http://localhost:3500/api/teacher/classes/class-ck1-51', {
        method: 'PATCH',
        body: JSON.stringify({
          joinCode: 'ABCD-2345',
          rotateJoinCode: true,
        }),
      }),
      { params: Promise.resolve({ classId: 'class-ck1-51' }) },
    );
    expect(conflictPatchBody.status).toBe(400);
    expect((await conflictPatchBody.json()).error).toBe('VALIDATION_ERROR');

    vi.spyOn(classQueries, 'updateClassRecord').mockResolvedValueOnce({
      ok: false,
      status: 409,
      code: 'JOIN_CODE_TAKEN',
    });
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const patch409 = await PATCH(
      new Request('http://localhost:3500/api/teacher/classes/class-ck1-51', {
        method: 'PATCH',
        body: JSON.stringify({ joinCode: 'TAKN-9999' }),
      }),
      { params: Promise.resolve({ classId: 'class-ck1-51' }) },
    );
    expect(patch409.status).toBe(409);
    expect(await patch409.json()).toEqual({ error: 'JOIN_CODE_TAKEN' });

    // POST/DELETE .../teachers error propagation (400 INVALID_JSON, 400 VALIDATION_ERROR, 400 INVALID_TEACHER, 404 CLASS_NOT_FOUND)
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const badAssignJson = await teacherPost(
      new Request('http://localhost:3500/api/teacher/classes/class-1/teachers', {
        method: 'POST',
        body: '{bad',
      }),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(badAssignJson.status).toBe(400);

    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const badAssignValidation = await teacherPost(
      new Request('http://localhost:3500/api/teacher/classes/class-1/teachers', {
        method: 'POST',
        body: JSON.stringify({ teacherId: '   ' }),
      }),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(badAssignValidation.status).toBe(400);

    vi.spyOn(classQueries, 'assignTeacherToClass').mockResolvedValueOnce({
      ok: false,
      status: 400,
      code: 'INVALID_TEACHER',
    });
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const invalidTeacherRes = await teacherPost(
      new Request('http://localhost:3500/api/teacher/classes/class-1/teachers', {
        method: 'POST',
        body: JSON.stringify({ teacherId: 'student-1' }),
      }),
      { params: Promise.resolve({ classId: 'class-1' }) },
    );
    expect(invalidTeacherRes.status).toBe(400);
    expect(await invalidTeacherRes.json()).toEqual({
      error: 'INVALID_TEACHER',
    });

    vi.spyOn(classQueries, 'removeTeacherFromClass').mockResolvedValueOnce({
      ok: false,
      status: 404,
      code: 'CLASS_NOT_FOUND',
    });
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const missingClassDelete = await teacherDelete(
      new Request(
        'http://localhost:3500/api/teacher/classes/missing/teachers?teacherId=teacher-1',
        { method: 'DELETE' },
      ),
      { params: Promise.resolve({ classId: 'missing' }) },
    );
    expect(missingClassDelete.status).toBe(404);
    expect(await missingClassDelete.json()).toEqual({
      error: 'CLASS_NOT_FOUND',
    });
  });
});

describe('Class DB queries and mutations (direct execution with mockGetDb)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function createDbMock(options: {
    selectSteps?: Array<() => Promise<unknown>>;
    onTransaction?: (tx: {
      insert: (table: unknown) => { values: (payload: unknown) => Promise<void> };
    }) => Promise<void>;
    onUpdate?: (values: unknown) => Promise<unknown>;
    onInsertValues?: (payload: unknown) => {
      onConflictDoNothing: () => Promise<void>;
    };
    onDeleteWhere?: () => Promise<void>;
  }) {
    const selectQueue = [...(options.selectSteps ?? [])];
    const joinCounts: number[] = [];

    const dbMock = {
      select: () => {
        const callIdx = joinCounts.length;
        joinCounts.push(0);
        const step = selectQueue.shift() ?? (async () => []);
        const chain = {
          from: () => chain,
          innerJoin: () => {
            joinCounts[callIdx] += 1;
            return chain;
          },
          where: () => chain,
          orderBy: () => chain,
          limit: () => chain,
          then: (
            onFulfilled?: (value: unknown) => unknown,
            onRejected?: (reason: unknown) => unknown,
          ) => step().then(onFulfilled, onRejected),
        };
        return chain;
      },
      transaction: async (
        fn: (tx: {
          insert: (table: unknown) => {
            values: (payload: unknown) => Promise<void>;
          };
        }) => Promise<void>,
      ) => {
        if (options.onTransaction) {
          return options.onTransaction({
            insert: () => ({ values: async () => {} }),
          });
        }
        return fn({
          insert: () => ({ values: async () => {} }),
        });
      },
      update: () => ({
        set: (values: unknown) => ({
          where: () => ({
            returning: () =>
              options.onUpdate ? options.onUpdate(values) : Promise.resolve([]),
          }),
        }),
      }),
      insert: () => ({
        values: (payload: unknown) =>
          options.onInsertValues
            ? options.onInsertValues(payload)
            : { onConflictDoNothing: async () => {} },
      }),
      delete: () => ({
        where: () =>
          options.onDeleteWhere ? options.onDeleteWhere() : Promise.resolve(),
      }),
    };

    return { dbMock, joinCounts };
  }

  const rawClassRow = {
    id: 'class-1',
    courseId: 'course-ck1',
    courseSlug: 'ck1',
    courseTitleVi: 'Tiếng Anh Cơ bản 1 (CK1)',
    courseTitleEn: 'General English 1 (CK1)',
    code: 'CK1-51',
    name: 'Tiếng Anh Cơ bản 1 - K51',
    joinCode: 'ABCD-2345',
    term: 'HK1',
    aiDailyQuota: 5,
    isActive: true,
    createdAt: new Date('2026-11-30T08:00:00.000Z'),
    updatedAt: new Date('2026-11-30T08:00:00.000Z'),
  };

  const rawTeacherRow = {
    classId: 'class-1',
    teacherId: 'teacher-1',
    name: 'Teacher One',
    username: 'teacher_1',
    email: 'teacher1@example.com',
    assignedAt: new Date('2026-11-30T08:00:00.000Z'),
  };

  it('executes listClassesForUser, getClassDetailById, and listAssignableTeachers with role scoping and PII filtering', async () => {
    // Missing DB -> error / []
    mockGetDb.mockReturnValueOnce(null);
    await expect(
      classQueries.listClassesForUser({ id: 'teacher-1', role: 'teacher' }),
    ).resolves.toEqual({ status: 'error' });

    mockGetDb.mockReturnValueOnce(null);
    await expect(classQueries.getClassDetailById('class-1')).resolves.toEqual({
      status: 'error',
    });

    mockGetDb.mockReturnValueOnce(null);
    await expect(classQueries.listAssignableTeachers()).resolves.toEqual([]);

    // Teacher list: 2 innerJoins (courses + class_teachers) and strips teacher email PII
    const teacherListMock = createDbMock({
      selectSteps: [async () => [rawClassRow], async () => [rawTeacherRow]],
    });
    mockGetDb.mockReturnValue(teacherListMock.dbMock);
    const teacherRes = await classQueries.listClassesForUser({
      id: 'teacher-1',
      role: 'teacher',
    });
    expect(teacherListMock.joinCounts).toEqual([2, 1]);
    expect(teacherRes.status).toBe('ok');
    if (teacherRes.status === 'ok') {
      expect(teacherRes.classes).toHaveLength(1);
      expect(teacherRes.classes[0].teachers[0]).not.toHaveProperty('email');
    }

    // Admin list: 1 innerJoin (courses only) and includes teacher email
    const adminListMock = createDbMock({
      selectSteps: [async () => [rawClassRow], async () => [rawTeacherRow]],
    });
    mockGetDb.mockReturnValue(adminListMock.dbMock);
    const adminRes = await classQueries.listClassesForUser({
      id: 'admin-1',
      role: 'admin',
    });
    expect(adminListMock.joinCounts).toEqual([1, 1]);
    expect(adminRes.status).toBe('ok');
    if (adminRes.status === 'ok') {
      expect(adminRes.classes[0].teachers[0].email).toBe(
        'teacher1@example.com',
      );
    }

    // getClassDetailById: blank id, not found, includeTeacherEmail=false vs true, DB throw
    await expect(classQueries.getClassDetailById('   ')).resolves.toEqual({
      status: 'ok',
      classItem: null,
    });

    mockGetDb.mockReturnValue(
      createDbMock({ selectSteps: [async () => []] }).dbMock,
    );
    await expect(classQueries.getClassDetailById('missing')).resolves.toEqual({
      status: 'ok',
      classItem: null,
    });

    mockGetDb.mockReturnValue(
      createDbMock({
        selectSteps: [async () => [rawClassRow], async () => [rawTeacherRow]],
      }).dbMock,
    );
    const detailNoEmail = await classQueries.getClassDetailById('class-1', {
      includeTeacherEmail: false,
    });
    expect(detailNoEmail.status).toBe('ok');
    if (detailNoEmail.status === 'ok') {
      expect(detailNoEmail.classItem?.teachers[0]).not.toHaveProperty('email');
    }

    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockGetDb.mockReturnValue(
      createDbMock({
        selectSteps: [
          async () => {
            throw new Error('read failure');
          },
        ],
      }).dbMock,
    );
    await expect(classQueries.getClassDetailById('class-1')).resolves.toEqual({
      status: 'error',
    });

    // listAssignableTeachers returns rows and falls back to [] on DB throw
    mockGetDb.mockReturnValue(
      createDbMock({
        selectSteps: [
          async () => [
            {
              id: 'teacher-1',
              name: 'Teacher One',
              email: 'teacher1@example.com',
              username: null,
            },
          ],
        ],
      }).dbMock,
    );
    await expect(classQueries.listAssignableTeachers()).resolves.toEqual([
      {
        id: 'teacher-1',
        name: 'Teacher One',
        email: 'teacher1@example.com',
        username: null,
      },
    ]);

    mockGetDb.mockReturnValue(
      createDbMock({
        selectSteps: [
          async () => {
            throw new Error('teacher list failure');
          },
        ],
      }).dbMock,
    );
    await expect(classQueries.listAssignableTeachers()).resolves.toEqual([]);
    errSpy.mockRestore();
  });

  it('executes createClassRecord and updateClassRecord with validation, transactions, and join code collision retries', async () => {
    mockGetDb.mockReturnValueOnce(null);
    await expect(
      classQueries.createClassRecord({
        courseId: 'course-ck1',
        code: 'CK1-51',
        name: 'Class 51',
        term: '',
        aiDailyQuota: 5,
        isActive: true,
        joinCode: undefined,
        teacherIds: [],
      }),
    ).resolves.toEqual({
      ok: false,
      status: 503,
      code: 'DATABASE_UNAVAILABLE',
    });

    // Missing course -> 400 COURSE_NOT_FOUND
    mockGetDb.mockReturnValue(
      createDbMock({ selectSteps: [async () => []] }).dbMock,
    );
    await expect(
      classQueries.createClassRecord({
        courseId: 'missing-course',
        code: 'CK1-51',
        name: 'Class 51',
        term: '',
        aiDailyQuota: 5,
        isActive: true,
        joinCode: undefined,
        teacherIds: [],
      }),
    ).resolves.toEqual({
      ok: false,
      status: 400,
      code: 'COURSE_NOT_FOUND',
    });

    // Invalid teacherIds -> 400 INVALID_TEACHER
    mockGetDb.mockReturnValue(
      createDbMock({
        selectSteps: [async () => [{ id: 'course-ck1' }], async () => []],
      }).dbMock,
    );
    await expect(
      classQueries.createClassRecord({
        courseId: 'course-ck1',
        code: 'CK1-51',
        name: 'Class 51',
        term: '',
        aiDailyQuota: 5,
        isActive: true,
        joinCode: undefined,
        teacherIds: ['student-1'],
      }),
    ).resolves.toEqual({
      ok: false,
      status: 400,
      code: 'INVALID_TEACHER',
    });

    // Auto joinCode collision (23505 classes_join_code_unique) retries and succeeds inside transaction
    const insertedTables: unknown[] = [];
    let txAttempt = 0;
    const retryMock = createDbMock({
      selectSteps: [
        async () => [{ id: 'course-ck1' }],
        async () => [{ id: 'teacher-1' }],
        async () => [rawClassRow],
        async () => [rawTeacherRow],
      ],
    });
    retryMock.dbMock.transaction = async (fn) => {
      txAttempt += 1;
      if (txAttempt === 1) {
        throw {
          cause: { code: '23505', constraint: 'classes_join_code_unique' },
        };
      }
      return fn({
        insert: (table: unknown) => ({
          values: async () => {
            insertedTables.push(table);
          },
        }),
      });
    };
    mockGetDb.mockReturnValue(retryMock.dbMock);
    const createOk = await classQueries.createClassRecord({
      courseId: 'course-ck1',
      code: 'CK1-51',
      name: 'Tiếng Anh Cơ bản 1 - K51',
      term: 'HK1',
      aiDailyQuota: 5,
      isActive: true,
      joinCode: undefined,
      teacherIds: ['teacher-1'],
    });
    expect(txAttempt).toBe(2);
    expect(insertedTables).toHaveLength(2);
    expect(createOk.ok).toBe(true);

    // Duplicate class code -> immediate 409 CLASS_CODE_TAKEN without retry
    let codeConflictAttempts = 0;
    const codeConflictMock = createDbMock({
      selectSteps: [async () => [{ id: 'course-ck1' }]],
    });
    codeConflictMock.dbMock.transaction = async () => {
      codeConflictAttempts += 1;
      throw { cause: { code: '23505', constraint: 'classes_code_unique' } };
    };
    mockGetDb.mockReturnValue(codeConflictMock.dbMock);
    await expect(
      classQueries.createClassRecord({
        courseId: 'course-ck1',
        code: 'CK1-51',
        name: 'Class 51',
        term: '',
        aiDailyQuota: 5,
        isActive: true,
        joinCode: undefined,
        teacherIds: [],
      }),
    ).resolves.toEqual({
      ok: false,
      status: 409,
      code: 'CLASS_CODE_TAKEN',
    });
    expect(codeConflictAttempts).toBe(1);

    // updateClassRecord: 404 CLASS_NOT_FOUND
    mockGetDb.mockReturnValue(
      createDbMock({ selectSteps: [async () => []] }).dbMock,
    );
    await expect(
      classQueries.updateClassRecord('missing', { isActive: false }),
    ).resolves.toEqual({
      ok: false,
      status: 404,
      code: 'CLASS_NOT_FOUND',
    });

    // updateClassRecord: 400 COURSE_NOT_FOUND
    mockGetDb.mockReturnValue(
      createDbMock({
        selectSteps: [
          async () => [{ id: 'class-1', joinCode: 'ABCD-2345' }],
          async () => [],
        ],
      }).dbMock,
    );
    await expect(
      classQueries.updateClassRecord('class-1', { courseId: 'bad-course' }),
    ).resolves.toEqual({
      ok: false,
      status: 400,
      code: 'COURSE_NOT_FOUND',
    });

    // updateClassRecord: rotateJoinCode retries on 23505 and updates selective fields
    let updateAttempt = 0;
    const capturedUpdates: Array<Record<string, unknown>> = [];
    const rotateMock = createDbMock({
      selectSteps: [
        async () => [{ id: 'class-1', joinCode: 'ABCD-2345' }],
        async () => [{ ...rawClassRow, isActive: false, aiDailyQuota: 12 }],
        async () => [rawTeacherRow],
      ],
      onUpdate: async (values) => {
        updateAttempt += 1;
        capturedUpdates.push(values as Record<string, unknown>);
        if (updateAttempt === 1) {
          throw {
            cause: { code: '23505', constraint: 'classes_join_code_unique' },
          };
        }
        return [{ id: 'class-1' }];
      },
    });
    mockGetDb.mockReturnValue(rotateMock.dbMock);
    const updateOk = await classQueries.updateClassRecord('class-1', {
      rotateJoinCode: true,
      isActive: false,
      aiDailyQuota: 12,
    });
    expect(updateAttempt).toBe(2);
    expect(capturedUpdates[1]).toMatchObject({
      isActive: false,
      aiDailyQuota: 12,
    });
    expect(capturedUpdates[1].joinCode).not.toBe('ABCD-2345');
    expect(updateOk.ok).toBe(true);
  });

  it('executes assignTeacherToClass and removeTeacherFromClass with DB checks and idempotency', async () => {
    // assignTeacherToClass: 404 CLASS_NOT_FOUND
    mockGetDb.mockReturnValue(
      createDbMock({ selectSteps: [async () => []] }).dbMock,
    );
    await expect(
      classQueries.assignTeacherToClass('missing', 'teacher-1'),
    ).resolves.toEqual({
      ok: false,
      status: 404,
      code: 'CLASS_NOT_FOUND',
    });

    // assignTeacherToClass: 400 INVALID_TEACHER (user not teacher or missing)
    mockGetDb.mockReturnValue(
      createDbMock({
        selectSteps: [async () => [{ id: 'class-1' }], async () => []],
      }).dbMock,
    );
    await expect(
      classQueries.assignTeacherToClass('class-1', 'student-1'),
    ).resolves.toEqual({
      ok: false,
      status: 400,
      code: 'INVALID_TEACHER',
    });

    // assignTeacherToClass: uses onConflictDoNothing and returns updated class
    const onConflictSpy = vi.fn().mockResolvedValue(undefined);
    const assignMock = createDbMock({
      selectSteps: [
        async () => [{ id: 'class-1' }],
        async () => [{ id: 'teacher-1' }],
        async () => [rawClassRow],
        async () => [rawTeacherRow],
      ],
      onInsertValues: () => ({ onConflictDoNothing: onConflictSpy }),
    });
    mockGetDb.mockReturnValue(assignMock.dbMock);
    const assignedRes = await classQueries.assignTeacherToClass(
      'class-1',
      'teacher-1',
    );
    expect(onConflictSpy).toHaveBeenCalledTimes(1);
    expect(assignedRes.ok).toBe(true);

    // removeTeacherFromClass: 404 CLASS_NOT_FOUND
    mockGetDb.mockReturnValue(
      createDbMock({ selectSteps: [async () => []] }).dbMock,
    );
    await expect(
      classQueries.removeTeacherFromClass('missing', 'teacher-1'),
    ).resolves.toEqual({
      ok: false,
      status: 404,
      code: 'CLASS_NOT_FOUND',
    });

    // removeTeacherFromClass: deletes and returns updated class
    const deleteWhereSpy = vi.fn().mockResolvedValue(undefined);
    const removeMock = createDbMock({
      selectSteps: [
        async () => [{ id: 'class-1' }],
        async () => [rawClassRow],
        async () => [],
      ],
      onDeleteWhere: deleteWhereSpy,
    });
    mockGetDb.mockReturnValue(removeMock.dbMock);
    const removedRes = await classQueries.removeTeacherFromClass(
      'class-1',
      'teacher-1',
    );
    expect(deleteWhereSpy).toHaveBeenCalledTimes(1);
    expect(removedRes.ok).toBe(true);
    if (removedRes.ok) {
      expect(removedRes.data.teachers).toEqual([]);
    }
  });
});
