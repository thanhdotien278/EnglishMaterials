'use client';

import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function ThemeToggle({
  className,
  surface = 'default',
}: {
  className?: string;
  surface?: 'default' | 'plum';
}) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { t } = useLanguage();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const currentTheme = mounted ? (resolvedTheme ?? theme ?? 'light') : 'light';
  const isDark = currentTheme === 'dark';
  const onPlum = surface === 'plum';

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      aria-label={isDark ? t('shell.themeToLight') : t('shell.themeToDark')}
      data-testid="theme-toggle"
      className={cn(
        'gap-1.5',
        onPlum &&
          'border-white/20 bg-white/10 text-[#f8ecdb] hover:bg-white/20 hover:text-white focus-visible:ring-[color:var(--a-gold)] focus-visible:ring-offset-0',
        className,
      )}
    >
      {isDark ? (
        <Sun
          className={cn(
            'h-4 w-4',
            onPlum ? 'text-[color:var(--a-gold-light)]' : 'text-accent-gold',
          )}
          aria-hidden="true"
        />
      ) : (
        <Moon
          className={cn(
            'h-4 w-4',
            onPlum ? 'text-[color:var(--a-gold-light)]' : 'text-primary',
          )}
          aria-hidden="true"
        />
      )}
      <span className="hidden sm:inline text-xs font-medium">
        {isDark ? t('shell.themeDark') : t('shell.themeLight')}
      </span>
    </Button>
  );
}
