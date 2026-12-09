import { AdminSettingsClient } from '@/components/admin/admin-settings-client';
import { ForbiddenView } from '@/components/rbac/forbidden-view';
import { StateFeedback } from '@/components/ui/state-feedback';
import { requirePageAccess } from '@/lib/rbac';
import { listSystemSettingsForAdmin } from '@/lib/settings/queries';

export const dynamic = 'force-dynamic';

export default async function AdminSettingsPage() {
  const access = await requirePageAccess({
    callbackUrl: '/admin/settings',
    allowedRoles: ['admin'],
  });
  if (!access.ok) {
    return <ForbiddenView />;
  }

  const result = await listSystemSettingsForAdmin();
  if (result.status === 'error') {
    return <StateFeedback kind="error" />;
  }

  return <AdminSettingsClient initialSettings={result.settings} />;
}
