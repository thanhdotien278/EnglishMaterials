import { ForbiddenView } from '@/components/rbac/forbidden-view';
import { TeacherClassesClient } from '@/components/teacher/teacher-classes-client';
import { StateFeedback } from '@/components/ui/state-feedback';
import {
  listAssignableTeachers,
  listClassesForUser,
} from '@/lib/classes/queries';
import { getCourses } from '@/lib/courses/queries';
import { normalizeRole } from '@/lib/navigation';
import { requirePageAccess } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export default async function TeacherClassesPage() {
  const access = await requirePageAccess({
    callbackUrl: '/teacher/classes',
    allowedRoles: ['teacher', 'admin'],
  });
  if (!access.ok) {
    return <ForbiddenView />;
  }

  const role =
    normalizeRole(access.session.user.role) === 'admin' ? 'admin' : 'teacher';
  const canManage = role === 'admin';

  const [classListResult, courses, availableTeachers] = await Promise.all([
    listClassesForUser({ id: access.session.user.id, role }),
    getCourses(),
    canManage ? listAssignableTeachers() : Promise.resolve([]),
  ]);

  if (classListResult.status === 'error') {
    return <StateFeedback kind="error" />;
  }

  return (
    <TeacherClassesClient
      initialClasses={classListResult.classes}
      courses={courses}
      availableTeachers={availableTeachers}
      canManage={canManage}
    />
  );
}
