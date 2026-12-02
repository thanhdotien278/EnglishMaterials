'use client';

import {
  ArrowLeft,
  ArrowRight,
  BookMarked,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  Layers,
  PenTool,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ClauseHighlighter } from '@/components/writing/clause-highlighter';
import { cn } from '@/lib/utils';
import type { WritingGuideDefinition } from '@/lib/writing/guides-types';

export interface GuideNavLink {
  slug: string;
  title: string;
}

interface WritingGuideReaderClientProps {
  guide: WritingGuideDefinition;
  prevGuide: GuideNavLink | null;
  nextGuide: GuideNavLink | null;
}

export function WritingGuideReaderClient({
  guide,
  prevGuide,
  nextGuide,
}: WritingGuideReaderClientProps) {
  const { locale, t } = useLanguage();
  const [highlightEnabled, setHighlightEnabled] = useState(true);
  const [modelOverrides, setModelOverrides] = useState<Record<string, boolean>>(
    {},
  );
  const [activeStepId, setActiveStepId] = useState(guide.steps[0]?.id ?? '');

  const subtitle = locale === 'en' ? guide.subtitleEn : guide.subtitleVi;
  const description =
    locale === 'en' ? guide.descriptionEn : guide.descriptionVi;

  function handleGlobalHighlightToggle() {
    setHighlightEnabled((prev) => !prev);
    setModelOverrides({});
  }

  function handleModelHighlightToggle(modelId: string, nextEnabled: boolean) {
    setModelOverrides((prev) => ({
      ...prev,
      [modelId]: nextEnabled,
    }));
  }

  function jumpToStep(stepId: string) {
    setActiveStepId(stepId);
    const el = document.getElementById(stepId);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  return (
    <div className="space-y-6" data-testid="writing-guide-reader">
      {/* Guide Header */}
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/writing/guides"
            data-testid="guide-back-to-hub"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('writing.guides.backToHub')}</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{guide.level}</Badge>
            <Badge variant={guide.isPublic ? 'success' : 'gold'}>
              {guide.isPublic ? (
                <>
                  <Globe className="h-3 w-3" aria-hidden="true" />
                  {t('writing.guides.badgePublic')}
                </>
              ) : (
                <>
                  <BookMarked className="h-3 w-3" aria-hidden="true" />
                  {t('writing.guides.badgeClassAccess')}
                </>
              )}
            </Badge>
          </div>
        </div>

        <div className="mt-4 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="space-y-2">
            <h1 lang="en" className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {guide.title}
            </h1>
            <p className="text-sm font-medium text-primary">{subtitle}</p>
            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
              {description}
            </p>
          </div>

          <Button
            type="button"
            variant={highlightEnabled ? 'default' : 'outline'}
            size="sm"
            aria-pressed={highlightEnabled}
            onClick={handleGlobalHighlightToggle}
            data-testid="guide-global-highlight-toggle"
            className="shrink-0"
          >
            {highlightEnabled ? (
              <Eye className="h-4 w-4" aria-hidden="true" />
            ) : (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {highlightEnabled
                ? t('writing.guides.globalHighlightOn')
                : t('writing.guides.globalHighlightOff')}
            </span>
          </Button>
        </div>
      </section>

      {/* Main Split Reader: TOC + Step Content */}
      <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        {/* Sticky Table of Contents */}
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <nav
            aria-label={t('writing.guides.tocTitle')}
            data-testid="guide-toc"
            className="rounded-xl border border-border bg-surface p-4 shadow-xs"
          >
            <div className="flex items-center gap-2 border-b border-border pb-2.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
              <Layers className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>{t('writing.guides.tocTitle')}</span>
            </div>
            <ol className="mt-3 space-y-1.5">
              {guide.steps.map((step) => {
                const isActive = activeStepId === step.id;
                const stepTitle =
                  locale === 'en' ? step.titleEn : step.titleVi;

                return (
                  <li key={step.id}>
                    <button
                      type="button"
                      onClick={() => jumpToStep(step.id)}
                      data-testid={`guide-toc-step-${step.id}`}
                      aria-current={isActive ? 'step' : undefined}
                      className={cn(
                        'flex w-full cursor-pointer items-start gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        isActive
                          ? 'bg-primary text-primary-foreground'
                          : 'text-foreground hover:bg-surface-subtle',
                      )}
                    >
                      <span className="shrink-0 font-bold">
                        {step.order}.
                      </span>
                      <span className="leading-snug">{stepTitle}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
        </aside>

        {/* Steps Content */}
        <div className="space-y-6">
          {guide.steps.map((step) => {
            const stepTitle = locale === 'en' ? step.titleEn : step.titleVi;
            const stepSummary =
              locale === 'en' ? step.summaryEn : step.summaryVi;
            const keyPoints =
              locale === 'en' ? step.keyPointsEn : step.keyPointsVi;

            return (
              <section
                key={step.id}
                id={step.id}
                data-testid={`guide-step-${step.id}`}
                className="scroll-mt-20 space-y-5 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6"
              >
                <div className="space-y-2 border-b border-border pb-4">
                  <Badge variant="secondary">
                    {t('writing.guides.stepLabel')} {step.order}
                  </Badge>
                  <h2 className="text-lg font-bold text-foreground sm:text-xl">
                    {stepTitle}
                  </h2>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {stepSummary}
                  </p>
                </div>

                {keyPoints.length > 0 && (
                  <div className="rounded-xl border border-border bg-surface-subtle/50 p-4">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                      {t('writing.guides.keyPointsTitle')}
                    </h3>
                    <ul className="mt-2.5 space-y-2 text-sm text-foreground">
                      {keyPoints.map((point) => (
                        <li key={point} className="flex items-start gap-2">
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <span className="leading-relaxed">{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {step.frames?.map((frame) => {
                  const frameTitle =
                    locale === 'en' ? frame.titleEn : frame.titleVi;
                  const frameSubtitle =
                    locale === 'en' ? frame.subtitleEn : frame.subtitleVi;

                  return (
                    <div
                      key={frame.id}
                      data-testid={`guide-frame-${frame.id}`}
                      className="space-y-3"
                    >
                      <div>
                        <h3 className="text-sm font-bold text-foreground sm:text-base">
                          {frameTitle}
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          {frameSubtitle}
                        </p>
                      </div>

                      <div className="grid gap-3 md:grid-cols-2">
                        {frame.items.map((item) => {
                          const itemExplanation =
                            locale === 'en'
                              ? item.explanationEn
                              : item.explanationVi;

                          return (
                            <article
                              key={`${frame.id}-${item.badge}`}
                              data-testid={`guide-frame-item-${frame.id}-${item.badge}`}
                              className="flex flex-col justify-between rounded-xl border border-border bg-background/70 p-4"
                            >
                              <div className="space-y-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <Badge variant="gold">{item.badge}</Badge>
                                  <h4 className="text-sm font-bold text-foreground">
                                    {locale === 'en' || !item.labelVi
                                      ? item.label
                                      : `${item.label} · ${item.labelVi}`}
                                  </h4>
                                </div>

                                <div className="rounded-lg border border-border/80 bg-surface px-3 py-2 text-xs">
                                  <span className="font-semibold text-primary">
                                    {t('writing.guides.formulaLabel')}:{' '}
                                  </span>
                                  <span lang="en" className="font-mono text-foreground">
                                    {item.formula}
                                  </span>
                                </div>

                                <p className="text-xs leading-relaxed text-muted-foreground">
                                  {itemExplanation}
                                </p>
                              </div>

                              <div className="mt-3 border-t border-border/70 pt-2.5 text-xs">
                                <span className="font-semibold text-foreground">
                                  {t('writing.guides.exampleLabel')}:{' '}
                                </span>
                                <span lang="en" className="italic text-foreground/90">
                                  {item.exampleEn}
                                </span>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {step.models?.map((model) => (
                  <ClauseHighlighter
                    key={model.id}
                    modelId={model.id}
                    title={model.title}
                    subtitle={
                      locale === 'en' ? model.subtitleEn : model.subtitleVi
                    }
                    prompt={model.promptEn}
                    wordCount={model.wordCount}
                    segments={model.segments}
                    enabled={modelOverrides[model.id] ?? highlightEnabled}
                    onToggle={(nextEnabled) =>
                      handleModelHighlightToggle(model.id, nextEnabled)
                    }
                  />
                ))}
              </section>
            );
          })}

          {/* Bottom Prev/Next Navigation & Practice CTA */}
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5">
            <div className="flex flex-wrap items-center gap-2">
              {prevGuide && (
                <Link
                  href={`/writing/guides/${prevGuide.slug}`}
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-xs font-semibold text-foreground transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {t('writing.guides.prevGuide')}: {prevGuide.title}
                  </span>
                </Link>
              )}
              {nextGuide && (
                <Link
                  href={`/writing/guides/${nextGuide.slug}`}
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-xs font-semibold text-foreground transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span>
                    {t('writing.guides.nextGuide')}: {nextGuide.title}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>

            <Link
              href="/writing/practice"
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <PenTool className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('writing.guides.openPracticeCta')}</span>
            </Link>
          </section>
        </div>
      </div>
    </div>
  );
}
