import { ForbiddenView } from '@/components/rbac/forbidden-view';
import { WorkspacePlaceholder } from '@/components/rbac/workspace-placeholder';
import { requirePageAccess } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export default async function TeacherGradingPage() {
  const access = await requirePageAccess({
    callbackUrl: '/teacher/grading',
    allowedRoles: ['teacher', 'admin'],
  });
  if (!access.ok) {
    return <ForbiddenView />;
  }

  return (
    <WorkspacePlaceholder
      titleKey="nav.teacherGrading"
      descKey="workspace.teacherGradingDesc"
    />
  );
}
