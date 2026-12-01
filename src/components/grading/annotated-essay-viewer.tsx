'use client';

import { AlertTriangle, BookMarked, CheckCircle2, Info, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type {
  InlineAnnotation,
  RubricErrorCode,
  RubricErrorColor,
} from '@/lib/grading/rubric';
import { STANDARD_ERROR_CODES } from '@/lib/grading/rubrics-catalog';
import { cn } from '@/lib/utils';

export interface PlainEssaySegment {
  kind: 'text';
  key: string;
  start: number;
  end: number;
  text: string;
}

export interface HighlightedEssaySegment {
  kind: 'annotation';
  key: string;
  start: number;
  end: number;
  text: string;
  annotations: InlineAnnotation[];
}

export type AnnotatedEssaySegment = PlainEssaySegment | HighlightedEssaySegment;

export interface BuildAnnotatedSegmentsResult {
  segments: AnnotatedEssaySegment[];
  placedAnnotations: InlineAnnotation[];
  unplacedAnnotations: InlineAnnotation[];
}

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

function isHighSurrogate(codeUnit: number): boolean {
  return codeUnit >= 0xd800 && codeUnit <= 0xdbff;
}

function isLowSurrogate(codeUnit: number): boolean {
  return codeUnit >= 0xdc00 && codeUnit <= 0xdfff;
}

function snapOffsetOutOfSurrogatePair(
  text: string,
  offset: number,
  direction: 'start' | 'end',
): number {
  if (offset <= 0) {
    return 0;
  }
  if (offset >= text.length) {
    return text.length;
  }
  if (
    isHighSurrogate(text.charCodeAt(offset - 1)) &&
    isLowSurrogate(text.charCodeAt(offset))
  ) {
    return direction === 'start'
      ? offset - 1
      : Math.min(text.length, offset + 1);
  }
  return offset;
}

/**
 * Splits `text` into flat, XSS-safe segments for React rendering.
 * Safely clamps out-of-range offsets, preserves UTF-16 surrogate pairs, and
 * supports overlapping/nested annotations without producing nested interactive elements.
 */
export function buildAnnotatedSegments(
  text: string,
  annotations: readonly InlineAnnotation[] | null | undefined,
): BuildAnnotatedSegmentsResult {
  const safeText = typeof text === 'string' ? text : '';
  const list = Array.isArray(annotations) ? annotations : [];

  if (safeText.length === 0) {
    return {
      segments: [],
      placedAnnotations: [],
      unplacedAnnotations: list.filter(
        (ann) => Boolean(ann && (ann.comment?.trim() || ann.quote?.trim())),
      ),
    };
  }

  interface ClampedEntry {
    start: number;
    end: number;
    order: number;
    annotation: InlineAnnotation;
  }

  const placed: ClampedEntry[] = [];
  const unplaced: InlineAnnotation[] = [];

  list.forEach((ann, index) => {
    if (!ann || typeof ann !== 'object') {
      return;
    }

    const rawStart = Number(ann.start);
    const rawEnd = Number(ann.end);
    if (!Number.isFinite(rawStart) || !Number.isFinite(rawEnd) || rawStart >= rawEnd) {
      if (ann.comment?.trim() || ann.quote?.trim()) {
        unplaced.push(ann);
      }
      return;
    }

    // Completely out of bounds on either side
    if (rawEnd <= 0 || rawStart >= safeText.length) {
      if (ann.comment?.trim() || ann.quote?.trim()) {
        unplaced.push(ann);
      }
      return;
    }

    const clampedStart = snapOffsetOutOfSurrogatePair(
      safeText,
      Math.max(0, Math.min(safeText.length, Math.trunc(rawStart))),
      'start',
    );
    const clampedEnd = snapOffsetOutOfSurrogatePair(
      safeText,
      Math.max(0, Math.min(safeText.length, Math.trunc(rawEnd))),
      'end',
    );

    if (clampedStart >= clampedEnd) {
      if (ann.comment?.trim() || ann.quote?.trim()) {
        unplaced.push(ann);
      }
      return;
    }

    placed.push({
      start: clampedStart,
      end: clampedEnd,
      order: index,
      annotation: ann,
    });
  });

  if (placed.length === 0) {
    return {
      segments: [
        {
          kind: 'text',
          key: `text-0-${safeText.length}`,
          start: 0,
          end: safeText.length,
          text: safeText,
        },
      ],
      placedAnnotations: [],
      unplacedAnnotations: unplaced,
    };
  }

  placed.sort(
    (a, b) => a.start - b.start || b.end - a.end || a.order - b.order,
  );

  const boundarySet = new Set<number>([0, safeText.length]);
  for (const entry of placed) {
    boundarySet.add(entry.start);
    boundarySet.add(entry.end);
  }
  const boundaries = Array.from(boundarySet).sort((a, b) => a - b);

  const segments: AnnotatedEssaySegment[] = [];
  for (let i = 0; i < boundaries.length - 1; i += 1) {
    const start = boundaries[i];
    const end = boundaries[i + 1];
    if (start >= end) {
      continue;
    }

    const active = placed
      .filter((entry) => entry.start <= start && entry.end >= end)
      .map((entry) => entry.annotation);

    const slice = safeText.slice(start, end);
    if (active.length === 0) {
      segments.push({
        kind: 'text',
        key: `text-${start}-${end}`,
        start,
        end,
        text: slice,
      });
    } else {
      segments.push({
        kind: 'annotation',
        key: `ann-${start}-${end}-${active.map((item) => item.id).join('_')}`,
        start,
        end,
        text: slice,
        annotations: active,
      });
    }
  }

  return {
    segments,
    placedAnnotations: placed.map((entry) => entry.annotation),
    unplacedAnnotations: unplaced,
  };
}

export interface AnnotatedEssayViewerProps {
  text: string;
  annotations: readonly InlineAnnotation[];
  errorCodes?: readonly RubricErrorCode[];
  title?: string | null;
  className?: string;
}

export function AnnotatedEssayViewer({
  text,
  annotations,
  errorCodes,
  title,
  className,
}: AnnotatedEssayViewerProps) {
  const { locale, t } = useLanguage();
  const panelId = useId();
  const [activeSegmentKey, setActiveSegmentKey] = useState<string | null>(null);
  const triggerRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());

  const errorCodeMap = useMemo(() => {
    const map = new Map<string, RubricErrorCode>();
    for (const code of STANDARD_ERROR_CODES) {
      map.set(code.code.toUpperCase(), code);
    }
    if (Array.isArray(errorCodes)) {
      for (const code of errorCodes) {
        if (code?.code) {
          map.set(code.code.toUpperCase(), code);
        }
      }
    }
    return map;
  }, [errorCodes]);

  const { segments, placedAnnotations, unplacedAnnotations } = useMemo(
    () => buildAnnotatedSegments(text, annotations),
    [text, annotations],
  );

  const activeSegment = useMemo(() => {
    if (!activeSegmentKey) {
      return null;
    }
    const found = segments.find(
      (seg): seg is HighlightedEssaySegment =>
        seg.kind === 'annotation' && seg.key === activeSegmentKey,
    );
    return found ?? null;
  }, [segments, activeSegmentKey]);

  const presentCodes = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const ann of [...placedAnnotations, ...unplacedAnnotations]) {
      const normalized = ann.errorCode.trim().toUpperCase();
      if (normalized && !seen.has(normalized)) {
        seen.add(normalized);
        list.push(normalized);
      }
    }
    return list;
  }, [placedAnnotations, unplacedAnnotations]);

  const allOrderedAnnotations = useMemo(
    () => [...placedAnnotations, ...unplacedAnnotations],
    [placedAnnotations, unplacedAnnotations],
  );

  useEffect(() => {
    if (!activeSegmentKey) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        const keyToFocus = activeSegmentKey;
        setActiveSegmentKey(null);
        triggerRefs.current.get(keyToFocus)?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeSegmentKey]);

  function getColorClasses(code: string): ColorClasses {
    const def = errorCodeMap.get(code.trim().toUpperCase());
    if (def && def.color in ERROR_COLOR_CLASSES) {
      return ERROR_COLOR_CLASSES[def.color];
    }
    return FALLBACK_COLOR_CLASSES;
  }

  function getErrorCodeLabel(code: string): string {
    const normalized = code.trim().toUpperCase();
    const def = errorCodeMap.get(normalized);
    if (!def) {
      return normalized;
    }
    const localized = locale === 'en' ? def.label : def.labelVi;
    return `${def.code} · ${localized}`;
  }

  return (
    <section
      data-testid="annotated-essay-viewer"
      className={cn(
        'rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <BookMarked className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 className="text-base font-bold text-foreground sm:text-lg">
              {t('annotator.sectionTitle')}
            </h2>
            {allOrderedAnnotations.length > 0 && (
              <Badge variant="secondary" data-testid="annotator-count-badge">
                {allOrderedAnnotations.length} {t('annotator.countBadge')}
              </Badge>
            )}
          </div>
          {allOrderedAnnotations.length > 0 && (
            <p className="text-xs text-muted-foreground print:hidden">
              {t('annotator.instruction')}
            </p>
          )}
        </div>
      </div>

      {/* Error code legend */}
      {presentCodes.length > 0 && (
        <div
          aria-label={t('annotator.legendTitle')}
          data-testid="annotator-legend"
          className="mt-4 flex flex-wrap items-center gap-2"
        >
          {presentCodes.map((code) => {
            const colorClasses = getColorClasses(code);
            return (
              <span
                key={code}
                data-testid={`legend-code-${code}`}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                  colorClasses.badge,
                )}
              >
                <span
                  className={cn('h-2 w-2 rounded-full', colorClasses.dot)}
                  aria-hidden="true"
                />
                <span>{getErrorCodeLabel(code)}</span>
              </span>
            );
          })}
        </div>
      )}

      {/* Essay body — strictly React text nodes (no dangerouslySetInnerHTML) */}
      <div className="mt-4 rounded-xl border border-border bg-background/70 p-4 sm:p-5">
        {title && (
          <h3
            lang="en"
            className="mb-3 text-base font-semibold text-foreground"
          >
            {title}
          </h3>
        )}
        {segments.length === 0 ? (
          <p className="text-sm italic text-muted-foreground">
            {t('results.detailEmptyEssay')}
          </p>
        ) : (
          <div
            lang="en"
            data-testid="annotated-essay-text"
            className="whitespace-pre-wrap break-words text-[15px] leading-8 text-foreground"
          >
            {segments.map((segment) => {
              if (segment.kind === 'text') {
                return <span key={segment.key}>{segment.text}</span>;
              }

              const primary = segment.annotations[0];
              const isSelected = activeSegment?.key === segment.key;
              const colorClasses = getColorClasses(primary.errorCode);
              const codesSummary = segment.annotations
                .map((ann) => ann.errorCode)
                .join(', ');

              return (
                <button
                  key={segment.key}
                  ref={(node) => {
                    if (node) {
                      triggerRefs.current.set(segment.key, node);
                    } else {
                      triggerRefs.current.delete(segment.key);
                    }
                  }}
                  type="button"
                  data-testid={`annotation-trigger-${primary.id}`}
                  data-annotation-id={primary.id}
                  data-error-code={primary.errorCode}
                  data-overlap-count={segment.annotations.length}
                  aria-expanded={isSelected}
                  aria-controls={isSelected ? panelId : undefined}
                  aria-label={`${t('annotator.openAnnotationPrefix')} ${codesSummary}: ${segment.text}`}
                  onClick={() =>
                    setActiveSegmentKey((prev) =>
                      prev === segment.key ? null : segment.key,
                    )
                  }
                  className={cn(
                    'inline cursor-pointer rounded px-1 py-0.5 text-left font-medium underline decoration-2 underline-offset-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
                    colorClasses.highlight,
                    isSelected && colorClasses.highlightActive,
                  )}
                >
                  {segment.text}
                  <sup className="ml-0.5 select-none text-[10px] font-bold opacity-85">
                    {codesSummary}
                  </sup>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Empty annotation hint */}
      {allOrderedAnnotations.length === 0 && segments.length > 0 && (
        <div
          data-testid="annotator-empty-notice"
          className="mt-4 flex items-center gap-2 rounded-lg border border-border bg-surface-subtle/60 px-3.5 py-2.5 text-xs text-muted-foreground"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span>{t('annotator.noAnnotations')}</span>
        </div>
      )}

      {/* Interactive detail popover / panel */}
      {activeSegment && (
        <div
          id={panelId}
          role="region"
          aria-label={t('annotator.panelTitle')}
          data-testid="annotation-detail-panel"
          className="mt-4 rounded-xl border-2 border-primary/35 bg-surface-subtle/70 p-4 shadow-sm print:hidden"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <Info className="h-4 w-4 text-primary" aria-hidden="true" />
              <p className="text-sm font-semibold text-foreground">
                {t('annotator.panelTitle')}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => {
                const keyToFocus = activeSegment.key;
                setActiveSegmentKey(null);
                triggerRefs.current.get(keyToFocus)?.focus();
              }}
              aria-label={t('annotator.closePanel')}
              data-testid="annotation-panel-close"
              className="h-7 w-7"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>

          {activeSegment.annotations.length > 1 && (
            <p
              data-testid="annotation-overlap-notice"
              className="mt-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
            >
              <AlertTriangle className="h-3.5 w-3.5 text-accent-gold" aria-hidden="true" />
              <span>{t('annotator.overlapNotice')}</span>
            </p>
          )}

          <div className="mt-3 space-y-3">
            {activeSegment.annotations.map((ann) => {
              const colorClasses = getColorClasses(ann.errorCode);
              return (
                <div
                  key={ann.id}
                  data-testid={`annotation-detail-item-${ann.id}`}
                  className="rounded-lg border border-border bg-surface p-3.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                      {t('annotator.errorCodeLabel')}:
                    </span>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                        colorClasses.badge,
                      )}
                    >
                      <span
                        className={cn('h-2 w-2 rounded-full', colorClasses.dot)}
                        aria-hidden="true"
                      />
                      <span>{getErrorCodeLabel(ann.errorCode)}</span>
                    </span>
                  </div>

                  <dl className="mt-3 space-y-2 text-sm">
                    <div>
                      <dt className="text-xs font-semibold text-muted-foreground">
                        {t('annotator.quoteLabel')}
                      </dt>
                      <dd
                        lang="en"
                        className="mt-0.5 rounded bg-background px-2 py-1 font-mono text-xs text-foreground"
                      >
                        {ann.quote || activeSegment.text}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold text-muted-foreground">
                        {t('annotator.commentLabel')}
                      </dt>
                      <dd className="mt-0.5 text-sm leading-relaxed text-foreground">
                        {ann.comment}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold text-muted-foreground">
                        {t('annotator.suggestionLabel')}
                      </dt>
                      <dd
                        lang={ann.suggestion ? 'en' : undefined}
                        className={cn(
                          'mt-0.5 rounded px-2 py-1 text-sm',
                          ann.suggestion
                            ? 'bg-success-bg/70 font-medium text-success-text'
                            : 'italic text-muted-foreground',
                        )}
                      >
                        {ann.suggestion || t('annotator.noSuggestion')}
                      </dd>
                    </div>
                  </dl>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Full annotation ledger for Print / PDF (UX-DR7) */}
      {allOrderedAnnotations.length > 0 && (
        <div
          data-testid="annotation-print-list"
          className="mt-5 hidden border-t border-border pt-4 print:block"
        >
          <h3 className="text-sm font-bold text-foreground">
            {t('annotator.printListTitle')}
          </h3>
          <ol className="mt-3 space-y-2.5">
            {allOrderedAnnotations.map((ann, idx) => {
              const colorClasses = getColorClasses(ann.errorCode);
              return (
                <li
                  key={`${ann.id}-${idx}`}
                  className="print-avoid-break rounded-lg border border-border p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-foreground">#{idx + 1}</span>
                    <span
                      className={cn(
                        'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                        colorClasses.badge,
                      )}
                    >
                      {getErrorCodeLabel(ann.errorCode)}
                    </span>
                    {ann.quote && (
                      <span lang="en" className="font-mono font-semibold text-foreground">
                        &ldquo;{ann.quote}&rdquo;
                      </span>
                    )}
                  </div>
                  {ann.comment && (
                    <p className="mt-1.5 text-foreground">
                      <span className="font-semibold">{t('annotator.commentLabel')}: </span>
                      {ann.comment}
                    </p>
                  )}
                  {ann.suggestion && (
                    <p className="mt-1 text-foreground">
                      <span className="font-semibold">{t('annotator.suggestionLabel')}: </span>
                      <span lang="en">{ann.suggestion}</span>
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}
