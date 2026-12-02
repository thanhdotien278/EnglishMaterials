'use client';

import {
  AlertCircle,
  Copy,
  FileEdit,
  Loader2,
  Send,
  X,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useMemo, useState, type FormEvent } from 'react';
import { AnnotatedEssayViewer } from '@/components/grading/annotated-essay-viewer';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type {
  AssignmentPromptConfig,
  InlineAnnotation,
  RubricErrorCode,
} from '@/lib/grading/rubric';
import {
  countWords,
  createRevisionSchema,
  mapRevisionApiErrorToMessageKey,
  MAX_REVISION_TEXT_LENGTH,
  MAX_REVISION_TITLE_LENGTH,
} from '@/lib/results/revisions';

export interface RevisionToastNotification {
  variant: 'success' | 'error';
  message: string;
}

interface RevisionWorkspaceProps {
  submissionId: string;
  nextAttemptNo: number;
  maxAttempts: number;
  originalText: string;
  originalTitle: string | null;
  annotations: readonly InlineAnnotation[];
  errorCodes: readonly RubricErrorCode[];
  overallFeedback: string;
  promptConfig: AssignmentPromptConfig;
  onClose: () => void;
  onNotify: (toast: RevisionToastNotification) => void;
}

export function RevisionWorkspace({
  submissionId,
  nextAttemptNo,
  maxAttempts,
  originalText,
  originalTitle,
  annotations,
  errorCodes,
  overallFeedback,
  promptConfig,
  onClose,
  onNotify,
}: RevisionWorkspaceProps) {
  const router = useRouter();
  const { t } = useLanguage();
  const titleInputId = useId();
  const textInputId = useId();

  const [draftTitle, setDraftTitle] = useState(originalTitle ?? '');
  const [draftText, setDraftText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const wordCount = useMemo(() => countWords(draftText), [draftText]);

  const wordTargetText = useMemo(() => {
    const { minWords, maxWords } = promptConfig;
    if (minWords && maxWords) {
      return `${minWords}–${maxWords} ${t('results.wordsUnit')}`;
    }
    if (minWords) {
      return `≥ ${minWords} ${t('results.wordsUnit')}`;
    }
    if (maxWords) {
      return `≤ ${maxWords} ${t('results.wordsUnit')}`;
    }
    return null;
  }, [promptConfig, t]);

  function handleCopyOriginal() {
    setDraftText(originalText);
    if (!draftTitle.trim() && originalTitle) {
      setDraftTitle(originalTitle);
    }
    setFormError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    const parsed = createRevisionSchema.safeParse({
      text: draftText,
      title: draftTitle,
    });

    if (!parsed.success) {
      const code = parsed.error.issues[0]?.message ?? 'VALIDATION_ERROR';
      setFormError(t(mapRevisionApiErrorToMessageKey(code)));
      return;
    }

    setIsSubmitting(true);
    setFormError(null);
    let didSucceed = false;

    try {
      const response = await fetch(
        `/api/my-results/${encodeURIComponent(submissionId)}/revisions`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: parsed.data.text,
            ...(parsed.data.title ? { title: parsed.data.title } : {}),
          }),
        },
      );

      interface RevisionApiResponse {
        error?: string;
        code?: string;
        submissionId?: string;
        attemptNo?: number;
        submission?: { submissionId?: string };
      }

      let payload: RevisionApiResponse | null = null;
      try {
        payload = (await response.json()) as RevisionApiResponse;
      } catch {
        payload = null;
      }

      const createdSubmissionId =
        payload?.submissionId ?? payload?.submission?.submissionId ?? null;

      if (!response.ok || !createdSubmissionId) {
        const errorCode = payload?.code ?? payload?.error ?? null;
        const message = t(mapRevisionApiErrorToMessageKey(errorCode));
        setFormError(message);
        onNotify({ variant: 'error', message });
        return;
      }

      didSucceed = true;
      onNotify({
        variant: 'success',
        message: t('results.revisionSubmitSuccess'),
      });
      router.push(
        `/my-results/${encodeURIComponent(createdSubmissionId)}`,
      );
      router.refresh();
    } catch {
      const message = t('results.revisionErrorGeneric');
      setFormError(message);
      onNotify({ variant: 'error', message });
    } finally {
      if (!didSucceed) {
        setIsSubmitting(false);
      }
    }
  }

  return (
    <section
      data-testid="revision-workspace"
      aria-label={t('results.revisionWorkspaceTitle')}
      className="rounded-2xl border-2 border-primary/35 bg-surface p-5 shadow-sm sm:p-6 print:hidden"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <FileEdit className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 className="text-base font-bold text-foreground sm:text-lg">
              {t('results.revisionWorkspaceTitle')}
            </h2>
            <Badge variant="default">
              {t('results.attemptTabPrefix')} {nextAttemptNo}/{maxAttempts}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground sm:text-sm">
            {t('results.revisionWorkspaceDesc')}
          </p>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onClose}
          disabled={isSubmitting}
          data-testid="revision-close-button"
        >
          <X className="h-4 w-4" aria-hidden="true" />
          <span>{t('results.revisionCancelButton')}</span>
        </Button>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        {/* Left column: Previous essay with inline error annotations + checklist */}
        <div
          data-testid="revision-reference-column"
          className="space-y-4"
        >
          <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
            {t('results.revisionReferenceHeading')}
          </h3>

          <AnnotatedEssayViewer
            text={originalText}
            annotations={annotations}
            errorCodes={errorCodes}
            title={originalTitle}
            className="p-4 sm:p-4"
          />

          <div
            data-testid="revision-error-checklist"
            className="rounded-xl border border-border bg-surface-subtle/50 p-4"
          >
            <h4 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
              {t('results.revisionChecklistTitle')} ({annotations.length})
            </h4>

            {annotations.length === 0 ? (
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                {t('results.revisionNoErrorsToFix')}
              </p>
            ) : (
              <ul className="mt-3 max-h-64 space-y-2.5 overflow-y-auto pr-1">
                {annotations.map((ann, idx) => {
                  const resolvedQuote =
                    typeof ann.quote === 'string' && ann.quote.trim().length > 0
                      ? ann.quote
                      : typeof originalText === 'string' &&
                          Number.isInteger(ann.start) &&
                          Number.isInteger(ann.end) &&
                          ann.start >= 0 &&
                          ann.end <= originalText.length &&
                          ann.start < ann.end
                        ? originalText.slice(ann.start, ann.end)
                        : '';
                  return (
                    <li
                      key={`${ann.id}-${idx}`}
                      className="rounded-lg border border-border bg-surface p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline">{ann.errorCode}</Badge>
                        {resolvedQuote && (
                          <span
                            lang="en"
                            className="font-mono font-semibold text-foreground"
                          >
                            &ldquo;{resolvedQuote}&rdquo;
                          </span>
                        )}
                      </div>
                      {ann.comment && (
                        <p className="mt-1.5 leading-relaxed text-foreground">
                          {ann.comment}
                        </p>
                      )}
                      {ann.suggestion && (
                        <p className="mt-1 font-medium text-success-text">
                          <span>{t('annotator.suggestionLabel')}: </span>
                          <span lang="en">{ann.suggestion}</span>
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {overallFeedback && (
              <div className="mt-3 border-t border-border pt-3 text-xs">
                <p className="font-semibold text-muted-foreground">
                  {t('results.detailFeedbackTitle')}
                </p>
                <p className="mt-1 whitespace-pre-wrap leading-relaxed text-foreground">
                  {overallFeedback}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right column: Revision editor form */}
        <form
          onSubmit={handleSubmit}
          noValidate
          data-testid="revision-editor-column"
          className="flex flex-col space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
              {t('results.revisionEditorHeading')} ({t('results.attemptTabPrefix')}{' '}
              {nextAttemptNo})
            </h3>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyOriginal}
              disabled={isSubmitting || !originalText}
              data-testid="revision-copy-original"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('results.revisionCopyOriginal')}</span>
            </Button>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={titleInputId}
              className="block text-xs font-semibold text-foreground"
            >
              {t('results.revisionTitleLabel')}
            </label>
            <Input
              id={titleInputId}
              type="text"
              lang="en"
              value={draftTitle}
              maxLength={MAX_REVISION_TITLE_LENGTH}
              disabled={isSubmitting}
              onChange={(event) => {
                setDraftTitle(event.target.value);
                if (formError) {
                  setFormError(null);
                }
              }}
              placeholder={t('results.revisionTitlePlaceholder')}
              data-testid="revision-title-input"
            />
          </div>

          <div className="flex flex-1 flex-col space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor={textInputId}
                className="block text-xs font-semibold text-foreground"
              >
                {t('results.revisionTextLabel')}
              </label>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                {wordTargetText && (
                  <span>
                    {t('results.revisionTargetWordsPrefix')} {wordTargetText}
                  </span>
                )}
                <Badge variant="secondary" data-testid="revision-word-count">
                  {wordCount} {t('results.wordsUnit')}
                </Badge>
              </div>
            </div>

            <textarea
              id={textInputId}
              lang="en"
              rows={14}
              value={draftText}
              maxLength={MAX_REVISION_TEXT_LENGTH}
              disabled={isSubmitting}
              onChange={(event) => {
                setDraftText(event.target.value);
                if (formError) {
                  setFormError(null);
                }
              }}
              placeholder={t('results.revisionTextPlaceholder')}
              data-testid="revision-text-input"
              className="min-h-64 w-full flex-1 resize-y rounded-xl border border-border bg-background p-4 text-[15px] leading-7 text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>

          {formError && (
            <div
              role="alert"
              data-testid="revision-form-error"
              className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive-bg px-3.5 py-2.5 text-xs font-medium text-destructive-text"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{formError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting}
              data-testid="revision-cancel-button"
            >
              {t('results.revisionCancelButton')}
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              data-testid="revision-submit-button"
            >
              {isSubmitting ? (
                <Loader2
                  className="h-4 w-4 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {isSubmitting
                  ? t('results.revisionSubmittingButton')
                  : `${t('results.revisionSubmitButton')} (${t('results.attemptTabPrefix')} ${nextAttemptNo})`}
              </span>
            </Button>
          </div>
        </form>
      </div>
    </section>
  );
}
