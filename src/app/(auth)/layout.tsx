'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { BrandLockup } from '@/components/brand/brand-lockup';
import { useLanguage } from '@/components/providers/language-provider';
import { LanguageToggle } from '@/components/shell/language-toggle';
import { ThemeToggle } from '@/components/shell/theme-toggle';

export default function AuthLayout({ children }: { children: ReactNode }) {
  const { t } = useLanguage();

  return (
    <div className="v3-shell admin-v2 flex min-h-screen flex-col text-foreground">
      <header className="v3-topbar sticky top-0 z-20 flex h-16 items-center justify-between px-4 backdrop-blur sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            aria-label={t('brand.name')}
            className="inline-flex items-center gap-2 rounded-lg px-2 py-1 text-sm font-semibold text-[#f8ecdb] transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--a-gold)]"
          >
            <BrandLockup
              variant="inline"
              decorative
              imgClassName="h-8 sm:h-9"
            />
            <span className="hidden sm:inline">{t('brand.name')}</span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-[#d6c2e6] hover:text-[#f8ecdb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--a-gold)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('auth.backHome')}</span>
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <LanguageToggle surface="plum" />
          <ThemeToggle surface="plum" />
        </div>
      </header>

      <main className="v3-main flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6">
        <BrandLockup markWidth={128} priority className="mb-6" />
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
