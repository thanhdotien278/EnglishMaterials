'use client';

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
