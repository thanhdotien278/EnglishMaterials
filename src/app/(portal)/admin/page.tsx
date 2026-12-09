import { AdminOverviewClient } from '@/components/admin/admin-overview-client';
import { ForbiddenView } from '@/components/rbac/forbidden-view';
import { getAdminPreviewRole } from '@/lib/admin-preview';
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

  const previewRole = await getAdminPreviewRole(access.session);

  return <AdminOverviewClient initialPreviewRole={previewRole} />;
}
