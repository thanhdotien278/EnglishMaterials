'use client';

import {
  Edit3,
  Highlighter,
  MessageSquarePlus,
  Trash2,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  buildAnnotatedSegments,
  type HighlightedEssaySegment,
} from '@/components/grading/annotated-essay-viewer';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type {
  InlineAnnotation,
  RubricErrorCode,
  RubricErrorColor,
} from '@/lib/grading/rubric';
import { STANDARD_ERROR_CODES } from '@/lib/grading/rubrics-catalog';
import {
  createAnnotationId,
  resolveSelectionRangeInText,
} from '@/lib/grading/workspace';
import { cn } from '@/lib/utils';

interface ColorClasses {
  highlight: string;
  highlightActive: string;
  badge: string;
  dot: string;
}

const ERROR_COLOR_CLASSES: Record<RubricErrorColor, ColorClasses> = {
  red: {
    highlight:
      'bg-red-100/90 text-red-950 decoration-red-600 hover:bg-red-200/90 dark:bg-red-950/70 dark:text-red-100 dark:decoration-red-400 dark:hover:bg-red-900/80',
    highlightActive: 'ring-2 ring-red-600 dark:ring-red-400',
    badge:
      'border-red-300 bg-red-100 text-red-900 dark:border-red-800 dark:bg-red-950/80 dark:text-red-100',
    dot: 'bg-red-600 dark:bg-red-400',
  },
  amber: {
    highlight:
      'bg-amber-100/95 text-amber-950 decoration-amber-600 hover:bg-amber-200/90 dark:bg-amber-950/70 dark:text-amber-100 dark:decoration-amber-400 dark:hover:bg-amber-900/80',
    highlightActive: 'ring-2 ring-amber-600 dark:ring-amber-400',
    badge:
      'border-amber-300 bg-amber-100 text-amber-950 dark:border-amber-800 dark:bg-amber-950/80 dark:text-amber-100',
    dot: 'bg-amber-600 dark:bg-amber-400',
  },
  violet: {
    highlight:
      'bg-violet-100/90 text-violet-950 decoration-violet-600 hover:bg-violet-200/90 dark:bg-violet-950/70 dark:text-violet-100 dark:decoration-violet-400 dark:hover:bg-violet-900/80',
    highlightActive: 'ring-2 ring-violet-600 dark:ring-violet-400',
    badge:
      'border-violet-300 bg-violet-100 text-violet-900 dark:border-violet-800 dark:bg-violet-950/80 dark:text-violet-100',
    dot: 'bg-violet-600 dark:bg-violet-400',
  },
  rose: {
    highlight:
      'bg-rose-100/90 text-rose-950 decoration-rose-600 hover:bg-rose-200/90 dark:bg-rose-950/70 dark:text-rose-100 dark:decoration-rose-400 dark:hover:bg-rose-900/80',
    highlightActive: 'ring-2 ring-rose-600 dark:ring-rose-400',
    badge:
      'border-rose-300 bg-rose-100 text-rose-900 dark:border-rose-800 dark:bg-rose-950/80 dark:text-rose-100',
    dot: 'bg-rose-600 dark:bg-rose-400',
  },
  sky: {
    highlight:
      'bg-sky-100/90 text-sky-950 decoration-sky-600 hover:bg-sky-200/90 dark:bg-sky-950/70 dark:text-sky-100 dark:decoration-sky-400 dark:hover:bg-sky-900/80',
    highlightActive: 'ring-2 ring-sky-600 dark:ring-sky-400',
    badge:
      'border-sky-300 bg-sky-100 text-sky-900 dark:border-sky-800 dark:bg-sky-950/80 dark:text-sky-100',
    dot: 'bg-sky-600 dark:bg-sky-400',
  },
  orange: {
    highlight:
      'bg-orange-100/90 text-orange-950 decoration-orange-600 hover:bg-orange-200/90 dark:bg-orange-950/70 dark:text-orange-100 dark:decoration-orange-400 dark:hover:bg-orange-900/80',
    highlightActive: 'ring-2 ring-orange-600 dark:ring-orange-400',
    badge:
      'border-orange-300 bg-orange-100 text-orange-900 dark:border-orange-800 dark:bg-orange-950/80 dark:text-orange-100',
    dot: 'bg-orange-600 dark:bg-orange-400',
  },
  indigo: {
    highlight:
      'bg-indigo-100/90 text-indigo-950 decoration-indigo-600 hover:bg-indigo-200/90 dark:bg-indigo-950/70 dark:text-indigo-100 dark:decoration-indigo-400 dark:hover:bg-indigo-900/80',
    highlightActive: 'ring-2 ring-indigo-600 dark:ring-indigo-400',
    badge:
      'border-indigo-300 bg-indigo-100 text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-100',
    dot: 'bg-indigo-600 dark:bg-indigo-400',
  },
  emerald: {
    highlight:
      'bg-emerald-100/90 text-emerald-950 decoration-emerald-600 hover:bg-emerald-200/90 dark:bg-emerald-950/70 dark:text-emerald-100 dark:decoration-emerald-400 dark:hover:bg-emerald-900/80',
    highlightActive: 'ring-2 ring-emerald-600 dark:ring-emerald-400',
    badge:
      'border-emerald-300 bg-emerald-100 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-100',
    dot: 'bg-emerald-600 dark:bg-emerald-400',
  },
};

const FALLBACK_COLOR_CLASSES: ColorClasses = {
  highlight:
    'bg-purple-100/90 text-purple-950 decoration-purple-600 hover:bg-purple-200/90 dark:bg-purple-950/70 dark:text-purple-100 dark:decoration-purple-400 dark:hover:bg-purple-900/80',
  highlightActive: 'ring-2 ring-purple-600 dark:ring-purple-400',
  badge:
    'border-purple-300 bg-purple-100 text-purple-900 dark:border-purple-800 dark:bg-purple-950/80 dark:text-purple-100',
  dot: 'bg-purple-600 dark:bg-purple-400',
};

function findSegmentElement(node: Node | null): HTMLElement | null {
  let current: Node | null = node;
  while (current) {
    if (current instanceof HTMLElement) {
      if (current.dataset.ignoreOffset === 'true') {
        return null;
      }
      if (current.dataset.segText === 'true') {
        return current;
      }
    }
    current = current.parentNode;
  }
  return null;
}

function findIgnoreOffsetElement(node: Node | null): HTMLElement | null {
  let current: Node | null = node;
  while (current) {
    if (current instanceof HTMLElement && current.dataset.ignoreOffset === 'true') {
      return current;
    }
    current = current.parentNode;
  }
  return null;
}

function resolveBoundaryOffset(
  container: HTMLElement,
  node: Node,
  offset: number,
): number | null {
  if (!container.contains(node)) {
    return null;
  }

  const ignoredEl = findIgnoreOffsetElement(node);
  if (ignoredEl) {
    const prevSeg = ignoredEl.previousElementSibling as HTMLElement | null;
    if (prevSeg?.dataset.segText === 'true' && prevSeg.dataset.segEnd !== undefined) {
      return Number(prevSeg.dataset.segEnd);
    }
    return null;
  }

  const segEl = findSegmentElement(node);
  if (segEl) {
    const segStart = Number(segEl.dataset.segStart);
    if (!Number.isInteger(segStart)) {
      return null;
    }

    if (node.nodeType === Node.TEXT_NODE) {
      const range = document.createRange();
      range.setStart(segEl, 0);
      range.setEnd(node, Math.max(0, offset));
      return segStart + range.toString().length;
    }

    const childNodes = Array.from(node.childNodes);
    let innerOffset = 0;
    for (let i = 0; i < Math.min(offset, childNodes.length); i += 1) {
      const child = childNodes[i];
      if (
        child instanceof HTMLElement &&
        child.dataset.ignoreOffset === 'true'
      ) {
        continue;
      }
      innerOffset += child.textContent?.length ?? 0;
    }
    return segStart + innerOffset;
  }

  // Selection boundary sits on a highlight wrapper (<span role="button">) containing [data-seg-text]
  if (node instanceof HTMLElement && node !== container) {
    const innerSeg = node.querySelector<HTMLElement>('[data-seg-text="true"]');
    if (innerSeg) {
      const childNodes = Array.from(node.childNodes);
      const bounded = Math.max(0, Math.min(offset, childNodes.length));
      if (bounded === 0) {
        return Number(innerSeg.dataset.segStart ?? 0);
      }
      return Number(innerSeg.dataset.segEnd ?? 0);
    }
  }

  // Fallback when selection boundary sits directly on the outer text container
  if (node === container) {
    const childNodes = Array.from(container.childNodes);
    const boundedIdx = Math.max(0, Math.min(offset, childNodes.length));
    if (boundedIdx === 0) {
      const firstSeg = container.querySelector<HTMLElement>('[data-seg-text="true"]');
      return firstSeg ? Number(firstSeg.dataset.segStart ?? 0) : 0;
    }
    for (let i = boundedIdx - 1; i >= 0; i -= 1) {
      const child = childNodes[i];
      if (!(child instanceof HTMLElement)) {
        continue;
      }
      const targetSeg =
        child.dataset.segText === 'true'
          ? child
          : child.querySelector<HTMLElement>('[data-seg-text="true"]');
      if (targetSeg && targetSeg.dataset.segEnd !== undefined) {
        return Number(targetSeg.dataset.segEnd);
      }
    }
    return 0;
  }

  return null;
}

/**
 * Computes exact 0-based UTF-16 character offsets on `sourceText` from a DOM Selection
 * inside `container`, ignoring non-essay UI elements like `<sup data-ignore-offset="true">`.
 */
export function computeTextSelectionOffsets(
  container: HTMLElement | null,
  selection: Selection | null,
  sourceText: string,
): { start: number; end: number; quote: string } | null {
  if (!container || !selection || selection.rangeCount === 0) {
    return null;
  }
  const range = selection.getRangeAt(0);
  if (range.collapsed) {
    return null;
  }

  const startOffset = resolveBoundaryOffset(
    container,
    range.startContainer,
    range.startOffset,
  );
  const endOffset = resolveBoundaryOffset(
    container,
    range.endContainer,
    range.endOffset,
  );

  if (startOffset === null || endOffset === null) {
    return null;
  }

  return resolveSelectionRangeInText(sourceText, startOffset, endOffset);
}

interface PendingAnnotationDraft {
  mode: 'create' | 'edit';
  editingId: string | null;
  start: number;
  end: number;
  quote: string;
  errorCode: string;
  comment: string;
  suggestion: string;
}

export interface InlineAnnotatorProps {
  text: string;
  annotations: readonly InlineAnnotation[];
  errorCodes?: readonly RubricErrorCode[];
  essayTitle?: string | null;
  onChange: (nextAnnotations: InlineAnnotation[]) => void;
  className?: string;
}

export function InlineAnnotator({
  text,
  annotations,
  errorCodes,
  essayTitle,
  onChange,
  className,
}: InlineAnnotatorProps) {
  const { locale, t } = useLanguage();
  const essayContainerRef = useRef<HTMLDivElement | null>(null);

  const availableErrorCodes = useMemo(
    () =>
      Array.isArray(errorCodes) && errorCodes.length > 0
        ? errorCodes
        : STANDARD_ERROR_CODES,
    [errorCodes],
  );

  const errorCodeMap = useMemo(() => {
    const map = new Map<string, RubricErrorCode>();
    for (const item of STANDARD_ERROR_CODES) {
      map.set(item.code.toUpperCase(), item);
    }
    for (const item of availableErrorCodes) {
      map.set(item.code.toUpperCase(), item);
    }
    return map;
  }, [availableErrorCodes]);

  const defaultErrorCode = availableErrorCodes[0]?.code ?? 'GR';

  const [draft, setDraft] = useState<PendingAnnotationDraft | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [activeSegmentKey, setActiveSegmentKey] = useState<string | null>(null);

  const { segments, placedAnnotations } = useMemo(
    () => buildAnnotatedSegments(text, annotations),
    [text, annotations],
  );

  const sortedAnnotations = useMemo(
    () =>
      [...annotations].sort((a, b) => a.start - b.start || a.end - b.end),
    [annotations],
  );

  function getColorClasses(code: string): ColorClasses {
    const def = errorCodeMap.get(code.trim().toUpperCase());
    if (def && def.color in ERROR_COLOR_CLASSES) {
      return ERROR_COLOR_CLASSES[def.color];
    }
    return FALLBACK_COLOR_CLASSES;
  }

  function getErrorLabel(code: string): string {
    const normalized = code.trim().toUpperCase();
    const def = errorCodeMap.get(normalized);
    if (!def) {
      return normalized || 'NOTE';
    }
    return `${def.code} · ${locale === 'en' ? def.label : def.labelVi}`;
  }

  const captureSelection = useCallback(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const selection = window.getSelection();
    const resolved = computeTextSelectionOffsets(
      essayContainerRef.current,
      selection,
      text,
    );
    if (!resolved) {
      return;
    }

    setActiveSegmentKey(null);
    setDraftError(null);
    setDraft({
      mode: 'create',
      editingId: null,
      start: resolved.start,
      end: resolved.end,
      quote: resolved.quote,
      errorCode: defaultErrorCode,
      comment: '',
      suggestion: '',
    });
  }, [defaultErrorCode, text]);

  useEffect(() => {
    if (!draft) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setDraft(null);
        setDraftError(null);
        setActiveSegmentKey(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [draft]);

  function openEditAnnotation(annotation: InlineAnnotation, segmentKey?: string) {
    setDraftError(null);
    if (segmentKey) {
      setActiveSegmentKey(segmentKey);
    }
    const normalizedCode = (annotation.errorCode ?? '').trim().toUpperCase();
    const validCode = availableErrorCodes.some(
      (item) => item.code.toUpperCase() === normalizedCode,
    )
      ? normalizedCode
      : defaultErrorCode;
    setDraft({
      mode: 'edit',
      editingId: annotation.id,
      start: annotation.start,
      end: annotation.end,
      quote: annotation.quote,
      errorCode: validCode,
      comment: annotation.comment,
      suggestion: annotation.suggestion ?? '',
    });
  }

  function handleHighlightClick(segment: HighlightedEssaySegment) {
    if (typeof window !== 'undefined') {
      const sel = window.getSelection();
      if (
        sel &&
        !sel.isCollapsed &&
        sel.anchorNode &&
        essayContainerRef.current?.contains(sel.anchorNode)
      ) {
        return;
      }
    }
    const primary = segment.annotations[0];
    if (!primary) {
      return;
    }
    openEditAnnotation(primary, segment.key);
  }

  function handleSaveDraft(event: FormEvent) {
    event.preventDefault();
    if (!draft) {
      return;
    }
    const trimmedComment = draft.comment.trim();
    if (!trimmedComment) {
      setDraftError(t('grading.annotator.commentRequired'));
      return;
    }

    const trimmedSuggestion = draft.suggestion.trim();
    const normalizedCode = draft.errorCode.trim().toUpperCase() || defaultErrorCode;

    if (draft.mode === 'edit' && draft.editingId) {
      const nextList = annotations.map((item) =>
        item.id === draft.editingId
          ? {
              ...item,
              errorCode: normalizedCode,
              comment: trimmedComment,
              suggestion: trimmedSuggestion,
            }
          : item,
      );
      onChange(nextList);
    } else {
      const nextId = createAnnotationId(annotations.map((item) => item.id));
      const newAnnotation: InlineAnnotation = {
        id: nextId,
        start: draft.start,
        end: draft.end,
        quote: draft.quote,
        errorCode: normalizedCode,
        comment: trimmedComment,
        suggestion: trimmedSuggestion,
      };
      onChange([...annotations, newAnnotation]);
      if (typeof window !== 'undefined') {
        window.getSelection()?.removeAllRanges();
      }
    }

    setDraft(null);
    setDraftError(null);
    setActiveSegmentKey(null);
  }

  function handleDeleteAnnotation(annotationId: string) {
    const nextList = annotations.filter((item) => item.id !== annotationId);
    onChange(nextList);
    if (draft?.editingId === annotationId) {
      setDraft(null);
      setDraftError(null);
    }
    setActiveSegmentKey(null);
  }

  return (
    <section
      data-testid="inline-annotator"
      className={cn(
        'rounded-2xl border border-border bg-surface p-5 shadow-xs',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3.5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Highlighter className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 className="text-base font-bold text-foreground">
              {t('grading.annotator.title')}
            </h2>
            <Badge variant="secondary" data-testid="inline-annotator-count">
              {annotations.length} {t('annotator.countBadge')}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {t('grading.annotator.instruction')}
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={captureSelection}
          data-testid="capture-selection-button"
          className="gap-1.5"
        >
          <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t('grading.annotator.captureSelection')}</span>
        </Button>
      </div>

      {/* Rubric error code palette */}
      <div
        aria-label={t('annotator.legendTitle')}
        className="mt-3.5 flex flex-wrap items-center gap-1.5"
      >
        {availableErrorCodes.map((item) => {
          const colorClasses = getColorClasses(item.code);
          const isSelectedCode = draft?.errorCode === item.code;
          return (
            <button
              key={item.code}
              type="button"
              disabled={!draft}
              onClick={() => {
                if (draft) {
                  setDraft((prev) =>
                    prev ? { ...prev, errorCode: item.code } : null,
                  );
                }
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-all disabled:opacity-100',
                colorClasses.badge,
                draft ? 'cursor-pointer hover:opacity-90' : 'cursor-default',
                isSelectedCode && 'ring-2 ring-primary ring-offset-1',
              )}
            >
              <span
                className={cn('h-2 w-2 rounded-full', colorClasses.dot)}
                aria-hidden="true"
              />
              <span>{getErrorLabel(item.code)}</span>
            </button>
          );
        })}
      </div>

      {/* Selectable student essay text — strictly React text nodes */}
      <div className="mt-4 rounded-xl border border-border bg-background/70 p-4 sm:p-5">
        {essayTitle ? (
          <h3 lang="en" className="mb-3 text-base font-semibold text-foreground">
            {essayTitle}
          </h3>
        ) : null}

        {text.trim().length === 0 ? (
          <p className="text-sm italic text-muted-foreground">
            {t('results.detailEmptyEssay')}
          </p>
        ) : (
          <div
            ref={essayContainerRef}
            lang="en"
            tabIndex={0}
            onMouseUp={captureSelection}
            onKeyUp={captureSelection}
            data-testid="annotator-selectable-text"
            className="select-text whitespace-pre-wrap break-words text-[15px] leading-8 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
          >
            {segments.map((segment) => {
              if (segment.kind === 'text') {
                return (
                  <span
                    key={segment.key}
                    data-seg-text="true"
                    data-seg-start={segment.start}
                    data-seg-end={segment.end}
                  >
                    {segment.text}
                  </span>
                );
              }

              const primary = segment.annotations[0];
              const colorClasses = getColorClasses(primary.errorCode);
              const isActive = activeSegmentKey === segment.key;
              const codesSummary = segment.annotations
                .map((item) => item.errorCode.trim().toUpperCase() || 'NOTE')
                .join(', ');

              return (
                <span
                  key={segment.key}
                  role="button"
                  tabIndex={0}
                  data-testid={`annotator-highlight-${primary.id}`}
                  data-error-code={primary.errorCode}
                  onClick={() => handleHighlightClick(segment)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      handleHighlightClick(segment);
                    }
                  }}
                  className={cn(
                    'inline cursor-pointer rounded px-1 py-0.5 font-medium underline decoration-2 underline-offset-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    colorClasses.highlight,
                    isActive && colorClasses.highlightActive,
                  )}
                >
                  <span
                    data-seg-text="true"
                    data-seg-start={segment.start}
                    data-seg-end={segment.end}
                  >
                    {segment.text}
                  </span>
                  <sup
                    data-ignore-offset="true"
                    className="ml-0.5 select-none text-[10px] font-bold opacity-85"
                  >
                    {codesSummary}
                  </sup>
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Inline toolbar for creating or editing an annotation */}
      {draft ? (
        <form
          onSubmit={handleSaveDraft}
          data-testid="annotation-editor-toolbar"
          className="mt-4 space-y-3 rounded-xl border-2 border-primary/40 bg-surface-subtle/80 p-4 shadow-sm"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <p className="text-sm font-bold text-foreground">
                {draft.mode === 'edit'
                  ? t('grading.annotator.editTitle')
                  : t('grading.annotator.createTitle')}
              </p>
              <p
                lang="en"
                data-testid="annotation-draft-quote"
                className="rounded bg-background px-2.5 py-1 font-mono text-xs text-foreground"
              >
                &ldquo;{draft.quote}&rdquo; ({draft.start}–{draft.end})
              </p>
            </div>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={t('grading.cancel')}
              onClick={() => {
                setDraft(null);
                setDraftError(null);
                setActiveSegmentKey(null);
              }}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="annotation-error-code" className="text-xs">
                {t('annotator.errorCodeLabel')}
              </Label>
              <select
                id="annotation-error-code"
                data-testid="annotation-error-code-select"
                value={draft.errorCode}
                onChange={(event) =>
                  setDraft((prev) =>
                    prev ? { ...prev, errorCode: event.target.value } : null,
                  )
                }
                className="h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {availableErrorCodes.map((item) => (
                  <option key={item.code} value={item.code}>
                    {getErrorLabel(item.code)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="annotation-suggestion-input" className="text-xs">
                {t('annotator.suggestionLabel')}
              </Label>
              <Input
                id="annotation-suggestion-input"
                data-testid="annotation-suggestion-input"
                lang="en"
                value={draft.suggestion}
                onChange={(event) =>
                  setDraft((prev) =>
                    prev ? { ...prev, suggestion: event.target.value } : null,
                  )
                }
                placeholder={t('grading.annotator.suggestionPlaceholder')}
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="annotation-comment-input" className="text-xs">
              {t('annotator.commentLabel')}
            </Label>
            <textarea
              id="annotation-comment-input"
              data-testid="annotation-comment-input"
              rows={2}
              value={draft.comment}
              onChange={(event) => {
                setDraftError(null);
                setDraft((prev) =>
                  prev ? { ...prev, comment: event.target.value } : null,
                );
              }}
              placeholder={t('grading.annotator.commentPlaceholder')}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          {draftError ? (
            <p
              role="alert"
              data-testid="annotation-draft-error"
              className="text-xs font-semibold text-destructive-text"
            >
              {draftError}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2">
            {draft.mode === 'edit' && draft.editingId ? (
              <Button
                type="button"
                size="sm"
                variant="destructive"
                data-testid="annotation-delete-from-editor"
                onClick={() => handleDeleteAnnotation(draft.editingId!)}
                className="gap-1.5"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('grading.annotator.deleteButton')}</span>
              </Button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setDraft(null);
                  setDraftError(null);
                  setActiveSegmentKey(null);
                }}
              >
                {t('grading.cancel')}
              </Button>
              <Button
                type="submit"
                size="sm"
                data-testid="annotation-save-button"
              >
                {draft.mode === 'edit'
                  ? t('grading.annotator.updateButton')
                  : t('grading.annotator.addButton')}
              </Button>
            </div>
          </div>
        </form>
      ) : null}

      {/* Annotation list for quick edit / removal */}
      <div className="mt-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
            {t('grading.annotator.listTitle')} ({sortedAnnotations.length})
          </h3>
          {placedAnnotations.length < sortedAnnotations.length ? (
            <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
              {t('annotator.unplacedTitle')}
            </span>
          ) : null}
        </div>

        {sortedAnnotations.length === 0 ? (
          <p
            data-testid="inline-annotator-empty"
            className="rounded-xl border border-dashed border-border bg-surface-subtle/50 px-3.5 py-3 text-xs text-muted-foreground"
          >
            {t('grading.annotator.emptyList')}
          </p>
        ) : (
          <ul
            data-testid="inline-annotations-list"
            className="space-y-2"
          >
            {sortedAnnotations.map((ann) => {
              const colorClasses = getColorClasses(ann.errorCode);
              const isEditing = draft?.editingId === ann.id;
              return (
                <li
                  key={ann.id}
                  data-testid={`annotation-list-item-${ann.id}`}
                  className={cn(
                    'flex flex-wrap items-start justify-between gap-3 rounded-xl border bg-surface-subtle/60 p-3 text-xs transition-colors',
                    isEditing ? 'border-primary ring-1 ring-primary/30' : 'border-border',
                  )}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                          colorClasses.badge,
                        )}
                      >
                        <span
                          className={cn('h-1.5 w-1.5 rounded-full', colorClasses.dot)}
                          aria-hidden="true"
                        />
                        <span>{getErrorLabel(ann.errorCode)}</span>
                      </span>
                      <span
                        lang="en"
                        className="rounded bg-background px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground"
                      >
                        &ldquo;{ann.quote}&rdquo;
                      </span>
                    </div>
                    <p className="text-foreground">{ann.comment}</p>
                    {ann.suggestion ? (
                      <p className="font-medium text-success-text">
                        <span className="font-semibold">
                          {t('annotator.suggestionLabel')}:{' '}
                        </span>
                        <span lang="en">{ann.suggestion}</span>
                      </p>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      data-testid={`edit-annotation-${ann.id}`}
                      aria-label={`${t('grading.editAssignment')} ${ann.id}`}
                      onClick={() => openEditAnnotation(ann)}
                      className="h-7 gap-1 px-2 text-xs"
                    >
                      <Edit3 className="h-3 w-3" aria-hidden="true" />
                      <span>{t('grading.editAssignment')}</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      data-testid={`delete-annotation-${ann.id}`}
                      aria-label={`${t('grading.annotator.deleteButton')} ${ann.id}`}
                      onClick={() => handleDeleteAnnotation(ann.id)}
                      className="h-7 gap-1 px-2 text-xs text-destructive-text hover:bg-destructive-bg/60"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      <span>{t('grading.annotator.deleteButton')}</span>
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
