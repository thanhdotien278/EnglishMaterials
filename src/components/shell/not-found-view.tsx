'use client';

import { ArrowLeft, BookOpen, Compass } from 'lucide-react';
import Link from 'next/link';
import { BrandLockup } from '@/components/brand/brand-lockup';
import { useLanguage } from '@/components/providers/language-provider';
import { LanguageToggle } from '@/components/shell/language-toggle';
import { ThemeToggle } from '@/components/shell/theme-toggle';
import { Badge } from '@/components/ui/badge';

export function NotFoundView() {
  const { t } = useLanguage();

  return (
    <div className="v3-shell admin-v2 flex min-h-screen flex-col text-foreground">
      <header className="v3-topbar sticky top-0 z-20 flex h-16 items-center justify-between px-4 backdrop-blur sm:px-6">
        <Link
          href="/"
          aria-label={t('brand.name')}
          className="inline-flex items-center gap-2 rounded-lg px-2 py-1 text-sm font-semibold text-[#f8ecdb] transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--a-gold)]"
        >
          <BrandLockup variant="inline" decorative imgClassName="h-8 sm:h-9" />
          <span>{t('brand.name')}</span>
        </Link>

        <div className="flex items-center gap-2">
          <LanguageToggle surface="plum" />
          <ThemeToggle surface="plum" />
        </div>
      </header>

      <main className="v3-main flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <section
          data-testid="not-found-view"
          className="mx-auto w-full max-w-xl rounded-2xl border border-border border-t-4 border-t-[color:var(--a-gold)] bg-surface p-6 text-center shadow-xs sm:p-8"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Compass className="h-6 w-6" aria-hidden="true" />
          </div>

          <div className="mt-4 flex justify-center">
            <Badge variant="gold">{t('notFound.code')}</Badge>
          </div>

          <h1 className="mt-3 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            {t('notFound.title')}
          </h1>

          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {t('notFound.desc')}
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/"
              data-testid="not-found-home"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{t('notFound.backHome')}</span>
            </Link>
            <Link
              href="/courses"
              data-testid="not-found-courses"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{t('notFound.goCourses')}</span>
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
