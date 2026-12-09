'use client';

import { Eye, LogOut, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  ADMIN_PREVIEW_ROLES,
  type AdminPreviewRole,
} from '@/lib/admin-preview-shared';
import type { MessageKey } from '@/lib/i18n/messages';

const PREVIEW_ROLE_LABEL_KEYS: Record<AdminPreviewRole, MessageKey> = {
  guest: 'admin.preview.roleGuest',
  student: 'admin.preview.roleStudent',
  teacher: 'admin.preview.roleTeacher',
};

interface AdminPreviewBannerProps {
  previewRole: AdminPreviewRole;
  onPreviewChanged?: (nextRole: AdminPreviewRole | null) => void;
}

export function AdminPreviewBanner({
  previewRole,
  onPreviewChanged,
}: AdminPreviewBannerProps) {
  const { t } = useLanguage();
  const [pendingRole, setPendingRole] = useState<
    AdminPreviewRole | 'exit' | null
  >(null);
  const [hasError, setHasError] = useState(false);

  async function updatePreviewRole(nextRole: AdminPreviewRole | null) {
    if (pendingRole !== null) {
      return;
    }

    setPendingRole(nextRole ?? 'exit');
    setHasError(false);

    try {
      const response = await fetch('/api/admin/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: nextRole }),
      });

      if (!response.ok) {
        setHasError(true);
        setPendingRole(null);
        return;
      }

      if (onPreviewChanged) {
        onPreviewChanged(nextRole);
        setPendingRole(null);
        return;
      }

      window.location.reload();
    } catch {
      setHasError(true);
      setPendingRole(null);
    }
  }

  return (
    <div
      role="status"
      data-testid="admin-preview-banner"
      className="border-b border-accent-gold/40 bg-accent-gold-bg px-4 py-2 text-xs text-foreground sm:px-6 print:hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="gold" className="gap-1">
            <Eye className="h-3 w-3" aria-hidden="true" />
            <span>{t('admin.preview.badge')}</span>
          </Badge>
          <span className="font-medium">
            {t('admin.preview.activeNotice')}:{' '}
            <strong data-testid="admin-preview-active-role">
              {t(PREVIEW_ROLE_LABEL_KEYS[previewRole])}
            </strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div
            role="group"
            aria-label={t('admin.preview.switchRole')}
            className="flex flex-wrap items-center gap-1"
          >
            {ADMIN_PREVIEW_ROLES.map((roleOption) => {
              const isSelected = roleOption === previewRole;
              return (
                <Button
                  key={roleOption}
                  type="button"
                  size="sm"
                  variant={isSelected ? 'default' : 'outline'}
                  aria-pressed={isSelected}
                  disabled={pendingRole !== null}
                  onClick={() => updatePreviewRole(roleOption)}
                  data-testid={`admin-preview-switch-${roleOption}`}
                  className="h-7 px-2 text-xs"
                >
                  {t(PREVIEW_ROLE_LABEL_KEYS[roleOption])}
                </Button>
              );
            })}
          </div>

          <Link
            href="/admin"
            data-testid="admin-preview-admin-link"
            className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-surface px-2 text-xs font-medium text-foreground transition-colors hover:bg-surface-subtle"
          >
            <ShieldCheck
              className="h-3.5 w-3.5 text-primary"
              aria-hidden="true"
            />
            <span>{t('admin.preview.backToAdmin')}</span>
          </Link>

          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={pendingRole !== null}
            onClick={() => updatePreviewRole(null)}
            data-testid="admin-preview-exit"
            className="h-7 px-2 text-xs"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('admin.preview.exit')}</span>
          </Button>
        </div>
      </div>

      {hasError && (
        <p
          role="alert"
          data-testid="admin-preview-error"
          className="mt-1 text-xs font-medium text-destructive-text"
        >
          {t('admin.preview.error')}
        </p>
      )}
    </div>
  );
}
