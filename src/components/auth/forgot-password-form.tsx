'use client';

import { AlertCircle, CheckCircle2, Mail } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';
import { forgotPasswordSchema } from '@/lib/auth-helpers';
import type { MessageKey } from '@/lib/i18n/messages';

export function ForgotPasswordForm() {
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorKey(null);

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setErrorKey('auth.error.invalidEmail');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await authClient.requestPasswordReset({
        email: parsed.data.email,
        redirectTo: '/reset-password',
      });
      if (response?.error) {
        setErrorKey('auth.error.generic');
        setIsSubmitting(false);
        return;
      }
      setSubmitted(true);
    } catch {
      setErrorKey('auth.error.generic');
    } finally {
      setIsSubmitting(false);
    }
  }

  const errorMsg = errorKey ? t(errorKey) : null;

  return (
    <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm sm:p-8">
      <div className="space-y-1.5 text-center">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {t('auth.forgot.title')}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t('auth.forgot.subtitle')}
        </p>
      </div>

      {submitted ? (
        <div
          data-testid="forgot-password-success"
          role="status"
          className="mt-6 space-y-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-foreground"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-semibold">{t('auth.forgot.sentTitle')}</p>
              <p className="text-muted-foreground">
                {t('auth.forgot.sentDescription')}
              </p>
            </div>
          </div>
          <Link
            href="/login"
            className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle"
          >
            {t('auth.inactive.backToLogin')}
          </Link>
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          {errorMsg && (
            <div
              id="forgot-form-error"
              role="alert"
              data-testid="auth-error"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive-bg p-3 text-sm text-destructive-text"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="forgot-email">{t('auth.emailLabel')}</Label>
              <Input
                id="forgot-email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={t('auth.emailPlaceholder')}
                aria-invalid={errorMsg ? true : undefined}
                aria-describedby={errorMsg ? 'forgot-form-error' : undefined}
                disabled={isSubmitting}
                required
              />
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={isSubmitting}
              data-testid="forgot-submit-button"
            >
              <Mail className="h-4 w-4" aria-hidden="true" />
              <span>
                {isSubmitting
                  ? t('auth.forgot.submitting')
                  : t('auth.forgot.submit')}
              </span>
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground">
            <Link
              href="/login"
              className="font-semibold text-primary hover:underline"
            >
              {t('auth.inactive.backToLogin')}
            </Link>
          </p>
        </div>
      )}
    </div>
  );
}
