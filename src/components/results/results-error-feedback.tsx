'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useLanguage } from '@/components/providers/language-provider';
import { StateFeedback } from '@/components/ui/state-feedback';

interface ResultsErrorFeedbackProps {
  variant: 'list' | 'detail';
}

export function ResultsErrorFeedback({ variant }: ResultsErrorFeedbackProps) {
  const { t } = useLanguage();

  const title =
    variant === 'detail'
      ? t('results.detailDbErrorTitle')
      : t('results.dbErrorTitle');
  const description =
    variant === 'detail'
      ? t('results.detailDbErrorDesc')
      : t('results.dbErrorDesc');

  return (
    <StateFeedback
      kind="error"
      title={title}
      description={description}
      onRetry={() => {
        if (typeof window !== 'undefined') {
          window.location.reload();
        }
      }}
      action={
        variant === 'detail' ? (
          <Link
            href="/my-results"
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{t('results.detailBack')}</span>
          </Link>
        ) : undefined
      }
    />
  );
}
