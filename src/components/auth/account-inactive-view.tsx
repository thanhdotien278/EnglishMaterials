'use client';

import { LockKeyhole, LogOut } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';

export function AccountInactiveView({ signedIn }: { signedIn: boolean }) {
  const { t } = useLanguage();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    if (signingOut) {
      return;
    }
    setSigningOut(true);
    try {
      await authClient.signOut();
    } finally {
      window.location.assign('/login');
    }
  }

  return (
    <div
      data-testid="account-inactive-card"
      className="rounded-2xl border border-border bg-surface p-6 text-center shadow-sm sm:p-8"
    >
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive-bg text-destructive-text">
        <LockKeyhole className="h-6 w-6" aria-hidden="true" />
      </div>
      <h1 className="mt-4 text-2xl font-bold tracking-tight text-foreground">
        {t('auth.inactive.title')}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {t('auth.inactive.description')}
      </p>
      <div className="mt-6 flex flex-col gap-2.5">
        {signedIn && (
          <Button
            type="button"
            variant="default"
            onClick={handleSignOut}
            disabled={signingOut}
            data-testid="account-inactive-signout"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>
              {signingOut
                ? t('auth.inactive.signingOut')
                : t('auth.inactive.signOut')}
            </span>
          </Button>
        )}
        <Link
          href="/login"
          data-testid="account-inactive-login-link"
          className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle"
        >
          {t('auth.inactive.backToLogin')}
        </Link>
      </div>
    </div>
  );
}
