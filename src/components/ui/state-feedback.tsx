'use client';

import { AlertCircle, Inbox, Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { Skeleton } from './skeleton';

type FeedbackKind = 'loading' | 'empty' | 'error';

interface StateFeedbackProps {
  kind: FeedbackKind;
  title?: string;
  description?: string;
  onRetry?: () => void;
  action?: ReactNode;
  className?: string;
}

export function StateFeedback({
  kind,
  title,
  description,
  onRetry,
  action,
  className,
}: StateFeedbackProps) {
  const { t } = useLanguage();

  const defaults: Record<FeedbackKind, { title: string; desc: string }> = {
    loading: {
      title: t('state.loadingTitle'),
      desc: t('state.loadingDesc'),
    },
    empty: {
      title: t('state.emptyTitle'),
      desc: t('state.emptyDesc'),
    },
    error: {
      title: t('state.errorTitle'),
      desc: t('state.errorDesc'),
    },
  };

  const resolvedTitle = title ?? defaults[kind].title;
  const resolvedDesc = description ?? defaults[kind].desc;

  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      aria-live={kind === 'error' ? 'assertive' : 'polite'}
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-border bg-surface p-6 text-center',
        kind === 'error' && 'border-destructive/30 bg-destructive-bg',
        className,
      )}
    >
      {kind === 'loading' ? (
        <div className="w-full max-w-xs space-y-3">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-surface-subtle text-primary">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold text-foreground">
            {resolvedTitle}
          </p>
          <p className="text-xs text-muted-foreground">{resolvedDesc}</p>
          <div className="space-y-2 pt-1">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="mx-auto h-3 w-4/5" />
          </div>
        </div>
      ) : (
        <>
          <div
            className={cn(
              'mb-3 flex h-10 w-10 items-center justify-center rounded-full',
              kind === 'error'
                ? 'bg-destructive-bg text-destructive-text'
                : 'bg-surface-subtle text-primary',
            )}
          >
            {kind === 'error' ? (
              <AlertCircle className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Inbox className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <p className="text-sm font-semibold text-foreground">
            {resolvedTitle}
          </p>
          <p className="mt-1 max-w-sm text-xs text-muted-foreground">
            {resolvedDesc}
          </p>
          {kind === 'error' && onRetry && (
            <Button
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={onRetry}
            >
              {t('state.retry')}
            </Button>
          )}
          {action ? <div className="mt-4">{action}</div> : null}
        </>
      )}
    </div>
  );
}
