import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockUnstableCache = vi.fn();
const mockRevalidateTag = vi.fn();
const mockGetDb = vi.fn();
const mockListEnrollmentsForUser = vi.fn();
const mockListClassesForUser = vi.fn();
const mockListLessonsForHub = vi.fn();

vi.mock('next/cache', () => ({
  unstable_cache: (...args: unknown[]) => mockUnstableCache(...args),
  revalidateTag: (...args: unknown[]) => mockRevalidateTag(...args),
}));

vi.mock('@/db', () => ({
  getDb: () => mockGetDb(),
}));

vi.mock('@/lib/classes/enrollments', () => ({
  listEnrollmentsForUser: (...args: unknown[]) =>
    mockListEnrollmentsForUser(...args),
}));

vi.mock('@/lib/classes/queries', () => ({
  listClassesForUser: (...args: unknown[]) => mockListClassesForUser(...args),
}));

vi.mock('@/lib/lessons/queries', () => ({
  listLessonsForHub: () => mockListLessonsForHub(),
  projectLessonsForViewer: () => [],
}));

describe('Vercel region and server query caching', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it('pins Vercel serverless functions to sin1 in vercel.json', () => {
    const vercelConfigPath = path.join(process.cwd(), 'vercel.json');
    expect(fs.existsSync(vercelConfigPath)).toBe(true);
    const parsed = JSON.parse(fs.readFileSync(vercelConfigPath, 'utf8'));
    expect(parsed.regions).toEqual(['sin1']);
  });

  it('uses unstable_cache in production, falls back on missing incrementalCache, and rethrows DB errors', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('VITEST', '');

    const { runCachedQuery, invalidateCacheTag, CACHE_TAGS } =
      await import('@/lib/cache');

    mockUnstableCache.mockImplementation(
      (fetcher: () => Promise<unknown>) => fetcher,
    );
    const okResult = await runCachedQuery(
      ['test-key'],
      { tags: [CACHE_TAGS.COURSES], revalidate: 300 },
      async () => 'ok-value',
    );
    expect(okResult).toBe('ok-value');
    expect(mockUnstableCache).toHaveBeenCalledWith(
      expect.any(Function),
      ['test-key'],
      { tags: [CACHE_TAGS.COURSES], revalidate: 300 },
    );

    mockUnstableCache.mockReturnValueOnce(async () => {
      throw new Error('incrementalCache missing in standalone script');
    });
    const fallbackResult = await runCachedQuery(
      ['test-fallback'],
      { tags: [CACHE_TAGS.RUNTIME_SETTINGS], revalidate: 300 },
      async () => 'fallback-value',
    );
    expect(fallbackResult).toBe('fallback-value');

    mockUnstableCache.mockImplementationOnce(
      (fetcher: () => Promise<unknown>) => fetcher,
    );
    await expect(
      runCachedQuery(
        ['test-db-error'],
        { tags: [CACHE_TAGS.LESSONS_HUB], revalidate: 120 },
        async () => {
          throw new Error('DB connection failed');
        },
      ),
    ).rejects.toThrow('DB connection failed');

    invalidateCacheTag(CACHE_TAGS.RUNTIME_SETTINGS);
    expect(mockRevalidateTag).toHaveBeenCalledWith(
      CACHE_TAGS.RUNTIME_SETTINGS,
      { expire: 0 },
    );

    mockRevalidateTag.mockImplementationOnce(() => {
      throw new Error('outside request context');
    });
    expect(() => invalidateCacheTag(CACHE_TAGS.LESSONS_HUB)).not.toThrow();
  });

  it('reuses preloadedEnrollments in getCourseHubData without duplicate DB calls', async () => {
    mockGetDb.mockReturnValue(null);
    mockListLessonsForHub.mockResolvedValue({ status: 'ok', lessons: [] });

    const { getCourseHubData } = await import('@/lib/courses/queries');

    const result = await getCourseHubData(
      {
        user: {
          id: 'stu-1',
          name: 'Student One',
          email: 'stu1@example.com',
          username: 'stu1',
          displayUsername: 'stu1',
          role: 'student',
          studentCode: null,
          preferredLang: 'vi',
          mustChangePassword: false,
          isActive: true,
        },
      },
      {
        preloadedEnrollments: [
          {
            id: 'enr-1',
            classId: 'cls-1',
            classCode: 'CK1-01',
            className: 'CK1 Class',
            term: '2026',
            classIsActive: true,
            courseId: 'course-1',
            courseSlug: 'ck1',
            courseTitleVi: 'CK1',
            courseTitleEn: 'CK1',
            studentCodeInClass: 'HV01',
            status: 'active',
            joinedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
      },
    );

    expect(result.viewerRole).toBe('student');
    expect(mockListEnrollmentsForUser).not.toHaveBeenCalled();
  });
});
