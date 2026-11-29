import { WorkspacePlaceholder } from '@/components/rbac/workspace-placeholder';
import { requirePageAccess } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export default async function MyResultsPage() {
  await requirePageAccess({ callbackUrl: '/my-results' });

  return (
    <WorkspacePlaceholder
      titleKey="nav.myResults"
      descKey="workspace.myResultsDesc"
    />
  );
}
