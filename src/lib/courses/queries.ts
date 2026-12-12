import { asc } from 'drizzle-orm';
import { getDb } from '@/db';
import { courses } from '@/db/schema';
import type { AppSession } from '@/lib/auth';
import { CACHE_TAGS, runCachedQuery } from '@/lib/cache';
import {
  listEnrollmentsForUser,
  type StudentEnrollmentItem,
} from '@/lib/classes/enrollments';
import { listClassesForUser } from '@/lib/classes/queries';
import {
  listLessonsForHub,
  projectLessonsForViewer,
  type LessonViewerScope,
} from '@/lib/lessons/queries';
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
    return await runCachedQuery(
      ['courses-catalog'],
      { tags: [CACHE_TAGS.COURSES], revalidate: 300 },
      async () => {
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
      },
    );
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
 * Archived classes (`isActive = false`) remain readable for active enrollments and assigned teachers,
 * matching `getViewerGuideScope` across the portal.
 */
export async function getCourseHubViewerScope(
  session: AppSession | null,
  preloadedEnrollments?: readonly StudentEnrollmentItem[],
): Promise<LessonViewerScope> {
  if (!session || session.user.isActive === false) {
    return { role: 'guest' };
  }

  const role = normalizeRole(session.user.role);
  if (role === 'guest') {
    return { role: 'guest' };
  }
  if (role === 'admin') {
    return { role: 'admin', userId: session.user.id };
  }

  if (role === 'teacher') {
    const result = await listClassesForUser({
      id: session.user.id,
      role: 'teacher',
    });
    const assignedClasses = result.status === 'ok' ? result.classes : [];
    return {
      role: 'teacher',
      userId: session.user.id,
      accessibleCourseSlugs: assignedClasses.map((item) => item.courseSlug),
      accessibleClassIds: assignedClasses.map((item) => item.id),
    };
  }

  const enrollments =
    preloadedEnrollments ?? (await listEnrollmentsForUser(session.user.id));
  const active = enrollments.filter((item) => item.status === 'active');

  return {
    role: 'student',
    userId: session.user.id,
    accessibleCourseSlugs: active.map((item) => item.courseSlug),
    accessibleClassIds: active.map((item) => item.classId),
  };
}

export async function getCourseHubData(
  viewer: boolean | AppSession | null | LessonViewerScope,
  options?: { preloadedEnrollments?: readonly StudentEnrollmentItem[] },
): Promise<CourseHubData> {
  let scope: LessonViewerScope;
  if (typeof viewer === 'boolean') {
    scope = { role: viewer ? 'admin' : 'guest' };
  } else if (viewer === null) {
    scope = { role: 'guest' };
  } else if ('user' in viewer) {
    scope = await getCourseHubViewerScope(
      viewer,
      options?.preloadedEnrollments,
    );
  } else {
    scope = viewer;
  }

  const [courseList, lessonsResult] = await Promise.all([
    getCourses(),
    listLessonsForHub(),
  ]);

  const resources =
    lessonsResult.status === 'ok'
      ? projectLessonsForViewer(lessonsResult.lessons, scope)
      : projectResourcesForViewer(LEGACY_RESOURCES, scope);

  return {
    courses: courseList,
    resources,
    viewerRole: normalizeRole(scope.role),
  };
}
