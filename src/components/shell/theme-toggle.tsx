'use client';

import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { t } = useLanguage();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const currentTheme = mounted ? (resolvedTheme ?? theme ?? 'light') : 'light';
  const isDark = currentTheme === 'dark';

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      aria-label={isDark ? t('shell.themeToLight') : t('shell.themeToDark')}
      data-testid="theme-toggle"
      className={cn('gap-1.5', className)}
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-accent-gold" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4 text-primary" aria-hidden="true" />
      )}
      <span className="hidden sm:inline text-xs font-medium">
        {isDark ? t('shell.themeDark') : t('shell.themeLight')}
      </span>
    </Button>
  );
}
