'use client';

import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import type { AdminPreviewRole } from '@/lib/admin-preview-shared';
import { normalizeRole, type UserRole } from '@/lib/navigation';
import type { RuntimeSystemSettings } from '@/lib/settings/schema';
import { AdminPreviewBanner } from './admin-preview-banner';
import { AppSidebar } from './app-sidebar';
import { AppTopbar, type ShellUser } from './app-topbar';

export type AppShellRuntimeSettings = Pick<
  RuntimeSystemSettings,
  | 'displayName'
  | 'supportEmail'
  | 'announcement'
  | 'maintenanceEnabled'
  | 'maintenanceMessage'
>;

interface AppShellProps {
  children: ReactNode;
  role?: UserRole;
  user?: ShellUser | null;
  previewRole?: AdminPreviewRole | null;
  runtimeSettings?: AppShellRuntimeSettings;
}

export function AppShell({
  children,
  role = 'guest',
  user = null,
  previewRole = null,
  runtimeSettings,
}: AppShellProps) {
  const { t, setLocale } = useLanguage();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const lastSyncedUserPrefRef = useRef<string | null>(null);
  const normalizedRole = normalizeRole(role);

  useEffect(() => {
    if (!user?.id || !user.preferredLang) {
      lastSyncedUserPrefRef.current = null;
      return;
    }

    const syncKey = `${user.id}:${user.preferredLang}`;
    if (lastSyncedUserPrefRef.current !== syncKey) {
      lastSyncedUserPrefRef.current = syncKey;
      setLocale(user.preferredLang);
    }
  }, [user?.id, user?.preferredLang, setLocale]);

  const closeMobile = useCallback(() => {
    setMobileOpen(false);
  }, []);

  useEffect(() => {
    if (!mobileOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  return (
    <div className="v3-shell admin-v2 flex min-h-screen w-full overflow-x-clip text-foreground print:block print:min-h-0 print:overflow-visible print:bg-white">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground print:hidden"
      >
        {t('shell.skipToContent')}
      </a>

      <AppSidebar
        role={normalizedRole}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
        mobileOpen={mobileOpen}
        onCloseMobile={closeMobile}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {previewRole && <AdminPreviewBanner previewRole={previewRole} />}
        {runtimeSettings?.maintenanceEnabled ? (
          <div
            role="status"
            data-testid="system-maintenance-banner"
            className="border-b border-accent-gold/40 bg-accent-gold-bg px-4 py-2 text-xs text-foreground sm:px-6 print:hidden"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="gold">{t('shell.maintenance.badge')}</Badge>
                <span className="font-medium">
                  {normalizedRole === 'admin'
                    ? t('shell.maintenance.adminNotice')
                    : runtimeSettings.maintenanceMessage}
                </span>
                {normalizedRole !== 'admin' && runtimeSettings.supportEmail && (
                  <span className="text-muted-foreground">
                    {t('shell.maintenance.supportPrefix')}{' '}
                    <a
                      href={`mailto:${runtimeSettings.supportEmail}`}
                      className="font-medium underline"
                    >
                      {runtimeSettings.supportEmail}
                    </a>
                  </span>
                )}
              </div>
              {normalizedRole === 'admin' && (
                <Link
                  href="/admin/settings"
                  data-testid="maintenance-manage-link"
                  className="font-semibold text-primary underline"
                >
                  {t('shell.maintenance.manageLink')}
                </Link>
              )}
            </div>
          </div>
        ) : runtimeSettings?.announcement?.trim() ? (
          <div
            role="status"
            data-testid="system-announcement-banner"
            className="border-b border-border bg-surface-subtle px-4 py-2 text-xs text-foreground sm:px-6 print:hidden"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{t('shell.announcement.badge')}</Badge>
              <span>{runtimeSettings.announcement}</span>
            </div>
          </div>
        ) : null}
        <AppTopbar
          role={normalizedRole}
          user={user}
          displayName={runtimeSettings?.displayName}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />
        <main
          id="main-content"
          className="v3-main flex-1 p-4 sm:p-6 lg:p-8 print:p-0"
        >
          <div className="mx-auto w-full max-w-6xl print:max-w-none">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
