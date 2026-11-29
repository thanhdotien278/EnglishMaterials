import type { ReactNode } from 'react';
import { requirePageAccess } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export default async function MyResultsLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requirePageAccess({ callbackUrl: '/my-results' });
  return children;
}
