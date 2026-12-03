'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useLanguage } from '@/components/providers/language-provider';
import { StateFeedback } from '@/components/ui/state-feedback';

interface WritingPracticeErrorFeedbackProps {
  showBackToHub?: boolean;
}

export function WritingPracticeErrorFeedback({
  showBackToHub = false,
}: WritingPracticeErrorFeedbackProps) {
  const { t } = useLanguage();

  return (
    <StateFeedback
      kind="error"
      title={t('writing.practice.loadErrorTitle')}
      description={t('writing.practice.loadErrorDesc')}
      onRetry={() => {
        if (typeof window !== 'undefined') {
          window.location.reload();
        }
      }}
      action={
        showBackToHub ? (
          <Link
            href="/writing/practice"
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{t('writing.practice.backToHub')}</span>
          </Link>
        ) : undefined
      }
    />
  );
}
