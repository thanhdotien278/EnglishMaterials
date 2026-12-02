'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { normalizeRole, type UserRole } from '@/lib/navigation';
import { AppSidebar } from './app-sidebar';
import { AppTopbar, type ShellUser } from './app-topbar';

interface AppShellProps {
  children: ReactNode;
  role?: UserRole;
  user?: ShellUser | null;
}

export function AppShell({
  children,
  role = 'guest',
  user = null,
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
    <div className="flex min-h-screen w-full overflow-x-clip bg-background text-foreground print:block print:min-h-0 print:overflow-visible">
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
        <AppTopbar
          role={normalizedRole}
          user={user}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />
        <main id="main-content" className="flex-1 p-4 sm:p-6 lg:p-8 print:p-0">
          <div className="mx-auto w-full max-w-6xl print:max-w-none">{children}</div>
        </main>
      </div>
    </div>
  );
}
