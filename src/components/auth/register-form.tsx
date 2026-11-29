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
  mapAuthErrorToMessageKey,
  registerSchema,
  sanitizeCallbackUrl,
} from '@/lib/auth-helpers';
import type { MessageKey } from '@/lib/i18n/messages';

interface RegisterFormProps {
  callbackUrl: string;
  googleEnabled: boolean;
  initialErrorKey?: MessageKey | null;
}

export function RegisterForm({
  callbackUrl,
  googleEnabled,
  initialErrorKey = null,
}: RegisterFormProps) {
  const router = useRouter();
  const { t } = useLanguage();
  const safeCallbackUrl = sanitizeCallbackUrl(callbackUrl);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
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
      ? `/register?error=oauth_failed&callbackUrl=${encodeURIComponent(safeCallbackUrl)}`
      : '/register?error=oauth_failed';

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

    const parsed = registerSchema.safeParse({
      name,
      email,
      username,
      password,
      confirmPassword,
    });

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      if (firstIssue?.message === 'PASSWORD_MISMATCH') {
        setErrorKey('auth.error.passwordMismatch');
      } else if (firstIssue?.message === 'INVALID_USERNAME') {
        setErrorKey('auth.error.invalidUsername');
      } else if (firstIssue?.message === 'PASSWORD_TOO_LONG') {
        setErrorKey('auth.error.passwordTooLong');
      } else if (firstIssue?.path[0] === 'password') {
        setErrorKey('auth.error.passwordTooShort');
      } else if (firstIssue?.path[0] === 'email') {
        setErrorKey('auth.error.invalidEmail');
      } else if (firstIssue?.path[0] === 'name') {
        setErrorKey('auth.error.invalidName');
      } else {
        setErrorKey('auth.error.requiredField');
      }
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await authClient.signUp.email({
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
        ...(parsed.data.username ? { username: parsed.data.username } : {}),
      });

      if (response?.error) {
        setErrorKey(mapAuthErrorToMessageKey(response.error, 'register'));
        setIsSubmitting(false);
        return;
      }

      router.push(safeCallbackUrl);
      router.refresh();
    } catch {
      setErrorKey('auth.error.generic');
      setIsSubmitting(false);
    }
  }

  const errorMsg = errorKey ? t(errorKey) : null;

  const loginHref =
    safeCallbackUrl !== '/'
      ? `/login?callbackUrl=${encodeURIComponent(safeCallbackUrl)}`
      : '/login';

  return (
    <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm sm:p-8">
      <div className="space-y-1.5 text-center">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {t('auth.registerTitle')}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t('auth.registerSubtitle')}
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

        {errorMsg && (
          <div
            id="register-form-error"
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
            <Label htmlFor="register-name">{t('auth.nameLabel')}</Label>
            <Input
              id="register-name"
              name="name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('auth.namePlaceholder')}
              aria-invalid={errorKey === 'auth.error.invalidName' ? true : undefined}
              disabled={isSubmitting}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="register-email">{t('auth.emailLabel')}</Label>
            <Input
              id="register-email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder={t('auth.emailPlaceholder')}
              aria-invalid={
                errorKey === 'auth.error.invalidEmail' ||
                errorKey === 'auth.error.emailTaken'
                  ? true
                  : undefined
              }
              disabled={isSubmitting}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="register-username">
              {t('auth.usernameOptionalLabel')}
            </Label>
            <Input
              id="register-username"
              name="username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder={t('auth.usernamePlaceholder')}
              aria-describedby="register-username-hint"
              aria-invalid={
                errorKey === 'auth.error.invalidUsername' ||
                errorKey === 'auth.error.usernameTaken'
                  ? true
                  : undefined
              }
              disabled={isSubmitting}
            />
            <p
              id="register-username-hint"
              className="text-xs text-muted-foreground"
            >
              {t('auth.usernameHint')}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="register-password">{t('auth.passwordLabel')}</Label>
            <Input
              id="register-password"
              name="password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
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
            <Label htmlFor="register-confirm-password">
              {t('auth.confirmPasswordLabel')}
            </Label>
            <Input
              id="register-confirm-password"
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
            data-testid="register-submit-button"
          >
            {isSubmitting
              ? t('auth.registerSubmitting')
              : t('auth.registerSubmit')}
          </Button>
        </form>

        <p className="text-center text-sm text-muted-foreground">
          {t('auth.hasAccountPrompt')}{' '}
          <Link
            href={loginHref}
            className="font-semibold text-primary hover:underline"
          >
            {t('auth.goToLogin')}
          </Link>
        </p>
      </div>
    </div>
  );
}
