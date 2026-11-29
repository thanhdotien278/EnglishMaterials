'use client';

import { Languages } from 'lucide-react';
import { useLanguage } from '@/components/providers/language-provider';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function LanguageToggle({ className }: { className?: string }) {
  const { locale, toggleLocale, t } = useLanguage();

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={toggleLocale}
      aria-label={t('shell.langToggleLabel')}
      data-testid="language-toggle"
      className={cn('gap-1.5 font-semibold', className)}
    >
      <Languages className="h-4 w-4 text-primary" aria-hidden="true" />
      <span className={cn(locale === 'vi' ? 'text-primary' : 'text-muted-foreground')}>
        VI
      </span>
      <span className="text-border">/</span>
      <span className={cn(locale === 'en' ? 'text-primary' : 'text-muted-foreground')}>
        EN
      </span>
    </Button>
  );
}
