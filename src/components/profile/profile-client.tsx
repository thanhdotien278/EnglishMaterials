'use client';

import { AlertTriangle, CheckCircle2, KeyRound, UserCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { JoinClassSection } from '@/components/profile/join-class-section';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { AppUserProfile } from '@/lib/auth';
import type { StudentEnrollmentItem } from '@/lib/classes/enrollments';
import {
  changePasswordSchema,
  mapAuthErrorToMessageKey,
  profileUpdateSchema,
} from '@/lib/auth-helpers';
import {
  normalizeLocale,
  type Locale,
  type MessageKey,
} from '@/lib/i18n/messages';
import { ROLE_LABEL_KEYS } from '@/lib/navigation';

interface ProfileClientProps {
  initialProfile: AppUserProfile;
  initialEnrollments?: StudentEnrollmentItem[];
}

export function ProfileClient({
  initialProfile,
  initialEnrollments = [],
}: ProfileClientProps) {
  const router = useRouter();
  const { t, setLocale } = useLanguage();

  const [name, setName] = useState(initialProfile.name);
  const [studentCode, setStudentCode] = useState(
    initialProfile.studentCode ?? '',
  );
  const [preferredLang, setPreferredLang] = useState<Locale>(
    initialProfile.preferredLang,
  );
  const [mustChangePassword, setMustChangePassword] = useState(
    initialProfile.mustChangePassword,
  );

  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSuccessKey, setProfileSuccessKey] = useState<MessageKey | null>(
    null,
  );
  const [profileErrorKey, setProfileErrorKey] = useState<MessageKey | null>(
    null,
  );

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordSuccessKey, setPasswordSuccessKey] =
    useState<MessageKey | null>(null);
  const [passwordErrorKey, setPasswordErrorKey] = useState<MessageKey | null>(
    null,
  );

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileSuccessKey(null);
    setProfileErrorKey(null);

    const parsed = profileUpdateSchema.safeParse({
      name,
      studentCode,
      preferredLang,
    });

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      if (firstIssue?.message === 'STUDENT_CODE_TOO_LONG') {
        setProfileErrorKey('auth.error.studentCodeTooLong');
      } else if (firstIssue?.path[0] === 'name') {
        setProfileErrorKey('auth.error.invalidName');
      } else {
        setProfileErrorKey('auth.error.requiredField');
      }
      return;
    }

    setProfileSaving(true);
    try {
      const response = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });

      const payload = (await response.json().catch(() => null)) as {
        user?: {
          name?: string;
          studentCode?: string | null;
          preferredLang?: string;
        };
      } | null;

      if (!response.ok || !payload?.user) {
        setProfileErrorKey('auth.error.generic');
        return;
      }

      const nextLang = normalizeLocale(payload.user.preferredLang);
      setName(payload.user.name ?? parsed.data.name);
      setStudentCode(payload.user.studentCode ?? '');
      setPreferredLang(nextLang);
      setLocale(nextLang);
      setProfileSuccessKey('profile.saveSuccess');
      router.refresh();
    } catch {
      setProfileErrorKey('auth.error.generic');
    } finally {
      setProfileSaving(false);
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordSuccessKey(null);
    setPasswordErrorKey(null);

    const parsed = changePasswordSchema.safeParse({
      currentPassword,
      newPassword,
      confirmPassword,
    });

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      if (firstIssue?.message === 'PASSWORD_MISMATCH') {
        setPasswordErrorKey('auth.error.passwordMismatch');
      } else if (firstIssue?.message === 'PASSWORD_UNCHANGED') {
        setPasswordErrorKey('auth.error.passwordUnchanged');
      } else if (firstIssue?.message === 'PASSWORD_TOO_LONG') {
        setPasswordErrorKey('auth.error.passwordTooLong');
      } else if (firstIssue?.path[0] === 'newPassword') {
        setPasswordErrorKey('auth.error.passwordTooShort');
      } else {
        setPasswordErrorKey('auth.error.requiredField');
      }
      return;
    }

    setPasswordSaving(true);
    try {
      const response = await fetch('/api/profile/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });

      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        code?: string;
        mustChangePassword?: boolean;
      } | null;

      if (!response.ok || !payload?.ok) {
        setPasswordErrorKey(
          mapAuthErrorToMessageKey({ code: payload?.code }, 'password'),
        );
        return;
      }

      setMustChangePassword(Boolean(payload.mustChangePassword));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccessKey('profile.changePasswordSuccess');
      router.refresh();
    } catch {
      setPasswordErrorKey('auth.error.generic');
    } finally {
      setPasswordSaving(false);
    }
  }

  const profileError = profileErrorKey ? t(profileErrorKey) : null;
  const profileSuccess = profileSuccessKey ? t(profileSuccessKey) : null;
  const passwordError = passwordErrorKey ? t(passwordErrorKey) : null;
  const passwordSuccess = passwordSuccessKey ? t(passwordSuccessKey) : null;

  return (
    <div className="space-y-6">
      <div className="v3-on-plum space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {t('profile.title')}
        </h1>
        <p className="text-sm text-muted-foreground">{t('profile.subtitle')}</p>
      </div>

      {mustChangePassword && initialProfile.hasCredentialPassword && (
        <div
          role="alert"
          data-testid="must-change-password-banner"
          className="flex items-start gap-3 rounded-xl border border-accent-gold/40 bg-accent-gold-bg p-4 text-accent-gold-text"
        >
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0"
            aria-hidden="true"
          />
          <div className="space-y-0.5 text-sm">
            <p className="font-semibold">
              {t('profile.mustChangeBannerTitle')}
            </p>
            <p>{t('profile.mustChangeBannerDesc')}</p>
          </div>
        </div>
      )}

      <JoinClassSection
        initialEnrollments={initialEnrollments}
        defaultStudentCode={initialProfile.studentCode}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <UserCheck
                  className="h-4 w-4 text-primary"
                  aria-hidden="true"
                />
                <h2 className="text-lg font-semibold text-foreground">
                  {t('profile.accountInfoTitle')}
                </h2>
              </div>
              <p className="text-xs text-muted-foreground">
                {t('profile.accountInfoDesc')}
              </p>
            </div>
            <Badge variant="gold">
              {t(ROLE_LABEL_KEYS[initialProfile.role])}
            </Badge>
          </div>

          <div className="mt-5 grid gap-3 rounded-xl border border-border bg-surface-subtle/60 p-3.5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-muted-foreground">
                {t('profile.emailLabel')}
              </span>
              <span className="font-medium text-foreground">
                {initialProfile.email}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-muted-foreground">
                {t('profile.usernameLabel')}
              </span>
              <span className="font-medium text-foreground">
                {initialProfile.displayUsername ??
                  initialProfile.username ??
                  t('profile.usernameEmpty')}
              </span>
            </div>
          </div>

          <form
            onSubmit={handleProfileSubmit}
            className="mt-5 space-y-4"
            noValidate
          >
            {profileError && (
              <div
                id="profile-form-error"
                role="alert"
                data-testid="profile-error"
                className="rounded-lg border border-destructive/30 bg-destructive-bg p-3 text-sm text-destructive-text"
              >
                {profileError}
              </div>
            )}
            {profileSuccess && (
              <div
                role="status"
                data-testid="profile-success"
                className="flex items-center gap-2 rounded-lg bg-success-bg p-3 text-sm text-success-text"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{profileSuccess}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="profile-name">{t('auth.nameLabel')}</Label>
              <Input
                id="profile-name"
                name="name"
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                aria-invalid={
                  profileErrorKey === 'auth.error.invalidName'
                    ? true
                    : undefined
                }
                disabled={profileSaving}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-student-code">
                {t('profile.studentCodeLabel')}
              </Label>
              <Input
                id="profile-student-code"
                name="studentCode"
                type="text"
                value={studentCode}
                onChange={(event) => setStudentCode(event.target.value)}
                placeholder={t('profile.studentCodePlaceholder')}
                aria-invalid={
                  profileErrorKey === 'auth.error.studentCodeTooLong'
                    ? true
                    : undefined
                }
                disabled={profileSaving}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-preferred-lang">
                {t('profile.preferredLangLabel')}
              </Label>
              <select
                id="profile-preferred-lang"
                name="preferredLang"
                value={preferredLang}
                onChange={(event) =>
                  setPreferredLang(normalizeLocale(event.target.value))
                }
                disabled={profileSaving}
                className="flex h-10 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <option value="vi">{t('profile.langOptionVi')}</option>
                <option value="en">{t('profile.langOptionEn')}</option>
              </select>
            </div>

            <Button
              type="submit"
              disabled={profileSaving}
              data-testid="profile-save-button"
            >
              {profileSaving
                ? t('profile.savingButton')
                : t('profile.saveButton')}
            </Button>
          </form>
        </section>

        <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
              <h2 className="text-lg font-semibold text-foreground">
                {t('profile.passwordSectionTitle')}
              </h2>
            </div>
            <p className="text-xs text-muted-foreground">
              {t('profile.passwordSectionDesc')}
            </p>
          </div>

          {!initialProfile.hasCredentialPassword ? (
            <p
              data-testid="oauth-only-notice"
              className="mt-5 rounded-xl border border-border bg-surface-subtle/60 p-4 text-sm text-muted-foreground"
            >
              {t('profile.oauthOnlyNotice')}
            </p>
          ) : (
            <form
              onSubmit={handlePasswordSubmit}
              className="mt-5 space-y-4"
              noValidate
            >
              {passwordError && (
                <div
                  role="alert"
                  data-testid="password-error"
                  className="rounded-lg border border-destructive/30 bg-destructive-bg p-3 text-sm text-destructive-text"
                >
                  {passwordError}
                </div>
              )}
              {passwordSuccess && (
                <div
                  role="status"
                  data-testid="password-success"
                  className="flex items-center gap-2 rounded-lg bg-success-bg p-3 text-sm text-success-text"
                >
                  <CheckCircle2
                    className="h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{passwordSuccess}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="current-password">
                  {t('profile.currentPasswordLabel')}
                </Label>
                <Input
                  id="current-password"
                  name="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  aria-invalid={
                    passwordErrorKey === 'auth.error.invalidCurrentPassword'
                      ? true
                      : undefined
                  }
                  disabled={passwordSaving}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="new-password">
                  {t('profile.newPasswordLabel')}
                </Label>
                <Input
                  id="new-password"
                  name="newPassword"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  aria-invalid={
                    passwordErrorKey === 'auth.error.passwordTooShort' ||
                    passwordErrorKey === 'auth.error.passwordTooLong' ||
                    passwordErrorKey === 'auth.error.passwordUnchanged'
                      ? true
                      : undefined
                  }
                  disabled={passwordSaving}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirm-new-password">
                  {t('profile.confirmNewPasswordLabel')}
                </Label>
                <Input
                  id="confirm-new-password"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  aria-invalid={
                    passwordErrorKey === 'auth.error.passwordMismatch'
                      ? true
                      : undefined
                  }
                  disabled={passwordSaving}
                  required
                />
              </div>

              <Button
                type="submit"
                disabled={passwordSaving}
                data-testid="password-save-button"
              >
                {passwordSaving
                  ? t('profile.changingPasswordButton')
                  : t('profile.changePasswordButton')}
              </Button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
