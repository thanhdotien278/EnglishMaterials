import { asc } from 'drizzle-orm';
import { getDb } from '@/db';
import { courses } from '@/db/schema';
import {
  CANONICAL_COURSES,
  isValidCourseSlug,
  type CourseHubResource,
  type CourseRecord,
  type CourseSlug,
} from './catalog';
import { LEGACY_RESOURCES, projectResourcesForViewer } from './legacy-resources';

function mergeWithCanonicalCourses(rows: CourseRecord[]): CourseRecord[] {
  const bySlug = new Map<CourseSlug, CourseRecord>();
  for (const row of rows) {
    bySlug.set(row.slug, row);
  }
  for (const canonical of CANONICAL_COURSES) {
    if (!bySlug.has(canonical.slug)) {
      bySlug.set(canonical.slug, canonical);
    }
  }
  return [...bySlug.values()].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.slug.localeCompare(b.slug),
  );
}

export async function getCourses(): Promise<CourseRecord[]> {
  const db = getDb();
  if (!db) {
    return [...CANONICAL_COURSES];
  }

  try {
    const rows = await db
      .select({
        id: courses.id,
        slug: courses.slug,
        titleVi: courses.titleVi,
        titleEn: courses.titleEn,
        level: courses.level,
        isPublic: courses.isPublic,
        sortOrder: courses.sortOrder,
      })
      .from(courses)
      .orderBy(asc(courses.sortOrder), asc(courses.slug));

    const valid = rows
      .filter((row): row is CourseRecord => isValidCourseSlug(row.slug))
      .map((row) => ({
        id: row.id,
        slug: row.slug,
        titleVi: row.titleVi,
        titleEn: row.titleEn,
        level: row.level,
        isPublic: Boolean(row.isPublic),
        sortOrder: row.sortOrder,
      }));

    if (valid.length === 0) {
      return [...CANONICAL_COURSES];
    }

    return valid.length === CANONICAL_COURSES.length
      ? valid
      : mergeWithCanonicalCourses(valid);
  } catch (error) {
    console.error('[courses] Failed to load courses from database:', error);
    return [...CANONICAL_COURSES];
  }
}

export interface CourseHubData {
  courses: CourseRecord[];
  resources: CourseHubResource[];
}

export async function getCourseHubData(
  isAuthenticated: boolean,
): Promise<CourseHubData> {
  const courseList = await getCourses();
  const resources = projectResourcesForViewer(LEGACY_RESOURCES, isAuthenticated);

  return {
    courses: courseList,
    resources,
  };
}
