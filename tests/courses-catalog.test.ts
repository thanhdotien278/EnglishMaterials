import { beforeEach, describe, expect, it, vi } from 'vitest';
import { courses } from '@/db/schema';
import { seedCourses } from '@/db/seed';
import {
  CANONICAL_COURSES,
  deriveUnlockedCourseSlugsFromEnrolled,
  filterCourseResources,
  isValidCourseSlug,
  isValidResourceType,
} from '@/lib/courses/catalog';
import {
  buildLegacyResourceUrl,
  LEGACY_BASE_URL,
  LEGACY_RESOURCES,
  projectResourcesForViewer,
} from '@/lib/courses/legacy-resources';

const mockGetDb = vi.fn();

vi.mock('@/db', () => ({
  getDb: () => mockGetDb(),
  getPool: () => null,
}));

describe('Course catalog and idempotent seed', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('defines the 6 canonical programs in deterministic sort order without duplicate slugs', () => {
    const slugs = CANONICAL_COURSES.map((c) => c.slug);
    expect(slugs).toEqual([
      'ck1',
      'ch',
      'life-pre',
      'ielts',
      'writing',
      'speaking',
    ]);
    expect(new Set(slugs).size).toBe(6);
    expect(CANONICAL_COURSES.map((c) => c.sortOrder)).toEqual([
      1, 2, 3, 4, 5, 6,
    ]);
    expect(isValidCourseSlug('ck1')).toBe(true);
    expect(isValidCourseSlug('CK1')).toBe(false);
    expect(isValidResourceType('mock-test')).toBe(true);
    expect(isValidResourceType('unknown')).toBe(false);
  });

  it('builds valid legacy resource URLs and hides private URLs from unauthenticated guests', () => {
    expect(LEGACY_BASE_URL.endsWith('/')).toBe(false);
    expect(LEGACY_BASE_URL).toBe('https://resources.example.com');
    expect(buildLegacyResourceUrl('/vstep-writing-en/')).toBe(
      `${LEGACY_BASE_URL}/vstep-writing-en/`,
    );

    const guestView = projectResourcesForViewer(LEGACY_RESOURCES, false);
    const publicItem = guestView.find((item) => item.id === 'ielts-library');
    const privateItem = guestView.find((item) => item.id === 'ck1-u1-lesson');

    expect(publicItem?.locked).toBe(false);
    expect(publicItem?.externalUrl).toBe('/courses/open/ielts-library');

    expect(privateItem?.locked).toBe(true);
    expect(privateItem?.externalUrl).toBeNull();

    const authView = projectResourcesForViewer(LEGACY_RESOURCES, true);
    const unlockedItem = authView.find((item) => item.id === 'ck1-u1-lesson');
    expect(unlockedItem?.locked).toBe(false);
    expect(unlockedItem?.externalUrl).toBe('/courses/open/ck1-u1-lesson');
  });

  it('scopes private resources to enrolled courses plus shared related resources while keeping admin unrestricted', () => {
    const ck1StudentView = projectResourcesForViewer(LEGACY_RESOURCES, {
      role: 'student',
      accessibleCourseSlugs: ['ck1'],
    });

    // CK1 class material and shared related resources (SDH speaking bank & VSTEP writing practice) unlock
    expect(ck1StudentView.find((r) => r.id === 'ck1-u1-lesson')).toMatchObject({
      locked: false,
      lockReason: null,
      externalUrl: '/courses/open/ck1-u1-lesson',
    });
    expect(
      ck1StudentView.find((r) => r.id === 'speaking-sdh-bank'),
    ).toMatchObject({
      locked: false,
      lockReason: null,
      externalUrl: '/courses/open/speaking-sdh-bank',
    });
    expect(
      ck1StudentView.find((r) => r.id === 'writing-practice-vstep-t1'),
    ).toMatchObject({
      locked: false,
      lockReason: null,
      externalUrl: '/courses/open/writing-practice-vstep-t1',
    });

    // Unrelated courses & Life Pre-Int shared modules stay locked with class_required
    for (const lockedId of [
      'ch-u1-lesson',
      'life-u1ab-lesson',
      'ielts-keynote-u1',
      'speaking-life-oral',
      'writing-practice-life-dh',
    ]) {
      expect(ck1StudentView.find((r) => r.id === lockedId)).toMatchObject({
        locked: true,
        lockReason: 'class_required',
        externalUrl: null,
      });
    }

    // Unenrolled student sees only public resources unlocked
    const unenrolledView = projectResourcesForViewer(LEGACY_RESOURCES, {
      role: 'student',
      accessibleCourseSlugs: [],
    });
    expect(unenrolledView.find((r) => r.id === 'ck1-handbook')?.locked).toBe(
      false,
    );
    expect(unenrolledView.find((r) => r.id === 'ck1-u1-lesson')).toMatchObject({
      locked: true,
      lockReason: 'class_required',
      externalUrl: null,
    });

    // Admin unlocks all 37 resources
    const adminView = projectResourcesForViewer(LEGACY_RESOURCES, {
      role: 'admin',
    });
    expect(adminView.every((r) => !r.locked && r.externalUrl !== null)).toBe(
      true,
    );
  });

  it('filters resources by courseSlug, type, publicOnly, level, course title, and multi-token queries', () => {
    const allForAuth = projectResourcesForViewer(LEGACY_RESOURCES, true);

    const ck1Mocks = filterCourseResources(allForAuth, {
      courseSlug: 'ck1',
      type: 'mock-test',
    });
    expect(ck1Mocks.length).toBeGreaterThan(0);
    expect(
      ck1Mocks.every(
        (item) => item.courseSlug === 'ck1' && item.type === 'mock-test',
      ),
    ).toBe(true);

    const publicWriting = filterCourseResources(allForAuth, {
      courseSlug: 'writing',
      publicOnly: true,
      query: '  vstep  ',
    });
    expect(publicWriting.map((item) => item.id)).toEqual(['vstep-writing']);

    const levelA2Matches = filterCourseResources(allForAuth, {
      query: 'A2',
    });
    expect(levelA2Matches.some((item) => item.courseSlug === 'life-pre')).toBe(
      true,
    );
    expect(levelA2Matches.some((item) => item.courseSlug === 'speaking')).toBe(
      true,
    );

    const vietnameseCourseTitleMatches = filterCourseResources(allForAuth, {
      query: 'Cao học',
    });
    expect(vietnameseCourseTitleMatches.length).toBeGreaterThan(0);
    expect(
      vietnameseCourseTitleMatches.every((item) => item.courseSlug === 'ch'),
    ).toBe(true);

    const multiTokenMatches = filterCourseResources(allForAuth, {
      query: 'B1 mock',
    });
    expect(multiTokenMatches.some((item) => item.id === 'ck1-u1-mock')).toBe(
      true,
    );

    const empty = filterCourseResources(allForAuth, {
      query: 'non-existent-topic-xyz',
    });
    expect(empty).toEqual([]);
  });

  it('seedCourses runs inside a transaction, targets courses.slug, and updates stale rows while preserving id and createdAt', async () => {
    const staleCreatedAt = new Date('2025-01-01T00:00:00.000Z');
    const store = new Map<string, Record<string, unknown>>([
      [
        'ck1',
        {
          id: 'legacy-ck1-id',
          slug: 'ck1',
          titleVi: 'Stale CK1 title',
          titleEn: 'Stale CK1 EN',
          level: 'A1',
          isPublic: true,
          sortOrder: 99,
          createdAt: staleCreatedAt,
          updatedAt: staleCreatedAt,
        },
      ],
    ]);

    const insertedTables: unknown[] = [];
    const conflictTargets: unknown[] = [];
    let transactionCalls = 0;

    const tx = {
      insert: (table: unknown) => {
        insertedTables.push(table);
        return {
          values: (row: Record<string, unknown>) => ({
            onConflictDoUpdate: async ({
              target,
              set,
            }: {
              target: unknown;
              set: Record<string, unknown>;
            }) => {
              conflictTargets.push(target);
              const slug = String(row.slug);
              const existing = store.get(slug);
              store.set(slug, existing ? { ...existing, ...set } : { ...row });
            },
          }),
        };
      },
    };

    const mockDb = {
      transaction: async (callback: (txArg: typeof tx) => Promise<void>) => {
        transactionCalls += 1;
        await callback(tx);
      },
    };

    const firstCount = await seedCourses(
      mockDb as unknown as Parameters<typeof seedCourses>[0],
    );
    const secondCount = await seedCourses(
      mockDb as unknown as Parameters<typeof seedCourses>[0],
    );

    expect(firstCount).toBe(6);
    expect(secondCount).toBe(6);
    expect(transactionCalls).toBe(2);
    expect(insertedTables).toHaveLength(12);
    expect(insertedTables.every((table) => table === courses)).toBe(true);
    expect(conflictTargets).toHaveLength(12);
    expect(conflictTargets.every((target) => target === courses.slug)).toBe(
      true,
    );
    expect(store.size).toBe(6);

    const updatedCk1 = store.get('ck1');
    expect(updatedCk1?.id).toBe('legacy-ck1-id');
    expect(updatedCk1?.createdAt).toBe(staleCreatedAt);
    expect(updatedCk1?.titleVi).toBe('CK1 · Tiếng Anh B1 (Sau đại học)');
    expect(updatedCk1?.level).toBe('B1');
    expect(updatedCk1?.isPublic).toBe(false);
    expect(updatedCk1?.sortOrder).toBe(1);
    expect(updatedCk1?.updatedAt).not.toBe(staleCreatedAt);
  });
});

describe('getCourses and getCourseHubData database queries', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function mockDbReturning(rows: unknown[] | Error) {
    mockGetDb.mockReturnValue({
      select: () => ({
        from: () => ({
          orderBy: async () => {
            if (rows instanceof Error) {
              throw rows;
            }
            return rows;
          },
        }),
      }),
    });
  }

  it('returns valid DB rows in order, filters invalid slugs, and merges missing canonical courses', async () => {
    const { getCourses } = await import('@/lib/courses/queries');

    mockDbReturning([
      ...CANONICAL_COURSES,
      {
        id: 'course-unknown',
        slug: 'unknown-slug',
        titleVi: 'Unknown',
        titleEn: 'Unknown',
        level: 'C2',
        isPublic: true,
        sortOrder: 99,
      },
    ]);

    const fullResult = await getCourses();
    expect(fullResult.map((c) => c.slug)).toEqual([
      'ck1',
      'ch',
      'life-pre',
      'ielts',
      'writing',
      'speaking',
    ]);

    mockDbReturning([
      {
        id: 'course-ielts',
        slug: 'ielts',
        titleVi: 'IELTS Custom VI',
        titleEn: 'IELTS Custom EN',
        level: 'B2–C2',
        isPublic: 1,
        sortOrder: 4,
      },
    ]);

    const partialMerged = await getCourses();
    expect(partialMerged).toHaveLength(6);
    expect(partialMerged.find((c) => c.slug === 'ielts')).toEqual({
      id: 'course-ielts',
      slug: 'ielts',
      titleVi: 'IELTS Custom VI',
      titleEn: 'IELTS Custom EN',
      level: 'B2–C2',
      isPublic: true,
      sortOrder: 4,
    });
  });

  it('falls back to CANONICAL_COURSES when getDb is null, table is empty, or DB throws (with console.error)', async () => {
    const { getCourses, getCourseHubData } =
      await import('@/lib/courses/queries');

    mockGetDb.mockReturnValue(null);
    expect(await getCourses()).toEqual([...CANONICAL_COURSES]);

    mockDbReturning([]);
    expect(await getCourses()).toEqual([...CANONICAL_COURSES]);

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockDbReturning(new Error('connection refused'));
    expect(await getCourses()).toEqual([...CANONICAL_COURSES]);
    expect(errorSpy).toHaveBeenCalledTimes(1);
    errorSpy.mockRestore();

    const guestHub = await getCourseHubData(false);
    expect(
      guestHub.resources.find((r) => r.id === 'ck1-u1-lesson')?.externalUrl,
    ).toBeNull();

    const authHub = await getCourseHubData(true);
    expect(
      authHub.resources.find((r) => r.id === 'ck1-u1-lesson')?.externalUrl,
    ).toBe('/courses/open/ck1-u1-lesson');
  });

  it('derives unlocked course slugs from enrolled slugs consistently with RELATED_COURSE_SLUGS', () => {
    expect(deriveUnlockedCourseSlugsFromEnrolled([' CK1 ', 'unknown', ''])).toEqual([
      'ck1',
      'writing',
      'speaking',
    ]);
    expect(deriveUnlockedCourseSlugsFromEnrolled(['ielts'])).toEqual([
      'ielts',
      'writing',
    ]);
    expect(deriveUnlockedCourseSlugsFromEnrolled(['writing', 'speaking'])).toEqual([
      'writing',
      'speaking',
    ]);
    expect(deriveUnlockedCourseSlugsFromEnrolled([])).toEqual([]);
  });
});
