import { HomeClient } from '@/components/home/home-client';
import { getServerSession } from '@/lib/auth';
import { listEnrollmentsForUser } from '@/lib/classes/enrollments';
import { listClassesForUser } from '@/lib/classes/queries';
import type { CourseHubResource } from '@/lib/courses/catalog';
import {
  getUnlockedCourseSlugs,
  LEGACY_RESOURCES,
  projectResourcesForViewer,
  type CourseHubViewerScope,
} from '@/lib/courses/legacy-resources';
import { getCourses } from '@/lib/courses/queries';
import { normalizeRole } from '@/lib/navigation';

function pickFeaturedPublicResources(
  publicResources: readonly CourseHubResource[],
  limit = 6,
): CourseHubResource[] {
  const picked: CourseHubResource[] = [];
  const seenIds = new Set<string>();
  const seenCourses = new Set<string>();

  for (const resource of publicResources) {
    if (picked.length >= limit) {
      break;
    }
    if (!seenCourses.has(resource.courseSlug)) {
      seenCourses.add(resource.courseSlug);
      seenIds.add(resource.id);
      picked.push(resource);
    }
  }

  for (const resource of publicResources) {
    if (picked.length >= limit) {
      break;
    }
    if (!seenIds.has(resource.id)) {
      seenIds.add(resource.id);
      picked.push(resource);
    }
  }

  return picked;
}

export default async function PortalHomePage() {
  const [session, courses] = await Promise.all([
    getServerSession(),
    getCourses(),
  ]);
  const enrolledClasses = session
    ? await listEnrollmentsForUser(session.user.id)
    : [];

  let viewerScope: CourseHubViewerScope = { role: 'guest' };
  if (session) {
    const role = normalizeRole(session.user.role);
    if (role === 'admin') {
      viewerScope = { role: 'admin' };
    } else if (role === 'teacher') {
      const teacherClasses = await listClassesForUser({
        id: session.user.id,
        role: 'teacher',
      });
      viewerScope = {
        role: 'teacher',
        accessibleCourseSlugs:
          teacherClasses.status === 'ok'
            ? teacherClasses.classes.map((item) => item.courseSlug)
            : [],
      };
    } else if (role === 'student') {
      viewerScope = {
        role: 'student',
        accessibleCourseSlugs: enrolledClasses
          .filter((item) => item.status === 'active')
          .map((item) => item.courseSlug),
      };
    }
  }

  const resources = projectResourcesForViewer(LEGACY_RESOURCES, viewerScope);
  const unlockedCourseSlugs = getUnlockedCourseSlugs(
    resources,
    viewerScope.role,
  );

  const publicResources = resources.filter((item) => item.isPublic);
  const featuredPublicResources = pickFeaturedPublicResources(publicResources, 6);

  const shellUser = session
    ? {
        id: session.user.id,
        name: session.user.name,
        username: session.user.username,
        role: session.user.role,
        mustChangePassword: session.user.mustChangePassword,
      }
    : null;

  return (
    <HomeClient
      user={shellUser}
      courses={courses}
      featuredPublicResources={featuredPublicResources}
      enrolledClasses={enrolledClasses}
      unlockedCourseSlugs={unlockedCourseSlugs}
      stats={{
        totalCourses: courses.length,
        publicResourcesCount: publicResources.length,
        totalResourcesCount: resources.length,
      }}
    />
  );
}
