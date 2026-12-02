'use client';

import {
  AlertCircle,
  ArrowUpRight,
  Award,
  BarChart3,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Filter,
  Loader2,
  Sparkles,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import {
  formatScoreValue,
  getModuleTypeLabel,
} from '@/components/results/formatters';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { StateFeedback } from '@/components/ui/state-feedback';
import { Toast } from '@/components/ui/toast';
import {
  buildReportCsvFilename,
  type ClientTeacherReportsPayload,
} from '@/lib/grading/analytics';
import type { RubricErrorColor } from '@/lib/grading/rubric';
import { cn } from '@/lib/utils';

const ERROR_BADGE_CLASSES: Record<RubricErrorColor, string> = {
  red: 'border-red-300 bg-red-100 text-red-900 dark:border-red-800 dark:bg-red-950/80 dark:text-red-100',
  amber:
    'border-amber-300 bg-amber-100 text-amber-950 dark:border-amber-800 dark:bg-amber-950/80 dark:text-amber-100',
  violet:
    'border-violet-300 bg-violet-100 text-violet-900 dark:border-violet-800 dark:bg-violet-950/80 dark:text-violet-100',
  rose: 'border-rose-300 bg-rose-100 text-rose-900 dark:border-rose-800 dark:bg-rose-950/80 dark:text-rose-100',
  sky: 'border-sky-300 bg-sky-100 text-sky-900 dark:border-sky-800 dark:bg-sky-950/80 dark:text-sky-100',
  orange:
    'border-orange-300 bg-orange-100 text-orange-900 dark:border-orange-800 dark:bg-orange-950/80 dark:text-orange-100',
  indigo:
    'border-indigo-300 bg-indigo-100 text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-100',
  emerald:
    'border-emerald-300 bg-emerald-100 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-100',
};

const ERROR_BAR_CLASSES: Record<RubricErrorColor, string> = {
  red: 'bg-red-600 dark:bg-red-400',
  amber: 'bg-amber-500 dark:bg-amber-400',
  violet: 'bg-violet-600 dark:bg-violet-400',
  rose: 'bg-rose-600 dark:bg-rose-400',
  sky: 'bg-sky-600 dark:bg-sky-400',
  orange: 'bg-orange-600 dark:bg-orange-400',
  indigo: 'bg-indigo-600 dark:bg-indigo-400',
  emerald: 'bg-emerald-600 dark:bg-emerald-400',
};

function extractFilenameFromDisposition(
  headerValue: string | null,
  fallback: string,
): string {
  if (!headerValue) {
    return fallback;
  }
  const match = /filename="?([^";]+)"?/i.exec(headerValue);
  return match?.[1]?.trim() || fallback;
}

/**
 * Error fallback for /teacher/reports preserving the page heading so navigation/RBAC checks remain intact.
 */
export function TeacherReportsError() {
  const { t } = useLanguage();

  return (
    <div className="space-y-6" data-testid="teacher-reports-error">
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {t('nav.teacherReports')}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('reports.subtitle')}
        </p>
      </section>
      <StateFeedback
        kind="error"
        title={t('reports.dbErrorTitle')}
        description={t('reports.dbErrorDesc')}
      />
    </div>
  );
}

interface TeacherReportsClientProps {
  initialData: ClientTeacherReportsPayload;
}

function syncReportUrlParams(params: {
  classId?: string | null;
  assignmentId?: string | null;
}) {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const url = new URL(window.location.href);
    if (params.classId) {
      url.searchParams.set('classId', params.classId);
    } else {
      url.searchParams.delete('classId');
    }
    if (params.assignmentId) {
      url.searchParams.set('assignmentId', params.assignmentId);
    } else {
      url.searchParams.delete('assignmentId');
    }
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  } catch {
    // Ignore history API restrictions in embedded/test environments.
  }
}

export function TeacherReportsClient({
  initialData,
}: TeacherReportsClientProps) {
  const { locale, t } = useLanguage();
  const [data, setData] = useState<ClientTeacherReportsPayload>(initialData);
  const [isLoading, setIsLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [toast, setToast] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    setData(initialData);
  }, [initialData]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortControllerRef.current?.abort();
    };
  }, []);

  async function loadReport(params: {
    classId: string;
    assignmentId?: string;
  }) {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    setToast(null);

    try {
      const search = new URLSearchParams();
      search.set('classId', params.classId);
      if (params.assignmentId) {
        search.set('assignmentId', params.assignmentId);
      }

      const response = await fetch(`/api/teacher/reports?${search.toString()}`, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const nextPayload = (await response.json()) as ClientTeacherReportsPayload;
      if (
        !mountedRef.current ||
        controller.signal.aborted ||
        abortControllerRef.current !== controller
      ) {
        return;
      }

      setData(nextPayload);
      syncReportUrlParams({
        classId: nextPayload.selectedClassId,
        assignmentId: nextPayload.selectedAssignmentId,
      });
    } catch (error) {
      if ((error as { name?: string })?.name === 'AbortError') {
        return;
      }
      if (mountedRef.current && abortControllerRef.current === controller) {
        setToast({ kind: 'error', message: t('reports.loadError') });
      }
    } finally {
      if (mountedRef.current && abortControllerRef.current === controller) {
        setIsLoading(false);
      }
    }
  }

  async function handleExportCsv() {
    if (!data.report || !data.selectedClassId || !data.selectedAssignmentId) {
      return;
    }

    setIsExporting(true);
    setToast(null);

    try {
      const search = new URLSearchParams({
        classId: data.selectedClassId,
        assignmentId: data.selectedAssignmentId,
        format: 'csv',
        locale,
      });

      const response = await fetch(`/api/teacher/reports?${search.toString()}`, {
        method: 'GET',
        cache: 'no-store',
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const blob = await response.blob();
      const fallbackFilename = buildReportCsvFilename(
        data.report.classInfo.code,
        data.report.assignment.title,
      );
      const filename = extractFilenameFromDisposition(
        response.headers.get('Content-Disposition'),
        fallbackFilename,
      );

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      try {
        document.body.appendChild(link);
        link.click();
      } finally {
        link.remove();
        setTimeout(() => {
          URL.revokeObjectURL(url);
        }, 0);
      }

      if (mountedRef.current) {
        setToast({ kind: 'success', message: t('reports.exportSuccess') });
      }
    } catch {
      if (mountedRef.current) {
        setToast({ kind: 'error', message: t('reports.exportError') });
      }
    } finally {
      if (mountedRef.current) {
        setIsExporting(false);
      }
    }
  }

  const report = data.report;
  const maxDistributionCount = report
    ? Math.max(1, ...report.scoreDistribution.map((bucket) => bucket.count))
    : 1;

  return (
    <div className="space-y-6" data-testid="teacher-reports-client">
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <Badge variant="gold" className="gap-1.5">
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              {t('reports.badge')}
            </Badge>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {t('nav.teacherReports')}
            </h1>
            <p className="text-sm leading-6 text-muted-foreground">
              {t('reports.subtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href={
                data.selectedClassId
                  ? `/teacher/grading?classId=${encodeURIComponent(data.selectedClassId)}${
                      data.selectedAssignmentId
                        ? `&assignmentId=${encodeURIComponent(data.selectedAssignmentId)}`
                        : ''
                    }`
                  : '/teacher/grading'
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle"
            >
              <span>{t('reports.openGradingQueue')}</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>

            <Button
              type="button"
              variant="gold"
              onClick={handleExportCsv}
              disabled={!report || isLoading || isExporting}
              data-testid="export-report-csv-button"
            >
              {isExporting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {isExporting ? t('reports.exportingCsv') : t('reports.exportCsv')}
              </span>
            </Button>
          </div>
        </div>

        {data.classes.length > 0 && (
          <div className="mt-5 grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="report-class-select" className="flex items-center gap-1.5">
                <Filter className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                {t('reports.filterClass')}
              </Label>
              <select
                id="report-class-select"
                data-testid="report-class-select"
                value={data.selectedClassId ?? ''}
                disabled={isLoading || isExporting}
                onChange={(event) => {
                  const nextClassId = event.target.value;
                  if (nextClassId) {
                    void loadReport({ classId: nextClassId });
                  }
                }}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
              >
                {data.classes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.code} — {item.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="report-assignment-select" className="flex items-center gap-1.5">
                <FileSpreadsheet className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                {t('reports.filterAssignment')}
              </Label>
              <select
                id="report-assignment-select"
                data-testid="report-assignment-select"
                value={data.selectedAssignmentId ?? ''}
                disabled={isLoading || isExporting || data.assignments.length === 0}
                onChange={(event) => {
                  const nextAssignmentId = event.target.value;
                  if (data.selectedClassId && nextAssignmentId) {
                    void loadReport({
                      classId: data.selectedClassId,
                      assignmentId: nextAssignmentId,
                    });
                  }
                }}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
              >
                {data.assignments.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title} ({getModuleTypeLabel(item.moduleType, t)})
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {isLoading && (
          <div
            role="status"
            className="mt-3 flex items-center gap-2 text-xs font-medium text-primary"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            <span>{t('reports.loadingReport')}</span>
          </div>
        )}
      </section>

      {toast && (
        <Toast
          variant={toast.kind}
          message={toast.message}
          onDismiss={() => setToast(null)}
          dismissLabel={t('grading.dismissToast')}
          testId="teacher-reports-toast"
        />
      )}

      {data.classes.length === 0 ? (
        <StateFeedback
          kind="empty"
          title={t('reports.emptyClassesTitle')}
          description={t('reports.emptyClassesDesc')}
        />
      ) : !report ? (
        <StateFeedback
          kind="empty"
          title={t('reports.emptyAssignmentsTitle')}
          description={t('reports.emptyAssignmentsDesc')}
          action={
            <Link
              href="/teacher/grading"
              className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
            >
              {t('reports.emptyAssignmentsAction')}
            </Link>
          }
        />
      ) : (
        <div className="space-y-6" aria-busy={isLoading}>
          <section
            aria-label={t('reports.badge')}
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <div className="rounded-2xl border border-border bg-surface p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <span>{t('reports.kpi.completionRate')}</span>
                <Users className="h-4 w-4 text-primary" aria-hidden="true" />
              </div>
              <p
                className="mt-2 text-3xl font-bold text-foreground"
                data-testid="report-completion-rate"
              >
                {formatScoreValue(report.summary.completionRate)}%
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t('reports.kpi.completionDetail')
                  .replace('{submitted}', String(report.summary.enrolledSubmittedCount))
                  .replace('{enrolled}', String(report.summary.enrolledCount))}
              </p>
              {report.summary.nonEnrolledSubmitterCount > 0 && (
                <p className="mt-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                  {t('reports.kpi.nonEnrolledNote').replace(
                    '{count}',
                    String(report.summary.nonEnrolledSubmitterCount),
                  )}
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-border bg-surface p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <span>{t('reports.kpi.averageScore')}</span>
                <Award className="h-4 w-4 text-accent-foreground" aria-hidden="true" />
              </div>
              <p
                className="mt-2 text-3xl font-bold text-foreground"
                data-testid="report-average-score"
              >
                {report.summary.averageScore !== null
                  ? `${formatScoreValue(report.summary.averageScore)} / ${formatScoreValue(report.summary.maxScore)}`
                  : '—'}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {report.summary.averageScore !== null &&
                report.summary.lowestScore !== null &&
                report.summary.highestScore !== null
                  ? t('reports.kpi.averageDetail')
                      .replace('{graded}', String(report.summary.gradedStudentCount))
                      .replace('{min}', formatScoreValue(report.summary.lowestScore))
                      .replace('{max}', formatScoreValue(report.summary.highestScore))
                  : t('reports.kpi.noGradedYet')}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-surface p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <span>{t('reports.kpi.releasedCount')}</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              </div>
              <p
                className="mt-2 text-3xl font-bold text-foreground"
                data-testid="report-released-count"
              >
                {report.summary.releasedStudentCount}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t('reports.kpi.releasedDetail')
                  .replace('{released}', String(report.summary.releasedStudentCount))
                  .replace('{submitted}', String(report.summary.totalSubmittedStudents))}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-surface p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <span>{t('reports.kpi.totalAnnotations')}</span>
                <AlertCircle className="h-4 w-4 text-primary" aria-hidden="true" />
              </div>
              <p
                className="mt-2 text-3xl font-bold text-foreground"
                data-testid="report-total-annotations"
              >
                {report.summary.totalAnnotations}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t('reports.kpi.annotationsDetail').replace(
                  '{count}',
                  String(report.commonMistakes.length),
                )}
              </p>
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section
              className="rounded-2xl border border-border bg-surface p-6 shadow-xs"
              data-testid="score-distribution-section"
            >
              <div className="space-y-1">
                <h2 className="text-lg font-semibold text-foreground">
                  {t('reports.distribution.title')}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {t('reports.distribution.subtitle').replace(
                    '{count}',
                    String(report.summary.gradedStudentCount),
                  )}
                </p>
              </div>

              {report.summary.gradedStudentCount === 0 ? (
                <p className="mt-6 rounded-xl border border-dashed border-border bg-surface-subtle p-4 text-sm text-muted-foreground">
                  {t('reports.distribution.empty')}
                </p>
              ) : (
                <div className="mt-5 space-y-3.5">
                  {report.scoreDistribution.map((bucket) => {
                    const barWidth =
                      bucket.count > 0
                        ? Math.max(
                            8,
                            Math.round((bucket.count / maxDistributionCount) * 100),
                          )
                        : 0;
                    return (
                      <div key={bucket.key} className="space-y-1.5">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-semibold text-foreground">
                            {bucket.label}
                          </span>
                          <span className="text-xs font-medium text-muted-foreground">
                            {bucket.count} {t('reports.distribution.studentsUnit')} ({formatScoreValue(bucket.percentage)}%)
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label={`${bucket.label}: ${bucket.count}`}
                          aria-valuenow={bucket.count}
                          aria-valuemin={0}
                          aria-valuemax={report.summary.gradedStudentCount}
                          className="h-3 w-full overflow-hidden rounded-full bg-surface-subtle"
                        >
                          <div
                            className={cn(
                              'h-full rounded-full transition-all',
                              bucket.key === '90_100'
                                ? 'bg-accent'
                                : 'bg-primary',
                            )}
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section
              className="rounded-2xl border border-border bg-surface p-6 shadow-xs"
              data-testid="criterion-averages-section"
            >
              <div className="space-y-1">
                <h2 className="text-lg font-semibold text-foreground">
                  {t('reports.criteria.title')}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {t('reports.criteria.subtitle')}
                </p>
              </div>

              {report.summary.gradedStudentCount === 0 ||
              report.criterionAverages.length === 0 ? (
                <p className="mt-6 rounded-xl border border-dashed border-border bg-surface-subtle p-4 text-sm text-muted-foreground">
                  {t('reports.criteria.empty')}
                </p>
              ) : (
                <div className="mt-5 space-y-3.5">
                  {report.criterionAverages.map((criterion) => {
                    const criterionTitle =
                      locale === 'en' ? criterion.label : criterion.labelVi;
                    const hasGrades = criterion.gradedCount > 0;
                    const widthPercent = hasGrades
                      ? Math.min(100, Math.max(0, criterion.averagePercent))
                      : 0;

                    return (
                      <div key={criterion.key} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <span className="font-medium text-foreground">
                            {criterionTitle}
                          </span>
                          <span className="shrink-0 text-xs font-semibold text-foreground">
                            {hasGrades
                              ? `${formatScoreValue(criterion.averageScore)} / ${formatScoreValue(criterion.max)} (${formatScoreValue(criterion.averagePercent)}%)`
                              : '—'}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label={`${criterionTitle}: ${
                            hasGrades
                              ? `${formatScoreValue(criterion.averagePercent)}%`
                              : '0%'
                          }`}
                          aria-valuenow={hasGrades ? criterion.averagePercent : 0}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="h-2.5 w-full overflow-hidden rounded-full bg-surface-subtle"
                        >
                          <div
                            className="h-full rounded-full bg-primary/85 transition-all"
                            style={{ width: `${widthPercent}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <section
              className="rounded-2xl border border-border bg-surface p-6 shadow-xs"
              data-testid="first-attempt-leaderboard-section"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <h2 className="text-lg font-semibold text-foreground">
                    {t('reports.leaderboard.title')}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {t('reports.leaderboard.subtitle')}
                  </p>
                </div>
                {report.summary.firstAttemptPendingCount > 0 && (
                  <Badge variant="gold">
                    {t('reports.leaderboard.pendingNote').replace(
                      '{count}',
                      String(report.summary.firstAttemptPendingCount),
                    )}
                  </Badge>
                )}
              </div>

              {report.firstAttemptLeaderboard.length === 0 ? (
                <p className="mt-6 rounded-xl border border-dashed border-border bg-surface-subtle p-4 text-sm text-muted-foreground">
                  {t('reports.leaderboard.empty')}
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table
                    aria-label={t('reports.leaderboard.title')}
                    className="w-full min-w-[540px] border-collapse text-left text-sm"
                  >
                    <thead>
                      <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                        <th scope="col" className="py-2.5 pr-3">{t('reports.leaderboard.colRank')}</th>
                        <th scope="col" className="py-2.5 pr-3">{t('reports.leaderboard.colStudent')}</th>
                        <th scope="col" className="py-2.5 pr-3">{t('reports.leaderboard.colScore')}</th>
                        <th scope="col" className="py-2.5 pr-3">{t('reports.leaderboard.colAttempts')}</th>
                        <th scope="col" className="py-2.5 pr-3">{t('reports.leaderboard.colStatus')}</th>
                        <th scope="col" className="py-2.5 text-right">{t('reports.leaderboard.colAction')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {report.firstAttemptLeaderboard.map((entry) => (
                        <tr
                          key={entry.submissionId}
                          data-testid={`leaderboard-row-${entry.studentId}`}
                          className="hover:bg-surface-subtle/60"
                        >
                          <td className="py-3 pr-3 font-bold text-foreground">
                            <span
                              className={cn(
                                'inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs',
                                entry.rank === 1
                                  ? 'bg-accent text-accent-foreground'
                                  : entry.rank <= 3
                                    ? 'bg-primary/15 text-primary'
                                    : 'bg-surface-subtle text-muted-foreground',
                              )}
                            >
                              #{entry.rank}
                            </span>
                          </td>
                          <td className="py-3 pr-3">
                            <div className="font-medium text-foreground">
                              {entry.studentName}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {entry.studentCode ?? '—'}
                            </div>
                          </td>
                          <td className="py-3 pr-3 font-semibold text-foreground">
                            <div>
                              {formatScoreValue(entry.totalScore)} /{' '}
                              {formatScoreValue(entry.maxScore)}
                            </div>
                            {entry.attemptCount > 1 &&
                              entry.latestScore !== null &&
                              entry.latestScore !== entry.totalScore && (
                                <div className="text-xs font-normal text-muted-foreground">
                                  {t('reports.leaderboard.latestScoreNote').replace(
                                    '{score}',
                                    formatScoreValue(entry.latestScore),
                                  )}
                                </div>
                              )}
                          </td>
                          <td className="py-3 pr-3 text-muted-foreground">
                            {entry.attemptCount}
                          </td>
                          <td className="py-3 pr-3">
                            <Badge
                              variant={entry.isReleased ? 'default' : 'outline'}
                            >
                              {entry.isReleased
                                ? t('reports.leaderboard.statusReleased')
                                : t('reports.leaderboard.statusDraft')}
                            </Badge>
                          </td>
                          <td className="py-3 text-right">
                            <Link
                              href={`/teacher/grading/${encodeURIComponent(entry.submissionId)}`}
                              className="text-xs font-semibold text-primary hover:underline"
                            >
                              {t('reports.leaderboard.openSubmission')}
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section
              className="rounded-2xl border border-border bg-surface p-6 shadow-xs"
              data-testid="common-mistakes-section"
            >
              <div className="space-y-1">
                <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
                  <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>{t('reports.mistakes.title')}</span>
                </h2>
                <p className="text-xs text-muted-foreground">
                  {t('reports.mistakes.subtitle')}
                </p>
              </div>

              {report.commonMistakes.length === 0 ? (
                <p className="mt-6 rounded-xl border border-dashed border-border bg-surface-subtle p-4 text-sm text-muted-foreground">
                  {t('reports.mistakes.empty')}
                </p>
              ) : (
                <ul className="mt-4 space-y-4">
                  {report.commonMistakes.map((mistake) => {
                    const badgeClasses =
                      ERROR_BADGE_CLASSES[mistake.color] ??
                      ERROR_BADGE_CLASSES.violet;
                    const barClasses =
                      ERROR_BAR_CLASSES[mistake.color] ??
                      ERROR_BAR_CLASSES.violet;
                    const mistakeTitle =
                      locale === 'en' ? mistake.label : mistake.labelVi;

                    return (
                      <li
                        key={mistake.errorCode}
                        data-testid={`common-mistake-${mistake.errorCode}`}
                        className="rounded-xl border border-border bg-surface-subtle/40 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                'inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-bold',
                                badgeClasses,
                              )}
                            >
                              {mistake.errorCode}
                            </span>
                            <span className="font-semibold text-foreground">
                              {mistakeTitle}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                            <span className="font-semibold text-foreground">
                              {t('reports.mistakes.occurrences').replace(
                                '{count}',
                                String(mistake.count),
                              )}
                            </span>
                            <span>•</span>
                            <span>
                              {t('reports.mistakes.affectedStudents').replace(
                                '{count}',
                                String(mistake.affectedStudentCount),
                              )}
                            </span>
                            <span>•</span>
                            <span>
                              {t('reports.mistakes.share').replace(
                                '{percent}',
                                formatScoreValue(mistake.sharePercent),
                              )}
                            </span>
                          </div>
                        </div>

                        <div
                          role="progressbar"
                          aria-label={`${mistake.errorCode} ${mistakeTitle}: ${formatScoreValue(mistake.sharePercent)}%`}
                          aria-valuenow={mistake.sharePercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-surface-subtle"
                        >
                          <div
                            className={cn(
                              'h-full rounded-full transition-all',
                              barClasses,
                            )}
                            style={{
                              width: `${Math.min(100, Math.max(4, mistake.sharePercent))}%`,
                            }}
                          />
                        </div>

                        {mistake.examples.length > 0 && (
                          <div className="mt-3 space-y-2">
                            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                              {t('reports.mistakes.examplesLabel')}
                            </p>
                            <div className="space-y-1.5">
                              {mistake.examples.map((example, index) => (
                                <div
                                  key={`${mistake.errorCode}-${example.submissionId}-${index}`}
                                  className="rounded-lg border border-border/80 bg-surface px-3 py-2 text-xs"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-semibold text-foreground">
                                      “{example.quote}”
                                    </span>
                                    <Link
                                      href={`/teacher/grading/${encodeURIComponent(example.submissionId)}`}
                                      aria-label={`${t('reports.leaderboard.openSubmission')}${
                                        example.studentCode
                                          ? ` (${example.studentCode})`
                                          : ''
                                      }`}
                                      className="font-medium text-primary hover:underline"
                                    >
                                      {example.studentCode ??
                                        t('reports.leaderboard.openSubmission')}
                                    </Link>
                                  </div>
                                  {example.comment && (
                                    <p className="mt-1 text-muted-foreground">
                                      {example.comment}
                                    </p>
                                  )}
                                  {example.suggestion && (
                                    <p className="mt-0.5 font-medium text-emerald-700 dark:text-emerald-300">
                                      {t('reports.mistakes.suggestionPrefix')}{' '}
                                      {example.suggestion}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
