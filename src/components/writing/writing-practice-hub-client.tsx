'use client';

import {
  ArrowRight,
  BookOpen,
  ClipboardList,
  Clock,
  Eye,
  FileCheck2,
  PenLine,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { useLanguage } from '@/components/providers/language-provider';
import { getModuleTypeLabel } from '@/components/results/formatters';
import { Badge } from '@/components/ui/badge';
import { StateFeedback } from '@/components/ui/state-feedback';
import type { UserRole } from '@/lib/navigation';
import { formatSavedTimeHHMM } from '@/lib/writing/practice-modes';
import type { PracticeHubData } from '@/lib/writing/practice-types';

interface WritingPracticeHubClientProps {
  data: PracticeHubData;
  viewerRole: UserRole;
}

export function WritingPracticeHubClient({
  data,
  viewerRole,
}: WritingPracticeHubClientProps) {
  const { locale, t } = useLanguage();
  const isStaffViewer = viewerRole === 'teacher' || viewerRole === 'admin';

  return (
    <div className="space-y-8" data-testid="writing-practice-hub">
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-2.5">
            <Badge variant="gold" className="gap-1.5">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('writing.practice.badge')}</span>
            </Badge>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {t('writing.practice.hubTitle')}
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              {t('writing.practice.hubSubtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/writing/guides"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{t('writing.practice.openGuidesCta')}</span>
            </Link>
            <Link
              href="/my-results"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ClipboardList className="h-4 w-4" aria-hidden="true" />
              <span>{t('writing.practice.openResultsCta')}</span>
            </Link>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="class-practice-heading"
        className="space-y-4"
        data-testid="class-assignments-section"
      >
        <div className="v3-on-plum">
          <h2
            id="class-practice-heading"
            className="text-lg font-bold tracking-tight text-foreground sm:text-xl"
          >
            {t('writing.practice.classSectionTitle')}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('writing.practice.classSectionSubtitle')}
          </p>
        </div>

        {data.classAssignments.length === 0 ? (
          <StateFeedback
            kind="empty"
            title={t('writing.practice.classEmptyTitle')}
            description={
              isStaffViewer
                ? t('writing.practice.classEmptyStaffDesc')
                : t('writing.practice.classEmptyDesc')
            }
            action={
              <Link
                href={isStaffViewer ? '/teacher/grading' : '/profile'}
                data-testid="class-empty-cta"
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-surface px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span>
                  {isStaffViewer
                    ? t('writing.practice.classEmptyStaffCta')
                    : t('writing.practice.classEmptyProfileCta')}
                </span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {data.classAssignments.map((item) => {
              const minutes = Math.max(1, Math.round(item.timeLimitSec / 60));
              const isReleased =
                item.latestIsReleased || item.latestStatus === 'released';
              const hasSubmitted = item.submittedCount > 0;
              const isResultOnlyCta =
                !isStaffViewer &&
                !item.canStartNewAttempt &&
                Boolean(item.latestSubmissionId);

              let ctaLabel = t('writing.practice.actionStart');
              let ctaHref = `/writing/practice/${encodeURIComponent(item.assignmentId)}`;
              if (isStaffViewer) {
                ctaLabel = t('writing.practice.actionPreview');
              } else if (item.draftInProgress) {
                ctaLabel = t('writing.practice.actionResume');
              } else if (isResultOnlyCta && item.latestSubmissionId) {
                ctaLabel = isReleased
                  ? t('writing.practice.actionViewResult')
                  : t('writing.practice.actionViewSubmission');
                ctaHref = `/my-results/${encodeURIComponent(item.latestSubmissionId)}`;
              } else if (hasSubmitted && item.canStartNewAttempt) {
                ctaLabel = t('writing.practice.actionNewAttempt').replace(
                  '{attempt}',
                  String(item.latestAttemptNo + 1),
                );
              }

              return (
                <article
                  key={item.assignmentId}
                  data-testid={`class-assignment-card-${item.assignmentId}`}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-surface p-5 shadow-xs transition-colors hover:border-primary/40"
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="default">{item.classCode}</Badge>
                      <Badge variant="secondary">
                        {getModuleTypeLabel(item.modeId, t)}
                      </Badge>
                      {isStaffViewer ? null : item.draftInProgress ? (
                        <Badge variant="gold">
                          {t('writing.practice.statusDraftInProgress')}
                          {item.draftUpdatedAt
                            ? ` · ${formatSavedTimeHHMM(item.draftUpdatedAt)}`
                            : ''}
                        </Badge>
                      ) : isReleased ? (
                        <Badge variant="success">
                          {t('writing.practice.statusReleased')}
                        </Badge>
                      ) : hasSubmitted ? (
                        <Badge variant="secondary">
                          {t('writing.practice.statusSubmitted')}
                        </Badge>
                      ) : (
                        <Badge variant="outline">
                          {t('writing.practice.statusNew')}
                        </Badge>
                      )}
                    </div>

                    <div>
                      <h3 className="text-base font-bold text-foreground">
                        {item.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {item.className} · {item.rubricTitle}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Clock
                          className="h-3.5 w-3.5 text-primary"
                          aria-hidden="true"
                        />
                        <span>
                          {minutes} {t('writing.practice.minutesUnit')} (
                          {item.stepCount}{' '}
                          {t('writing.practice.stepsCountUnit')})
                        </span>
                      </span>
                      {item.strictMode ? (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-300">
                          <ShieldAlert
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>{t('writing.practice.strictModeBadge')}</span>
                        </span>
                      ) : null}
                      {item.blockPaste ? (
                        <Badge variant="destructive" className="text-[11px]">
                          {t('writing.practice.blockPasteBadge')}
                        </Badge>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                    {!isStaffViewer &&
                    !isResultOnlyCta &&
                    item.latestSubmissionId ? (
                      <Link
                        href={`/my-results/${encodeURIComponent(item.latestSubmissionId)}`}
                        data-testid={`view-latest-result-${item.assignmentId}`}
                        className="inline-flex items-center gap-1 rounded text-xs font-medium text-muted-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <FileCheck2
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        <span>
                          {isReleased
                            ? t('writing.practice.actionViewResult')
                            : t('writing.practice.actionViewSubmission')}
                        </span>
                      </Link>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {t('writing.practice.attemptBadge')
                          .replace(
                            '{attempt}',
                            String(Math.max(1, item.latestAttemptNo)),
                          )
                          .replace('{max}', String(item.maxAttempts))}
                      </span>
                    )}

                    <Link
                      href={ctaHref}
                      data-testid={`start-assignment-${item.assignmentId}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {isStaffViewer ? (
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : isResultOnlyCta ? (
                        <FileCheck2
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      ) : (
                        <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{ctaLabel}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section
        aria-labelledby="self-practice-modes-heading"
        className="space-y-4"
        data-testid="self-practice-modes-section"
      >
        <div className="v3-on-plum">
          <h2
            id="self-practice-modes-heading"
            className="text-lg font-bold tracking-tight text-foreground sm:text-xl"
          >
            {t('writing.practice.modesSectionTitle')}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('writing.practice.modesSectionSubtitle')}
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {data.selfPracticeModes.map((mode) => {
            const minutes = Math.max(1, Math.round(mode.timeLimitSec / 60));
            const title = locale === 'en' ? mode.titleEn : mode.titleVi;
            const subtitle =
              locale === 'en' ? mode.subtitleEn : mode.subtitleVi;

            const isModeLockedWithSubmission =
              !mode.canStartNewAttempt && Boolean(mode.latestSubmissionId);
            const modeHref =
              isModeLockedWithSubmission && mode.latestSubmissionId
                ? `/my-results/${encodeURIComponent(mode.latestSubmissionId)}`
                : `/writing/practice/${encodeURIComponent(mode.assignmentId)}`;
            const modeCtaLabel = mode.draftInProgress
              ? t('writing.practice.actionResume')
              : isModeLockedWithSubmission
                ? t('writing.practice.actionViewSubmission')
                : mode.submittedCount > 0 && mode.canStartNewAttempt
                  ? t('writing.practice.actionNewAttempt').replace(
                      '{attempt}',
                      String(mode.latestAttemptNo + 1),
                    )
                  : t('writing.practice.actionStart');

            return (
              <article
                key={mode.assignmentId}
                data-testid={`mode-card-${mode.modeId}`}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-surface p-5 shadow-xs transition-colors hover:border-primary/40"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="outline">
                      {mode.stepCount} {t('writing.practice.stepsCountUnit')} ·{' '}
                      {minutes} {t('writing.practice.minutesUnit')}
                    </Badge>
                    {mode.draftInProgress ? (
                      <Badge variant="gold">
                        {t('writing.practice.statusDraftInProgress')}
                      </Badge>
                    ) : mode.submittedCount > 0 ? (
                      <Badge variant="success">
                        {mode.submittedCount}×{' '}
                        {t('writing.practice.statusSubmitted')}
                      </Badge>
                    ) : null}
                  </div>

                  <h3 className="text-base font-bold text-foreground">
                    {title}
                  </h3>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {subtitle}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                  <span className="text-xs text-muted-foreground">
                    {t('writing.practice.wordsTargetLabel')}:{' '}
                    <strong className="text-foreground">
                      {mode.recommendedMinWords}–{mode.recommendedMaxWords}
                    </strong>{' '}
                    {t('writing.guides.wordCountUnit')}
                  </span>

                  <Link
                    href={modeHref}
                    data-testid={`start-mode-${mode.modeId}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span>{modeCtaLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
