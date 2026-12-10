import { PgDialect } from 'drizzle-orm/pg-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  classEnrollments,
  classes,
  courses,
  lessonClassAccess,
  lessons,
  lessonUserAccess,
  user,
} from '@/db/schema';
import { INTERNAL_RESOURCE_URL_BY_ID, seedLessons } from '@/db/seed';
import {
  buildLegacyResourceUrl,
  LEGACY_RESOURCES,
} from '@/lib/courses/legacy-resources';
import {
  projectLessonsForViewer,
  type LessonRecord,
} from '@/lib/lessons/queries';
import {
  createLessonSchema,
  extractLessonApiErrorCode,
  isSafeLessonUrl,
  LESSON_SLUG_REGEX,
  mapLessonApiErrorToMessageKey,
  normalizeLessonSlug,
  parseBulkLessonInput,
  updateLessonSchema,
} from '@/lib/lessons/validation';
import { ForbiddenError, UnauthorizedError } from '@/lib/rbac';

const mockGetDb = vi.fn();
const mockListEnrollmentsForUser = vi.fn();
const mockListClassesForUser = vi.fn();
const mockRequireRole = vi.fn();
const mockIsAllowedRequestOrigin = vi.fn();
const mockGetCourses = vi.fn();
const mockListLessonsForAdmin = vi.fn();
const mockListLessonAccessOptions = vi.fn();
const mockCreateLessonRecord = vi.fn();
const mockUpdateLessonRecord = vi.fn();
const mockDeleteLessonRecord = vi.fn();
const mockBulkImportLessons = vi.fn();

vi.mock('@/db', () => ({
  getDb: () => mockGetDb(),
  getPool: () => null,
}));

vi.mock('@/lib/classes/enrollments', () => ({
  listEnrollmentsForUser: (...args: unknown[]) =>
    mockListEnrollmentsForUser(...args),
}));

vi.mock('@/lib/classes/queries', () => ({
  listClassesForUser: (...args: unknown[]) => mockListClassesForUser(...args),
}));

vi.mock('@/lib/auth-helpers', () => ({
  isAllowedRequestOrigin: (req: Request) => mockIsAllowedRequestOrigin(req),
}));

vi.mock('@/lib/rbac', async () => {
  const actual =
    await vi.importActual<typeof import('@/lib/rbac')>('@/lib/rbac');
  return {
    ...actual,
    requireRole: (roles: unknown) => mockRequireRole(roles),
  };
});

vi.mock('@/lib/courses/queries', () => ({
  getCourses: () => mockGetCourses(),
}));

vi.mock('@/lib/lessons/queries', async () => {
  const actual = await vi.importActual<typeof import('@/lib/lessons/queries')>(
    '@/lib/lessons/queries',
  );
  return {
    ...actual,
    listLessonsForAdmin: () => mockListLessonsForAdmin(),
    listLessonAccessOptions: () => mockListLessonAccessOptions(),
    createLessonRecord: (input: unknown) => mockCreateLessonRecord(input),
    updateLessonRecord: (id: string, input: unknown) =>
      mockUpdateLessonRecord(id, input),
    deleteLessonRecord: (id: string) => mockDeleteLessonRecord(id),
    bulkImportLessons: (input: unknown) => mockBulkImportLessons(input),
  };
});

const SAMPLE_LESSONS: LessonRecord[] = [
  {
    id: 'les-public',
    courseId: 'course-writing',
    courseSlug: 'writing',
    slug: 'vstep-writing-en',
    type: 'guide',
    title: 'VSTEP Writing B1–B2',
    description: 'Public guide',
    unit: 'Writing Guide',
    url: '/writing/guides/vstep-writing',
    accessScope: 'public',
    allowedCourseSlugs: [],
    allowedClassIds: [],
    allowedUserIds: [],
    sortOrder: 1,
    isActive: true,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'les-course',
    courseId: 'course-ck1',
    courseSlug: 'ck1',
    slug: 'ck1-unit-1',
    type: 'lesson',
    title: 'CK1 Unit 1',
    description: 'Course scoped',
    unit: 'Unit 1',
    url: 'https://docs.example.org/ck1-unit-1',
    accessScope: 'course',
    allowedCourseSlugs: [],
    allowedClassIds: [],
    allowedUserIds: [],
    sortOrder: 2,
    isActive: true,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'les-restricted',
    courseId: 'course-ck1',
    courseSlug: 'ck1',
    slug: 'ck1-special-class-pack',
    type: 'mock-test',
    title: 'Restricted Pack',
    description: 'Class and student only',
    unit: 'Mock',
    url: 'https://docs.example.org/restricted-pack',
    accessScope: 'restricted',
    allowedCourseSlugs: [],
    allowedClassIds: ['class-ck1-vip'],
    allowedUserIds: ['stu-vip'],
    sortOrder: 3,
    isActive: true,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

describe('Lesson validation, bulk URL parser, access control, and seeding', () => {
  it('validates safe URLs, normalizes Vietnamese đ/Đ slugs, and rejects unsafe or backslash URLs', () => {
    expect(isSafeLessonUrl('https://docs.example.org/unit-1')).toBe(true);
    expect(isSafeLessonUrl('http://localhost:3500/test')).toBe(true);
    expect(isSafeLessonUrl('/writing/guides/vstep-writing')).toBe(true);

    expect(isSafeLessonUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeLessonUrl('data:text/html,hello')).toBe(false);
    expect(isSafeLessonUrl('//evil.example.com/phish')).toBe(false);
    expect(isSafeLessonUrl('/\\evil.com')).toBe(false);
    expect(isSafeLessonUrl('/foo\\bar')).toBe(false);
    expect(isSafeLessonUrl('not-a-url')).toBe(false);

    expect(normalizeLessonSlug('Đề thi nói · B1')).toBe('de-thi-noi-b1');
    expect(normalizeLessonSlug('đồng bộ bài giảng')).toBe('dong-bo-bai-giang');
  });

  it('parses bare URLs (with commas or pipes), CSV rows (including URL-first or quoted pipes), and prevents invalid URLs from poisoning seenSlugs', () => {
    const validInput = [
      '# Comment line',
      'url,title',
      'https://cdn.example.org/lessons/ck1-unit-5.html',
      'https://res.cloudinary.com/demo/image/upload/w_800,q_auto/lesson-1',
      'https://example.org/search?q=a|b',
      'Sport & Fitness | https://cdn.example.org/sport-fitness | Unit 1 | ck1 | lesson | restricted',
      '"Essay Guide, B2 | Part 1",/writing/guides/essays-step-by-step,Writing Guide,writing,guide,public',
      '/guide,Title Only,U1,writing,guide,restricted',
    ].join('\n');

    const parsedValid = parseBulkLessonInput(validInput, {
      courseSlug: 'ck1',
      type: 'lesson',
      accessScope: 'course',
      unit: 'Default Unit',
    });

    expect(parsedValid.ok).toBe(true);
    expect(parsedValid.validCount).toBe(6);
    expect(parsedValid.invalidCount).toBe(0);
    expect(parsedValid.rows[0]).toMatchObject({
      slug: 'ck1-unit-5',
      title: 'Ck1 Unit 5',
      unit: 'Default Unit',
      courseSlug: 'ck1',
      accessScope: 'course',
    });
    expect(parsedValid.rows[1]).toMatchObject({
      slug: 'lesson-1',
      title: 'Lesson 1',
      url: 'https://res.cloudinary.com/demo/image/upload/w_800,q_auto/lesson-1',
      courseSlug: 'ck1',
      accessScope: 'course',
    });
    expect(parsedValid.rows[2]).toMatchObject({
      slug: 'search',
      url: 'https://example.org/search?q=a|b',
    });
    expect(parsedValid.rows[3]).toMatchObject({
      title: 'Sport & Fitness',
      slug: 'sport-fitness',
      unit: 'Unit 1',
      accessScope: 'restricted',
    });
    expect(parsedValid.rows[4]).toMatchObject({
      title: 'Essay Guide, B2 | Part 1',
      slug: 'essays-step-by-step',
      url: '/writing/guides/essays-step-by-step',
      courseSlug: 'writing',
      type: 'guide',
      accessScope: 'public',
    });
    expect(parsedValid.rows[5]).toMatchObject({
      title: 'Title Only',
      slug: 'guide',
      url: '/guide',
      unit: 'U1',
      courseSlug: 'writing',
      type: 'guide',
      accessScope: 'restricted',
    });

    const invalidInput = [
      'Bad JS | javascript:alert(1)',
      'not-a-url',
      'https://cdn.example.org/not-a-url',
      'https://cdn.example.org/unit-1',
      'Duplicate Unit | https://cdn.example.org/folder/unit-1',
      'Self Loop | /courses/open/les-loop',
      'Encoded Loop | /courses/%6fpen/les-loop',
    ].join('\n');

    const parsedInvalid = parseBulkLessonInput(invalidInput, {
      courseSlug: 'ck1',
      type: 'lesson',
      accessScope: 'course',
    });
    expect(parsedInvalid.ok).toBe(false);
    expect(parsedInvalid.invalidCount).toBe(5);
    expect(parsedInvalid.rows[0]?.errors).toContain('INVALID_URL');
    expect(parsedInvalid.rows[1]?.errors).toContain('INVALID_URL');
    expect(parsedInvalid.rows[2]?.valid).toBe(true);
    expect(parsedInvalid.rows[2]?.errors).not.toContain('DUPLICATE_IN_BATCH');
    expect(parsedInvalid.rows[4]?.errors).toContain('DUPLICATE_IN_BATCH');
    expect(parsedInvalid.rows[5]?.errors).toContain('INVALID_URL');
    expect(parsedInvalid.rows[6]?.errors).toContain('INVALID_URL');

    for (const loopUrl of [
      '/courses/open/les-loop',
      '/courses/%6fpen/les-loop',
    ]) {
      const createParsed = createLessonSchema.safeParse({
        courseId: 'course-ck1',
        slug: 'loop-lesson',
        type: 'lesson',
        title: 'Loop Lesson',
        url: loopUrl,
      });
      expect(createParsed.success).toBe(false);
      if (!createParsed.success) {
        expect(createParsed.error.issues[0]?.message).toBe('INVALID_URL');
      }

      const updateParsed = updateLessonSchema.safeParse({ url: loopUrl });
      expect(updateParsed.success).toBe(false);
      if (!updateParsed.success) {
        expect(updateParsed.error.issues[0]?.message).toBe('INVALID_URL');
      }
    }
  });

  it('enforces public, course, class-grant, and direct-user-grant access without leaking locked URLs', () => {
    const guestView = projectLessonsForViewer(SAMPLE_LESSONS, {
      role: 'guest',
    });
    expect(guestView[0]).toMatchObject({
      locked: false,
      externalUrl: '/writing/guides/vstep-writing',
    });
    expect(guestView[1]).toMatchObject({
      locked: true,
      lockReason: 'unauthenticated',
      externalUrl: null,
    });
    expect(guestView[2]).toMatchObject({
      locked: true,
      lockReason: 'unauthenticated',
      externalUrl: null,
    });

    // Normal CK1 student gets course-scoped lesson, NOT restricted lesson
    const ck1StudentView = projectLessonsForViewer(SAMPLE_LESSONS, {
      role: 'student',
      userId: 'stu-regular',
      accessibleCourseSlugs: ['ck1'],
      accessibleClassIds: ['class-ck1-regular'],
    });
    expect(ck1StudentView[1]).toMatchObject({
      locked: false,
      externalUrl: '/courses/open/les-course',
    });
    expect(ck1StudentView[2]).toMatchObject({
      locked: true,
      lockReason: 'class_required',
      externalUrl: null,
    });

    // Student enrolled in granted class unlocks restricted lesson
    const vipClassStudentView = projectResourcesForViewerCompat();
    function projectResourcesForViewerCompat() {
      return projectLessonsForViewer(SAMPLE_LESSONS, {
        role: 'student',
        userId: 'stu-other',
        accessibleCourseSlugs: [],
        accessibleClassIds: ['class-ck1-vip'],
      });
    }
    expect(vipClassStudentView[2]).toMatchObject({
      locked: false,
      externalUrl: '/courses/open/les-restricted',
    });

    // Directly granted student unlocks restricted lesson even with no classes
    const directStudentView = projectLessonsForViewer(SAMPLE_LESSONS, {
      role: 'student',
      userId: 'stu-vip',
      accessibleCourseSlugs: [],
      accessibleClassIds: [],
    });
    expect(directStudentView[2]).toMatchObject({
      locked: false,
      externalUrl: '/courses/open/les-restricted',
    });

    // Admin unlocks all
    const adminView = projectLessonsForViewer(SAMPLE_LESSONS, {
      role: 'admin',
    });
    expect(
      adminView.every((item) => !item.locked && item.externalUrl !== null),
    ).toBe(true);

    // Cross-course allowedCourseSlugs unlocks BOTH primary courseSlug AND linked courses
    const crossCourseLesson: LessonRecord = {
      ...SAMPLE_LESSONS[1]!,
      id: 'les-cross',
      courseId: 'course-writing',
      courseSlug: 'writing',
      allowedCourseSlugs: ['ck1', 'ch'],
    };
    expect(
      projectLessonsForViewer([crossCourseLesson], {
        role: 'student',
        userId: 'stu-writing',
        accessibleCourseSlugs: ['writing'],
      })[0],
    ).toMatchObject({
      locked: false,
      externalUrl: '/courses/open/les-cross',
    });
    expect(
      projectLessonsForViewer([crossCourseLesson], {
        role: 'student',
        userId: 'stu-ck1',
        accessibleCourseSlugs: ['ck1'],
      })[0],
    ).toMatchObject({
      locked: false,
      externalUrl: '/courses/open/les-cross',
    });
    expect(
      projectLessonsForViewer([crossCourseLesson], {
        role: 'student',
        userId: 'stu-ielts',
        accessibleCourseSlugs: ['ielts'],
      })[0],
    ).toMatchObject({
      locked: true,
      lockReason: 'class_required',
      externalUrl: null,
    });
  });

  it('extracts detailed validation issue codes and maps all schema error codes', () => {
    expect(
      extractLessonApiErrorCode({
        error: 'VALIDATION_ERROR',
        issues: [{ path: 'url', message: 'INVALID_URL' }],
      }),
    ).toBe('INVALID_URL');
    expect(
      mapLessonApiErrorToMessageKey(
        extractLessonApiErrorCode({
          error: 'VALIDATION_ERROR',
          issues: [{ path: 'title', message: 'INVALID_TITLE' }],
        }),
      ),
    ).toBe('admin.lessons.error.invalidTitle');
    expect(mapLessonApiErrorToMessageKey('INVALID_ACCESS_TARGET')).toBe(
      'admin.lessons.error.invalidAccessTarget',
    );
    expect(mapLessonApiErrorToMessageKey('INVALID_TYPE')).toBe(
      'admin.lessons.error.invalidType',
    );
    expect(mapLessonApiErrorToMessageKey('INVALID_DESCRIPTION')).toBe(
      'admin.lessons.error.invalidDescription',
    );
    expect(mapLessonApiErrorToMessageKey('INVALID_UNIT')).toBe(
      'admin.lessons.error.invalidUnit',
    );
    expect(mapLessonApiErrorToMessageKey('INVALID_ACCESS_SCOPE')).toBe(
      'admin.lessons.error.invalidAccessScope',
    );
    expect(mapLessonApiErrorToMessageKey('INVALID_SORT_ORDER')).toBe(
      'admin.lessons.error.invalidSortOrder',
    );
    expect(mapLessonApiErrorToMessageKey('EMPTY_UPDATE')).toBe(
      'admin.lessons.error.emptyUpdate',
    );
  });

  it('seedLessons resolves courseId by slug, inserts canonical lessons idempotently, and handles id-only/slug-only conflicts', async () => {
    const storeBySlug = new Map<string, Record<string, unknown>>();
    const storeById = new Map<string, Record<string, unknown>>();
    const conflictArgsList: unknown[][] = [];

    const tx = {
      select: () => ({
        from: async () => [
          { id: 'legacy-ck1-id', slug: 'ck1' },
          { id: 'course-ch', slug: 'ch' },
          { id: 'course-life-pre', slug: 'life-pre' },
          { id: 'course-ielts', slug: 'ielts' },
          { id: 'course-writing', slug: 'writing' },
          { id: 'course-speaking', slug: 'speaking' },
        ],
      }),
      insert: (table: unknown) => {
        expect(table).toBe(lessons);
        return {
          values: (row: Record<string, unknown>) => ({
            onConflictDoNothing: (...args: unknown[]) => {
              conflictArgsList.push(args);
              return {
                returning: async () => {
                  const id = String(row.id);
                  const slug = String(row.slug);
                  if (storeById.has(id) || storeBySlug.has(slug)) {
                    return [];
                  }
                  storeById.set(id, row);
                  storeBySlug.set(slug, row);
                  return [{ id: row.id }];
                },
              };
            },
          }),
        };
      },
    };

    const mockDb = {
      transaction: async (callback: (txArg: typeof tx) => Promise<void>) => {
        await callback(tx);
      },
    };

    const first = await seedLessons(
      mockDb as unknown as Parameters<typeof seedLessons>[0],
    );
    const second = await seedLessons(
      mockDb as unknown as Parameters<typeof seedLessons>[0],
    );

    expect(LEGACY_RESOURCES.length).toBe(62);
    expect(first.seededCount).toBe(LEGACY_RESOURCES.length);
    expect(first.updatedCount).toBe(0);
    expect(second.seededCount).toBe(0);
    expect(second.updatedCount).toBe(0);
    expect(storeBySlug.size).toBe(LEGACY_RESOURCES.length);
    expect(conflictArgsList.every((args) => args.length === 0)).toBe(true);
    expect(storeBySlug.get('ck1-english-handbook')?.courseId).toBe(
      'legacy-ck1-id',
    );
    expect(
      [...storeBySlug.keys()].every(
        (slug) => slug === slug.toLowerCase() && LESSON_SLUG_REGEX.test(slug),
      ),
    ).toBe(true);
    expect(Object.keys(INTERNAL_RESOURCE_URL_BY_ID)).toHaveLength(10);
    expect(storeBySlug.get('b1-unit-1-sport-fitness-en')?.url).toBe(
      'https://resources.example.com/B1-Unit-1-sport-fitness-en/',
    );
    expect(storeBySlug.get('sdh-speaking-practice-bank')?.url).toBe(
      'https://resources.example.com/SDH-speaking-practice-bank/',
    );
    expect(storeBySlug.get('vstep-writing-en')?.url).toBe(
      '/writing/guides/vstep-writing',
    );
    expect(storeBySlug.get('vstep-writing-task1-practice')?.url).toBe(
      '/writing/practice/practice-vstep-task1',
    );

    // Simulate id-only conflict (admin changed slug of seeded row)
    storeBySlug.delete('ck1-english-handbook');
    const afterIdConflict = await seedLessons(
      mockDb as unknown as Parameters<typeof seedLessons>[0],
    );
    expect(afterIdConflict.seededCount).toBe(0);
    expect(afterIdConflict.updatedCount).toBe(0);
  });

  it('buildLegacyResourceUrl reads NEXT_PUBLIC_LEGACY_BASE_URL dynamically and seedLessons upgrades placeholder URLs without overwriting custom or internal URLs', async () => {
    const dialect = new PgDialect();
    const storeById = new Map<string, Record<string, unknown>>([
      [
        'ch-handbook',
        {
          id: 'ch-handbook',
          slug: 'ch-english-handbook',
          url: 'https://resources.example.com/ch-english-handbook/',
        },
      ],
      [
        'ck1-handbook',
        {
          id: 'ck1-handbook',
          slug: 'ck1-english-handbook',
          url: 'https://custom.example.org/handbook-override/',
        },
      ],
      [
        'vstep-writing',
        {
          id: 'vstep-writing',
          slug: 'vstep-writing-en',
          url: '/writing/guides/vstep-writing',
        },
      ],
    ]);
    const storeBySlug = new Map<string, Record<string, unknown>>(
      [...storeById.values()].map((row) => [String(row.slug), row]),
    );

    vi.stubEnv('NEXT_PUBLIC_LEGACY_BASE_URL', 'https://cdn.example.org/');
    try {
      expect(buildLegacyResourceUrl('/B1-Unit-5-wheels-and-wings-en/')).toBe(
        'https://cdn.example.org/B1-Unit-5-wheels-and-wings-en/',
      );

      const tx = {
        select: () => ({
          from: async () => [
            { id: 'course-ck1', slug: 'ck1' },
            { id: 'course-ch', slug: 'ch' },
            { id: 'course-life-pre', slug: 'life-pre' },
            { id: 'course-ielts', slug: 'ielts' },
            { id: 'course-writing', slug: 'writing' },
            { id: 'course-speaking', slug: 'speaking' },
          ],
        }),
        insert: () => ({
          values: (row: Record<string, unknown>) => ({
            onConflictDoNothing: () => ({
              returning: async () => {
                const id = String(row.id);
                const slug = String(row.slug);
                if (storeById.has(id) || storeBySlug.has(slug)) {
                  return [];
                }
                storeById.set(id, row);
                storeBySlug.set(slug, row);
                return [{ id: row.id }];
              },
            }),
          }),
        }),
        update: (table: unknown) => {
          expect(table).toBe(lessons);
          return {
            set: (values: Record<string, unknown>) => ({
              where: (condition: Parameters<typeof dialect.sqlToQuery>[0]) => ({
                returning: async () => {
                  const query = dialect.sqlToQuery(condition);
                  const targetId = String(query.params[0] ?? '');
                  const pattern = String(query.params[1] ?? '');
                  expect(pattern).toBe('%resources.example.com%');
                  const existing = storeById.get(targetId);
                  if (
                    existing &&
                    String(existing.url)
                      .toLowerCase()
                      .includes('resources.example.com')
                  ) {
                    const updated = { ...existing, ...values };
                    storeById.set(targetId, updated);
                    storeBySlug.set(String(updated.slug), updated);
                    return [{ id: targetId }];
                  }
                  return [];
                },
              }),
            }),
          };
        },
      };

      const mockDb = {
        transaction: async (callback: (txArg: typeof tx) => Promise<void>) => {
          await callback(tx);
        },
      };

      const first = await seedLessons(
        mockDb as unknown as Parameters<typeof seedLessons>[0],
      );
      expect(first.seededCount).toBe(LEGACY_RESOURCES.length - 3);
      expect(first.updatedCount).toBe(1);
      expect(storeById.get('ch-handbook')?.url).toBe(
        'https://cdn.example.org/ch-english-handbook/',
      );
      expect(storeById.get('ck1-handbook')?.url).toBe(
        'https://custom.example.org/handbook-override/',
      );
      expect(storeById.get('vstep-writing')?.url).toBe(
        '/writing/guides/vstep-writing',
      );
      expect(storeById.get('ck1-u5-lesson')?.url).toBe(
        'https://cdn.example.org/B1-Unit-5-wheels-and-wings-en/',
      );

      const second = await seedLessons(
        mockDb as unknown as Parameters<typeof seedLessons>[0],
      );
      expect(second.seededCount).toBe(0);
      expect(second.updatedCount).toBe(0);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe('Admin Lessons API routes RBAC, validation, and mutations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsAllowedRequestOrigin.mockReturnValue(true);
    mockGetCourses.mockResolvedValue([]);
    mockListLessonsForAdmin.mockResolvedValue({
      status: 'ok',
      lessons: SAMPLE_LESSONS,
    });
    mockListLessonAccessOptions.mockResolvedValue({
      status: 'ok',
      classes: [],
      students: [],
    });
  });

  it('rejects unauthenticated, non-admin, and forbidden-origin callers across all admin lesson endpoints', async () => {
    const { GET, POST } = await import('@/app/api/admin/lessons/route');
    const { PATCH, DELETE } =
      await import('@/app/api/admin/lessons/[lessonId]/route');
    const { POST: bulkPost } =
      await import('@/app/api/admin/lessons/bulk-import/route');

    mockRequireRole.mockRejectedValueOnce(new UnauthorizedError());
    const unauthRes = await GET();
    expect(unauthRes.status).toBe(401);

    mockRequireRole.mockRejectedValueOnce(new ForbiddenError());
    const forbiddenRes = await POST(
      new Request('http://localhost:3500/api/admin/lessons', {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    );
    expect(forbiddenRes.status).toBe(403);

    mockRequireRole.mockRejectedValueOnce(new UnauthorizedError());
    const unauthPatchRes = await PATCH(
      new Request('http://localhost:3500/api/admin/lessons/les-1', {
        method: 'PATCH',
        body: JSON.stringify({ title: 'X' }),
      }),
      { params: Promise.resolve({ lessonId: 'les-1' }) },
    );
    expect(unauthPatchRes.status).toBe(401);

    mockRequireRole.mockRejectedValueOnce(new ForbiddenError());
    const forbiddenPatchRes = await PATCH(
      new Request('http://localhost:3500/api/admin/lessons/les-1', {
        method: 'PATCH',
        body: JSON.stringify({ title: 'X' }),
      }),
      { params: Promise.resolve({ lessonId: 'les-1' }) },
    );
    expect(forbiddenPatchRes.status).toBe(403);

    mockRequireRole.mockRejectedValueOnce(new UnauthorizedError());
    const unauthDeleteRes = await DELETE(
      new Request('http://localhost:3500/api/admin/lessons/les-1', {
        method: 'DELETE',
      }),
      { params: Promise.resolve({ lessonId: 'les-1' }) },
    );
    expect(unauthDeleteRes.status).toBe(401);

    mockRequireRole.mockRejectedValueOnce(new ForbiddenError());
    const forbiddenDeleteRes = await DELETE(
      new Request('http://localhost:3500/api/admin/lessons/les-1', {
        method: 'DELETE',
      }),
      { params: Promise.resolve({ lessonId: 'les-1' }) },
    );
    expect(forbiddenDeleteRes.status).toBe(403);

    mockRequireRole.mockRejectedValueOnce(new ForbiddenError());
    const forbiddenBulkRes = await bulkPost(
      new Request('http://localhost:3500/api/admin/lessons/bulk-import', {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    );
    expect(forbiddenBulkRes.status).toBe(403);

    // CSRF origin check (403 FORBIDDEN_ORIGIN) on all 4 mutating endpoints
    mockIsAllowedRequestOrigin.mockReturnValue(false);
    const csrfPost = await POST(
      new Request('http://localhost:3500/api/admin/lessons', {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    );
    expect(csrfPost.status).toBe(403);
    expect(await csrfPost.json()).toEqual({ error: 'FORBIDDEN_ORIGIN' });

    const csrfPatch = await PATCH(
      new Request('http://localhost:3500/api/admin/lessons/les-1', {
        method: 'PATCH',
        body: JSON.stringify({ title: 'X' }),
      }),
      { params: Promise.resolve({ lessonId: 'les-1' }) },
    );
    expect(csrfPatch.status).toBe(403);
    expect(await csrfPatch.json()).toEqual({ error: 'FORBIDDEN_ORIGIN' });

    const csrfDelete = await DELETE(
      new Request('http://localhost:3500/api/admin/lessons/les-1', {
        method: 'DELETE',
      }),
      { params: Promise.resolve({ lessonId: 'les-1' }) },
    );
    expect(csrfDelete.status).toBe(403);
    expect(await csrfDelete.json()).toEqual({ error: 'FORBIDDEN_ORIGIN' });

    const csrfBulk = await bulkPost(
      new Request('http://localhost:3500/api/admin/lessons/bulk-import', {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    );
    expect(csrfBulk.status).toBe(403);
    expect(await csrfBulk.json()).toEqual({ error: 'FORBIDDEN_ORIGIN' });
  });

  it('validates payloads (including issues contract), surfaces 503 on access-options failure, and delegates mutations for admins', async () => {
    const { GET, POST } = await import('@/app/api/admin/lessons/route');
    const { PATCH, DELETE } =
      await import('@/app/api/admin/lessons/[lessonId]/route');
    const { POST: bulkPost } =
      await import('@/app/api/admin/lessons/bulk-import/route');

    mockRequireRole.mockResolvedValue({
      user: { id: 'demo-admin', role: 'admin' },
    });

    const listRes = await GET();
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    expect(listBody.lessons).toHaveLength(3);

    mockListLessonAccessOptions.mockResolvedValueOnce({ status: 'error' });
    const accessErrRes = await GET();
    expect(accessErrRes.status).toBe(503);
    expect(await accessErrRes.json()).toEqual({
      error: 'DATABASE_UNAVAILABLE',
    });

    // Invalid URL rejected with 400 + VALIDATION_ERROR + issues
    const badCreateRes = await POST(
      new Request('http://localhost:3500/api/admin/lessons', {
        method: 'POST',
        body: JSON.stringify({
          courseId: 'course-ck1',
          slug: 'bad-url',
          type: 'lesson',
          title: 'Bad URL Lesson',
          url: 'javascript:alert(1)',
          accessScope: 'restricted',
        }),
      }),
    );
    expect(badCreateRes.status).toBe(400);
    expect(await badCreateRes.json()).toMatchObject({
      error: 'VALIDATION_ERROR',
      issues: [{ path: 'url', message: 'INVALID_URL' }],
    });

    for (const loopUrl of [
      '/courses/open/les-loop',
      '/courses/%6fpen/les-loop',
    ]) {
      const loopCreateRes = await POST(
        new Request('http://localhost:3500/api/admin/lessons', {
          method: 'POST',
          body: JSON.stringify({
            courseId: 'course-ck1',
            slug: 'loop-url',
            type: 'lesson',
            title: 'Loop URL Lesson',
            url: loopUrl,
            accessScope: 'restricted',
          }),
        }),
      );
      expect(loopCreateRes.status).toBe(400);
      expect(await loopCreateRes.json()).toMatchObject({
        error: 'VALIDATION_ERROR',
        issues: [{ path: 'url', message: 'INVALID_URL' }],
      });

      const loopPatchRes = await PATCH(
        new Request('http://localhost:3500/api/admin/lessons/les-restricted', {
          method: 'PATCH',
          body: JSON.stringify({ url: loopUrl }),
        }),
        { params: Promise.resolve({ lessonId: 'les-restricted' }) },
      );
      expect(loopPatchRes.status).toBe(400);
      expect(await loopPatchRes.json()).toMatchObject({
        error: 'VALIDATION_ERROR',
        issues: [{ path: 'url', message: 'INVALID_URL' }],
      });
    }

    const badPatchRes = await PATCH(
      new Request('http://localhost:3500/api/admin/lessons/les-restricted', {
        method: 'PATCH',
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ lessonId: 'les-restricted' }) },
    );
    expect(badPatchRes.status).toBe(400);
    expect(await badPatchRes.json()).toMatchObject({
      error: 'VALIDATION_ERROR',
      issues: [{ message: 'EMPTY_UPDATE' }],
    });

    const badBulkRes = await bulkPost(
      new Request('http://localhost:3500/api/admin/lessons/bulk-import', {
        method: 'POST',
        body: JSON.stringify({
          rawText: '   ',
          defaultCourseSlug: 'ck1',
          defaultType: 'lesson',
          defaultAccessScope: 'course',
        }),
      }),
    );
    expect(badBulkRes.status).toBe(400);
    expect(await badBulkRes.json()).toMatchObject({
      error: 'VALIDATION_ERROR',
      issues: [{ path: 'rawText', message: 'EMPTY_INPUT' }],
    });

    mockCreateLessonRecord.mockResolvedValueOnce({
      ok: true,
      data: SAMPLE_LESSONS[2],
    });
    const goodCreateRes = await POST(
      new Request('http://localhost:3500/api/admin/lessons', {
        method: 'POST',
        body: JSON.stringify({
          courseId: 'course-ck1',
          slug: 'ck1-special-class-pack',
          type: 'mock-test',
          title: 'Restricted Pack',
          url: 'https://docs.example.org/restricted-pack',
          accessScope: 'restricted',
          allowedClassIds: ['class-ck1-vip'],
          allowedUserIds: ['stu-vip'],
        }),
      }),
    );
    expect(goodCreateRes.status).toBe(201);
    expect(mockRequireRole).toHaveBeenCalledWith(['admin']);

    mockUpdateLessonRecord.mockResolvedValueOnce({
      ok: true,
      data: { ...SAMPLE_LESSONS[2], title: 'Updated Pack' },
    });
    const patchRes = await PATCH(
      new Request('http://localhost:3500/api/admin/lessons/les-restricted', {
        method: 'PATCH',
        body: JSON.stringify({ title: 'Updated Pack' }),
      }),
      { params: Promise.resolve({ lessonId: 'les-restricted' }) },
    );
    expect(patchRes.status).toBe(200);

    mockDeleteLessonRecord.mockResolvedValueOnce({
      ok: true,
      data: { deletedId: 'les-restricted' },
    });
    const deleteRes = await DELETE(
      new Request('http://localhost:3500/api/admin/lessons/les-restricted', {
        method: 'DELETE',
      }),
      { params: Promise.resolve({ lessonId: 'les-restricted' }) },
    );
    expect(deleteRes.status).toBe(200);

    mockBulkImportLessons.mockResolvedValueOnce({
      ok: true,
      data: {
        totalParsed: 1,
        createdCount: 1,
        updatedCount: 0,
        skippedCount: 0,
        lessons: [],
      },
    });
    const bulkRes = await bulkPost(
      new Request('http://localhost:3500/api/admin/lessons/bulk-import', {
        method: 'POST',
        body: JSON.stringify({
          rawText: 'https://docs.example.org/unit-9',
          defaultCourseSlug: 'ck1',
          defaultType: 'lesson',
          defaultAccessScope: 'course',
        }),
      }),
    );
    expect(bulkRes.status).toBe(201);
  });
});

describe('Lesson DB mutations and Course Hub DB fallback / scoping', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('maps PostgreSQL 23503 (by constraint) and 23505 constraint errors in createLessonRecord, updateLessonRecord, and bulkImportLessons', async () => {
    const actualLessonsQueries = await vi.importActual<
      typeof import('@/lib/lessons/queries')
    >('@/lib/lessons/queries');

    const createPgError = (
      code: string,
      options?: { nested?: boolean; constraint?: string },
    ) => {
      const payload = { code, constraint: options?.constraint };
      return options?.nested ? { cause: payload } : payload;
    };

    const makeMutationDb = (options: {
      existingLesson?: boolean;
      existingSlugMatch?: boolean;
      updateReturnsEmpty?: boolean;
      txError?: unknown;
    }) => {
      let lessonLookupCount = 0;
      const selectFrom = (table: unknown) => {
        if (table === courses) {
          return {
            where: () => ({
              limit: async () => [{ id: 'course-ck1' }],
            }),
          };
        }
        if (table === lessons) {
          return {
            where: () => ({
              limit: async () => {
                lessonLookupCount += 1;
                if (options.existingLesson && lessonLookupCount === 1) {
                  return [
                    {
                      id: 'les-1',
                      slug: 'existing-slug',
                      accessScope: 'course',
                    },
                  ];
                }
                return options.existingSlugMatch ? [{ id: 'les-dup' }] : [];
              },
            }),
          };
        }
        return {
          where: () => ({
            limit: async () => [],
          }),
        };
      };

      return {
        select: () => ({ from: selectFrom }),
        transaction: async (
          cb: (tx: {
            select: () => { from: typeof selectFrom };
            insert: (table: unknown) => {
              values: (val: unknown) => Promise<void> & {
                onConflictDoNothing: () => Promise<void>;
              };
            };
            update: () => {
              set: () => {
                where: () => {
                  returning: () => Promise<Array<{ id: string }>>;
                };
              };
            };
            delete: () => {
              where: () => Promise<void>;
            };
          }) => Promise<void>,
        ) => {
          const tx = {
            select: () => ({ from: selectFrom }),
            insert: (table: unknown) => ({
              values: () => {
                const errCode =
                  (
                    options.txError as
                      { code?: string; cause?: { code?: string } } | undefined
                  )?.code ??
                  (options.txError as { cause?: { code?: string } } | undefined)
                    ?.cause?.code;
                const shouldReject =
                  table === lessonClassAccess || table === lessonUserAccess
                    ? Boolean(options.txError)
                    : errCode === '23505' ||
                      (options.txError as { constraint?: string } | undefined)
                        ?.constraint === 'lessons_course_id_courses_id_fk';
                const promise = shouldReject
                  ? Promise.reject(options.txError)
                  : Promise.resolve();
                return Object.assign(promise, {
                  onConflictDoNothing: () => promise,
                });
              },
            }),
            update: () => ({
              set: () => ({
                where: () => ({
                  returning: async () =>
                    options.updateReturnsEmpty ? [] : [{ id: 'les-1' }],
                }),
              }),
            }),
            delete: () => ({
              where: async () => {},
            }),
          };
          await cb(tx);
        },
      };
    };

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    // createLessonRecord: 23503 on lesson_class_access -> 400 INVALID_ACCESS_TARGET
    mockGetDb.mockReturnValueOnce(
      makeMutationDb({ txError: createPgError('23503', { nested: true }) }),
    );
    const createFkRes = await actualLessonsQueries.createLessonRecord({
      courseId: 'course-ck1',
      slug: 'fk-test',
      type: 'lesson',
      title: 'FK Test',
      description: '',
      unit: null,
      url: 'https://docs.example.org/fk-test',
      accessScope: 'restricted',
      allowedCourseSlugs: [],
      allowedClassIds: ['missing-class'],
      allowedUserIds: [],
      sortOrder: 1,
      isActive: true,
    });
    expect(createFkRes).toEqual({
      ok: false,
      status: 400,
      code: 'INVALID_ACCESS_TARGET',
    });

    // createLessonRecord: 23503 on lessons_course_id_courses_id_fk -> 404 COURSE_NOT_FOUND
    mockGetDb.mockReturnValueOnce(
      makeMutationDb({
        txError: createPgError('23503', {
          constraint: 'lessons_course_id_courses_id_fk',
        }),
      }),
    );
    const createMissingCourseFk = await actualLessonsQueries.createLessonRecord(
      {
        courseId: 'course-ck1',
        slug: 'fk-course',
        type: 'lesson',
        title: 'FK Course',
        description: '',
        unit: null,
        url: 'https://docs.example.org/fk-course',
        accessScope: 'course',
        allowedCourseSlugs: [],
        allowedClassIds: [],
        allowedUserIds: [],
        sortOrder: 1,
        isActive: true,
      },
    );
    expect(createMissingCourseFk).toEqual({
      ok: false,
      status: 404,
      code: 'COURSE_NOT_FOUND',
    });

    // createLessonRecord: 23505 race -> 409 SLUG_ALREADY_EXISTS
    mockGetDb.mockReturnValueOnce(
      makeMutationDb({ txError: createPgError('23505') }),
    );
    const createDupRes = await actualLessonsQueries.createLessonRecord({
      courseId: 'course-ck1',
      slug: 'dup-race',
      type: 'lesson',
      title: 'Dup Race',
      description: '',
      unit: null,
      url: 'https://docs.example.org/dup-race',
      accessScope: 'course',
      allowedCourseSlugs: [],
      allowedClassIds: [],
      allowedUserIds: [],
      sortOrder: 1,
      isActive: true,
    });
    expect(createDupRes).toEqual({
      ok: false,
      status: 409,
      code: 'SLUG_ALREADY_EXISTS',
    });

    // updateLessonRecord: 23503 on lesson_user_access -> 400 INVALID_ACCESS_TARGET
    mockGetDb.mockReturnValueOnce(
      makeMutationDb({
        existingLesson: true,
        txError: createPgError('23503'),
      }),
    );
    const updateFkRes = await actualLessonsQueries.updateLessonRecord('les-1', {
      allowedUserIds: ['missing-user'],
    });
    expect(updateFkRes).toEqual({
      ok: false,
      status: 400,
      code: 'INVALID_ACCESS_TARGET',
    });

    // updateLessonRecord: concurrent delete inside tx (.returning() empty) -> 404 LESSON_NOT_FOUND
    mockGetDb.mockReturnValueOnce(
      makeMutationDb({
        existingLesson: true,
        updateReturnsEmpty: true,
      }),
    );
    const updateMissingRes = await actualLessonsQueries.updateLessonRecord(
      'les-1',
      { isActive: false },
    );
    expect(updateMissingRes).toEqual({
      ok: false,
      status: 404,
      code: 'LESSON_NOT_FOUND',
    });

    // bulkImportLessons: missing courseSlug in courses table -> 404 COURSE_NOT_FOUND
    mockGetDb.mockReturnValueOnce({
      select: () => ({
        from: async () => [],
      }),
    });
    const bulkMissingCourseRes = await actualLessonsQueries.bulkImportLessons({
      rawText: 'https://docs.example.org/new-course-check',
      defaultCourseSlug: 'ck1',
      defaultType: 'lesson',
      defaultAccessScope: 'course',
      mode: 'upsert',
      defaultClassIds: [],
      defaultUserIds: [],
    });
    expect(bulkMissingCourseRes).toEqual({
      ok: false,
      status: 404,
      code: 'COURSE_NOT_FOUND',
    });

    // bulkImportLessons: 23503 -> 400 INVALID_ACCESS_TARGET
    mockGetDb.mockReturnValueOnce({
      select: () => ({
        from: (table: unknown) => {
          if (table === courses) {
            return Promise.resolve([{ id: 'course-ck1', slug: 'ck1' }]);
          }
          return Promise.resolve([]);
        },
      }),
      transaction: async (
        cb: (tx: {
          select: () => {
            from: (
              table: unknown,
            ) =>
              | Promise<Array<{ maxSortOrder: number }>>
              | { where: () => Promise<Array<{ id: string; slug: string }>> };
          };
          insert: (table: unknown) => {
            values: () => Promise<void> & {
              onConflictDoNothing: () => Promise<void>;
            };
          };
        }) => Promise<void>,
      ) => {
        await cb({
          select: () => ({
            from: (table: unknown) => {
              if (table === lessons) {
                return {
                  where: async () => [],
                };
              }
              return Promise.resolve([{ maxSortOrder: 37 }]);
            },
          }),
          insert: (table: unknown) => ({
            values: () => {
              const promise =
                table === lessonClassAccess
                  ? Promise.reject(createPgError('23503', { nested: true }))
                  : Promise.resolve();
              return Object.assign(promise, {
                onConflictDoNothing: () => promise,
              });
            },
          }),
        });
      },
    });

    const bulkFkRes = await actualLessonsQueries.bulkImportLessons({
      rawText: 'https://docs.example.org/new-fk-check',
      defaultCourseSlug: 'ck1',
      defaultType: 'lesson',
      defaultAccessScope: 'restricted',
      mode: 'upsert',
      defaultClassIds: ['missing-class'],
      defaultUserIds: [],
    });
    expect(bulkFkRes).toEqual({
      ok: false,
      status: 400,
      code: 'INVALID_ACCESS_TARGET',
    });

    errorSpy.mockRestore();
  });

  it('verifies createLessonRecord, updateLessonRecord scope cleanup/partial update, and deleteLessonRecord', async () => {
    const actualLessonsQueries = await vi.importActual<
      typeof import('@/lib/lessons/queries')
    >('@/lib/lessons/queries');

    const now = new Date('2026-12-09T00:00:00.000Z');
    const deletedTables: unknown[] = [];
    const updatedSets: Array<Record<string, unknown>> = [];
    const insertedGrants: Array<{ table: unknown; values: unknown }> = [];

    const makeHydratedRow = (overrides?: Record<string, unknown>) => ({
      id: 'les-1',
      courseId: 'course-ck1',
      courseSlug: 'ck1',
      slug: 'lesson-one',
      type: 'lesson',
      title: 'Lesson One',
      description: '',
      unit: null,
      url: 'https://docs.example.org/lesson-one',
      accessScope: 'restricted',
      allowedCourseSlugs: [],
      sortOrder: 1,
      isActive: true,
      createdAt: now,
      updatedAt: now,
      ...overrides,
    });

    let currentHydrated = makeHydratedRow();

    mockGetDb.mockImplementation(() => ({
      select: () => ({
        from: (table: unknown) => {
          if (table === courses) {
            return {
              where: () => ({
                limit: async () => [{ id: 'course-ck1' }],
              }),
            };
          }
          if (table === lessons) {
            return {
              where: () => ({
                limit: async () => [],
              }),
              innerJoin: () => ({
                where: () => ({
                  orderBy: async () => [currentHydrated],
                }),
              }),
            };
          }
          return {
            where: async () => [],
          };
        },
      }),
      delete: () => ({
        where: () => ({
          returning: async () =>
            currentHydrated.id === 'les-1' ? [{ id: 'les-1' }] : [],
        }),
      }),
      transaction: async (
        cb: (tx: {
          select: () => {
            from: (table: unknown) => {
              where: () => {
                limit: () => Promise<Array<Record<string, unknown>>>;
              };
            };
          };
          insert: (table: unknown) => {
            values: (val: unknown) => Promise<void> & {
              onConflictDoNothing: () => Promise<void>;
            };
          };
          update: () => {
            set: (val: Record<string, unknown>) => {
              where: () => {
                returning: () => Promise<Array<{ id: string }>>;
              };
            };
          };
          delete: (table: unknown) => {
            where: () => Promise<void>;
          };
        }) => Promise<void>,
      ) => {
        await cb({
          select: () => ({
            from: () => ({
              where: () => ({
                limit: async () => [
                  {
                    id: 'les-1',
                    slug: 'lesson-one',
                    accessScope: currentHydrated.accessScope,
                  },
                ],
              }),
            }),
          }),
          insert: (table) => ({
            values: (val) => {
              insertedGrants.push({ table, values: val });
              return Object.assign(Promise.resolve(), {
                onConflictDoNothing: () => Promise.resolve(),
              });
            },
          }),
          update: () => ({
            set: (val) => {
              updatedSets.push(val);
              return {
                where: () => ({
                  returning: async () => [{ id: 'les-1' }],
                }),
              };
            },
          }),
          delete: (table) => {
            deletedTables.push(table);
            return {
              where: async () => {},
            };
          },
        });
      },
    }));

    // createLessonRecord happy path (public strips class/user/course grants)
    currentHydrated = makeHydratedRow({ accessScope: 'public' });
    const created = await actualLessonsQueries.createLessonRecord({
      courseId: 'course-ck1',
      slug: 'lesson-one',
      type: 'lesson',
      title: 'Lesson One',
      description: '',
      unit: null,
      url: 'https://docs.example.org/lesson-one',
      accessScope: 'public',
      allowedCourseSlugs: ['ch'],
      allowedClassIds: ['class-1'],
      allowedUserIds: ['stu-1'],
      sortOrder: 1,
      isActive: true,
    });
    expect(created.ok).toBe(true);
    expect(
      insertedGrants.filter(
        (g) => g.table === lessonClassAccess || g.table === lessonUserAccess,
      ),
    ).toHaveLength(0);

    // Partial PATCH { isActive: false } must NOT wipe existing grants
    currentHydrated = makeHydratedRow({ accessScope: 'restricted' });
    await actualLessonsQueries.updateLessonRecord('les-1', { isActive: false });
    expect(deletedTables).toHaveLength(0);

    // Switching course -> restricted without allowedCourseSlugs clears allowedCourseSlugs
    currentHydrated = makeHydratedRow({ accessScope: 'course' });
    await actualLessonsQueries.updateLessonRecord('les-1', {
      accessScope: 'restricted',
    });
    expect(updatedSets.at(-1)).toMatchObject({
      accessScope: 'restricted',
      allowedCourseSlugs: [],
    });

    // Switching -> public deletes both lessonClassAccess and lessonUserAccess
    currentHydrated = makeHydratedRow({ accessScope: 'public' });
    await actualLessonsQueries.updateLessonRecord('les-1', {
      accessScope: 'public',
    });
    expect(deletedTables).toContain(lessonClassAccess);
    expect(deletedTables).toContain(lessonUserAccess);

    // deleteLessonRecord success and 404
    const deletedOk = await actualLessonsQueries.deleteLessonRecord('les-1');
    expect(deletedOk).toEqual({ ok: true, data: { deletedId: 'les-1' } });
    currentHydrated = makeHydratedRow({ id: 'other' });
    const deletedMissing =
      await actualLessonsQueries.deleteLessonRecord('missing-id');
    expect(deletedMissing).toEqual({
      ok: false,
      status: 404,
      code: 'LESSON_NOT_FOUND',
    });
  });

  it('bulkImportLessons clears stale grants/allowedCourseSlugs on upsert scope change, supports create_only + default grants, and caps sortOrder at 10000', async () => {
    const actualLessonsQueries = await vi.importActual<
      typeof import('@/lib/lessons/queries')
    >('@/lib/lessons/queries');

    const insertedLessons: Array<Record<string, unknown>> = [];
    const insertedClassGrants: unknown[] = [];
    const insertedUserGrants: unknown[] = [];
    const updatedLessons: Array<Record<string, unknown>> = [];
    const deletedTables: unknown[] = [];
    const now = new Date('2026-12-09T00:00:00.000Z');

    const makeJoinedLessonRow = (
      id: string,
      slug: string,
      accessScope: string,
      sortOrder: number,
    ) => ({
      id,
      courseId: 'course-ck1',
      courseSlug: 'ck1',
      slug,
      type: 'lesson',
      title: slug,
      description: '',
      unit: null,
      url: `https://docs.example.org/${slug}`,
      accessScope,
      allowedCourseSlugs: [],
      sortOrder,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    const setupBulkDb = (maxSortOrder: number) => {
      mockGetDb.mockReturnValue({
        select: () => ({
          from: (table: unknown) => {
            if (table === courses) {
              return Promise.resolve([{ id: 'course-ck1', slug: 'ck1' }]);
            }
            if (table === lessons) {
              return {
                innerJoin: () => ({
                  where: () => ({
                    orderBy: async () => [
                      makeJoinedLessonRow(
                        'les-existing',
                        'existing-item',
                        'public',
                        5,
                      ),
                      makeJoinedLessonRow(
                        'les-new-1',
                        'new-item-1',
                        'restricted',
                        38,
                      ),
                      makeJoinedLessonRow(
                        'les-new-2',
                        'new-item-2',
                        'restricted',
                        39,
                      ),
                    ],
                  }),
                }),
              };
            }
            return {
              where: async () => [],
            };
          },
        }),
        transaction: async (
          cb: (tx: {
            select: () => {
              from: (
                table: unknown,
              ) =>
                | Promise<Array<{ maxSortOrder: number }>>
                | { where: () => Promise<Array<{ id: string; slug: string }>> };
            };
            update: () => {
              set: (values: Record<string, unknown>) => {
                where: () => {
                  returning: () => Promise<Array<{ id: string }>>;
                };
              };
            };
            delete: (table: unknown) => {
              where: () => Promise<void>;
            };
            insert: (table: unknown) => {
              values: (
                values:
                  Record<string, unknown> | Array<Record<string, unknown>>,
              ) => Promise<void> & {
                onConflictDoNothing: () => Promise<void> & {
                  returning: () => Promise<Array<{ id: string }>>;
                };
              };
            };
          }) => Promise<void>,
        ) => {
          await cb({
            select: () => ({
              from: (table: unknown) => {
                if (table === lessons) {
                  return Object.assign(Promise.resolve([{ maxSortOrder }]), {
                    where: async () => [
                      { id: 'les-existing', slug: 'existing-item' },
                    ],
                  });
                }
                return Promise.resolve([{ maxSortOrder }]);
              },
            }),
            update: () => ({
              set: (values) => {
                updatedLessons.push(values);
                return {
                  where: () => ({
                    returning: async () => [{ id: 'les-existing' }],
                  }),
                };
              },
            }),
            delete: (table) => {
              deletedTables.push(table);
              return {
                where: async () => {},
              };
            },
            insert: (table) => ({
              values: (values) => {
                if (table === lessons) {
                  insertedLessons.push(values as Record<string, unknown>);
                } else if (table === lessonClassAccess) {
                  insertedClassGrants.push(values);
                } else if (table === lessonUserAccess) {
                  insertedUserGrants.push(values);
                }
                const resolved = Promise.resolve();
                return Object.assign(resolved, {
                  onConflictDoNothing: () =>
                    Object.assign(resolved, {
                      returning: async () => [
                        { id: String((values as { id?: string }).id ?? 'new') },
                      ],
                    }),
                });
              },
            }),
          });
        },
      });
    };

    // Upsert mode: clears grants & allowedCourseSlugs on scope -> public, sequential sortOrder
    setupBulkDb(37);
    const result = await actualLessonsQueries.bulkImportLessons({
      rawText: [
        'Existing Item | https://docs.example.org/existing-item | Unit 1 | ck1 | lesson | public',
        'New Item 1 | https://docs.example.org/new-item-1 | Unit 2 | ck1 | lesson | restricted',
        'New Item 2 | https://docs.example.org/new-item-2 | Unit 3 | ck1 | lesson | restricted',
      ].join('\n'),
      defaultCourseSlug: 'ck1',
      defaultType: 'lesson',
      defaultAccessScope: 'restricted',
      mode: 'upsert',
      defaultClassIds: [],
      defaultUserIds: [],
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.createdCount).toBe(2);
      expect(result.data.updatedCount).toBe(1);
    }
    expect(updatedLessons[0]).toMatchObject({
      accessScope: 'public',
      allowedCourseSlugs: [],
    });
    expect(deletedTables).toContain(lessonClassAccess);
    expect(deletedTables).toContain(lessonUserAccess);
    expect(insertedLessons.map((item) => item.sortOrder)).toEqual([38, 39]);

    // create_only mode + default grants + sortOrder capped at 10000
    insertedLessons.length = 0;
    updatedLessons.length = 0;
    insertedClassGrants.length = 0;
    insertedUserGrants.length = 0;
    setupBulkDb(10000);

    const createOnlyRes = await actualLessonsQueries.bulkImportLessons({
      rawText: [
        'Existing Item | https://docs.example.org/existing-item | Unit 1 | ck1 | lesson | restricted',
        'Public Override | https://docs.example.org/public-override | Unit 2 | ck1 | lesson | public',
        'Restricted New | https://docs.example.org/restricted-new | Unit 3 | ck1 | lesson | restricted',
      ].join('\n'),
      defaultCourseSlug: 'ck1',
      defaultType: 'lesson',
      defaultAccessScope: 'restricted',
      mode: 'create_only',
      defaultClassIds: ['class-vip'],
      defaultUserIds: ['stu-vip'],
    });
    expect(createOnlyRes.ok).toBe(true);
    if (createOnlyRes.ok) {
      expect(createOnlyRes.data.skippedCount).toBe(1);
      expect(createOnlyRes.data.updatedCount).toBe(0);
      expect(createOnlyRes.data.createdCount).toBe(2);
    }
    expect(updatedLessons).toHaveLength(0);
    expect(insertedLessons.map((item) => item.sortOrder)).toEqual([
      10000, 10000,
    ]);
    // Only the restricted row gets default class/user grants (public-override does not)
    expect(insertedClassGrants).toHaveLength(1);
    expect(insertedUserGrants).toHaveLength(1);
  });

  it('hydrates grants & activeOnly filtering in getCourseHubData / listLessonsForAdmin / listLessonAccessOptions and rejects inactive sessions', async () => {
    const actualCoursesQueries = await vi.importActual<
      typeof import('@/lib/courses/queries')
    >('@/lib/courses/queries');
    const actualLessonsQueries = await vi.importActual<
      typeof import('@/lib/lessons/queries')
    >('@/lib/lessons/queries');

    const now = new Date('2026-12-09T00:00:00.000Z');
    const hubSelectCalls: number[] = [];

    // Non-empty DB hydration with class/user grants
    mockGetDb.mockReturnValue({
      select: () => ({
        from: (table: unknown) => {
          if (table === courses) {
            return {
              orderBy: async () => [],
            };
          }
          if (table === lessons) {
            return {
              innerJoin: () => ({
                where: () => ({
                  orderBy: async () => {
                    hubSelectCalls.push(1);
                    return [
                      {
                        id: 'les-restricted-db',
                        courseId: 'course-ck1',
                        courseSlug: 'ck1',
                        slug: 'restricted-db',
                        type: 'lesson',
                        title: 'Restricted DB Lesson',
                        description: '',
                        unit: null,
                        url: 'https://docs.example.org/restricted-db',
                        accessScope: 'restricted',
                        allowedCourseSlugs: [],
                        sortOrder: 1,
                        isActive: true,
                        createdAt: now,
                        updatedAt: now,
                      },
                    ];
                  },
                }),
                orderBy: async () => [
                  {
                    id: 'les-inactive-admin',
                    courseId: 'course-ck1',
                    courseSlug: 'ck1',
                    slug: 'inactive-admin',
                    type: 'lesson',
                    title: 'Inactive Admin Lesson',
                    description: '',
                    unit: null,
                    url: 'https://docs.example.org/inactive-admin',
                    accessScope: 'course',
                    allowedCourseSlugs: [],
                    sortOrder: 2,
                    isActive: false,
                    createdAt: now,
                    updatedAt: now,
                  },
                ],
              }),
            };
          }
          if (table === lessonClassAccess) {
            return {
              where: async () => [
                { lessonId: 'les-restricted-db', classId: 'class-vip' },
              ],
            };
          }
          if (table === lessonUserAccess) {
            return {
              where: async () => [
                { lessonId: 'les-restricted-db', userId: 'stu-direct' },
              ],
            };
          }
          return {
            where: async () => [],
          };
        },
      }),
    });

    const directStudentHub = await actualCoursesQueries.getCourseHubData({
      role: 'student',
      userId: 'stu-direct',
      accessibleCourseSlugs: [],
      accessibleClassIds: [],
    });
    expect(hubSelectCalls).toHaveLength(1);
    expect(directStudentHub.resources[0]).toMatchObject({
      id: 'les-restricted-db',
      locked: false,
      externalUrl: '/courses/open/les-restricted-db',
    });

    const otherStudentHub = await actualCoursesQueries.getCourseHubData({
      role: 'student',
      userId: 'stu-other',
      accessibleCourseSlugs: ['ck1'],
      accessibleClassIds: ['class-regular'],
    });
    expect(otherStudentHub.resources[0]).toMatchObject({
      id: 'les-restricted-db',
      locked: true,
      lockReason: 'class_required',
      externalUrl: null,
    });

    const adminList = await actualLessonsQueries.listLessonsForAdmin();
    expect(adminList.status).toBe('ok');
    if (adminList.status === 'ok') {
      expect(adminList.lessons[0]?.isActive).toBe(false);
    }

    // listLessonAccessOptions returns structured status
    mockGetDb.mockReturnValueOnce({
      select: () => ({
        from: (table: unknown) => {
          if (table === classes) {
            return {
              innerJoin: () => ({
                orderBy: async () => [
                  {
                    id: 'class-1',
                    code: 'CK1-01',
                    name: 'CK1 Class',
                    courseId: 'course-ck1',
                    courseSlug: 'ck1',
                    isActive: true,
                  },
                ],
              }),
            };
          }
          if (table === user) {
            return {
              where: () => ({
                orderBy: async () => [
                  {
                    id: 'stu-1',
                    name: 'Active Student',
                    username: 'active_stu',
                    email: 'a@example.com',
                    studentCode: 'HV01',
                  },
                ],
              }),
            };
          }
          if (table === classEnrollments) {
            return {
              where: async () => [{ userId: 'stu-1', classId: 'class-1' }],
            };
          }
          return { where: async () => [] };
        },
      }),
    });
    const accessOk = await actualLessonsQueries.listLessonAccessOptions();
    expect(accessOk).toEqual({
      status: 'ok',
      classes: [
        {
          id: 'class-1',
          code: 'CK1-01',
          name: 'CK1 Class',
          courseId: 'course-ck1',
          courseSlug: 'ck1',
          isActive: true,
        },
      ],
      students: [
        {
          id: 'stu-1',
          name: 'Active Student',
          username: 'active_stu',
          email: 'a@example.com',
          studentCode: 'HV01',
          classIds: ['class-1'],
        },
      ],
    });

    mockGetDb.mockReturnValueOnce(null);
    expect(await actualLessonsQueries.listLessonAccessOptions()).toEqual({
      status: 'error',
    });

    // DB ok + lessons: [] -> does NOT fall back to LEGACY_RESOURCES
    mockGetDb.mockReturnValue({
      select: () => ({
        from: (table: unknown) => {
          if (table === courses) {
            return {
              orderBy: async () => [],
            };
          }
          if (table === lessons) {
            return {
              innerJoin: () => ({
                where: () => ({
                  orderBy: async () => [],
                }),
              }),
            };
          }
          return {
            where: async () => [],
          };
        },
      }),
    });

    const emptyDbHub = await actualCoursesQueries.getCourseHubData({
      role: 'admin',
    });
    expect(emptyDbHub.resources).toEqual([]);

    // DB query throws -> falls back to LEGACY_RESOURCES
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockGetDb.mockReturnValue({
      select: () => ({
        from: (table: unknown) => {
          if (table === courses) {
            return {
              orderBy: async () => [],
            };
          }
          return {
            innerJoin: () => ({
              where: () => ({
                orderBy: async () => {
                  throw new Error('lessons query failed');
                },
              }),
            }),
          };
        },
      }),
    });
    const throwingHub = await actualCoursesQueries.getCourseHubData({
      role: 'guest',
    });
    expect(throwingHub.resources).toHaveLength(LEGACY_RESOURCES.length);
    errorSpy.mockRestore();

    // DB unavailable -> falls back to LEGACY_RESOURCES
    mockGetDb.mockReturnValue(null);
    const fallbackHub = await actualCoursesQueries.getCourseHubData({
      role: 'guest',
    });
    expect(fallbackHub.resources).toHaveLength(LEGACY_RESOURCES.length);

    // Inactive user session is downgraded to guest scope
    expect(
      await actualCoursesQueries.getCourseHubViewerScope({
        user: {
          id: 'inactive-stu',
          name: 'Inactive',
          email: 'inactive@example.com',
          role: 'student',
          isActive: false,
        },
        session: { id: 's-inactive' },
      } as never),
    ).toEqual({ role: 'guest' });

    // Teacher & student scoping treat archived classes (classIsActive/isActive = false) uniformly
    mockListClassesForUser.mockResolvedValueOnce({
      status: 'ok',
      classes: [{ id: 'class-archived', courseSlug: 'ck1', isActive: false }],
    });
    const teacherScope = await actualCoursesQueries.getCourseHubViewerScope({
      user: {
        id: 'teacher-1',
        name: 'Teacher',
        email: 't@example.com',
        role: 'teacher',
      },
      session: { id: 's1' },
    } as never);
    expect(teacherScope).toEqual({
      role: 'teacher',
      userId: 'teacher-1',
      accessibleCourseSlugs: ['ck1'],
      accessibleClassIds: ['class-archived'],
    });

    mockListEnrollmentsForUser.mockResolvedValueOnce([
      {
        classId: 'class-archived',
        courseSlug: 'ck1',
        classIsActive: false,
        status: 'active',
      },
      {
        classId: 'class-dropped',
        courseSlug: 'ielts',
        classIsActive: true,
        status: 'dropped',
      },
    ]);
    const studentScope = await actualCoursesQueries.getCourseHubViewerScope({
      user: {
        id: 'student-1',
        name: 'Student',
        email: 's@example.com',
        role: 'student',
      },
      session: { id: 's2' },
    } as never);
    expect(studentScope).toEqual({
      role: 'student',
      userId: 'student-1',
      accessibleCourseSlugs: ['ck1'],
      accessibleClassIds: ['class-archived'],
    });
  });

  it('getLessonForOpenById enforces activeOnly + id filtering and distinguishes ok, not_found, db_unavailable, and error', async () => {
    const actualLessonsQueries = await vi.importActual<
      typeof import('@/lib/lessons/queries')
    >('@/lib/lessons/queries');

    mockGetDb.mockReturnValueOnce(null);
    expect(await actualLessonsQueries.getLessonForOpenById('les-1')).toEqual({
      status: 'db_unavailable',
    });

    mockGetDb.mockReturnValue({
      select: () => ({
        from: () => ({
          innerJoin: () => ({
            where: () => ({
              orderBy: () => Promise.reject(new Error('query failed')),
            }),
          }),
        }),
      }),
    });
    expect(await actualLessonsQueries.getLessonForOpenById('les-1')).toEqual({
      status: 'error',
    });

    const dialect = new PgDialect();
    let capturedWhereSql = '';
    const now = new Date('2026-12-09T00:00:00.000Z');
    mockGetDb.mockReturnValue({
      select: () => ({
        from: (table: unknown) => {
          if (table === lessons) {
            return {
              innerJoin: () => ({
                where: (condition: unknown) => {
                  capturedWhereSql = dialect.sqlToQuery(condition as never).sql;
                  return {
                    orderBy: async () => [
                      {
                        id: 'les-active',
                        courseId: 'course-ck1',
                        courseSlug: 'ck1',
                        slug: 'active-lesson',
                        type: 'lesson',
                        title: 'Active Lesson',
                        description: '',
                        unit: null,
                        url: 'https://docs.example.org/active',
                        accessScope: 'public',
                        allowedCourseSlugs: [],
                        sortOrder: 1,
                        isActive: true,
                        createdAt: now,
                        updatedAt: now,
                      },
                    ],
                  };
                },
              }),
            };
          }
          return {
            where: async () => [],
          };
        },
      }),
    });

    const okResult =
      await actualLessonsQueries.getLessonForOpenById('les-active');
    expect(okResult).toMatchObject({
      status: 'ok',
      lesson: { id: 'les-active', isActive: true },
    });
    expect(capturedWhereSql).toContain('"lessons"."id"');
    expect(capturedWhereSql).toContain('"lessons"."is_active"');

    mockGetDb.mockReturnValue({
      select: () => ({
        from: () => ({
          innerJoin: () => ({
            where: () => ({
              orderBy: async () => [],
            }),
          }),
        }),
      }),
    });
    expect(
      await actualLessonsQueries.getLessonForOpenById('les-missing'),
    ).toEqual({ status: 'not_found' });
  });
});
