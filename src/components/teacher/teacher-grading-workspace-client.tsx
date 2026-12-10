'use client';

import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  History,
  Save,
  Send,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { InlineAnnotator } from '@/components/grading/inline-annotator';
import { useLanguage } from '@/components/providers/language-provider';
import {
  formatResultDate,
  formatScoreValue,
  getModuleTypeLabel,
} from '@/components/results/formatters';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { SubmissionStatus } from '@/db/schema';
import {
  calculateTotalScore,
  roundScore,
  type CriterionScore,
  type InlineAnnotation,
} from '@/lib/grading/rubric';
import {
  buildInitialCriteriaScores,
  mapGradingWorkspaceErrorToMessageKey,
  type SaveTeacherGradeResponseData,
  type TeacherGradeAction,
  type TeacherGradeRecord,
  type TeacherSubmissionDetail,
} from '@/lib/grading/workspace';
import type { AiGradeSuccessData } from '@/lib/ai/grading';
import {
  AI_PROVIDER_LIST,
  DEFAULT_AI_PROVIDER,
  type AiProviderId,
} from '@/lib/ai/models';
import type { PublicAiGradingOptions } from '@/lib/ai/runtime-config';
import type { MessageKey } from '@/lib/i18n/messages';
import { formatScoreDelta } from '@/lib/results/revisions';
import { cn } from '@/lib/utils';

interface TeacherGradingWorkspaceClientProps {
  detail: TeacherSubmissionDetail;
  aiOptions?: PublicAiGradingOptions;
  actorRole?: 'teacher' | 'admin';
}

const PROVIDER_SHORT_LABEL: Record<AiProviderId, string> = {
  gemini: 'Gemini',
  openai: 'ChatGPT',
  anthropic: 'Claude',
};

function getAvailableAiProviders(
  aiOptions: PublicAiGradingOptions | undefined,
  actorRole: 'teacher' | 'admin' | undefined,
): AiProviderId[] {
  if (!aiOptions) {
    return [];
  }
  if (actorRole === 'admin') {
    return [...AI_PROVIDER_LIST];
  }
  return AI_PROVIDER_LIST.filter(
    (prov) => aiOptions.providers[prov].configured,
  );
}

function resolveInitialAiProvider(
  aiOptions: PublicAiGradingOptions | undefined,
  availableProviders: readonly AiProviderId[],
): AiProviderId {
  if (aiOptions && availableProviders.includes(aiOptions.activeProvider)) {
    return aiOptions.activeProvider;
  }
  if (availableProviders.length > 0) {
    return availableProviders[0];
  }
  return aiOptions?.activeProvider ?? DEFAULT_AI_PROVIDER;
}

function getWorkspaceStatusBadge(
  status: SubmissionStatus,
  t: (key: MessageKey) => string,
): {
  variant: 'gold' | 'default' | 'secondary' | 'success';
  label: string;
} {
  switch (status) {
    case 'ai_graded':
      return { variant: 'default', label: t('grading.statusAiGraded') };
    case 'teacher_reviewed':
      return {
        variant: 'secondary',
        label: t('grading.statusTeacherReviewed'),
      };
    case 'released':
      return { variant: 'success', label: t('grading.statusReleased') };
    default:
      return { variant: 'gold', label: t('grading.statusSubmitted') };
  }
}

export function TeacherGradingWorkspaceClient({
  detail,
  aiOptions,
  actorRole,
}: TeacherGradingWorkspaceClientProps) {
  const { locale, t } = useLanguage();
  const router = useRouter();

  const seedGrade = detail.teacherGrade ?? detail.aiGrade;

  const [aiGrade, setAiGrade] = useState<TeacherGradeRecord | null>(
    detail.aiGrade,
  );
  const [aiPrefillActive, setAiPrefillActive] = useState<boolean>(
    () => !detail.teacherGrade && Boolean(detail.aiGrade),
  );
  const usingAiSeed = aiPrefillActive && Boolean(aiGrade);
  const [confirmUnreleaseDraft, setConfirmUnreleaseDraft] = useState(false);

  const availableProviders = useMemo(
    () => getAvailableAiProviders(aiOptions, actorRole),
    [aiOptions, actorRole],
  );
  const canPickAiModel = Boolean(
    aiOptions &&
      (actorRole === 'admin' ||
        (actorRole === 'teacher' && availableProviders.length > 0)),
  );
  const defaultProvider: AiProviderId = resolveInitialAiProvider(
    aiOptions,
    availableProviders,
  );
  const [prevAiOptions, setPrevAiOptions] = useState(aiOptions);
  const [selectedAiProvider, setSelectedAiProvider] =
    useState<AiProviderId>(defaultProvider);
  const [selectedAiModel, setSelectedAiModel] = useState<string>(
    () => aiOptions?.providers[defaultProvider]?.model ?? '',
  );
  const [lastAiRunMeta, setLastAiRunMeta] = useState<{
    provider: AiProviderId;
    model: string;
  } | null>(null);

  if (aiOptions !== prevAiOptions) {
    setPrevAiOptions(aiOptions);
    if (aiOptions) {
      const nextProvider = availableProviders.includes(selectedAiProvider)
        ? selectedAiProvider
        : resolveInitialAiProvider(aiOptions, availableProviders);
      const nextProviderOption = aiOptions.providers[nextProvider];
      const validModels = [
        nextProviderOption.model,
        ...nextProviderOption.recommendedModels,
      ];
      if (nextProvider !== selectedAiProvider) {
        setSelectedAiProvider(nextProvider);
        setSelectedAiModel(nextProviderOption.model);
      } else if (!validModels.includes(selectedAiModel)) {
        setSelectedAiModel(nextProviderOption.model);
      }
    }
  }

  const [submissionStatus, setSubmissionStatus] = useState<SubmissionStatus>(
    detail.status,
  );
  const [releasedAt, setReleasedAt] = useState<string | null>(
    detail.teacherGrade?.releasedAt ?? detail.aiGrade?.releasedAt ?? null,
  );
  const [criteriaScores, setCriteriaScores] = useState<CriterionScore[]>(() =>
    buildInitialCriteriaScores(
      detail.rubric.criteria,
      seedGrade?.criteriaScores ?? null,
    ),
  );
  const [inlineAnnotations, setInlineAnnotations] = useState<
    InlineAnnotation[]
  >(() => seedGrade?.inlineAnnotations ?? []);
  const [modelRewrite, setModelRewrite] = useState<string>(
    seedGrade?.modelRewrite ?? '',
  );
  const [overallFeedback, setOverallFeedback] = useState<string>(
    seedGrade?.overallFeedback ?? '',
  );

  const [savingAction, setSavingAction] = useState<TeacherGradeAction | null>(
    null,
  );
  const [aiPregrading, setAiPregrading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const liveTotalScore = useMemo(
    () => calculateTotalScore(criteriaScores),
    [criteriaScores],
  );

  const liveProgression = useMemo(() => {
    if (
      !detail.previousGradedAttempt ||
      roundScore(detail.rubric.maxScore, 2) !==
        roundScore(detail.previousGradedAttempt.maxScore, 2)
    ) {
      return null;
    }
    const delta = roundScore(
      liveTotalScore - detail.previousGradedAttempt.totalScore,
      2,
    );
    return {
      previousTotal: detail.previousGradedAttempt.totalScore,
      previousAttemptNo: detail.previousGradedAttempt.attemptNo,
      delta,
      formattedDelta: formatScoreDelta(delta),
    };
  }, [detail.previousGradedAttempt, detail.rubric.maxScore, liveTotalScore]);

  const criterionDeltaMap = useMemo(() => {
    const map = new Map<string, string>();
    if (
      !detail.previousGradedAttempt ||
      roundScore(detail.rubric.maxScore, 2) !==
        roundScore(detail.previousGradedAttempt.maxScore, 2)
    ) {
      return map;
    }
    const prevMap = new Map<string, CriterionScore>();
    for (const prev of detail.previousGradedAttempt.criteriaScores) {
      prevMap.set(prev.key, prev);
    }
    for (const cur of criteriaScores) {
      const prev = prevMap.get(cur.key);
      if (
        prev &&
        Number.isFinite(prev.score) &&
        Number.isFinite(prev.max) &&
        roundScore(cur.max, 2) === roundScore(prev.max, 2)
      ) {
        map.set(
          cur.key,
          formatScoreDelta(roundScore(cur.score - prev.score, 2)),
        );
      }
    }
    return map;
  }, [criteriaScores, detail.previousGradedAttempt, detail.rubric.maxScore]);

  const statusMeta = getWorkspaceStatusBadge(submissionStatus, t);
  const submittedLabel = formatResultDate(detail.submittedAt, locale);
  const releasedLabel = formatResultDate(releasedAt, locale);

  const instructionsText =
    locale === 'en'
      ? (detail.promptConfig.instructions ?? detail.promptConfig.instructionsVi)
      : (detail.promptConfig.instructionsVi ??
        detail.promptConfig.instructions);

  function updateCriterionScore(key: string, nextRawValue: string) {
    const parsed = Number(nextRawValue);
    setFormError(null);
    setCriteriaScores((prev) =>
      prev.map((item) => {
        if (item.key !== key) {
          return item;
        }
        const safeScore = Number.isFinite(parsed)
          ? roundScore(Math.max(0, Math.min(item.max, parsed)), 2)
          : 0;
        return { ...item, score: safeScore };
      }),
    );
  }

  function updateCriterionComment(key: string, nextComment: string) {
    setFormError(null);
    setCriteriaScores((prev) =>
      prev.map((item) =>
        item.key === key ? { ...item, comment: nextComment } : item,
      ),
    );
  }

  function handleResetToAiSeed() {
    if (!aiGrade) {
      return;
    }
    setCriteriaScores(
      buildInitialCriteriaScores(
        detail.rubric.criteria,
        aiGrade.criteriaScores,
      ),
    );
    setInlineAnnotations(aiGrade.inlineAnnotations);
    setModelRewrite(aiGrade.modelRewrite);
    setOverallFeedback(aiGrade.overallFeedback);
    setFormError(null);
  }

  async function handleAiPregrade() {
    if (aiPregrading || savingAction !== null || !detail.essayText.trim()) {
      return;
    }

    setAiPregrading(true);
    setFormError(null);

    try {
      const requestBody: {
        submissionId: string;
        provider?: AiProviderId;
        model?: string;
      } = { submissionId: detail.submissionId };

      if (canPickAiModel) {
        requestBody.provider = selectedAiProvider;
        if (selectedAiModel.trim()) {
          requestBody.model = selectedAiModel.trim();
        }
      }

      const response = await fetch('/api/ai/grade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });

      const payload = (await response.json().catch(() => null)) as
        | AiGradeSuccessData
        | {
            error?: string;
            message?: { vi?: string; en?: string };
            issues?: Array<{ message?: string }>;
          }
        | null;

      if (!response.ok || !payload || !('grade' in payload)) {
        const localizedMsg =
          payload && 'message' in payload && payload.message
            ? locale === 'en'
              ? payload.message.en
              : payload.message.vi
            : undefined;
        const baseMessage =
          localizedMsg && localizedMsg.trim().length > 0
            ? localizedMsg
            : t('grading.workspace.aiPregradeError');
        const firstIssue =
          payload && 'issues' in payload && Array.isArray(payload.issues)
            ? payload.issues[0]?.message
            : undefined;
        const message = firstIssue
          ? `${baseMessage} (${firstIssue})`
          : baseMessage;
        setFormError(message);
        toast.error(message, {
          id: 'grading-workspace-toast',
          duration: Infinity,
        });
        return;
      }

      setAiGrade(payload.grade);
      setAiPrefillActive(true);
      setLastAiRunMeta({
        provider: payload.provider,
        model: payload.model,
      });
      setConfirmUnreleaseDraft(false);
      setSubmissionStatus(payload.submissionStatus);
      if (
        payload.grade.releasedAt !== null ||
        payload.submissionStatus !== 'released'
      ) {
        setReleasedAt(payload.grade.releasedAt);
      }
      setCriteriaScores(
        buildInitialCriteriaScores(
          detail.rubric.criteria,
          payload.grade.criteriaScores,
        ),
      );
      setInlineAnnotations(payload.grade.inlineAnnotations);
      setModelRewrite(payload.grade.modelRewrite);
      setOverallFeedback(payload.grade.overallFeedback);
      toast.success(t('grading.workspace.toastAiPregraded'), {
        id: 'grading-workspace-toast',
        duration: 5000,
      });
      router.refresh();
    } catch {
      const message = t('grading.workspace.aiPregradeError');
      setFormError(message);
      toast.error(message, {
        id: 'grading-workspace-toast',
        duration: Infinity,
      });
    } finally {
      setAiPregrading(false);
    }
  }

  async function handleSave(action: TeacherGradeAction) {
    if (savingAction !== null) {
      return;
    }

    if (liveTotalScore > roundScore(detail.rubric.maxScore, 2)) {
      const message = t('grading.workspace.errorValidation');
      setFormError(message);
      toast.error(message, {
        id: 'grading-workspace-toast',
        duration: Infinity,
      });
      return;
    }

    setSavingAction(action);
    setFormError(null);

    try {
      const response = await fetch(
        `/api/teacher/grading/${encodeURIComponent(detail.submissionId)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action,
            criteriaScores,
            inlineAnnotations,
            modelRewrite,
            overallFeedback,
          }),
        },
      );

      const payload = (await response.json().catch(() => null)) as
        | SaveTeacherGradeResponseData
        | { error?: string; issues?: Array<{ message?: string }> }
        | null;

      if (!response.ok || !payload || !('grade' in payload)) {
        const errorCode =
          payload && 'error' in payload ? payload.error : undefined;
        const baseMessage = t(mapGradingWorkspaceErrorToMessageKey(errorCode));
        const firstIssue =
          payload && 'issues' in payload && Array.isArray(payload.issues)
            ? payload.issues[0]?.message
            : undefined;
        const message = firstIssue
          ? `${baseMessage} (${firstIssue})`
          : baseMessage;
        setFormError(message);
        toast.error(message, {
          id: 'grading-workspace-toast',
          duration: Infinity,
        });
        return;
      }

      setAiPrefillActive(false);
      setConfirmUnreleaseDraft(false);
      setSubmissionStatus(payload.submissionStatus);
      setReleasedAt(payload.grade.releasedAt);
      setCriteriaScores(
        buildInitialCriteriaScores(
          detail.rubric.criteria,
          payload.grade.criteriaScores,
        ),
      );
      setInlineAnnotations(payload.grade.inlineAnnotations);
      setModelRewrite(payload.grade.modelRewrite);
      setOverallFeedback(payload.grade.overallFeedback);

      toast.success(
        action === 'release'
          ? t('grading.workspace.toastReleased')
          : t('grading.workspace.toastDraftSaved'),
        {
          id: 'grading-workspace-toast',
          duration: 5000,
        },
      );
      router.refresh();
    } catch {
      const message = t('grading.error.generic');
      setFormError(message);
      toast.error(message, {
        id: 'grading-workspace-toast',
        duration: Infinity,
      });
    } finally {
      setSavingAction(null);
    }
  }

  return (
    <div
      className="mx-auto max-w-7xl space-y-6"
      data-testid="teacher-grading-workspace"
    >
      {/* Top header & navigation */}
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/teacher/grading"
            data-testid="back-to-queue-link"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{t('grading.workspace.backToQueue')}</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={statusMeta.variant}
              data-testid="workspace-status-badge"
            >
              {statusMeta.label}
            </Badge>
            {releasedLabel ? (
              <span className="text-xs text-muted-foreground">
                {t('results.releasedAtLabel')}: {releasedLabel}
              </span>
            ) : null}
            {detail.nextUngradedSubmissionId ? (
              <Link
                href={`/teacher/grading/${encodeURIComponent(detail.nextUngradedSubmissionId)}`}
                data-testid="workspace-next-ungraded-link"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface-subtle px-3 text-xs font-semibold text-foreground transition-colors hover:bg-surface"
              >
                <span>{t('grading.gradeNext')}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            ) : null}
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              {detail.classCode ? (
                <Badge variant="outline">{detail.classCode}</Badge>
              ) : null}
              <Badge variant="secondary">
                {getModuleTypeLabel(detail.moduleType, t)}
              </Badge>
              <Badge variant="outline">
                {t('results.attemptPrefix')} {detail.attemptNo}
              </Badge>
            </div>
            <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {detail.assignmentTitle}
            </h1>
            <p className="text-sm text-muted-foreground">
              <strong className="text-foreground">{detail.studentName}</strong>
              {detail.studentCode ? ` · ${detail.studentCode}` : ''}
              {detail.studentUsername ? ` · @${detail.studentUsername}` : ''}
              {detail.className ? ` · ${detail.className}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <span>
              <strong className="text-foreground">{detail.wordCount}</strong>{' '}
              {t('grading.wordsUnit')}
            </span>
            {submittedLabel ? (
              <span>
                {t('grading.colSubmittedAt')}:{' '}
                <strong className="text-foreground">{submittedLabel}</strong>
              </span>
            ) : null}
            <span>
              {detail.rubric.title} ({formatScoreValue(detail.rubric.maxScore)})
            </span>
          </div>
        </div>
      </section>

      {/* Split View: Left = Prompt + Attempts + Telemetry + InlineAnnotator; Right = Rubric + Rewrite + Feedback */}
      <div
        className="grid gap-6 lg:grid-cols-12"
        data-testid="grading-split-view"
      >
        {/* Left Column */}
        <div
          className="space-y-5 lg:col-span-7"
          data-testid="grading-split-left"
        >
          {/* Attempt Switcher */}
          {detail.attempts.length >= 2 ? (
            <nav
              aria-label={t('results.attemptSwitcherLabel')}
              data-testid="teacher-attempt-switcher"
              className="rounded-2xl border border-border bg-surface p-4 shadow-xs"
            >
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  <History
                    className="h-3.5 w-3.5 text-primary"
                    aria-hidden="true"
                  />
                  <span>{t('results.attemptHistoryTitle')}</span>
                </span>
                {liveProgression ? (
                  <span
                    data-testid="workspace-progression-badge"
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold',
                      liveProgression.delta > 0
                        ? 'bg-success-bg text-success-text'
                        : liveProgression.delta < 0
                          ? 'bg-destructive-bg text-destructive-text'
                          : 'bg-surface-subtle text-muted-foreground',
                    )}
                  >
                    {t('results.progressionVsPrefix')}{' '}
                    {t('results.attemptPrefix')}{' '}
                    {liveProgression.previousAttemptNo}:{' '}
                    {liveProgression.formattedDelta}
                  </span>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-2">
                {detail.attempts.map((attempt) => {
                  const isCurrent =
                    attempt.submissionId === detail.submissionId;
                  return (
                    <Link
                      key={attempt.submissionId}
                      href={`/teacher/grading/${encodeURIComponent(attempt.submissionId)}`}
                      data-testid={`teacher-attempt-tab-${attempt.attemptNo}`}
                      aria-current={isCurrent ? 'page' : undefined}
                      className={cn(
                        'inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors',
                        isCurrent
                          ? 'border-primary bg-primary/10 text-primary dark:bg-primary/20'
                          : 'border-border bg-background/70 text-foreground hover:border-primary/40',
                      )}
                    >
                      <span>
                        {t('results.attemptTabPrefix')} {attempt.attemptNo}
                      </span>
                      {attempt.totalScore !== null &&
                      attempt.maxScore !== null ? (
                        <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-[11px]">
                          {formatScoreValue(attempt.totalScore)}/
                          {formatScoreValue(attempt.maxScore)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {t('results.pendingScoreLabel')}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </nav>
          ) : null}

          {/* Integrity Telemetry Warning Card */}
          {detail.isFlagged ? (
            <div
              role="region"
              aria-label={t('grading.workspace.telemetryTitle')}
              data-testid="telemetry-warning-card"
              className="rounded-2xl border-2 border-destructive/40 bg-destructive-bg p-4 text-destructive-text shadow-xs"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0"
                  aria-hidden="true"
                />
                <div className="space-y-1.5">
                  <p className="text-sm font-bold">
                    {t('grading.workspace.telemetryTitle')}
                  </p>
                  <p className="text-xs leading-relaxed">
                    {t('grading.workspace.telemetryDesc')}
                  </p>
                  <div className="flex flex-wrap gap-3 pt-1 text-xs font-semibold">
                    <span data-testid="telemetry-tab-switches">
                      {t('grading.workspace.telemetryTabSwitches')}:{' '}
                      {detail.telemetry.tabSwitches}
                    </span>
                    <span data-testid="telemetry-paste-events">
                      {t('grading.workspace.telemetryPasteEvents')}:{' '}
                      {detail.telemetry.pasteCount}
                    </span>
                    {detail.telemetry.blockedPasteCount > 0 ? (
                      <span data-testid="telemetry-blocked-pastes">
                        {t('grading.workspace.telemetryBlockedPastes')}:{' '}
                        {detail.telemetry.blockedPasteCount}
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {/* Prompt Card */}
          {detail.promptConfig.prompt || instructionsText ? (
            <section
              data-testid="workspace-prompt-card"
              className="rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
                <h2>{t('results.detailPromptTitle')}</h2>
              </div>
              {detail.promptConfig.prompt ? (
                <p
                  lang="en"
                  className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-foreground"
                >
                  {detail.promptConfig.prompt}
                </p>
              ) : null}
              {instructionsText ? (
                <p className="mt-2 rounded-lg border border-border bg-surface-subtle/60 px-3 py-2 text-xs text-muted-foreground">
                  {instructionsText}
                </p>
              ) : null}
              {detail.promptConfig.minWords !== undefined ||
              detail.promptConfig.maxWords !== undefined ? (
                <p
                  data-testid="workspace-word-target"
                  className="mt-2 text-xs font-medium text-muted-foreground"
                >
                  {t('results.revisionTargetWordsPrefix')}{' '}
                  {detail.promptConfig.minWords ?? 0}–
                  {detail.promptConfig.maxWords ?? '∞'} {t('grading.wordsUnit')}
                </p>
              ) : null}
            </section>
          ) : null}

          {/* Interactive InlineAnnotator */}
          <InlineAnnotator
            text={detail.essayText}
            annotations={inlineAnnotations}
            errorCodes={detail.rubric.errorCodes}
            essayTitle={detail.essayTitle}
            onChange={(next) => {
              setFormError(null);
              setInlineAnnotations(next);
            }}
          />
        </div>

        {/* Right Column */}
        <aside
          className="space-y-5 lg:col-span-5"
          data-testid="grading-split-right"
        >
          <div className="space-y-5 rounded-2xl border border-border bg-surface p-5 shadow-xs lg:sticky lg:top-20">
            {/* Live Total Score Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
              <div>
                <h2 className="text-base font-bold text-foreground">
                  {t('grading.workspace.rubricPanelTitle')}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {detail.rubric.title}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={
                    aiPregrading ||
                    savingAction !== null ||
                    !detail.essayText.trim()
                  }
                  onClick={handleAiPregrade}
                  data-testid="ai-pregrade-button"
                  className="gap-1.5"
                >
                  <Sparkles
                    className="h-3.5 w-3.5 text-primary"
                    aria-hidden="true"
                  />
                  <span>
                    {aiPregrading
                      ? t('grading.workspace.aiPregrading')
                      : t('grading.workspace.aiPregrade')}
                  </span>
                </Button>
                <div className="text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {t('results.detailTotalScoreLabel')}
                  </p>
                  <p
                    data-testid="workspace-live-total"
                    className="text-2xl font-extrabold text-primary"
                  >
                    {formatScoreValue(liveTotalScore)} /{' '}
                    {formatScoreValue(detail.rubric.maxScore)}
                  </p>
                  {roundScore(detail.rubric.maxScore, 2) === 25 ? (
                    <p
                      data-testid="workspace-scaled-ten-score"
                      className="text-[11px] font-semibold text-muted-foreground"
                    >
                      {t('grading.workspace.scaledTenLabel')}:{' '}
                      {formatScoreValue(roundScore(liveTotalScore * 0.4, 2))} /
                      10
                    </p>
                  ) : null}
                </div>
              </div>
            </div>

            {aiOptions ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-surface-subtle/50 px-3 py-2 text-xs">
                <span
                  data-testid="active-ai-model-badge"
                  className="inline-flex items-center gap-1.5 font-medium text-foreground"
                >
                  <Sparkles
                    className="h-3.5 w-3.5 text-primary"
                    aria-hidden="true"
                  />
                  <span>{t('grading.workspace.aiActiveModelLabel')}:</span>
                  <code className="rounded bg-surface px-1.5 py-0.5 font-semibold text-primary">
                    {canPickAiModel
                      ? `${PROVIDER_SHORT_LABEL[selectedAiProvider]} · ${selectedAiModel || aiOptions.providers[selectedAiProvider].model}`
                      : `${PROVIDER_SHORT_LABEL[aiOptions.activeProvider]} · ${aiOptions.providers[aiOptions.activeProvider].model}`}
                  </code>
                </span>

                {canPickAiModel && aiOptions ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={t('grading.workspace.aiPickerProviderLabel')}
                      data-testid="workspace-ai-provider-select"
                      disabled={aiPregrading || savingAction !== null}
                      value={selectedAiProvider}
                      onChange={(event) => {
                        const nextProv = event.target.value as AiProviderId;
                        setSelectedAiProvider(nextProv);
                        setSelectedAiModel(aiOptions.providers[nextProv].model);
                      }}
                      className="h-7 rounded-md border border-border bg-surface px-2 text-xs font-medium text-foreground"
                    >
                      {availableProviders.map((prov) => (
                        <option key={prov} value={prov}>
                          {PROVIDER_SHORT_LABEL[prov]}
                          {aiOptions.providers[prov].configured ? '' : ' (!)'}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={t('grading.workspace.aiPickerModelLabel')}
                      data-testid="workspace-ai-model-select"
                      disabled={aiPregrading || savingAction !== null}
                      value={selectedAiModel}
                      onChange={(event) =>
                        setSelectedAiModel(event.target.value)
                      }
                      className="h-7 rounded-md border border-border bg-surface px-2 text-xs font-medium text-foreground"
                    >
                      {Array.from(
                        new Set([
                          aiOptions.providers[selectedAiProvider].model,
                          ...aiOptions.providers[selectedAiProvider]
                            .recommendedModels,
                        ]),
                      ).map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
              </div>
            ) : null}

            {usingAiSeed ? (
              <div
                data-testid="ai-prefill-notice"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3.5 py-2.5 text-xs text-foreground"
              >
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Sparkles
                    className="h-3.5 w-3.5 text-primary"
                    aria-hidden="true"
                  />
                  <span>
                    {t('grading.workspace.aiSeedNotice')}
                    {lastAiRunMeta
                      ? ` (${t('grading.workspace.aiRunMetaLabel')} ${PROVIDER_SHORT_LABEL[lastAiRunMeta.provider]} · ${lastAiRunMeta.model})`
                      : ''}
                  </span>
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={handleResetToAiSeed}
                  className="h-7 px-2 text-xs"
                >
                  {t('grading.workspace.resetToAi')}
                </Button>
              </div>
            ) : null}

            {/* Rubric Criterion Inputs */}
            <div className="space-y-3" data-testid="rubric-criteria-form">
              {detail.rubric.criteria.map((criterion) => {
                const currentItem = criteriaScores.find(
                  (item) => item.key === criterion.key,
                ) ?? {
                  key: criterion.key,
                  label: criterion.label,
                  score: 0,
                  max: criterion.max,
                  comment: '',
                };
                const titleText =
                  locale === 'en' ? criterion.label : criterion.labelVi;
                const descText =
                  locale === 'en'
                    ? criterion.description
                    : criterion.descriptionVi;
                const criterionDelta = criterionDeltaMap.get(criterion.key);

                return (
                  <div
                    key={criterion.key}
                    data-testid={`criterion-card-${criterion.key}`}
                    className="space-y-2 rounded-xl border border-border bg-surface-subtle/50 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <Label
                          htmlFor={`criterion-score-${criterion.key}`}
                          className="text-sm font-bold text-foreground"
                        >
                          {titleText}
                        </Label>
                        <p className="text-[11px] text-muted-foreground">
                          {descText}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {criterionDelta ? (
                          <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                            {criterionDelta}
                          </span>
                        ) : null}
                        <Input
                          id={`criterion-score-${criterion.key}`}
                          data-testid={`criterion-score-input-${criterion.key}`}
                          type="number"
                          min={0}
                          max={criterion.max}
                          step="0.25"
                          value={currentItem.score}
                          onChange={(event) =>
                            updateCriterionScore(
                              criterion.key,
                              event.target.value,
                            )
                          }
                          className="h-8 w-20 text-right font-semibold"
                        />
                        <span className="text-xs font-medium text-muted-foreground">
                          / {formatScoreValue(criterion.max)}
                        </span>
                      </div>
                    </div>

                    <input
                      type="range"
                      aria-label={`${titleText} slider`}
                      data-testid={`criterion-score-slider-${criterion.key}`}
                      min={0}
                      max={criterion.max}
                      step={0.25}
                      value={currentItem.score}
                      onChange={(event) =>
                        updateCriterionScore(criterion.key, event.target.value)
                      }
                      className="h-1.5 w-full cursor-pointer accent-primary"
                    />

                    <Input
                      type="text"
                      aria-label={`${titleText} ${t('grading.workspace.criterionCommentLabel')}`}
                      data-testid={`criterion-comment-input-${criterion.key}`}
                      value={currentItem.comment ?? ''}
                      onChange={(event) =>
                        updateCriterionComment(
                          criterion.key,
                          event.target.value,
                        )
                      }
                      placeholder={t(
                        'grading.workspace.criterionCommentPlaceholder',
                      )}
                      className="h-8 text-xs"
                    />
                  </div>
                );
              })}
            </div>

            {/* Model Rewrite */}
            <div className="space-y-1.5">
              <Label
                htmlFor="workspace-model-rewrite"
                className="text-xs font-bold"
              >
                {t('results.detailModelRewriteTitle')}
              </Label>
              <textarea
                id="workspace-model-rewrite"
                data-testid="workspace-model-rewrite"
                lang="en"
                rows={4}
                value={modelRewrite}
                onChange={(event) => {
                  setFormError(null);
                  setModelRewrite(event.target.value);
                }}
                placeholder={t('grading.workspace.modelRewritePlaceholder')}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            {/* Overall Feedback */}
            <div className="space-y-1.5">
              <Label
                htmlFor="workspace-overall-feedback"
                className="text-xs font-bold"
              >
                {t('results.detailFeedbackTitle')}
              </Label>
              <textarea
                id="workspace-overall-feedback"
                data-testid="workspace-overall-feedback"
                rows={3}
                value={overallFeedback}
                onChange={(event) => {
                  setFormError(null);
                  setOverallFeedback(event.target.value);
                }}
                placeholder={t('grading.workspace.overallFeedbackPlaceholder')}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            {formError ? (
              <p
                role="alert"
                data-testid="workspace-form-error"
                className="rounded-lg border border-destructive/40 bg-destructive-bg/60 px-3 py-2 text-xs font-semibold text-destructive-text"
              >
                {formError}
              </p>
            ) : null}

            {/* Action Buttons */}
            {confirmUnreleaseDraft ? (
              <div
                data-testid="confirm-unrelease-banner"
                className="space-y-2 rounded-xl border border-amber-400/60 bg-amber-50/80 p-3 text-xs text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-100"
              >
                <p className="font-semibold">
                  {t('grading.workspace.confirmUnreleasePrompt')}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={savingAction !== null || aiPregrading}
                    onClick={() => handleSave('draft')}
                    data-testid="confirm-unrelease-button"
                  >
                    {t('grading.workspace.confirmUnreleaseAction')}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={savingAction !== null || aiPregrading}
                    onClick={() => setConfirmUnreleaseDraft(false)}
                    data-testid="cancel-unrelease-button"
                  >
                    {t('grading.cancel')}
                  </Button>
                </div>
              </div>
            ) : null}

            <div className="flex flex-col gap-2.5 border-t border-border pt-4 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                disabled={savingAction !== null || aiPregrading}
                onClick={() => {
                  if (
                    submissionStatus === 'released' &&
                    !confirmUnreleaseDraft
                  ) {
                    setConfirmUnreleaseDraft(true);
                    return;
                  }
                  handleSave('draft');
                }}
                data-testid="save-draft-button"
                className="flex-1 gap-1.5"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>
                  {savingAction === 'draft'
                    ? t('grading.saving')
                    : t('grading.workspace.saveDraft')}
                </span>
              </Button>

              <Button
                type="button"
                disabled={savingAction !== null || aiPregrading}
                onClick={() => handleSave('release')}
                data-testid="release-grade-button"
                className="flex-1 gap-1.5"
              >
                {submissionStatus === 'released' ? (
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Send className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {savingAction === 'release'
                    ? t('grading.saving')
                    : submissionStatus === 'released'
                      ? t('grading.workspace.updateReleased')
                      : t('grading.workspace.releaseGrade')}
                </span>
              </Button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
