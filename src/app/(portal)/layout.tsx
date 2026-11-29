import type { ReactNode } from 'react';
import { AppShell } from '@/components/shell/app-shell';
import { getServerSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function PortalLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await getServerSession();
  const shellUser = session
    ? {
        id: session.user.id,
        name: session.user.name,
        username: session.user.username,
        role: session.user.role,
        preferredLang: session.user.preferredLang,
        mustChangePassword: session.user.mustChangePassword,
      }
    : null;

  return (
    <AppShell role={shellUser?.role ?? 'guest'} user={shellUser}>
      {children}
    </AppShell>
  );
}
