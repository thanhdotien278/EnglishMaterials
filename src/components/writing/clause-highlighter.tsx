'use client';

import { Eye, EyeOff, Info, Sparkles, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { MessageKey } from '@/lib/i18n/messages';
import { cn } from '@/lib/utils';
import type { ClauseRole, ClauseSegment } from '@/lib/writing/guides-types';

export const CLAUSE_ROLE_ORDER: readonly ClauseRole[] = [
  'topic_sentence',
  'supporting_idea',
  'example',
  'complex_clause',
  'linking_device',
];

export interface ClauseRoleStyle {
  labelKey: MessageKey;
  highlight: string;
  highlightActive: string;
  badge: string;
  dot: string;
}

export const CLAUSE_ROLE_STYLES: Record<ClauseRole, ClauseRoleStyle> = {
  topic_sentence: {
    labelKey: 'writing.clause.role.topic_sentence',
    highlight:
      'bg-violet-100/95 text-violet-950 decoration-violet-600 hover:bg-violet-200/90 dark:bg-violet-950/80 dark:text-violet-100 dark:decoration-violet-400 dark:hover:bg-violet-900/85',
    highlightActive: 'ring-2 ring-violet-600 dark:ring-violet-400',
    badge:
      'border-violet-300 bg-violet-100 text-violet-950 dark:border-violet-700 dark:bg-violet-950/85 dark:text-violet-100',
    dot: 'bg-violet-600 dark:bg-violet-400',
  },
  supporting_idea: {
    labelKey: 'writing.clause.role.supporting_idea',
    highlight:
      'bg-sky-100/95 text-sky-950 decoration-sky-600 hover:bg-sky-200/90 dark:bg-sky-950/80 dark:text-sky-100 dark:decoration-sky-400 dark:hover:bg-sky-900/85',
    highlightActive: 'ring-2 ring-sky-600 dark:ring-sky-400',
    badge:
      'border-sky-300 bg-sky-100 text-sky-950 dark:border-sky-700 dark:bg-sky-950/85 dark:text-sky-100',
    dot: 'bg-sky-600 dark:bg-sky-400',
  },
  example: {
    labelKey: 'writing.clause.role.example',
    highlight:
      'bg-emerald-100/95 text-emerald-950 decoration-emerald-600 hover:bg-emerald-200/90 dark:bg-emerald-950/80 dark:text-emerald-100 dark:decoration-emerald-400 dark:hover:bg-emerald-900/85',
    highlightActive: 'ring-2 ring-emerald-600 dark:ring-emerald-400',
    badge:
      'border-emerald-300 bg-emerald-100 text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950/85 dark:text-emerald-100',
    dot: 'bg-emerald-600 dark:bg-emerald-400',
  },
  complex_clause: {
    labelKey: 'writing.clause.role.complex_clause',
    highlight:
      'bg-amber-100/95 text-amber-950 decoration-amber-600 hover:bg-amber-200/90 dark:bg-amber-950/80 dark:text-amber-100 dark:decoration-amber-400 dark:hover:bg-amber-900/85',
    highlightActive: 'ring-2 ring-amber-600 dark:ring-amber-400',
    badge:
      'border-amber-300 bg-amber-100 text-amber-950 dark:border-amber-700 dark:bg-amber-950/85 dark:text-amber-100',
    dot: 'bg-amber-600 dark:bg-amber-400',
  },
  linking_device: {
    labelKey: 'writing.clause.role.linking_device',
    highlight:
      'bg-rose-100/95 text-rose-950 decoration-rose-600 hover:bg-rose-200/90 dark:bg-rose-950/80 dark:text-rose-100 dark:decoration-rose-400 dark:hover:bg-rose-900/85',
    highlightActive: 'ring-2 ring-rose-600 dark:ring-rose-400',
    badge:
      'border-rose-300 bg-rose-100 text-rose-950 dark:border-rose-700 dark:bg-rose-950/85 dark:text-rose-100',
    dot: 'bg-rose-600 dark:bg-rose-400',
  },
};

export interface ClauseHighlighterProps {
  modelId?: string;
  title: string;
  subtitle?: string;
  prompt?: string;
  wordCount?: number;
  segments: readonly ClauseSegment[];
  enabled?: boolean;
  defaultEnabled?: boolean;
  onToggle?: (nextEnabled: boolean) => void;
  className?: string;
}

export function ClauseHighlighter({
  modelId,
  title,
  subtitle,
  prompt,
  wordCount,
  segments,
  enabled,
  defaultEnabled = true,
  onToggle,
  className,
}: ClauseHighlighterProps) {
  const { locale, t } = useLanguage();
  const panelId = useId();
  const [internalEnabled, setInternalEnabled] = useState(defaultEnabled);
  const [activeRoleFilter, setActiveRoleFilter] = useState<ClauseRole | null>(
    null,
  );
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(
    null,
  );
  const triggerRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());

  const isControlled = typeof enabled === 'boolean';
  const isEnabled = isControlled ? enabled : internalEnabled;

  // Clear local selection/filter even when `enabled` turns false from a parent control.
  useEffect(() => {
    if (!isEnabled) {
      setSelectedSegmentId(null);
      setActiveRoleFilter(null);
    }
  }, [isEnabled]);

  function handleToggle() {
    const next = !isEnabled;
    if (!isControlled) {
      setInternalEnabled(next);
    }
    if (!next) {
      setSelectedSegmentId(null);
      setActiveRoleFilter(null);
    }
    onToggle?.(next);
  }

  const selectedSegment = useMemo(() => {
    if (!isEnabled || !selectedSegmentId) {
      return null;
    }
    return (
      segments.find(
        (segment) => segment.id === selectedSegmentId && Boolean(segment.role),
      ) ?? null
    );
  }, [isEnabled, segments, selectedSegmentId]);

  useEffect(() => {
    if (!selectedSegment) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        const segmentIdToFocus = selectedSegment.id;
        setSelectedSegmentId(null);
        triggerRefs.current.get(segmentIdToFocus)?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedSegment]);

  const effectiveRoleFilter = isEnabled ? activeRoleFilter : null;

  return (
    <div
      data-testid="clause-highlighter"
      data-model-id={modelId}
      data-highlight-enabled={isEnabled ? 'true' : 'false'}
      className={cn(
        'rounded-xl border border-border bg-surface p-4 shadow-xs sm:p-5',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3.5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
            <h4 lang="en" className="text-sm font-bold text-foreground sm:text-base">
              {title}
            </h4>
            {typeof wordCount === 'number' && wordCount > 0 && (
              <Badge variant="secondary">
                {wordCount} {t('writing.guides.wordCountUnit')}
              </Badge>
            )}
          </div>
          {subtitle && (
            <p className="text-xs text-muted-foreground">{subtitle}</p>
          )}
        </div>

        <Button
          type="button"
          size="sm"
          variant={isEnabled ? 'default' : 'outline'}
          aria-pressed={isEnabled}
          onClick={handleToggle}
          data-testid="clause-highlighter-toggle"
          className="shrink-0"
        >
          {isEnabled ? (
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>
            {isEnabled
              ? t('writing.clause.toggleOn')
              : t('writing.clause.toggleOff')}
          </span>
        </Button>
      </div>

      {prompt && (
        <div className="mt-3 rounded-lg border border-border/80 bg-surface-subtle/60 px-3.5 py-2.5 text-xs">
          <span className="font-semibold text-foreground">
            {t('writing.guides.promptLabel')}:{' '}
          </span>
          <span lang="en" className="text-foreground/90">
            {prompt}
          </span>
        </div>
      )}

      {isEnabled && (
        <div className="mt-3.5 space-y-2">
          <div
            role="group"
            aria-label={t('writing.clause.legendTitle')}
            data-testid="clause-highlighter-legend"
            className="flex flex-wrap items-center gap-1.5"
          >
            {effectiveRoleFilter && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setActiveRoleFilter(null)}
                className="h-7 px-2 text-xs"
              >
                {t('writing.clause.allRoles')}
              </Button>
            )}
            {CLAUSE_ROLE_ORDER.map((role) => {
              const style = CLAUSE_ROLE_STYLES[role];
              const isRoleActive = effectiveRoleFilter === role;

              return (
                <button
                  key={role}
                  type="button"
                  aria-pressed={isRoleActive}
                  data-testid={`clause-legend-${role}`}
                  onClick={() =>
                    setActiveRoleFilter((prev) => (prev === role ? null : role))
                  }
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    style.badge,
                    isRoleActive && 'ring-2 ring-ring ring-offset-1',
                    effectiveRoleFilter && !isRoleActive && 'opacity-60',
                  )}
                >
                  <span
                    className={cn('h-2 w-2 rounded-full', style.dot)}
                    aria-hidden="true"
                  />
                  <span>{t(style.labelKey)}</span>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-muted-foreground">
            {t('writing.clause.instruction')}
          </p>
        </div>
      )}

      <div
        lang="en"
        data-testid="clause-highlighter-text"
        className="mt-3.5 rounded-xl border border-border bg-background/80 p-4 text-[15px] leading-8 text-foreground"
      >
        {segments.map((segment) => {
          if (!isEnabled || !segment.role) {
            return <span key={segment.id}>{segment.text}</span>;
          }

          const style = CLAUSE_ROLE_STYLES[segment.role];
          const isSelected = selectedSegment?.id === segment.id;
          const isDimmed =
            effectiveRoleFilter !== null &&
            effectiveRoleFilter !== segment.role;

          return (
            <button
              key={segment.id}
              ref={(node) => {
                if (node) {
                  triggerRefs.current.set(segment.id, node);
                } else {
                  triggerRefs.current.delete(segment.id);
                }
              }}
              type="button"
              data-testid={`clause-segment-${segment.id}`}
              data-clause-role={segment.role}
              aria-expanded={isSelected}
              aria-controls={isSelected ? panelId : undefined}
              onClick={() =>
                setSelectedSegmentId((prev) =>
                  prev === segment.id ? null : segment.id,
                )
              }
              className={cn(
                'inline cursor-pointer rounded px-1 py-0.5 text-left font-medium underline decoration-2 underline-offset-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
                style.highlight,
                isSelected && style.highlightActive,
                isDimmed && 'opacity-35',
              )}
            >
              {segment.text}
            </button>
          );
        })}
      </div>

      {selectedSegment && selectedSegment.role && (
        <div
          id={panelId}
          role="region"
          aria-live="polite"
          aria-label={t('writing.clause.detailTitle')}
          data-testid="clause-detail-panel"
          className="mt-3.5 rounded-xl border border-primary/30 bg-surface-subtle/75 p-3.5 text-sm"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Info className="h-4 w-4 text-primary" aria-hidden="true" />
              <span className="text-xs font-semibold text-foreground">
                {t('writing.clause.detailTitle')}
              </span>
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                  CLAUSE_ROLE_STYLES[selectedSegment.role].badge,
                )}
              >
                <span
                  className={cn(
                    'h-2 w-2 rounded-full',
                    CLAUSE_ROLE_STYLES[selectedSegment.role].dot,
                  )}
                  aria-hidden="true"
                />
                <span>{t(CLAUSE_ROLE_STYLES[selectedSegment.role].labelKey)}</span>
              </span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => {
                const segmentIdToFocus = selectedSegment.id;
                setSelectedSegmentId(null);
                triggerRefs.current.get(segmentIdToFocus)?.focus();
              }}
              aria-label={t('writing.clause.closeDetail')}
              data-testid="clause-detail-close"
              className="h-7 w-7 shrink-0"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>

          <p
            lang="en"
            className="mt-2 rounded bg-surface px-2.5 py-1.5 font-mono text-xs text-foreground"
          >
            &ldquo;{selectedSegment.text}&rdquo;
          </p>
          {(selectedSegment.noteVi || selectedSegment.noteEn) && (
            <p className="mt-2 text-xs leading-relaxed text-foreground/90">
              {locale === 'en'
                ? selectedSegment.noteEn || selectedSegment.noteVi
                : selectedSegment.noteVi || selectedSegment.noteEn}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
