'use client';

import { CheckCircle2, Clock, History } from 'lucide-react';
import Link from 'next/link';
import { useLanguage } from '@/components/providers/language-provider';
import type { StudentSubmissionAttemptSummary } from '@/lib/results/queries';
import { cn } from '@/lib/utils';
import { formatScoreValue } from './formatters';

interface AttemptSwitcherProps {
  attempts: readonly StudentSubmissionAttemptSummary[];
  currentSubmissionId: string;
  maxAttempts: number;
}

export function AttemptSwitcher({
  attempts,
  currentSubmissionId,
  maxAttempts,
}: AttemptSwitcherProps) {
  const { t } = useLanguage();

  if (attempts.length < 2) {
    return null;
  }

  const displayedCap = Math.max(maxAttempts, attempts.length);

  return (
    <nav
      aria-label={t('results.attemptSwitcherLabel')}
      data-testid="attempt-switcher"
      className="rounded-2xl border border-border bg-surface p-4 shadow-xs print:hidden"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
          <History className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          <span>{t('results.attemptHistoryTitle')}</span>
        </div>
        <span
          aria-label={`${t('results.attemptHistoryTitle')}: ${attempts.length}/${displayedCap}`}
          className="text-xs font-medium text-muted-foreground"
        >
          {attempts.length}/{displayedCap}
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {attempts.map((attempt) => {
          const isCurrent = attempt.submissionId === currentSubmissionId;
          const isReleased =
            attempt.resultStatus === 'released' &&
            attempt.totalScore !== null &&
            attempt.maxScore !== null;

          return (
            <Link
              key={attempt.submissionId}
              href={`/my-results/${encodeURIComponent(attempt.submissionId)}`}
              aria-current={isCurrent ? 'page' : undefined}
              data-testid={`attempt-tab-${attempt.attemptNo}`}
              className={cn(
                'inline-flex items-center gap-2.5 rounded-xl border px-3.5 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                isCurrent
                  ? 'border-primary bg-primary/10 font-semibold text-primary shadow-xs dark:bg-primary/20'
                  : 'border-border bg-background/70 text-foreground hover:border-primary/40 hover:bg-surface-subtle',
              )}
            >
              <span>
                {t('results.attemptTabPrefix')} {attempt.attemptNo}
              </span>
              {isReleased ? (
                <span
                  data-testid={`attempt-tab-score-${attempt.attemptNo}`}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold',
                    isCurrent
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-success-bg text-success-text',
                  )}
                >
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  <span>
                    {formatScoreValue(attempt.totalScore as number)}/
                    {formatScoreValue(attempt.maxScore as number)}
                  </span>
                </span>
              ) : (
                <span
                  data-testid={`attempt-tab-pending-${attempt.attemptNo}`}
                  className="inline-flex items-center gap-1 rounded-full bg-accent-gold-bg px-2 py-0.5 text-xs font-semibold text-accent-gold-text"
                >
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  <span>{t('results.pendingScoreLabel')}</span>
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
