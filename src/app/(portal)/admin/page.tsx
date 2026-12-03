import { AdminOverviewClient } from '@/components/admin/admin-overview-client';
import { ForbiddenView } from '@/components/rbac/forbidden-view';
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

  return <AdminOverviewClient />;
}
