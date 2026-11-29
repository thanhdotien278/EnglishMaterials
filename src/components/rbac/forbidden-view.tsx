'use client';

import { ArrowLeft, ShieldAlert, User } from 'lucide-react';
import Link from 'next/link';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';

export function ForbiddenView() {
  const { t } = useLanguage();

  return (
    <section
      role="alert"
      data-testid="forbidden-view"
      className="mx-auto max-w-xl rounded-2xl border border-destructive/30 bg-surface p-6 text-center shadow-xs sm:p-8"
    >
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive-bg text-destructive-text">
        <ShieldAlert className="h-6 w-6" aria-hidden="true" />
      </div>

      <div className="mt-4 flex justify-center">
        <Badge variant="gold">{t('rbac.forbiddenCode')}</Badge>
      </div>

      <h1 className="mt-3 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
        {t('rbac.forbiddenTitle')}
      </h1>

      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {t('rbac.forbiddenDesc')}
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{t('rbac.backHome')}</span>
        </Link>
        <Link
          href="/profile"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <User className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>{t('rbac.goProfile')}</span>
        </Link>
      </div>
    </section>
  );
}
