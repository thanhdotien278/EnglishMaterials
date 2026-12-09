'use client';

import { Languages } from 'lucide-react';
import { useLanguage } from '@/components/providers/language-provider';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function LanguageToggle({
  className,
  surface = 'default',
}: {
  className?: string;
  surface?: 'default' | 'plum';
}) {
  const { locale, toggleLocale, t } = useLanguage();
  const onPlum = surface === 'plum';

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={toggleLocale}
      aria-label={t('shell.langToggleLabel')}
      data-testid="language-toggle"
      className={cn(
        'gap-1.5 font-semibold',
        onPlum &&
          'border-white/20 bg-white/10 text-[#f8ecdb] hover:bg-white/20 hover:text-white focus-visible:ring-[color:var(--a-gold)] focus-visible:ring-offset-0',
        className,
      )}
    >
      <Languages
        className={cn(
          'h-4 w-4',
          onPlum ? 'text-[color:var(--a-gold-light)]' : 'text-primary',
        )}
        aria-hidden="true"
      />
      <span
        className={cn(
          locale === 'vi'
            ? onPlum
              ? 'text-[color:var(--a-gold-light)]'
              : 'text-primary'
            : onPlum
              ? 'text-[#d6c2e6]'
              : 'text-muted-foreground',
        )}
      >
        VI
      </span>
      <span className={onPlum ? 'text-white/30' : 'text-border'}>/</span>
      <span
        className={cn(
          locale === 'en'
            ? onPlum
              ? 'text-[color:var(--a-gold-light)]'
              : 'text-primary'
            : onPlum
              ? 'text-[#d6c2e6]'
              : 'text-muted-foreground',
        )}
      >
        EN
      </span>
    </Button>
  );
}
