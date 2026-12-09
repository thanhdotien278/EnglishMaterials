import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminPreviewRole } from '@/lib/admin-preview-shared';
import type { AppSession } from '@/lib/auth';
import {
  LEGACY_BASE_URL,
  LEGACY_RESOURCES,
  projectResourcesForViewer,
} from '@/lib/courses/legacy-resources';
import {
  projectLessonsForViewer,
  type LessonOpenLookupResult,
  type LessonRecord,
} from '@/lib/lessons/queries';
import {
  buildLessonOpenPath,
  isProtectedLessonOpenPath,
  projectClientLessonUrl,
} from '@/lib/lessons/validation';

const mockGetServerSession = vi.fn<() => Promise<AppSession | null>>();
const mockGetAdminPreviewRole =
  vi.fn<(session: AppSession | null) => Promise<AdminPreviewRole | null>>();
const mockGetLessonForOpenById =
  vi.fn<(lessonId: string) => Promise<LessonOpenLookupResult>>();
const mockGetCourseHubViewerScope = vi.fn();

vi.mock('@/lib/auth', () => ({
  getServerSession: () => mockGetServerSession(),
}));

vi.mock('@/lib/admin-preview', async () => {
  const actual = await vi.importActual<typeof import('@/lib/admin-preview')>(
    '@/lib/admin-preview',
  );
  return {
    ...actual,
    getAdminPreviewRole: (session: AppSession | null) =>
      mockGetAdminPreviewRole(session),
  };
});

vi.mock('@/lib/lessons/queries', async () => {
  const actual = await vi.importActual<typeof import('@/lib/lessons/queries')>(
    '@/lib/lessons/queries',
  );
  return {
    ...actual,
    getLessonForOpenById: (lessonId: string) =>
      mockGetLessonForOpenById(lessonId),
  };
});

vi.mock('@/lib/courses/queries', async () => {
  const actual = await vi.importActual<typeof import('@/lib/courses/queries')>(
    '@/lib/courses/queries',
  );
  return {
    ...actual,
    getCourseHubViewerScope: (session: AppSession | null) =>
      mockGetCourseHubViewerScope(session),
  };
});

const SAMPLE_PRIVATE_LESSON: LessonRecord = {
  id: 'les-secret-ck1',
  courseId: 'course-ck1',
  courseSlug: 'ck1',
  slug: 'ck1-secret-unit',
  type: 'lesson',
  title: 'CK1 Secret Unit',
  description: 'Restricted to CK1 students',
  unit: 'Unit 1',
  url: 'https://secret-origin.example.com/lessons/ck1-unit-1.html',
  accessScope: 'course',
  allowedCourseSlugs: [],
  allowedClassIds: [],
  allowedUserIds: [],
  sortOrder: 1,
  isActive: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const SAMPLE_PUBLIC_LESSON: LessonRecord = {
  ...SAMPLE_PRIVATE_LESSON,
  id: 'les-public-guide',
  courseId: 'course-writing',
  courseSlug: 'writing',
  slug: 'public-external-guide',
  url: 'https://public-origin.example.com/writing-guide.html',
  accessScope: 'public',
};

function makeStudentSession(isActive = true): AppSession {
  return {
    user: {
      id: 'stu-1',
      name: 'Student One',
      email: 'student1@example.com',
      username: 'stu_1',
      displayUsername: 'stu_1',
      role: 'student',
      studentCode: 'HV01',
      preferredLang: 'vi',
      mustChangePassword: false,
      isActive,
    },
  };
}

describe('Lesson source_url protection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetAdminPreviewRole.mockResolvedValue(null);
  });

  it('never leaks raw external source_url in client projections while keeping internal routes navigable', () => {
    expect(buildLessonOpenPath('les-1')).toBe('/courses/open/les-1');
    expect(isProtectedLessonOpenPath('/courses/open/les-1')).toBe(true);
    expect(isProtectedLessonOpenPath('/writing/guides/vstep-writing')).toBe(
      false,
    );
    expect(
      projectClientLessonUrl('les-1', 'https://secret.example.com/file.html'),
    ).toBe('/courses/open/les-1');
    expect(
      projectClientLessonUrl('les-2', '/writing/guides/vstep-writing'),
    ).toBe('/writing/guides/vstep-writing');
    expect(projectClientLessonUrl('les-3', 'javascript:alert(1)')).toBeNull();

    const projectedDb = projectLessonsForViewer(
      [SAMPLE_PRIVATE_LESSON, SAMPLE_PUBLIC_LESSON],
      { role: 'student', accessibleCourseSlugs: ['ck1'] },
    );
    const serializedDb = JSON.stringify(projectedDb);
    expect(serializedDb).not.toContain('secret-origin.example.com');
    expect(serializedDb).not.toContain('public-origin.example.com');
    expect(projectedDb[0]?.externalUrl).toBe('/courses/open/les-secret-ck1');
    expect(projectedDb[1]?.externalUrl).toBe('/courses/open/les-public-guide');

    const projectedLegacy = projectResourcesForViewer(LEGACY_RESOURCES, {
      role: 'student',
      accessibleCourseSlugs: ['ck1'],
    });
    expect(JSON.stringify(projectedLegacy)).not.toContain(LEGACY_BASE_URL);
  });

  it('resolves GET /courses/open/[lessonId] with strict RBAC, no fallback for missing DB lessons, and safe redirect headers', async () => {
    const { GET } =
      await import('@/app/(portal)/courses/open/[lessonId]/route');

    // 1. Public lesson redirects for guest with security headers
    mockGetServerSession.mockResolvedValueOnce(null);
    mockGetLessonForOpenById.mockResolvedValueOnce({
      status: 'ok',
      lesson: SAMPLE_PUBLIC_LESSON,
    });
    mockGetCourseHubViewerScope.mockResolvedValueOnce({ role: 'guest' });

    const publicRes = await GET(
      new Request('http://localhost/courses/open/les-public-guide'),
      { params: Promise.resolve({ lessonId: 'les-public-guide' }) },
    );
    expect(publicRes.status).toBe(302);
    expect(publicRes.headers.get('location')).toBe(SAMPLE_PUBLIC_LESSON.url);
    expect(publicRes.headers.get('cache-control')).toBe('no-store');
    expect(publicRes.headers.get('referrer-policy')).toBe('no-referrer');
    expect(publicRes.headers.get('x-robots-tag')).toBe(
      'noindex, nofollow, noarchive',
    );

    // 2. Private lesson rejects guest (401)
    mockGetServerSession.mockResolvedValueOnce(null);
    mockGetLessonForOpenById.mockResolvedValueOnce({
      status: 'ok',
      lesson: SAMPLE_PRIVATE_LESSON,
    });
    mockGetCourseHubViewerScope.mockResolvedValueOnce({ role: 'guest' });

    const guestPrivateRes = await GET(
      new Request('http://localhost/courses/open/les-secret-ck1'),
      { params: Promise.resolve({ lessonId: 'les-secret-ck1' }) },
    );
    expect(guestPrivateRes.status).toBe(401);
    expect(guestPrivateRes.headers.get('location')).toBeNull();

    // 3. Inactive student blocked (403)
    mockGetServerSession.mockResolvedValueOnce(makeStudentSession(false));
    const inactiveRes = await GET(
      new Request('http://localhost/courses/open/les-secret-ck1'),
      { params: Promise.resolve({ lessonId: 'les-secret-ck1' }) },
    );
    expect(inactiveRes.status).toBe(403);

    // 4. Student without matching class blocked (403)
    mockGetServerSession.mockResolvedValueOnce(makeStudentSession(true));
    mockGetLessonForOpenById.mockResolvedValueOnce({
      status: 'ok',
      lesson: SAMPLE_PRIVATE_LESSON,
    });
    mockGetCourseHubViewerScope.mockResolvedValueOnce({
      role: 'student',
      userId: 'stu-1',
      accessibleCourseSlugs: ['ch'],
      accessibleClassIds: [],
    });
    const wrongClassRes = await GET(
      new Request('http://localhost/courses/open/les-secret-ck1'),
      { params: Promise.resolve({ lessonId: 'les-secret-ck1' }) },
    );
    expect(wrongClassRes.status).toBe(403);
    expect(wrongClassRes.headers.get('location')).toBeNull();

    // 5. Enrolled CK1 student receives 302 redirect to source URL
    mockGetServerSession.mockResolvedValueOnce(makeStudentSession(true));
    mockGetLessonForOpenById.mockResolvedValueOnce({
      status: 'ok',
      lesson: SAMPLE_PRIVATE_LESSON,
    });
    mockGetCourseHubViewerScope.mockResolvedValueOnce({
      role: 'student',
      userId: 'stu-1',
      accessibleCourseSlugs: ['ck1'],
      accessibleClassIds: ['class-ck1'],
    });
    const enrolledRes = await GET(
      new Request('http://localhost/courses/open/les-secret-ck1'),
      { params: Promise.resolve({ lessonId: 'les-secret-ck1' }) },
    );
    expect(enrolledRes.status).toBe(302);
    expect(enrolledRes.headers.get('location')).toBe(SAMPLE_PRIVATE_LESSON.url);

    // 6. Disabled/missing lesson in DB returns 404 without falling back to legacy catalog
    mockGetServerSession.mockResolvedValueOnce(makeStudentSession(true));
    mockGetLessonForOpenById.mockResolvedValueOnce({ status: 'not_found' });
    const missingDbRes = await GET(
      new Request('http://localhost/courses/open/ck1-handbook'),
      { params: Promise.resolve({ lessonId: 'ck1-handbook' }) },
    );
    expect(missingDbRes.status).toBe(404);

    // 7. Unsafe URL fails closed with 400
    mockGetServerSession.mockResolvedValueOnce(makeStudentSession(true));
    mockGetLessonForOpenById.mockResolvedValueOnce({
      status: 'ok',
      lesson: { ...SAMPLE_PUBLIC_LESSON, url: 'javascript:alert(1)' },
    });
    mockGetCourseHubViewerScope.mockResolvedValueOnce({
      role: 'student',
      userId: 'stu-1',
    });
    const unsafeRes = await GET(
      new Request('http://localhost/courses/open/les-public-guide'),
      { params: Promise.resolve({ lessonId: 'les-public-guide' }) },
    );
    expect(unsafeRes.status).toBe(400);
  });
});
