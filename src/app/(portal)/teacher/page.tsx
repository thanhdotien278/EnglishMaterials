import { ForbiddenView } from '@/components/rbac/forbidden-view';
import { TeacherOverviewClient } from '@/components/teacher/teacher-overview-client';
import { requirePageAccess } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export default async function TeacherOverviewPage() {
  const access = await requirePageAccess({
    callbackUrl: '/teacher',
    allowedRoles: ['teacher', 'admin'],
  });
  if (!access.ok) {
    return <ForbiddenView />;
  }

  const role = access.session.user.role === 'admin' ? 'admin' : 'teacher';
  return <TeacherOverviewClient role={role} />;
}
