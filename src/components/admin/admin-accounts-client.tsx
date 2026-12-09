'use client';

import {
  Check,
  Copy,
  Eye,
  KeyRound,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  Unlock,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  ACCOUNT_ROLES,
  type AccountRole,
  type AccountRoleFilter,
  type AccountStatusFilter,
  type AdminAccountListResponse,
  type AdminAccountRecord,
} from '@/lib/admin/accounts-validation';
import type { MessageKey } from '@/lib/i18n/messages';

interface AdminAccountsClientProps {
  currentAdminId: string;
  initialData: AdminAccountListResponse;
  initialLoadError?: boolean;
}

interface OneTimeSecretModalState {
  title: string;
  description: string;
  email: string;
  username: string | null;
  temporaryPassword: string;
}

const ROLE_BADGE_VARIANT: Record<
  AccountRole,
  'gold' | 'default' | 'secondary'
> = {
  admin: 'gold',
  teacher: 'default',
  student: 'secondary',
};

const ROLE_TEXT_KEY: Record<AccountRole, MessageKey> = {
  admin: 'admin.accounts.roleAdmin',
  teacher: 'admin.accounts.roleTeacher',
  student: 'admin.accounts.roleStudent',
};

const API_ERROR_TO_KEY: Record<string, MessageKey> = {
  EMAIL_TAKEN: 'auth.error.emailTaken',
  USERNAME_TAKEN: 'auth.error.usernameTaken',
  SELF_DEACTIVATE_FORBIDDEN: 'admin.accounts.errorSelfDeactivate',
  SELF_ROLE_CHANGE_FORBIDDEN: 'admin.accounts.errorSelfRoleChange',
  LAST_ADMIN_PROTECTED: 'admin.accounts.errorLastAdmin',
  ACCOUNT_NOT_FOUND: 'admin.accounts.errorNotFound',
  VALIDATION_ERROR: 'auth.error.requiredField',
};

export function AdminAccountsClient({
  currentAdminId,
  initialData,
  initialLoadError = false,
}: AdminAccountsClientProps) {
  const { t, locale } = useLanguage();

  const [data, setData] = useState<AdminAccountListResponse>(initialData);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<AccountRoleFilter>('all');
  const [statusFilter, setStatusFilter] = useState<AccountStatusFilter>('all');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(initialLoadError);

  const [selectedAccount, setSelectedAccount] =
    useState<AdminAccountRecord | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState('');
  const [createEmail, setCreateEmail] = useState('');
  const [createUsername, setCreateUsername] = useState('');
  const [createRole, setCreateRole] = useState<AccountRole>('student');
  const [createStudentCode, setCreateStudentCode] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [createPending, setCreatePending] = useState(false);

  const [roleTarget, setRoleTarget] = useState<AdminAccountRecord | null>(null);
  const [nextRole, setNextRole] = useState<AccountRole>('student');
  const [rolePending, setRolePending] = useState(false);

  const [lockTarget, setLockTarget] = useState<AdminAccountRecord | null>(null);
  const [lockPending, setLockPending] = useState(false);

  const [resetTarget, setResetTarget] = useState<AdminAccountRecord | null>(
    null,
  );
  const [resetPending, setResetPending] = useState(false);

  const [secretModal, setSecretModal] =
    useState<OneTimeSecretModalState | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  async function fetchAccounts(params?: {
    search?: string;
    role?: AccountRoleFilter;
    status?: AccountStatusFilter;
    page?: number;
  }) {
    const qSearch = params?.search ?? search;
    const qRole = params?.role ?? roleFilter;
    const qStatus = params?.status ?? statusFilter;
    const qPage = params?.page ?? data.page;

    setLoading(true);
    setLoadError(false);
    try {
      const sp = new URLSearchParams();
      if (qSearch.trim()) {
        sp.set('search', qSearch.trim());
      }
      if (qRole !== 'all') {
        sp.set('role', qRole);
      }
      if (qStatus !== 'all') {
        sp.set('status', qStatus);
      }
      sp.set('page', String(qPage));
      sp.set('pageSize', String(data.pageSize));

      const response = await fetch(`/api/admin/accounts?${sp.toString()}`, {
        cache: 'no-store',
      });
      if (!response.ok) {
        setLoadError(true);
        return;
      }
      const nextData = (await response.json()) as AdminAccountListResponse;
      setData(nextData);
      if (selectedAccount) {
        const refreshed = nextData.items.find(
          (item) => item.id === selectedAccount.id,
        );
        if (refreshed) {
          setSelectedAccount(refreshed);
        }
      }
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchAccounts({ page: 1 });
  }

  function resolveApiErrorMessage(code?: string): string {
    if (code && API_ERROR_TO_KEY[code]) {
      return t(API_ERROR_TO_KEY[code]);
    }
    return t('auth.error.generic');
  }

  async function handleCreateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);
    setCreatePending(true);
    try {
      const response = await fetch('/api/admin/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: createName.trim(),
          email: createEmail.trim(),
          username: createUsername.trim() || undefined,
          role: createRole,
          studentCode: createStudentCode.trim() || null,
        }),
      });
      const payload = (await response.json()) as {
        error?: string;
        account?: AdminAccountRecord;
        temporaryPassword?: string;
      };
      if (!response.ok || !payload.account || !payload.temporaryPassword) {
        setCreateError(resolveApiErrorMessage(payload.error));
        return;
      }

      setCreateOpen(false);
      setCreateName('');
      setCreateEmail('');
      setCreateUsername('');
      setCreateRole('student');
      setCreateStudentCode('');
      setCopiedSecret(false);
      setSecretModal({
        title: t('admin.accounts.secretCreateTitle'),
        description: t('admin.accounts.secretCreateDesc'),
        email: payload.account.email,
        username: payload.account.username,
        temporaryPassword: payload.temporaryPassword,
      });
      toast.success(t('admin.accounts.createSuccess'));
      await fetchAccounts({ page: 1 });
    } catch {
      setCreateError(t('auth.error.generic'));
    } finally {
      setCreatePending(false);
    }
  }

  async function handleConfirmRoleChange() {
    if (!roleTarget) {
      return;
    }
    setRolePending(true);
    try {
      const response = await fetch(`/api/admin/accounts/${roleTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: nextRole }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        toast.error(resolveApiErrorMessage(payload.error));
        return;
      }
      toast.success(t('admin.accounts.roleUpdateSuccess'));
      setRoleTarget(null);
      await fetchAccounts();
    } catch {
      toast.error(t('auth.error.generic'));
    } finally {
      setRolePending(false);
    }
  }

  async function handleConfirmToggleActive() {
    if (!lockTarget) {
      return;
    }
    const targetNextActive = !lockTarget.isActive;
    setLockPending(true);
    try {
      const response = await fetch(`/api/admin/accounts/${lockTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: targetNextActive }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        toast.error(resolveApiErrorMessage(payload.error));
        return;
      }
      toast.success(
        targetNextActive
          ? t('admin.accounts.unlockSuccess')
          : t('admin.accounts.lockSuccess'),
      );
      setLockTarget(null);
      await fetchAccounts();
    } catch {
      toast.error(t('auth.error.generic'));
    } finally {
      setLockPending(false);
    }
  }

  async function handleConfirmResetPassword() {
    if (!resetTarget) {
      return;
    }
    setResetPending(true);
    try {
      const response = await fetch(
        `/api/admin/accounts/${resetTarget.id}/reset-password`,
        { method: 'POST' },
      );
      const payload = (await response.json()) as {
        error?: string;
        email?: string;
        username?: string | null;
        temporaryPassword?: string;
      };
      if (!response.ok || !payload.temporaryPassword || !payload.email) {
        toast.error(resolveApiErrorMessage(payload.error));
        return;
      }
      setResetTarget(null);
      setCopiedSecret(false);
      setSecretModal({
        title: t('admin.accounts.secretResetTitle'),
        description: t('admin.accounts.secretResetDesc'),
        email: payload.email,
        username: payload.username ?? null,
        temporaryPassword: payload.temporaryPassword,
      });
      toast.success(t('admin.accounts.resetSuccess'));
      await fetchAccounts();
    } catch {
      toast.error(t('auth.error.generic'));
    } finally {
      setResetPending(false);
    }
  }

  async function handleCopySecret() {
    if (!secretModal) {
      return;
    }
    try {
      await navigator.clipboard.writeText(secretModal.temporaryPassword);
      setCopiedSecret(true);
      toast.success(t('admin.accounts.copiedPassword'));
    } catch {
      toast.error(t('auth.error.generic'));
    }
  }

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString(locale === 'vi' ? 'vi-VN' : 'en-US');

  return (
    <div className="space-y-6" data-testid="admin-accounts-page">
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <Badge variant="gold">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              <span>{t('nav.group.admin')}</span>
            </Badge>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {t('admin.accounts.title')}
            </h1>
            <p className="max-w-2xl text-sm text-muted-foreground">
              {t('admin.accounts.subtitle')}
            </p>
          </div>

          <Button
            type="button"
            onClick={() => {
              setCreateError(null);
              setCreateOpen(true);
            }}
            data-testid="open-create-account-button"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{t('admin.accounts.createButton')}</span>
          </Button>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div
            data-testid="kpi-total-accounts"
            className="rounded-xl border border-border bg-background p-4"
          >
            <p className="text-xs font-medium text-muted-foreground">
              {t('admin.accounts.kpiTotal')}
            </p>
            <p className="mt-1 text-2xl font-bold text-foreground">
              {data.summary.total}
            </p>
          </div>
          <div
            data-testid="kpi-active-accounts"
            className="rounded-xl border border-border bg-background p-4"
          >
            <p className="text-xs font-medium text-muted-foreground">
              {t('admin.accounts.kpiActive')}
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {data.summary.active}
            </p>
          </div>
          <div
            data-testid="kpi-inactive-accounts"
            className="rounded-xl border border-border bg-background p-4"
          >
            <p className="text-xs font-medium text-muted-foreground">
              {t('admin.accounts.kpiInactive')}
            </p>
            <p className="mt-1 text-2xl font-bold text-destructive-text">
              {data.summary.inactive}
            </p>
          </div>
          <div
            data-testid="kpi-role-breakdown"
            className="rounded-xl border border-border bg-background p-4"
          >
            <p className="text-xs font-medium text-muted-foreground">
              {t('admin.accounts.kpiRoles')}
            </p>
            <p className="mt-1 text-sm font-semibold text-foreground">
              {data.summary.adminCount} A · {data.summary.teacherCount} T ·{' '}
              {data.summary.studentCount} S
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4 shadow-xs">
        <form
          onSubmit={handleSearchSubmit}
          className="flex flex-col gap-3 md:flex-row md:items-center"
        >
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('admin.accounts.searchPlaceholder')}
              aria-label={t('admin.accounts.searchPlaceholder')}
              className="pl-9"
              data-testid="accounts-search-input"
            />
          </div>

          <select
            value={roleFilter}
            aria-label={t('admin.accounts.filterRoleLabel')}
            data-testid="accounts-role-filter"
            onChange={(event) => {
              const next = event.target.value as AccountRoleFilter;
              setRoleFilter(next);
              void fetchAccounts({ role: next, page: 1 });
            }}
            className="h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
          >
            <option value="all">{t('admin.accounts.filterRoleAll')}</option>
            <option value="student">{t('admin.accounts.roleStudent')}</option>
            <option value="teacher">{t('admin.accounts.roleTeacher')}</option>
            <option value="admin">{t('admin.accounts.roleAdmin')}</option>
          </select>

          <select
            value={statusFilter}
            aria-label={t('admin.accounts.filterStatusLabel')}
            data-testid="accounts-status-filter"
            onChange={(event) => {
              const next = event.target.value as AccountStatusFilter;
              setStatusFilter(next);
              void fetchAccounts({ status: next, page: 1 });
            }}
            className="h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
          >
            <option value="all">{t('admin.accounts.filterStatusAll')}</option>
            <option value="active">{t('admin.accounts.statusActive')}</option>
            <option value="inactive">
              {t('admin.accounts.statusInactive')}
            </option>
          </select>

          <Button
            type="submit"
            variant="outline"
            disabled={loading}
            data-testid="accounts-search-submit"
          >
            {t('admin.accounts.searchAction')}
          </Button>
        </form>
      </section>

      {loadError ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive-bg p-4 text-sm text-destructive-text"
        >
          {t('admin.accounts.loadError')}
        </div>
      ) : data.items.length === 0 ? (
        <div
          data-testid="accounts-empty-state"
          className="rounded-2xl border border-border bg-surface p-10 text-center"
        >
          <Users
            className="mx-auto h-10 w-10 text-muted-foreground"
            aria-hidden="true"
          />
          <p className="mt-3 text-base font-semibold text-foreground">
            {t('admin.accounts.emptyTitle')}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('admin.accounts.emptyDesc')}
          </p>
        </div>
      ) : (
        <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-subtle text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">{t('admin.accounts.colUser')}</th>
                  <th className="px-4 py-3">{t('admin.accounts.colRole')}</th>
                  <th className="px-4 py-3">{t('admin.accounts.colStatus')}</th>
                  <th className="px-4 py-3">
                    {t('admin.accounts.colClasses')}
                  </th>
                  <th className="px-4 py-3 text-right">
                    {t('admin.accounts.colActions')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.items.map((item) => {
                  const isSelf = item.id === currentAdminId;
                  return (
                    <tr
                      key={item.id}
                      data-testid={`account-row-${item.id}`}
                      className="hover:bg-surface-subtle/50"
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-foreground">
                          {item.name}
                          {isSelf && (
                            <span className="ml-2 text-xs font-normal text-muted-foreground">
                              ({t('admin.accounts.youBadge')})
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {item.email}
                          {item.username ? ` · @${item.username}` : ''}
                          {item.studentCode ? ` · ${item.studentCode}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={ROLE_BADGE_VARIANT[item.role]}>
                          {t(ROLE_TEXT_KEY[item.role])}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          <Badge
                            variant={item.isActive ? 'default' : 'destructive'}
                            data-testid={`account-status-${item.id}`}
                          >
                            {item.isActive
                              ? t('admin.accounts.statusActive')
                              : t('admin.accounts.statusInactive')}
                          </Badge>
                          {item.mustChangePassword && (
                            <Badge variant="outline">
                              {t('admin.accounts.mustChangeBadge')}
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {item.role === 'teacher'
                          ? t('admin.accounts.teachingCount').replace(
                              '{count}',
                              String(item.teachingClassCount),
                            )
                          : t('admin.accounts.enrolledCount').replace(
                              '{count}',
                              String(item.enrolledClassCount),
                            )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedAccount(item)}
                            data-testid={`view-account-${item.id}`}
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t('admin.accounts.actionView')}</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isSelf}
                            onClick={() => {
                              setRoleTarget(item);
                              setNextRole(item.role);
                            }}
                            data-testid={`role-account-${item.id}`}
                          >
                            <UserCog
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>{t('admin.accounts.actionRole')}</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isSelf && item.isActive}
                            onClick={() => setLockTarget(item)}
                            data-testid={`toggle-active-${item.id}`}
                          >
                            {item.isActive ? (
                              <>
                                <Lock
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>{t('admin.accounts.actionLock')}</span>
                              </>
                            ) : (
                              <>
                                <Unlock
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>{t('admin.accounts.actionUnlock')}</span>
                              </>
                            )}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setResetTarget(item)}
                            data-testid={`reset-password-${item.id}`}
                          >
                            <KeyRound
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>{t('admin.accounts.actionReset')}</span>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {data.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
              <span>
                {data.page} / {data.totalPages} ({data.total})
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={data.page <= 1 || loading}
                  onClick={() => void fetchAccounts({ page: data.page - 1 })}
                >
                  {t('admin.accounts.prevPage')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={data.page >= data.totalPages || loading}
                  onClick={() => void fetchAccounts({ page: data.page + 1 })}
                >
                  {t('admin.accounts.nextPage')}
                </Button>
              </div>
            </div>
          )}
        </section>
      )}

      {selectedAccount && (
        <section
          data-testid="account-detail-panel"
          className="rounded-2xl border border-border bg-surface p-5 shadow-xs"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-foreground">
                {selectedAccount.name}
              </h2>
              <p className="text-xs text-muted-foreground">
                {selectedAccount.email}
              </p>
            </div>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={() => setSelectedAccount(null)}
              aria-label={t('admin.accounts.closeAction')}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-xs text-muted-foreground">
                {t('admin.accounts.colRole')}
              </dt>
              <dd className="font-medium">
                {t(ROLE_TEXT_KEY[selectedAccount.role])}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {t('admin.accounts.colStatus')}
              </dt>
              <dd className="font-medium">
                {selectedAccount.isActive
                  ? t('admin.accounts.statusActive')
                  : t('admin.accounts.statusInactive')}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {t('admin.accounts.usernameLabel')}
              </dt>
              <dd className="font-medium">{selectedAccount.username ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {t('admin.accounts.createdAtLabel')}
              </dt>
              <dd className="font-medium">
                {formatDate(selectedAccount.createdAt)}
              </dd>
            </div>
          </dl>
        </section>
      )}

      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="create-account-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-foreground">
                {t('admin.accounts.createTitle')}
              </h2>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={() => setCreateOpen(false)}
                aria-label={t('admin.accounts.closeAction')}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            {createError && (
              <div
                role="alert"
                data-testid="create-account-error"
                className="mt-3 rounded-lg border border-destructive/30 bg-destructive-bg p-3 text-sm text-destructive-text"
              >
                {createError}
              </div>
            )}
            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-3.5">
              <div className="space-y-1">
                <Label htmlFor="create-account-name">
                  {t('auth.nameLabel')}
                </Label>
                <Input
                  id="create-account-name"
                  value={createName}
                  onChange={(event) => setCreateName(event.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="create-account-email">
                  {t('auth.emailLabel')}
                </Label>
                <Input
                  id="create-account-email"
                  type="email"
                  value={createEmail}
                  onChange={(event) => setCreateEmail(event.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="create-account-username">
                  {t('admin.accounts.usernameOptional')}
                </Label>
                <Input
                  id="create-account-username"
                  value={createUsername}
                  onChange={(event) => setCreateUsername(event.target.value)}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="create-account-role">
                    {t('admin.accounts.colRole')}
                  </Label>
                  <select
                    id="create-account-role"
                    value={createRole}
                    onChange={(event) =>
                      setCreateRole(event.target.value as AccountRole)
                    }
                    className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
                  >
                    {ACCOUNT_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {t(ROLE_TEXT_KEY[r])}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="create-account-code">
                    {t('admin.accounts.studentCodeOptional')}
                  </Label>
                  <Input
                    id="create-account-code"
                    value={createStudentCode}
                    onChange={(event) =>
                      setCreateStudentCode(event.target.value)
                    }
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCreateOpen(false)}
                >
                  {t('admin.accounts.cancelAction')}
                </Button>
                <Button
                  type="submit"
                  disabled={createPending}
                  data-testid="create-account-submit"
                >
                  {createPending
                    ? t('admin.accounts.savingAction')
                    : t('admin.accounts.createButton')}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {roleTarget && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="role-account-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-border bg-surface p-6 shadow-xl">
            <h2 className="text-lg font-bold text-foreground">
              {t('admin.accounts.roleDialogTitle')}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {roleTarget.name} ({roleTarget.email})
            </p>
            <div className="mt-4 space-y-1.5">
              <Label htmlFor="edit-account-role">
                {t('admin.accounts.colRole')}
              </Label>
              <select
                id="edit-account-role"
                value={nextRole}
                onChange={(event) =>
                  setNextRole(event.target.value as AccountRole)
                }
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
              >
                {ACCOUNT_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {t(ROLE_TEXT_KEY[r])}
                  </option>
                ))}
              </select>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRoleTarget(null)}
              >
                {t('admin.accounts.cancelAction')}
              </Button>
              <Button
                type="button"
                disabled={rolePending}
                onClick={() => void handleConfirmRoleChange()}
                data-testid="confirm-role-change"
              >
                {t('admin.accounts.confirmAction')}
              </Button>
            </div>
          </div>
        </div>
      )}

      {lockTarget && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="lock-account-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-border bg-surface p-6 shadow-xl">
            <h2 className="text-lg font-bold text-foreground">
              {lockTarget.isActive
                ? t('admin.accounts.lockDialogTitle')
                : t('admin.accounts.unlockDialogTitle')}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {lockTarget.isActive
                ? t('admin.accounts.lockDialogDesc')
                : t('admin.accounts.unlockDialogDesc')}{' '}
              <strong className="text-foreground">{lockTarget.email}</strong>
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setLockTarget(null)}
              >
                {t('admin.accounts.cancelAction')}
              </Button>
              <Button
                type="button"
                variant={lockTarget.isActive ? 'destructive' : 'default'}
                disabled={lockPending}
                onClick={() => void handleConfirmToggleActive()}
                data-testid="confirm-toggle-active"
              >
                {t('admin.accounts.confirmAction')}
              </Button>
            </div>
          </div>
        </div>
      )}

      {resetTarget && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="reset-password-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-border bg-surface p-6 shadow-xl">
            <h2 className="text-lg font-bold text-foreground">
              {t('admin.accounts.resetDialogTitle')}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {t('admin.accounts.resetDialogDesc')}{' '}
              <strong className="text-foreground">{resetTarget.email}</strong>
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setResetTarget(null)}
              >
                {t('admin.accounts.cancelAction')}
              </Button>
              <Button
                type="button"
                disabled={resetPending}
                onClick={() => void handleConfirmResetPassword()}
                data-testid="confirm-reset-password"
              >
                {t('admin.accounts.confirmAction')}
              </Button>
            </div>
          </div>
        </div>
      )}

      {secretModal && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="one-time-password-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-xl">
            <h2 className="text-lg font-bold text-foreground">
              {secretModal.title}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {secretModal.description}
            </p>
            <div className="mt-4 space-y-2 rounded-xl border border-border bg-background p-4 text-sm">
              <div>
                <span className="text-muted-foreground">Email: </span>
                <span className="font-medium text-foreground">
                  {secretModal.email}
                </span>
              </div>
              {secretModal.username && (
                <div>
                  <span className="text-muted-foreground">Username: </span>
                  <span className="font-medium text-foreground">
                    {secretModal.username}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 pt-1">
                <code
                  data-testid="one-time-password-value"
                  className="rounded bg-surface-subtle px-2.5 py-1.5 font-mono text-base font-bold text-primary"
                >
                  {secretModal.temporaryPassword}
                </code>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleCopySecret()}
                  data-testid="copy-one-time-password"
                >
                  {copiedSecret ? (
                    <Check className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{t('admin.accounts.copyAction')}</span>
                </Button>
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <Button
                type="button"
                onClick={() => setSecretModal(null)}
                data-testid="close-one-time-password"
              >
                {t('admin.accounts.closeAction')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
