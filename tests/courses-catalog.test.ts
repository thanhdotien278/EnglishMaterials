import { describe, expect, it } from 'vitest';
import { seedCourses } from '@/db/seed';
import {
  buildLegacyResourceUrl,
  CANONICAL_COURSES,
  filterCourseResources,
  LEGACY_BASE_URL,
  LEGACY_RESOURCES,
  projectResourcesForViewer,
} from '@/lib/courses/catalog';

describe('Course catalog and idempotent seed', () => {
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
    expect(CANONICAL_COURSES.map((c) => c.sortOrder)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('builds valid legacy GitHub Pages URLs and hides private URLs from unauthenticated guests', () => {
    expect(LEGACY_BASE_URL.endsWith('/')).toBe(false);
    expect(LEGACY_BASE_URL).toBe('https://resources.example.com');
    expect(buildLegacyResourceUrl('/vstep-writing-en/')).toBe(
      `${LEGACY_BASE_URL}/vstep-writing-en/`,
    );

    const guestView = projectResourcesForViewer(LEGACY_RESOURCES, false);
    const publicItem = guestView.find((item) => item.id === 'ielts-library');
    const privateItem = guestView.find((item) => item.id === 'ck1-u1-lesson');

    expect(publicItem?.locked).toBe(false);
    expect(publicItem?.externalUrl).toBe(
      `${LEGACY_BASE_URL}/kho-tai-lieu-ielts/`,
    );

    expect(privateItem?.locked).toBe(true);
    expect(privateItem?.externalUrl).toBeNull();

    const authView = projectResourcesForViewer(LEGACY_RESOURCES, true);
    const unlockedItem = authView.find((item) => item.id === 'ck1-u1-lesson');
    expect(unlockedItem?.locked).toBe(false);
    expect(unlockedItem?.externalUrl).toBe(
      `${LEGACY_BASE_URL}/B1-Unit-1-sport-fitness-en/`,
    );
  });

  it('filters resources by courseSlug, type, publicOnly, and case-insensitive search query', () => {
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

    const empty = filterCourseResources(allForAuth, {
      query: 'non-existent-topic-xyz',
    });
    expect(empty).toEqual([]);
  });

  it('seedCourses upserts all 6 canonical courses idempotently across repeated runs', async () => {
    const store = new Map<string, Record<string, unknown>>();

    const mockDb = {
      insert: () => ({
        values: (row: Record<string, unknown>) => ({
          onConflictDoUpdate: async ({
            set,
          }: {
            target: unknown;
            set: Record<string, unknown>;
          }) => {
            const slug = String(row.slug);
            const existing = store.get(slug);
            store.set(slug, existing ? { ...existing, ...set } : { ...row });
          },
        }),
      }),
    };

    const firstCount = await seedCourses(
      mockDb as unknown as Parameters<typeof seedCourses>[0],
    );
    const secondCount = await seedCourses(
      mockDb as unknown as Parameters<typeof seedCourses>[0],
    );

    expect(firstCount).toBe(6);
    expect(secondCount).toBe(6);
    expect(store.size).toBe(6);
    expect([...store.keys()]).toEqual([
      'ck1',
      'ch',
      'life-pre',
      'ielts',
      'writing',
      'speaking',
    ]);
  });
});
