'use client';

import { ChevronRight, LogIn, LogOut, Menu, User } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';
import type { Locale } from '@/lib/i18n/messages';
import {
  getBreadcrumbKey,
  normalizeRole,
  ROLE_LABEL_KEYS,
  type UserRole,
} from '@/lib/navigation';
import { LanguageToggle } from './language-toggle';
import { ThemeToggle } from './theme-toggle';

export interface ShellUser {
  id: string;
  name: string;
  username: string | null;
  role: UserRole;
  preferredLang?: Locale;
  mustChangePassword: boolean;
}

interface AppTopbarProps {
  role?: UserRole;
  user?: ShellUser | null;
  onOpenMobileMenu: () => void;
}

export function AppTopbar({
  role = 'guest',
  user = null,
  onOpenMobileMenu,
}: AppTopbarProps) {
  const pathname = usePathname() ?? '/';
  const { t } = useLanguage();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);

  const breadcrumbKey = getBreadcrumbKey(pathname);
  const effectiveRole = normalizeRole(user?.role ?? role);
  const roleLabelKey = ROLE_LABEL_KEYS[effectiveRole];

  async function handleSignOut() {
    if (signingOut) {
      return;
    }
    setSigningOut(true);
    setSignOutFailed(false);
    try {
      const result = await authClient.signOut();
      if (result?.error) {
        setSignOutFailed(true);
        setSigningOut(false);
        return;
      }
      window.location.assign('/');
    } catch {
      setSignOutFailed(true);
      setSigningOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur sm:px-6 print:hidden">
      <div className="flex min-w-0 items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={onOpenMobileMenu}
          aria-label={t('shell.openMenu')}
          data-testid="mobile-menu-button"
          className="lg:hidden shrink-0"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </Button>

        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
          <span className="hidden sm:inline truncate font-medium text-muted-foreground">
            {t('brand.name')}
          </span>
          <ChevronRight
            className="hidden sm:inline h-4 w-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <span
            data-testid="topbar-breadcrumb"
            className="truncate font-semibold text-foreground"
          >
            {t(breadcrumbKey)}
          </span>
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <LanguageToggle />
        <ThemeToggle />
        <Badge
          variant="secondary"
          data-testid="topbar-role-badge"
          className="hidden md:inline-flex"
        >
          {t(roleLabelKey)}
        </Badge>

        {user ? (
          <div className="flex items-center gap-1.5">
            <Link
              href="/profile"
              data-testid="topbar-profile-link"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-subtle"
            >
              <User className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span className="max-w-28 truncate">{user.name}</span>
              {user.mustChangePassword && (
                <Badge variant="gold" className="px-1.5 py-0 text-[10px]">
                  {t('shell.mustChangePasswordBadge')}
                </Badge>
              )}
            </Link>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={signingOut}
              onClick={handleSignOut}
              data-testid="topbar-signout-button"
              aria-label={t('shell.signOut')}
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t('shell.signOut')}</span>
            </Button>
            {signOutFailed && (
              <span
                role="alert"
                data-testid="topbar-signout-error"
                className="text-xs font-medium text-destructive-text"
              >
                {t('shell.signOutError')}
              </span>
            )}
          </div>
        ) : (
          <Link
            href="/login"
            data-testid="topbar-login-link"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover"
          >
            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('shell.signIn')}</span>
          </Link>
        )}
      </div>
    </header>
  );
}
