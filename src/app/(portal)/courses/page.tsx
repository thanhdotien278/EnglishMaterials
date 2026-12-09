import { CourseHubClient } from '@/components/courses/course-hub-client';
import { getAdminPreviewRole, getPreviewSession } from '@/lib/admin-preview';
import { getServerSession } from '@/lib/auth';
import { isValidCourseSlug, isValidResourceType } from '@/lib/courses/catalog';
import { getCourseHubData } from '@/lib/courses/queries';

function pickSingleParam(
  value: string | string[] | undefined,
): string | undefined {
  if (typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value) && value.length > 0) {
    return value[0];
  }
  return undefined;
}

export default async function CoursesPage({
  searchParams,
}: {
  searchParams: Promise<{
    course?: string | string[];
    q?: string | string[];
    type?: string | string[];
  }>;
}) {
  const [params, session] = await Promise.all([
    searchParams,
    getServerSession(),
  ]);
  const previewRole = await getAdminPreviewRole(session);
  const effectiveSession = getPreviewSession(session, previewRole);

  const rawCourse = pickSingleParam(params.course)?.trim().toLowerCase();
  const rawType = pickSingleParam(params.type)?.trim().toLowerCase();
  const rawQuery = pickSingleParam(params.q)?.trim() ?? '';

  const initialCourse = isValidCourseSlug(rawCourse) ? rawCourse : 'all';
  const initialType = isValidResourceType(rawType) ? rawType : 'all';

  const { courses, resources, viewerRole } =
    await getCourseHubData(effectiveSession);

  return (
    <CourseHubClient
      courses={courses}
      resources={resources}
      isAuthenticated={Boolean(effectiveSession)}
      viewerRole={viewerRole}
      initialCourse={initialCourse}
      initialQuery={rawQuery}
      initialType={initialType}
    />
  );
}
