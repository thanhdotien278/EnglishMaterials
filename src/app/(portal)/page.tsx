import { HomeClient } from '@/components/home/home-client';
import { getAdminPreviewRole, getPreviewSession } from '@/lib/admin-preview';
import { getServerSession } from '@/lib/auth';
import { listEnrollmentsForUser } from '@/lib/classes/enrollments';
import type { CourseHubResource } from '@/lib/courses/catalog';
import { getUnlockedCourseSlugs } from '@/lib/courses/legacy-resources';
import { getCourseHubData } from '@/lib/courses/queries';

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
  const session = await getServerSession();
  const previewRole = await getAdminPreviewRole(session);
  const effectiveSession = getPreviewSession(session, previewRole);
  let enrolledClasses: Awaited<ReturnType<typeof listEnrollmentsForUser>> = [];
  let hubData: Awaited<ReturnType<typeof getCourseHubData>>;

  if (effectiveSession?.user.role === 'student') {
    enrolledClasses = await listEnrollmentsForUser(effectiveSession.user.id);
    hubData = await getCourseHubData(effectiveSession, {
      preloadedEnrollments: enrolledClasses,
    });
  } else {
    [hubData, enrolledClasses] = await Promise.all([
      getCourseHubData(effectiveSession),
      effectiveSession
        ? listEnrollmentsForUser(effectiveSession.user.id)
        : Promise.resolve([]),
    ]);
  }

  const { courses, resources, viewerRole } = hubData;
  const unlockedCourseSlugs = getUnlockedCourseSlugs(resources, viewerRole);

  const publicResources = resources.filter((item) => item.isPublic);
  const featuredPublicResources = pickFeaturedPublicResources(
    publicResources,
    6,
  );

  const shellUser = effectiveSession
    ? {
        id: effectiveSession.user.id,
        name: effectiveSession.user.name,
        username: effectiveSession.user.username,
        role: effectiveSession.user.role,
        mustChangePassword: effectiveSession.user.mustChangePassword,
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
