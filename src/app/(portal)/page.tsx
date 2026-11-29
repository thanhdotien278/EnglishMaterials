import { HomeClient } from '@/components/home/home-client';
import { getServerSession } from '@/lib/auth';
import { getCourseHubData } from '@/lib/courses/queries';

export default async function PortalHomePage() {
  const session = await getServerSession();
  const { courses, resources } = await getCourseHubData(Boolean(session));

  const publicResources = resources.filter((item) => item.isPublic);
  const featuredPublicResources = publicResources.slice(0, 6);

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
      stats={{
        totalCourses: courses.length,
        publicResourcesCount: publicResources.length,
        totalResourcesCount: resources.length,
      }}
    />
  );
}
