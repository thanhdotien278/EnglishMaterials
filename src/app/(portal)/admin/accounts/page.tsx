import { AdminAccountsClient } from '@/components/admin/admin-accounts-client';
import { ForbiddenView } from '@/components/rbac/forbidden-view';
import { listAdminAccounts } from '@/lib/admin/accounts-service';
import { parseAdminAccountsQuery } from '@/lib/admin/accounts-validation';
import { requirePageAccess } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

interface AdminAccountsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function AdminAccountsPage({
  searchParams,
}: AdminAccountsPageProps) {
  const access = await requirePageAccess({
    callbackUrl: '/admin/accounts',
    allowedRoles: ['admin'],
  });
  if (!access.ok) {
    return <ForbiddenView />;
  }

  const rawParams = await searchParams;
  const query = parseAdminAccountsQuery(rawParams);
  const initialResult = await listAdminAccounts(query);

  return (
    <AdminAccountsClient
      currentAdminId={access.session.user.id}
      initialData={
        initialResult.ok
          ? initialResult.data
          : {
              items: [],
              total: 0,
              page: 1,
              pageSize: query.pageSize,
              totalPages: 1,
              summary: {
                total: 0,
                active: 0,
                inactive: 0,
                adminCount: 0,
                teacherCount: 0,
                studentCount: 0,
              },
            }
      }
      initialLoadError={!initialResult.ok}
    />
  );
}
