import { asc } from 'drizzle-orm';
import { getDb } from '@/db';
import { courses } from '@/db/schema';
import {
  CANONICAL_COURSES,
  isValidCourseSlug,
  LEGACY_RESOURCES,
  projectResourcesForViewer,
  type CourseHubResource,
  type CourseRecord,
} from './catalog';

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
      .orderBy(asc(courses.sortOrder));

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

    return valid.length > 0 ? valid : [...CANONICAL_COURSES];
  } catch {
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
