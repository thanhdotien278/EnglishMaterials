import type { ReactNode } from 'react';
import { ForbiddenView } from '@/components/rbac/forbidden-view';
import { requirePageAccess } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export default async function TeacherLayout({
  children,
}: {
  children: ReactNode;
}) {
  const access = await requirePageAccess({
    callbackUrl: '/teacher',
    allowedRoles: ['teacher', 'admin'],
  });

  if (!access.ok) {
    return <ForbiddenView />;
  }

  return children;
}
