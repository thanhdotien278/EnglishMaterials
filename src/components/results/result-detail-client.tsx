'use client';

import {
  ArrowLeft,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  FileEdit,
  FileText,
  MessageSquareText,
  Minus,
  Printer,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { AnnotatedEssayViewer } from '@/components/grading/annotated-essay-viewer';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { RubricCriterion } from '@/lib/grading/rubric';
import type { StudentSubmissionDetail } from '@/lib/results/queries';
import type { DeltaDirection } from '@/lib/results/revisions';
import { cn } from '@/lib/utils';
import { AttemptSwitcher } from './attempt-switcher';
import {
  formatResultDate,
  formatScoreValue,
  getDeltaBadgeClasses,
  getModuleTypeLabel,
} from './formatters';
import {
  RevisionWorkspace,
  type RevisionToastNotification,
} from './revision-workspace';

interface ResultDetailClientProps {
  detail: StudentSubmissionDetail;
  studentName: string;
  studentCode: string | null;
}

function DeltaDirectionIcon({ direction }: { direction: DeltaDirection }) {
  if (direction === 'up') {
    return <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />;
  }
  if (direction === 'down') {
    return <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />;
  }
  return <Minus className="h-3.5 w-3.5" aria-hidden="true" />;
}

export function ResultDetailClient({
  detail,
  studentName,
  studentCode,
}: ResultDetailClientProps) {
  const { locale, t } = useLanguage();
  const [isRevisionOpen, setIsRevisionOpen] = useState(false);

  const handleNotify = useCallback(
    (notification: RevisionToastNotification) => {
      if (notification.variant === 'error') {
        toast.error(notification.message, {
          id: 'revision-toast',
          testId: 'revision-toast',
          duration: Infinity,
        });
      } else {
        toast.success(notification.message, {
          id: 'revision-toast',
          testId: 'revision-toast',
          duration: 5000,
        });
      }
    },
    [],
  );

  useEffect(() => {
    setIsRevisionOpen(false);
    toast.dismiss('revision-toast');
  }, [detail.submissionId]);

  const isReleased =
    detail.resultStatus === 'released' && detail.grade !== null;
  const nextAttemptNo = detail.latestAttemptNo + 1;
  const courseTitle =
    locale === 'en' ? detail.courseTitleEn : detail.courseTitleVi;
  const submittedDate = formatResultDate(detail.submittedAt, locale);
  const releasedDate = formatResultDate(detail.grade?.releasedAt, locale);

  const rubricCriteriaMap = useMemo(() => {
    const map = new Map<string, RubricCriterion>();
    for (const criterion of detail.rubricCriteria) {
      map.set(criterion.key, criterion);
    }
    return map;
  }, [detail.rubricCriteria]);

  const promptInstructions =
    locale === 'vi'
      ? detail.promptConfig.instructionsVi || detail.promptConfig.instructions
      : detail.promptConfig.instructions || detail.promptConfig.instructionsVi;

  function handlePrint() {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  }

  return (
    <div data-testid="result-detail-page" className="space-y-6">
      {/* Top action bar (hidden in print) */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href="/my-results"
          data-testid="result-detail-back"
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{t('results.detailBack')}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2.5">
          {detail.canSubmitRevision && isReleased && detail.grade && (
            <Button
              type="button"
              variant={isRevisionOpen ? 'outline' : 'secondary'}
              onClick={() => setIsRevisionOpen((prev) => !prev)}
              aria-expanded={isRevisionOpen}
              data-testid="open-revision-button"
            >
              <FileEdit className="h-4 w-4" aria-hidden="true" />
              <span>
                {t('results.revisionOpenButton')} (
                {t('results.attemptTabPrefix')} {nextAttemptNo})
              </span>
            </Button>
          )}

          {isReleased && (
            <Button
              type="button"
              variant="default"
              onClick={handlePrint}
              data-testid="print-result-button"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>{t('results.detailPrintButton')}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Attempt Switcher (only shown when student has >= 2 attempts) */}
      <AttemptSwitcher
        attempts={detail.attempts}
        currentSubmissionId={detail.submissionId}
        maxAttempts={detail.maxAttempts}
      />

      {/* Side-by-side Revision Workspace (print:hidden) */}
      {isRevisionOpen &&
        detail.canSubmitRevision &&
        isReleased &&
        detail.grade && (
          <RevisionWorkspace
            key={detail.submissionId}
            submissionId={detail.submissionId}
            nextAttemptNo={nextAttemptNo}
            maxAttempts={detail.maxAttempts}
            originalText={detail.essayText}
            originalTitle={detail.essayTitle}
            annotations={detail.grade.inlineAnnotations}
            errorCodes={detail.rubricErrorCodes}
            overallFeedback={detail.grade.overallFeedback}
            promptConfig={detail.promptConfig}
            onClose={() => setIsRevisionOpen(false)}
            onNotify={handleNotify}
          />
        )}

      {/* Report Header Card (also serves as clean Print Header) */}
      <section className="print-avoid-break rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <p className="hidden text-xs font-semibold uppercase tracking-wider text-muted-foreground print:block">
          {t('results.detailPrintHeaderSubtitle')}
        </p>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={isReleased ? 'success' : 'gold'}>
                {isReleased ? (
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <Clock className="h-3 w-3" aria-hidden="true" />
                )}
                <span>
                  {isReleased
                    ? t('results.statusReleased')
                    : t('results.statusPending')}
                </span>
              </Badge>
              {detail.classCode && (
                <Badge variant="secondary">{detail.classCode}</Badge>
              )}
              <Badge variant="outline">
                {getModuleTypeLabel(detail.moduleType, t)}
              </Badge>
              <Badge variant="outline">
                {t('results.attemptPrefix')} #{detail.attemptNo}
              </Badge>
              {isReleased && detail.grade && (
                <Badge variant="secondary">
                  {detail.grade.graderType === 'ai'
                    ? t('results.detailGraderAi')
                    : t('results.detailGraderTeacher')}
                </Badge>
              )}
            </div>

            <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {detail.assignmentTitle}
            </h1>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
              <span>
                <strong className="font-semibold text-foreground">
                  {t('results.detailStudentLabel')}:
                </strong>{' '}
                {studentName}
              </span>
              {studentCode && (
                <span>
                  <strong className="font-semibold text-foreground">
                    {t('results.detailStudentCodeLabel')}:
                  </strong>{' '}
                  {studentCode}
                </span>
              )}
              <span>
                <strong className="font-semibold text-foreground">
                  {t('results.detailCourseLabel')}:
                </strong>{' '}
                {courseTitle}
              </span>
              {detail.className && (
                <span>
                  <strong className="font-semibold text-foreground">
                    {t('results.detailClassLabel')}:
                  </strong>{' '}
                  {detail.className}
                </span>
              )}
              <span>
                <strong className="font-semibold text-foreground">
                  {t('results.detailRubricLabel')}:
                </strong>{' '}
                <span lang="en">{detail.rubricTitle}</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {detail.wordCount} {t('results.wordsUnit')}
                </span>
              </span>
              {submittedDate && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {t('results.submittedAtLabel')}: {submittedDate}
                  </span>
                </span>
              )}
              {isReleased && releasedDate && (
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {t('results.releasedAtLabel')}: {releasedDate}
                  </span>
                </span>
              )}
            </div>
          </div>

          {isReleased && detail.grade && (
            <div
              data-testid="detail-total-score-card"
              className="flex min-w-36 flex-col items-end rounded-2xl border border-primary/25 bg-surface-subtle px-5 py-3.5 text-right"
            >
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {t('results.detailTotalScoreLabel')}
              </span>
              <p className="mt-1 text-3xl font-extrabold text-primary">
                {formatScoreValue(detail.grade.totalScore)}
                <span className="text-base font-semibold text-muted-foreground">
                  {' '}
                  / {formatScoreValue(detail.grade.maxScore)}
                </span>
              </p>
              {Math.round(detail.grade.maxScore * 100) / 100 === 25 ? (
                <p
                  data-testid="detail-scaled-ten-score"
                  className="mt-0.5 text-xs font-semibold text-muted-foreground"
                >
                  {t('grading.workspace.scaledTenLabel')}:{' '}
                  {formatScoreValue(
                    Math.round(detail.grade.totalScore * 0.4 * 100) / 100,
                  )}{' '}
                  / 10
                </p>
              ) : null}
              {detail.progression && detail.previousReleasedAttempt && (
                <div className="mt-2 flex flex-col items-end gap-0.5">
                  <span
                    data-testid="total-score-delta"
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold',
                      getDeltaBadgeClasses(detail.progression.direction),
                    )}
                  >
                    <DeltaDirectionIcon
                      direction={detail.progression.direction}
                    />
                    <span>{detail.progression.formattedTotalDelta}</span>
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {t('results.progressionVsPrefix')}{' '}
                    {t('results.attemptTabPrefix')} #
                    {detail.previousReleasedAttempt.attemptNo} (
                    {formatScoreValue(
                      detail.previousReleasedAttempt.totalScore,
                    )}
                    )
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Optional Assignment Prompt */}
      {(detail.promptConfig.prompt || promptInstructions) && (
        <section className="print-avoid-break rounded-2xl border border-border bg-surface p-5 shadow-xs">
          <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
            {t('results.detailPromptTitle')}
          </h2>
          {promptInstructions && (
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {promptInstructions}
            </p>
          )}
          {detail.promptConfig.prompt && (
            <p
              lang="en"
              className="mt-2 whitespace-pre-wrap rounded-lg bg-background p-3.5 text-sm leading-relaxed text-foreground"
            >
              {detail.promptConfig.prompt}
            </p>
          )}
        </section>
      )}

      {/* Pending / Unreleased View — STRICTLY NO GRADE DATA */}
      {!isReleased || !detail.grade ? (
        <div className="space-y-6">
          <section
            role="status"
            data-testid="result-pending-notice"
            className="rounded-2xl border border-accent-gold/35 bg-accent-gold-bg p-5 shadow-xs"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-accent-gold-text">
                <Clock className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-bold text-foreground">
                  {t('results.detailPendingTitle')}
                </h2>
                <p className="text-sm leading-relaxed text-foreground/85">
                  {t('results.detailPendingDesc')}
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
            <h2 className="text-base font-bold text-foreground sm:text-lg">
              {t('results.detailSubmittedEssayTitle')}
            </h2>
            <div className="mt-4 rounded-xl border border-border bg-background/70 p-4 sm:p-5">
              {detail.essayTitle && (
                <h3
                  lang="en"
                  className="mb-3 text-base font-semibold text-foreground"
                >
                  {detail.essayTitle}
                </h3>
              )}
              {detail.essayText ? (
                <p
                  lang="en"
                  data-testid="pending-essay-text"
                  className="whitespace-pre-wrap break-words text-[15px] leading-8 text-foreground"
                >
                  {detail.essayText}
                </p>
              ) : (
                <p className="text-sm italic text-muted-foreground">
                  {t('results.detailEmptyEssay')}
                </p>
              )}
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Criterion-by-Criterion Rubric Score Table */}
          <section
            data-testid="rubric-criteria-breakdown"
            className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
              <div className="flex items-center gap-2">
                <Award
                  className="h-4 w-4 text-accent-gold"
                  aria-hidden="true"
                />
                <h2 className="text-base font-bold text-foreground sm:text-lg">
                  {t('results.detailRubricSectionTitle')}
                </h2>
              </div>
              <span
                lang="en"
                className="text-xs font-medium text-muted-foreground"
              >
                {detail.rubricTitle}
              </span>
            </div>

            {detail.grade.criteriaScores.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">
                {t('results.detailRubricEmpty')}
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                {detail.grade.criteriaScores.map((criterion) => {
                  const safeMax =
                    Number.isFinite(criterion.max) && criterion.max > 0
                      ? criterion.max
                      : 0;
                  const safeScore = Number.isFinite(criterion.score)
                    ? Math.max(0, Math.min(safeMax, criterion.score))
                    : 0;
                  const pct = safeMax > 0 ? (safeScore / safeMax) * 100 : 0;
                  const meta = rubricCriteriaMap.get(criterion.key);
                  const criterionDelta =
                    detail.progression &&
                    Object.hasOwn(detail.progression.criteria, criterion.key)
                      ? detail.progression.criteria[criterion.key]
                      : undefined;

                  return (
                    <div
                      key={criterion.key}
                      data-testid={`rubric-criterion-${criterion.key}`}
                      className="print-avoid-break rounded-xl border border-border bg-background/60 p-4"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div>
                          <h3
                            lang="en"
                            className="text-sm font-bold text-foreground"
                          >
                            {criterion.label}
                          </h3>
                          {locale === 'vi' && meta?.labelVi && (
                            <p className="text-xs text-muted-foreground">
                              {meta.labelVi}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {criterionDelta && (
                            <span
                              data-testid={`criterion-delta-${criterion.key}`}
                              title={`${t('results.progressionPreviousScore')}: ${formatScoreValue(criterionDelta.previousScore)}`}
                              aria-label={`${t('results.progressionLabel')}: ${criterionDelta.formattedDelta} (${t('results.progressionPreviousScore')}: ${formatScoreValue(criterionDelta.previousScore)})`}
                              className={cn(
                                'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-bold',
                                getDeltaBadgeClasses(criterionDelta.direction),
                              )}
                            >
                              <DeltaDirectionIcon
                                direction={criterionDelta.direction}
                              />
                              <span>{criterionDelta.formattedDelta}</span>
                            </span>
                          )}
                          <p className="text-sm font-bold text-primary">
                            {formatScoreValue(safeScore)}
                            <span className="font-normal text-muted-foreground">
                              {' '}
                              / {formatScoreValue(safeMax)}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div
                        role="progressbar"
                        aria-label={criterion.label}
                        aria-valuemin={0}
                        aria-valuemax={safeMax}
                        aria-valuenow={safeScore}
                        className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-surface-subtle"
                      >
                        <div
                          className={cn(
                            'h-full rounded-full transition-all',
                            pct >= 80
                              ? 'bg-emerald-600 dark:bg-emerald-400'
                              : pct >= 55
                                ? 'bg-primary'
                                : 'bg-accent-gold-strong',
                          )}
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      {criterion.comment && (
                        <p className="mt-2.5 text-sm leading-relaxed text-foreground">
                          {criterion.comment}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Annotated Essay Viewer */}
          <AnnotatedEssayViewer
            text={detail.essayText}
            annotations={detail.grade.inlineAnnotations}
            errorCodes={detail.rubricErrorCodes}
            title={detail.essayTitle}
          />

          {/* Teacher Overall Feedback & Model Rewrite */}
          <div className="grid gap-6 lg:grid-cols-2 print:grid-cols-1">
            <section
              data-testid="overall-feedback-section"
              className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6"
            >
              <div className="flex items-center gap-2 border-b border-border pb-3">
                <MessageSquareText
                  className="h-4 w-4 text-primary"
                  aria-hidden="true"
                />
                <h2 className="text-base font-bold text-foreground">
                  {t('results.detailFeedbackTitle')}
                </h2>
              </div>
              {detail.grade.overallFeedback ? (
                <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                  {detail.grade.overallFeedback}
                </p>
              ) : (
                <p className="mt-4 text-sm italic text-muted-foreground">
                  {t('results.detailFeedbackEmpty')}
                </p>
              )}
            </section>

            <section
              data-testid="model-rewrite-section"
              className="rounded-2xl border border-accent-gold/30 bg-surface p-5 shadow-xs sm:p-6"
            >
              <div className="flex items-center gap-2 border-b border-border pb-3">
                <Sparkles
                  className="h-4 w-4 text-accent-gold"
                  aria-hidden="true"
                />
                <h2 className="text-base font-bold text-foreground">
                  {t('results.detailModelRewriteTitle')}
                </h2>
              </div>
              <p className="mt-2 text-xs text-muted-foreground print:hidden">
                {t('results.detailModelRewriteDesc')}
              </p>
              {detail.grade.modelRewrite ? (
                <p
                  lang="en"
                  data-testid="model-rewrite-text"
                  className="mt-3 whitespace-pre-wrap break-words rounded-xl border border-border bg-background/70 p-4 text-[15px] leading-8 text-foreground"
                >
                  {detail.grade.modelRewrite}
                </p>
              ) : (
                <p className="mt-4 text-sm italic text-muted-foreground">
                  {t('results.detailModelRewriteEmpty')}
                </p>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
