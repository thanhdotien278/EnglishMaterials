'use client';

import type { ReactNode } from 'react';
import { Toaster } from '@/components/ui/sonner';
import { LanguageProvider, useLanguage } from './language-provider';
import { ThemeProvider } from './theme-provider';

function LocalizedToaster() {
  const { t } = useLanguage();

  return (
    <Toaster
      toastOptions={{
        closeButtonAriaLabel: t('grading.dismissToast'),
      }}
    />
  );
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <LanguageProvider>
        {children}
        <LocalizedToaster />
      </LanguageProvider>
    </ThemeProvider>
  );
}
