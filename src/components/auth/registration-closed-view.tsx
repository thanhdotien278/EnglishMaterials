'use client';

import { ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useLanguage } from '@/components/providers/language-provider';

export function RegistrationClosedView() {
  const { t } = useLanguage();

  return (
    <div
      data-testid="registration-closed-card"
      className="rounded-2xl border border-border bg-surface p-6 text-center shadow-sm sm:p-8"
    >
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-surface-subtle text-primary">
        <ShieldAlert className="h-6 w-6" aria-hidden="true" />
      </div>
      <h1 className="mt-4 text-2xl font-bold tracking-tight text-foreground">
        {t('auth.registrationClosed.title')}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {t('auth.registrationClosed.description')}
      </p>
      <div className="mt-6">
        <Link
          href="/login"
          data-testid="registration-closed-login-link"
          className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          {t('auth.inactive.backToLogin')}
        </Link>
      </div>
    </div>
  );
}
