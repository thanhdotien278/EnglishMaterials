import { ForbiddenView } from '@/components/rbac/forbidden-view';
import { WorkspacePlaceholder } from '@/components/rbac/workspace-placeholder';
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

  return (
    <WorkspacePlaceholder
      titleKey="nav.teacherClasses"
      descKey="workspace.teacherClassesDesc"
    />
  );
}
