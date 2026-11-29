import { ForbiddenView } from '@/components/rbac/forbidden-view';
import { WorkspacePlaceholder } from '@/components/rbac/workspace-placeholder';
import { requirePageAccess } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export default async function AdminOverviewPage() {
  const access = await requirePageAccess({
    callbackUrl: '/admin',
    allowedRoles: ['admin'],
  });
  if (!access.ok) {
    return <ForbiddenView />;
  }

  return (
    <WorkspacePlaceholder
      titleKey="nav.adminOverview"
      descKey="workspace.adminOverviewDesc"
    />
  );
}
