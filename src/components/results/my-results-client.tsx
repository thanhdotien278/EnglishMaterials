'use client';

import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Filter,
  Minus,
  Search,
  Sparkles,
  TrendingDown,
  TrendingUp,
  UserPlus,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { StateFeedback } from '@/components/ui/state-feedback';
import type {
  StudentResultListItem,
  StudentResultsFilterOptions,
  StudentResultsSummary,
  StudentResultStatus,
} from '@/lib/results/queries';
import {
  formatScoreDelta,
  getDeltaDirection,
} from '@/lib/results/revisions';
import { cn } from '@/lib/utils';
import {
  formatResultDate,
  formatScoreValue,
  getDeltaBadgeClasses,
  getModuleTypeLabel,
} from './formatters';

interface MyResultsClientProps {
  items: StudentResultListItem[];
  summary: StudentResultsSummary;
  filters: StudentResultsFilterOptions;
}

const SELECT_CLASS =
  'h-10 rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

export function MyResultsClient({
  items,
  summary,
  filters,
}: MyResultsClientProps) {
  const { locale, t } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const [selectedModule, setSelectedModule] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<'all' | StudentResultStatus>('all');

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedClassId !== 'all' ||
    selectedModule !== 'all' ||
    selectedStatus !== 'all';

  const filteredItems = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    return items.filter((item) => {
      if (selectedClassId !== 'all' && item.classId !== selectedClassId) {
        return false;
      }
      if (selectedModule !== 'all' && item.moduleType !== selectedModule) {
        return false;
      }
      if (selectedStatus !== 'all' && item.resultStatus !== selectedStatus) {
        return false;
      }
      if (normalizedQuery.length > 0) {
        const haystack = [
          item.assignmentTitle,
          item.classCode ?? '',
          item.className ?? '',
          item.courseTitleVi,
          item.courseTitleEn,
          item.rubricTitle,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(normalizedQuery)) {
          return false;
        }
      }
      return true;
    });
  }, [items, searchQuery, selectedClassId, selectedModule, selectedStatus]);

  function resetFilters() {
    setSearchQuery('');
    setSelectedClassId('all');
    setSelectedModule('all');
    setSelectedStatus('all');
  }

  return (
    <div data-testid="my-results-page" className="space-y-6">
      {/* Header + Summary Cards */}
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {t('results.title')}
          </h1>
          <p className="max-w-3xl text-sm text-muted-foreground">
            {t('results.subtitle')}
          </p>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {/* Card 1: Completed / Released count */}
          <div
            data-testid="summary-card-completed"
            className="rounded-xl border border-border bg-surface-subtle/60 p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t('results.statCompletedLabel')}
              </p>
              <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden="true" />
            </div>
            <p
              data-testid="summary-completed-value"
              className="mt-2 text-2xl font-bold text-foreground"
            >
              {summary.completedCount}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t('results.statCompletedSub')}
            </p>
          </div>

          {/* Card 2: Average Score */}
          <div
            data-testid="summary-card-average"
            className="rounded-xl border border-border bg-surface-subtle/60 p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t('results.statAverageLabel')}
              </p>
              <Award className="h-4 w-4 text-accent-gold" aria-hidden="true" />
            </div>
            <p
              data-testid="summary-average-value"
              className="mt-2 text-2xl font-bold text-foreground"
            >
              {summary.averageScore !== null
                ? `${formatScoreValue(summary.averageScore)} / ${formatScoreValue(summary.averageMaxScore ?? 10)}`
                : t('results.statAverageEmpty')}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t('results.statAverageSub')}
            </p>
          </div>

          {/* Card 3: Newly Released */}
          <div
            data-testid="summary-card-recent"
            className="rounded-xl border border-border bg-surface-subtle/60 p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t('results.statRecentLabel')}
              </p>
              <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
            </div>
            <p
              data-testid="summary-recent-value"
              className="mt-2 text-2xl font-bold text-foreground"
            >
              {summary.recentlyReleasedCount}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t('results.statRecentSub')}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {summary.latestReleased
                ? `${t('results.statRecentLatestPrefix')} ${summary.latestReleased.assignmentTitle}`
                : t('results.statRecentNone')}
            </p>
          </div>
        </div>
      </section>

      {/* Empty state when student has no submissions */}
      {items.length === 0 ? (
        <StateFeedback
          kind="empty"
          title={t('results.emptyTitle')}
          description={t('results.emptyDesc')}
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/profile"
                data-testid="empty-cta-profile"
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>{t('results.emptyCtaProfile')}</span>
              </Link>
              <Link
                href="/courses"
                data-testid="empty-cta-courses"
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>{t('results.emptyCtaCourses')}</span>
              </Link>
            </div>
          }
        />
      ) : (
        <>
          {/* Filter Bar */}
          <section
            aria-label={t('results.filtersBarLabel')}
            className="space-y-3 rounded-xl border border-border bg-surface p-4 shadow-xs"
          >
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder={t('results.searchPlaceholder')}
                  aria-label={t('results.searchLabel')}
                  data-testid="results-search-input"
                  className="pl-9"
                />
              </div>

              <select
                value={selectedClassId}
                onChange={(event) => setSelectedClassId(event.target.value)}
                aria-label={t('results.filterClassLabel')}
                data-testid="results-filter-class"
                className={SELECT_CLASS}
              >
                <option value="all">{t('results.filterClassAll')}</option>
                {filters.classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.code} — {cls.name}
                  </option>
                ))}
              </select>

              <select
                value={selectedModule}
                onChange={(event) => setSelectedModule(event.target.value)}
                aria-label={t('results.filterModuleLabel')}
                data-testid="results-filter-module"
                className={SELECT_CLASS}
              >
                <option value="all">{t('results.filterModuleAll')}</option>
                {filters.moduleTypes.map((moduleType) => (
                  <option key={moduleType} value={moduleType}>
                    {getModuleTypeLabel(moduleType, t)}
                  </option>
                ))}
              </select>

              <select
                value={selectedStatus}
                onChange={(event) =>
                  setSelectedStatus(
                    event.target.value as 'all' | StudentResultStatus,
                  )
                }
                aria-label={t('results.filterStatusLabel')}
                data-testid="results-filter-status"
                className={SELECT_CLASS}
              >
                <option value="all">{t('results.filterStatusAll')}</option>
                <option value="released">{t('results.statusReleased')}</option>
                <option value="pending">{t('results.statusPending')}</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                <span data-testid="results-count-summary">
                  {t('results.resultsCountPrefix')} {filteredItems.length}/
                  {items.length} {t('results.resultsCountUnit')}
                </span>
              </span>

              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={resetFilters}
                  data-testid="results-clear-filters"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('results.clearFilters')}</span>
                </Button>
              )}
            </div>
          </section>

          {/* Filtered list or filter-empty state */}
          {filteredItems.length === 0 ? (
            <StateFeedback
              kind="empty"
              title={t('results.emptyFilterTitle')}
              description={t('results.emptyFilterDesc')}
              action={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={resetFilters}
                  data-testid="results-empty-clear-filters"
                >
                  {t('results.clearFilters')}
                </Button>
              }
            />
          ) : (
            <ul
              data-testid="results-list"
              className="grid gap-4 lg:grid-cols-2"
            >
              {filteredItems.map((item) => {
                const isReleased =
                  item.resultStatus === 'released' && item.grade !== null;
                const courseTitle =
                  locale === 'en' ? item.courseTitleEn : item.courseTitleVi;
                const displayDate = formatResultDate(
                  isReleased
                    ? item.grade?.releasedAt ?? item.submittedAt
                    : item.submittedAt,
                  locale,
                );

                return (
                  <li key={item.submissionId}>
                    <article
                      data-testid={`result-card-${item.submissionId}`}
                      className="flex h-full flex-col justify-between gap-4 rounded-2xl border border-border bg-surface p-5 shadow-xs transition-colors hover:border-primary/40"
                    >
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant={isReleased ? 'success' : 'gold'}>
                              {isReleased ? (
                                <CheckCircle2
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Clock className="h-3 w-3" aria-hidden="true" />
                              )}
                              <span>
                                {isReleased
                                  ? t('results.statusReleased')
                                  : t('results.statusPending')}
                              </span>
                            </Badge>
                            {item.classCode && (
                              <Badge variant="secondary">{item.classCode}</Badge>
                            )}
                            <Badge variant="outline">
                              {getModuleTypeLabel(item.moduleType, t)}
                            </Badge>
                          </div>

                          {/* Score box (strictly shown ONLY when released) */}
                          <div
                            data-testid={`result-score-${item.submissionId}`}
                            className={cn(
                              'shrink-0 rounded-xl border px-3 py-1.5 text-right',
                              isReleased
                                ? 'border-primary/25 bg-surface-subtle'
                                : 'border-border bg-background',
                            )}
                          >
                            {isReleased && item.grade ? (
                              <div className="flex flex-col items-end gap-1">
                                <p className="text-base font-bold text-primary">
                                  {formatScoreValue(item.grade.totalScore)}
                                  <span className="text-xs font-medium text-muted-foreground">
                                    /{formatScoreValue(item.grade.maxScore)}
                                  </span>
                                </p>
                                {typeof item.scoreDelta === 'number' &&
                                  Number.isFinite(item.scoreDelta) && (() => {
                                    const dir = getDeltaDirection(item.scoreDelta);
                                    const formatted = formatScoreDelta(item.scoreDelta);
                                    const comparisonTitle = item.previousAttemptNo
                                      ? `${t('results.progressionVsPrefix')} ${t('results.attemptTabPrefix')} #${item.previousAttemptNo}`
                                      : t('results.progressionLabel');
                                    return (
                                      <span
                                        data-testid={`result-score-delta-${item.submissionId}`}
                                        title={comparisonTitle}
                                        aria-label={`${t('results.progressionLabel')}: ${formatted} (${comparisonTitle})`}
                                        className={cn(
                                          'inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[11px] font-bold',
                                          getDeltaBadgeClasses(dir),
                                        )}
                                      >
                                        {dir === 'up' ? (
                                          <TrendingUp
                                            className="h-3 w-3"
                                            aria-hidden="true"
                                          />
                                        ) : dir === 'down' ? (
                                          <TrendingDown
                                            className="h-3 w-3"
                                            aria-hidden="true"
                                          />
                                        ) : (
                                          <Minus
                                            className="h-3 w-3"
                                            aria-hidden="true"
                                          />
                                        )}
                                        <span>{formatted}</span>
                                      </span>
                                    );
                                  })()}
                              </div>
                            ) : (
                              <p className="text-xs font-semibold text-muted-foreground">
                                {t('results.pendingScoreLabel')}
                              </p>
                            )}
                          </div>
                        </div>

                        <div>
                          <h2 className="text-base font-bold text-foreground">
                            {item.assignmentTitle}
                          </h2>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {courseTitle}
                            {item.className ? ` · ${item.className}` : ''}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {t('results.attemptPrefix')} #{item.attemptNo}
                            </span>
                          </span>
                          <span>
                            {item.wordCount} {t('results.wordsUnit')}
                          </span>
                          {isReleased && item.grade && (
                            <span>
                              {item.grade.annotationCount}{' '}
                              {t('results.annotationsCountSuffix')}
                            </span>
                          )}
                          {displayDate && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>
                                {isReleased
                                  ? t('results.releasedAtLabel')
                                  : t('results.submittedAtLabel')}
                                : {displayDate}
                              </span>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                        <span
                          lang="en"
                          className="truncate text-xs font-medium text-muted-foreground"
                        >
                          {item.rubricTitle}
                        </span>
                        <Link
                          href={`/my-results/${encodeURIComponent(item.submissionId)}`}
                          data-testid={`result-open-${item.submissionId}`}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span>
                            {isReleased
                              ? t('results.viewDetail')
                              : t('results.viewSubmission')}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </article>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
