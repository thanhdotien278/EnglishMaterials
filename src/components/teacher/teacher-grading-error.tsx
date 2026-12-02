'use client';

import Link from 'next/link';
import { useLanguage } from '@/components/providers/language-provider';
import { StateFeedback } from '@/components/ui/state-feedback';

/**
 * Error fallback for /teacher/grading preserving the page heading so navigation/RBAC checks remain intact.
 */
export function TeacherGradingError() {
  const { t } = useLanguage();

  return (
    <div className="space-y-6" data-testid="teacher-grading-error">
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {t('nav.teacherGrading')}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('grading.subtitle')}
        </p>
      </section>
      <StateFeedback
        kind="error"
        title={t('grading.dbErrorTitle')}
        description={t('grading.dbErrorDesc')}
      />
    </div>
  );
}

export function TeacherGradingNotFound() {
  const { t } = useLanguage();

  return (
    <div className="mx-auto max-w-3xl py-6" data-testid="teacher-grading-not-found">
      <StateFeedback
        kind="empty"
        title={t('grading.workspace.notFoundTitle')}
        description={t('grading.workspace.notFoundDesc')}
        action={
          <Link
            href="/teacher/grading"
            className="inline-flex h-9 items-center justify-center rounded-lg border border-border bg-surface px-4 text-sm font-semibold text-foreground hover:bg-surface-subtle"
          >
            {t('grading.workspace.backToQueue')}
          </Link>
        }
      />
    </div>
  );
}
