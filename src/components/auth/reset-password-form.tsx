'use client';

import { AlertCircle, KeyRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';
import {
  mapAuthErrorToMessageKey,
  resetPasswordSchema,
} from '@/lib/auth-helpers';
import type { MessageKey } from '@/lib/i18n/messages';

interface ResetPasswordFormProps {
  token: string | null;
  initialErrorKey?: MessageKey | null;
}

export function ResetPasswordForm({
  token,
  initialErrorKey = null,
}: ResetPasswordFormProps) {
  const router = useRouter();
  const { t } = useLanguage();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorKey, setErrorKey] = useState<MessageKey | null>(initialErrorKey);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const missingOrInvalidToken =
    !token || initialErrorKey === 'auth.reset.invalidToken';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorKey(null);

    const parsed = resetPasswordSchema.safeParse({
      token: token ?? '',
      newPassword,
      confirmPassword,
    });

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      if (firstIssue?.message === 'PASSWORD_MISMATCH') {
        setErrorKey('auth.error.passwordMismatch');
      } else if (firstIssue?.message === 'PASSWORD_TOO_LONG') {
        setErrorKey('auth.error.passwordTooLong');
      } else if (firstIssue?.path[0] === 'newPassword') {
        setErrorKey('auth.error.passwordTooShort');
      } else if (firstIssue?.path[0] === 'token') {
        setErrorKey('auth.reset.invalidToken');
      } else {
        setErrorKey('auth.error.requiredField');
      }
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await authClient.resetPassword({
        newPassword: parsed.data.newPassword,
        token: parsed.data.token,
      });

      if (response?.error) {
        setErrorKey(
          mapAuthErrorToMessageKey(
            response.error as {
              code?: string;
              message?: string;
              status?: number;
            },
            'reset',
          ),
        );
        setIsSubmitting(false);
        return;
      }

      router.push('/login?reset=success');
      router.refresh();
    } catch {
      setErrorKey('auth.error.generic');
      setIsSubmitting(false);
    }
  }

  const errorMsg = errorKey ? t(errorKey) : null;

  return (
    <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm sm:p-8">
      <div className="space-y-1.5 text-center">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {t('auth.reset.title')}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t('auth.reset.subtitle')}
        </p>
      </div>

      {missingOrInvalidToken ? (
        <div data-testid="reset-invalid-token" className="mt-6 space-y-4">
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive-bg p-3 text-sm text-destructive-text"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{t('auth.reset.invalidToken')}</span>
          </div>
          <Link
            href="/forgot-password"
            className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {t('auth.reset.requestNewLink')}
          </Link>
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          {errorMsg && (
            <div
              id="reset-form-error"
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
              <Label htmlFor="reset-new-password">
                {t('auth.reset.newPasswordLabel')}
              </Label>
              <Input
                id="reset-new-password"
                name="newPassword"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                placeholder={t('auth.passwordPlaceholder')}
                aria-invalid={
                  errorKey === 'auth.error.passwordTooShort' ||
                  errorKey === 'auth.error.passwordTooLong'
                    ? true
                    : undefined
                }
                disabled={isSubmitting}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reset-confirm-password">
                {t('auth.confirmPasswordLabel')}
              </Label>
              <Input
                id="reset-confirm-password"
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder={t('auth.passwordPlaceholder')}
                aria-invalid={
                  errorKey === 'auth.error.passwordMismatch' ? true : undefined
                }
                disabled={isSubmitting}
                required
              />
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={isSubmitting}
              data-testid="reset-submit-button"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>
                {isSubmitting
                  ? t('auth.reset.submitting')
                  : t('auth.reset.submit')}
              </span>
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}
