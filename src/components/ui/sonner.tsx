'use client';

import type * as React from 'react';
import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { Toaster as Sonner, type ToasterProps } from 'sonner';
import { cn } from '@/lib/utils';

/**
 * Global Sonner toast viewport styled with the Academic Purple/Gold theme tokens.
 */
function Toaster({
  className,
  position = 'bottom-right',
  closeButton = true,
  richColors = true,
  toastOptions,
  style,
  ...props
}: ToasterProps) {
  const { theme = 'system' } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps['theme']}
      position={position}
      closeButton={closeButton}
      richColors={richColors}
      className={cn('toaster group print:hidden', className)}
      icons={{
        success: <CircleCheckIcon className="size-4" aria-hidden="true" />,
        info: <InfoIcon className="size-4" aria-hidden="true" />,
        warning: <TriangleAlertIcon className="size-4" aria-hidden="true" />,
        error: <OctagonXIcon className="size-4" aria-hidden="true" />,
        loading: (
          <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
        ),
      }}
      toastOptions={{
        ...toastOptions,
        classNames: {
          ...toastOptions?.classNames,
          toast: cn(
            'rounded-xl border border-border bg-popover text-popover-foreground shadow-lg print:hidden',
            toastOptions?.classNames?.toast,
          ),
          success: cn(
            'border-success-text/20 bg-success-bg text-success-text',
            toastOptions?.classNames?.success,
          ),
          error: cn(
            'border-destructive/30 bg-destructive-bg text-destructive-text',
            toastOptions?.classNames?.error,
          ),
        },
      }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': 'var(--radius)',
          ...style,
        } as React.CSSProperties
      }
      {...props}
    />
  );
}

export { Toaster };
