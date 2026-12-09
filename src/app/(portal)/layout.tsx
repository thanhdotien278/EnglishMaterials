import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/shell/app-shell';
import { getAdminPreviewRole, resolveEffectiveRole } from '@/lib/admin-preview';
import { getServerSession } from '@/lib/auth';
import { getRuntimeSystemSettings } from '@/lib/settings/queries';

export const dynamic = 'force-dynamic';

export default async function PortalLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [session, runtimeSettings] = await Promise.all([
    getServerSession(),
    getRuntimeSystemSettings(),
  ]);
  if (session && session.user.isActive === false) {
    redirect('/account-inactive');
  }
  const previewRole = await getAdminPreviewRole(session);
  const effectiveRole = resolveEffectiveRole(
    session?.user.role ?? 'guest',
    previewRole,
  );
  const shellUser =
    previewRole === 'guest'
      ? null
      : session
        ? {
            id: session.user.id,
            name: session.user.name,
            username: session.user.username,
            role: effectiveRole,
            preferredLang: session.user.preferredLang,
            mustChangePassword: session.user.mustChangePassword,
          }
        : null;

  return (
    <AppShell
      role={effectiveRole}
      user={shellUser}
      previewRole={previewRole}
      runtimeSettings={runtimeSettings}
    >
      {children}
    </AppShell>
  );
}
