'use client';

import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { useEffect } from 'react';
import { cn } from '@/lib/utils';

export interface ToastProps {
  variant: 'success' | 'error';
  message: string;
  onDismiss: () => void;
  dismissLabel: string;
  testId?: string;
  autoDismissMs?: number;
}

/**
 * Floating notification toast anchored to the bottom-right viewport corner.
 * Success toasts auto-dismiss after 5s by default; error toasts persist until dismissed.
 */
export function Toast({
  variant,
  message,
  onDismiss,
  dismissLabel,
  testId,
  autoDismissMs,
}: ToastProps) {
  const effectiveDuration =
    autoDismissMs !== undefined
      ? autoDismissMs
      : variant === 'success'
        ? 5000
        : undefined;

  useEffect(() => {
    if (!effectiveDuration || effectiveDuration <= 0) {
      return;
    }
    const timer = setTimeout(() => {
      onDismiss();
    }, effectiveDuration);
    return () => clearTimeout(timer);
  }, [effectiveDuration, message, onDismiss, variant]);

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      aria-live={variant === 'error' ? 'assertive' : 'polite'}
      data-testid={testId}
      className={cn(
        'fixed right-4 bottom-4 left-4 z-50 flex items-start gap-3 rounded-xl border p-3.5 text-sm shadow-lg print:hidden sm:left-auto sm:max-w-md',
        variant === 'error'
          ? 'border-destructive/30 bg-destructive-bg text-destructive-text'
          : 'border-success-text/20 bg-success-bg text-success-text',
      )}
    >
      {variant === 'error' ? (
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      ) : (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      )}
      <span className="flex-1 leading-snug">{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={dismissLabel}
        className="rounded-md p-0.5 opacity-75 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
