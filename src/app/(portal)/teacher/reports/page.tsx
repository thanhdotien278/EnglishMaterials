import { ForbiddenView } from '@/components/rbac/forbidden-view';
import { WorkspacePlaceholder } from '@/components/rbac/workspace-placeholder';
import { requirePageAccess } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export default async function TeacherReportsPage() {
  const access = await requirePageAccess({
    callbackUrl: '/teacher/reports',
    allowedRoles: ['teacher', 'admin'],
  });
  if (!access.ok) {
    return <ForbiddenView />;
  }

  return (
    <WorkspacePlaceholder
      titleKey="nav.teacherReports"
      descKey="workspace.teacherReportsDesc"
    />
  );
}
