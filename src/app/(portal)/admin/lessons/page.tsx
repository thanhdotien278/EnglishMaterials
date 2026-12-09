import { AdminLessonsClient } from '@/components/admin/admin-lessons-client';
import { ForbiddenView } from '@/components/rbac/forbidden-view';
import { StateFeedback } from '@/components/ui/state-feedback';
import { getCourses } from '@/lib/courses/queries';
import {
  listLessonAccessOptions,
  listLessonsForAdmin,
} from '@/lib/lessons/queries';
import { requirePageAccess } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export default async function AdminLessonsPage() {
  const access = await requirePageAccess({
    callbackUrl: '/admin/lessons',
    allowedRoles: ['admin'],
  });
  if (!access.ok) {
    return <ForbiddenView />;
  }

  const [lessonsResult, courses, accessOptions] = await Promise.all([
    listLessonsForAdmin(),
    getCourses(),
    listLessonAccessOptions(),
  ]);

  if (lessonsResult.status === 'error' || accessOptions.status === 'error') {
    return <StateFeedback kind="error" />;
  }

  return (
    <AdminLessonsClient
      initialLessons={lessonsResult.lessons}
      courses={courses}
      classes={accessOptions.classes}
      students={accessOptions.students}
    />
  );
}
