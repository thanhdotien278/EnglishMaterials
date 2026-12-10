'use client';

import { AlertCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';
import {
  detectLoginMethod,
  loginSchema,
  mapAuthErrorToMessageKey,
  sanitizeCallbackUrl,
} from '@/lib/auth-helpers';
import type { MessageKey } from '@/lib/i18n/messages';
import { isProtectedLessonOpenPath } from '@/lib/lessons/validation';

interface LoginFormProps {
  callbackUrl: string;
  googleEnabled: boolean;
  registrationEnabled?: boolean;
  initialErrorKey?: MessageKey | null;
  initialNoticeKey?: MessageKey | null;
}

export function LoginForm({
  callbackUrl,
  googleEnabled,
  registrationEnabled = true,
  initialErrorKey = null,
  initialNoticeKey = null,
}: LoginFormProps) {
  const router = useRouter();
  const { t } = useLanguage();
  const safeCallbackUrl = sanitizeCallbackUrl(callbackUrl);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [errorKey, setErrorKey] = useState<MessageKey | null>(initialErrorKey);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const handlePageShow = () => {
      setIsSubmitting(false);
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, []);

  const oauthErrorCallback =
    safeCallbackUrl !== '/'
      ? `/login?error=oauth_failed&callbackUrl=${encodeURIComponent(safeCallbackUrl)}`
      : '/login?error=oauth_failed';

  async function handleGoogleSignIn() {
    setErrorKey(null);
    if (!googleEnabled) {
      setErrorKey('auth.error.googleNotConfigured');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await authClient.signIn.social({
        provider: 'google',
        callbackURL: safeCallbackUrl,
        errorCallbackURL: oauthErrorCallback,
      });
      if (result?.error) {
        setErrorKey('auth.error.generic');
        setIsSubmitting(false);
        return;
      }
      const redirectUrl = (result?.data as { url?: string } | undefined)?.url;
      if (!redirectUrl) {
        setIsSubmitting(false);
      }
    } catch {
      setErrorKey('auth.error.generic');
      setIsSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorKey(null);

    const parsed = loginSchema.safeParse({ identifier, password });
    if (!parsed.success) {
      setErrorKey('auth.error.requiredField');
      return;
    }

    setIsSubmitting(true);
    try {
      const trimmedIdentifier = parsed.data.identifier;
      const method = detectLoginMethod(trimmedIdentifier);

      const response =
        method === 'email'
          ? await authClient.signIn.email({
              email: trimmedIdentifier.toLowerCase(),
              password: parsed.data.password,
            })
          : await authClient.signIn.username({
              username: trimmedIdentifier,
              password: parsed.data.password,
            });

      if (response?.error) {
        setErrorKey(
          mapAuthErrorToMessageKey(
            response.error as {
              code?: string;
              message?: string;
              status?: number;
            },
            'login',
          ),
        );
        setIsSubmitting(false);
        return;
      }

      const mustChange = Boolean(
        (response?.data?.user as { mustChangePassword?: boolean } | undefined)
          ?.mustChangePassword,
      );
      if (!mustChange && isProtectedLessonOpenPath(safeCallbackUrl)) {
        window.location.assign(safeCallbackUrl);
        return;
      }
      router.push(mustChange ? '/profile' : safeCallbackUrl);
      router.refresh();
    } catch {
      setErrorKey('auth.error.generic');
      setIsSubmitting(false);
    }
  }

  const errorMsg = errorKey ? t(errorKey) : null;
  const noticeMsg = initialNoticeKey ? t(initialNoticeKey) : null;

  const registerHref =
    safeCallbackUrl !== '/'
      ? `/register?callbackUrl=${encodeURIComponent(safeCallbackUrl)}`
      : '/register';

  return (
    <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm sm:p-8">
      <div className="space-y-1.5 text-center">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {t('auth.loginTitle')}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t('auth.loginSubtitle')}
        </p>
      </div>

      <div className="mt-6 space-y-5">
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={isSubmitting}
          onClick={handleGoogleSignIn}
          data-testid="google-signin-button"
        >
          <span
            aria-hidden="true"
            className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-surface-subtle text-[11px] font-bold text-primary"
          >
            G
          </span>
          <span>{t('auth.continueWithGoogle')}</span>
        </Button>

        <div className="relative flex items-center justify-center">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t border-border" />
          </div>
          <span className="relative bg-surface px-3 text-xs uppercase tracking-wider text-muted-foreground">
            {t('auth.orDivider')}
          </span>
        </div>

        {noticeMsg && !errorMsg && (
          <div
            role="status"
            data-testid="auth-notice"
            className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-foreground"
          >
            {noticeMsg}
          </div>
        )}

        {errorMsg && (
          <div
            id="login-form-error"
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
            <Label htmlFor="login-identifier">
              {t('auth.identifierLabel')}
            </Label>
            <Input
              id="login-identifier"
              name="identifier"
              type="text"
              autoComplete="username"
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              placeholder={t('auth.identifierPlaceholder')}
              aria-invalid={errorMsg ? true : undefined}
              aria-describedby={errorMsg ? 'login-form-error' : undefined}
              disabled={isSubmitting}
              required
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="login-password">{t('auth.passwordLabel')}</Label>
              <Link
                href="/forgot-password"
                data-testid="forgot-password-link"
                className="text-xs font-medium text-primary hover:underline"
              >
                {t('auth.forgotPasswordLink')}
              </Link>
            </div>
            <Input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={t('auth.passwordPlaceholder')}
              aria-invalid={errorMsg ? true : undefined}
              aria-describedby={errorMsg ? 'login-form-error' : undefined}
              disabled={isSubmitting}
              required
            />
          </div>

          <Button
            type="submit"
            className="w-full"
            disabled={isSubmitting}
            data-testid="login-submit-button"
          >
            {isSubmitting ? t('auth.loginSubmitting') : t('auth.loginSubmit')}
          </Button>
        </form>

        {registrationEnabled ? (
          <p className="text-center text-sm text-muted-foreground">
            {t('auth.noAccountPrompt')}{' '}
            <Link
              href={registerHref}
              className="font-semibold text-primary hover:underline"
            >
              {t('auth.goToRegister')}
            </Link>
          </p>
        ) : (
          <p
            data-testid="login-internal-notice"
            className="text-center text-xs text-muted-foreground"
          >
            {t('auth.internalAccountNotice')}
          </p>
        )}
      </div>
    </div>
  );
}
