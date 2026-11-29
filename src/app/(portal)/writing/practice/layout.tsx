import type { ReactNode } from 'react';
import { requirePageAccess } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export default async function WritingPracticeLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requirePageAccess({ callbackUrl: '/writing/practice' });
  return children;
}
