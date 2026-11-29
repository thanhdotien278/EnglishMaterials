'use client';

import { AlertCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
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

interface LoginFormProps {
  callbackUrl: string;
  googleEnabled: boolean;
}

export function LoginForm({ callbackUrl, googleEnabled }: LoginFormProps) {
  const router = useRouter();
  const { t } = useLanguage();
  const safeCallbackUrl = sanitizeCallbackUrl(callbackUrl);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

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
      });
      if (result?.error) {
        setErrorKey('auth.error.generic');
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
        setErrorKey(mapAuthErrorToMessageKey(response.error, 'login'));
        return;
      }

      router.push(safeCallbackUrl);
      router.refresh();
    } catch {
      setErrorKey('auth.error.invalidCredentials');
    } finally {
      setIsSubmitting(false);
    }
  }

  const errorMsg = errorKey ? t(errorKey) : null;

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
        <p className="text-sm text-muted-foreground">{t('auth.loginSubtitle')}</p>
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

        {errorMsg && (
          <div
            role="alert"
            data-testid="auth-error"
            className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive-bg p-3 text-sm text-destructive-text"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="login-identifier">{t('auth.identifierLabel')}</Label>
            <Input
              id="login-identifier"
              name="identifier"
              type="text"
              autoComplete="username"
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              placeholder={t('auth.identifierPlaceholder')}
              disabled={isSubmitting}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="login-password">{t('auth.passwordLabel')}</Label>
            <Input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={t('auth.passwordPlaceholder')}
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

        <p className="text-center text-sm text-muted-foreground">
          {t('auth.noAccountPrompt')}{' '}
          <Link
            href={registerHref}
            className="font-semibold text-primary hover:underline"
          >
            {t('auth.goToRegister')}
          </Link>
        </p>
      </div>
    </div>
  );
}
