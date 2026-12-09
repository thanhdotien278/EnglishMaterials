'use client';

import {
  ArrowRight,
  BarChart3,
  BookMarked,
  BookOpen,
  CheckSquare,
  Eye,
  LogOut,
  Settings,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useState, type ComponentType } from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  ADMIN_PREVIEW_ROLES,
  type AdminPreviewRole,
} from '@/lib/admin-preview-shared';
import type { MessageKey } from '@/lib/i18n/messages';
import { ROLE_LABEL_KEYS } from '@/lib/navigation';
import { cn } from '@/lib/utils';

const FOCUS_RING_CLASS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

interface AdminCard {
  id: string;
  testId: string;
  href: string;
  titleKey: MessageKey;
  descKey: MessageKey;
  icon: ComponentType<{ className?: string }>;
}

const ADMIN_OVERVIEW_CARDS: readonly AdminCard[] = [
  {
    id: 'accounts',
    testId: 'admin-card-accounts',
    href: '/admin/accounts',
    titleKey: 'admin.accounts.cardTitle',
    descKey: 'admin.accounts.cardDesc',
    icon: ShieldCheck,
  },
  {
    id: 'lessons',
    testId: 'admin-card-lessons',
    href: '/admin/lessons',
    titleKey: 'admin.lessons.cardTitle',
    descKey: 'admin.lessons.cardDesc',
    icon: BookMarked,
  },
  {
    id: 'settings',
    testId: 'admin-card-settings',
    href: '/admin/settings',
    titleKey: 'admin.settings.cardTitle',
    descKey: 'admin.settings.cardDesc',
    icon: Settings,
  },
  {
    id: 'classes',
    testId: 'admin-card-classes',
    href: '/teacher/classes',
    titleKey: 'home.quickAction.teacherClassesTitle',
    descKey: 'home.quickAction.teacherClassesDesc',
    icon: Users,
  },
  {
    id: 'grading',
    testId: 'admin-card-grading',
    href: '/teacher/grading',
    titleKey: 'home.quickAction.teacherGradingTitle',
    descKey: 'home.quickAction.teacherGradingDesc',
    icon: CheckSquare,
  },
  {
    id: 'reports',
    testId: 'admin-card-reports',
    href: '/teacher/reports',
    titleKey: 'home.quickAction.teacherReportsTitle',
    descKey: 'home.quickAction.teacherReportsDesc',
    icon: BarChart3,
  },
  {
    id: 'courses',
    testId: 'admin-card-courses',
    href: '/courses',
    titleKey: 'home.quickAction.coursesTitle',
    descKey: 'home.quickAction.coursesDesc',
    icon: BookOpen,
  },
  {
    id: 'profile',
    testId: 'admin-card-profile',
    href: '/profile',
    titleKey: 'home.quickAction.profileTitle',
    descKey: 'home.quickAction.profileDesc',
    icon: User,
  },
];

const PREVIEW_ROLE_LABEL_KEYS: Record<AdminPreviewRole, MessageKey> = {
  guest: 'admin.preview.roleGuest',
  student: 'admin.preview.roleStudent',
  teacher: 'admin.preview.roleTeacher',
};

interface AdminOverviewClientProps {
  initialPreviewRole?: AdminPreviewRole | null;
  onPreviewChanged?: (nextRole: AdminPreviewRole | null) => void;
}

export function AdminOverviewClient({
  initialPreviewRole = null,
  onPreviewChanged,
}: AdminOverviewClientProps) {
  const { t } = useLanguage();
  const [activePreviewRole, setActivePreviewRole] =
    useState<AdminPreviewRole | null>(initialPreviewRole);
  const [pendingRole, setPendingRole] = useState<
    AdminPreviewRole | 'exit' | null
  >(null);
  const [previewError, setPreviewError] = useState(false);

  async function handleSelectPreviewRole(nextRole: AdminPreviewRole | null) {
    if (pendingRole !== null) {
      return;
    }

    setPendingRole(nextRole ?? 'exit');
    setPreviewError(false);

    try {
      const response = await fetch('/api/admin/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: nextRole }),
      });

      if (!response.ok) {
        setPreviewError(true);
        setPendingRole(null);
        return;
      }

      setActivePreviewRole(nextRole);

      if (onPreviewChanged) {
        onPreviewChanged(nextRole);
        setPendingRole(null);
        return;
      }

      if (nextRole) {
        window.location.assign('/');
      } else {
        window.location.reload();
      }
    } catch {
      setPreviewError(true);
      setPendingRole(null);
    }
  }

  return (
    <section
      data-testid="admin-overview"
      className="space-y-6 rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8"
    >
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="gold">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            <span>{t('nav.group.admin')}</span>
          </Badge>
          <Badge variant="secondary">{t(ROLE_LABEL_KEYS.admin)}</Badge>
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {t('home.quickAction.adminTitle')}
        </h1>

        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {t('workspace.adminOverviewDesc')}
        </p>
      </div>

      <div
        data-testid="admin-preview-panel"
        className="space-y-3 rounded-xl border border-border bg-background p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="gold" className="gap-1">
              <Eye className="h-3 w-3" aria-hidden="true" />
              <span>{t('admin.preview.badge')}</span>
            </Badge>
            <h2 className="text-base font-semibold text-foreground">
              {t('admin.preview.title')}
            </h2>
          </div>

          {activePreviewRole && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={pendingRole !== null}
              onClick={() => handleSelectPreviewRole(null)}
              data-testid="admin-preview-panel-exit"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('admin.preview.exit')}</span>
            </Button>
          )}
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
          {t('admin.preview.desc')}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {ADMIN_PREVIEW_ROLES.map((roleOption) => {
            const isSelected = activePreviewRole === roleOption;
            return (
              <Button
                key={roleOption}
                type="button"
                size="sm"
                variant={isSelected ? 'default' : 'outline'}
                aria-pressed={isSelected}
                disabled={pendingRole !== null}
                onClick={() => handleSelectPreviewRole(roleOption)}
                data-testid={`admin-preview-role-${roleOption}`}
              >
                {t(PREVIEW_ROLE_LABEL_KEYS[roleOption])}
              </Button>
            );
          })}
        </div>

        {previewError && (
          <p
            role="alert"
            data-testid="admin-preview-panel-error"
            className="text-xs font-medium text-destructive-text"
          >
            {t('admin.preview.error')}
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ADMIN_OVERVIEW_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.id}
              href={card.href}
              data-testid={card.testId}
              className={cn(
                'group flex flex-col justify-between rounded-xl border border-border bg-background p-5 transition-colors hover:border-primary/50 hover:bg-surface-subtle',
                FOCUS_RING_CLASS,
              )}
            >
              <div className="space-y-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-subtle text-primary">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="text-base font-semibold text-foreground">
                  {t(card.titleKey)}
                </h2>
                <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  {t(card.descKey)}
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                <span>{t('admin.overview.openAction')}</span>
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
