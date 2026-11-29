import type { ReactNode } from 'react';
import { ForbiddenView } from '@/components/rbac/forbidden-view';
import { requirePageAccess } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const access = await requirePageAccess({
    callbackUrl: '/admin',
    allowedRoles: ['admin'],
  });

  if (!access.ok) {
    return <ForbiddenView />;
  }

  return children;
}
