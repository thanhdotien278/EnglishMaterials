import { asc } from 'drizzle-orm';
import { getDb } from '@/db';
import { courses } from '@/db/schema';
import type { AppSession } from '@/lib/auth';
import { listEnrollmentsForUser } from '@/lib/classes/enrollments';
import { listClassesForUser } from '@/lib/classes/queries';
import { normalizeRole, type UserRole } from '@/lib/navigation';
import {
  CANONICAL_COURSES,
  isValidCourseSlug,
  type CourseHubResource,
  type CourseRecord,
  type CourseSlug,
} from './catalog';
import {
  LEGACY_RESOURCES,
  projectResourcesForViewer,
  type CourseHubViewerScope,
} from './legacy-resources';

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
  viewerRole: UserRole;
}

/**
 * Resolves the server-side course scope for the current session without trusting client inputs.
 */
export async function getCourseHubViewerScope(
  session: AppSession | null,
): Promise<CourseHubViewerScope> {
  if (!session) {
    return { role: 'guest' };
  }

  const role = normalizeRole(session.user.role);
  if (role === 'guest') {
    return { role: 'guest' };
  }
  if (role === 'admin') {
    return { role: 'admin' };
  }

  if (role === 'teacher') {
    const result = await listClassesForUser({
      id: session.user.id,
      role: 'teacher',
    });
    return {
      role: 'teacher',
      accessibleCourseSlugs:
        result.status === 'ok'
          ? result.classes.map((item) => item.courseSlug)
          : [],
    };
  }

  const enrollments = await listEnrollmentsForUser(session.user.id);
  const active = enrollments.filter((item) => item.status === 'active');

  return {
    role: 'student',
    accessibleCourseSlugs: active.map((item) => item.courseSlug),
  };
}

export async function getCourseHubData(
  viewer: boolean | AppSession | null | CourseHubViewerScope,
): Promise<CourseHubData> {
  let scope: CourseHubViewerScope;
  if (typeof viewer === 'boolean') {
    scope = { role: viewer ? 'admin' : 'guest' };
  } else if (viewer === null) {
    scope = { role: 'guest' };
  } else if ('user' in viewer) {
    scope = await getCourseHubViewerScope(viewer);
  } else {
    scope = viewer;
  }

  const courseList = await getCourses();
  const resources = projectResourcesForViewer(LEGACY_RESOURCES, scope);

  return {
    courses: courseList,
    resources,
    viewerRole: normalizeRole(scope.role),
  };
}
