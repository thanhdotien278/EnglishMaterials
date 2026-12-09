'use client';

import {
  ArrowRight,
  BookMarked,
  Clock,
  Globe,
  Layers,
  Lock,
  PenTool,
  Search,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { StateFeedback } from '@/components/ui/state-feedback';
import type { MessageKey } from '@/lib/i18n/messages';
import type { UserRole } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import {
  filterWritingGuides,
  WRITING_GUIDE_CATEGORIES,
  type WritingGuideCategory,
  type WritingGuideSummary,
} from '@/lib/writing/guides-types';

const CATEGORY_LABEL_KEYS: Record<WritingGuideCategory, MessageKey> = {
  vstep: 'writing.guides.category.vstep',
  academic: 'writing.guides.category.academic',
  paragraph: 'writing.guides.category.paragraph',
  essay: 'writing.guides.category.essay',
};

const FOCUS_RING_CLASS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

interface WritingGuidesHubClientProps {
  guides: WritingGuideSummary[];
  isAuthenticated: boolean;
  viewerRole?: UserRole;
}

export function WritingGuidesHubClient({
  guides,
  isAuthenticated,
  viewerRole,
}: WritingGuidesHubClientProps) {
  const effectiveRole: UserRole =
    viewerRole ?? (isAuthenticated ? 'student' : 'guest');
  const { locale, t } = useLanguage();
  const [selectedCategory, setSelectedCategory] = useState<
    WritingGuideCategory | 'all'
  >('all');
  const [query, setQuery] = useState('');
  const [publicOnly, setPublicOnly] = useState(false);

  const publicCount = useMemo(
    () => guides.filter((guide) => guide.isPublic).length,
    [guides],
  );
  const classCount = guides.length - publicCount;

  const filteredGuides = useMemo(
    () =>
      filterWritingGuides(guides, {
        category: selectedCategory,
        publicOnly,
        query,
      }),
    [guides, selectedCategory, publicOnly, query],
  );

  const hasActiveFilters =
    selectedCategory !== 'all' || query.trim().length > 0 || publicOnly;

  function resetFilters() {
    setSelectedCategory('all');
    setQuery('');
    setPublicOnly(false);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <Badge variant="gold">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              {t('writing.guides.badge')}
            </Badge>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {t('writing.guides.title')}
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
              {t('writing.guides.subtitle')}
            </p>
          </div>

          <div className="flex flex-col items-start gap-3 sm:items-end">
            <div className="flex flex-wrap gap-2.5 text-xs">
              <div className="rounded-xl border border-border bg-surface-subtle px-3.5 py-2">
                <div className="font-semibold text-foreground">
                  {guides.length}
                </div>
                <div className="text-muted-foreground">
                  {t('writing.guides.statsTotalLabel')}
                </div>
              </div>
              <div className="rounded-xl border border-border bg-surface-subtle px-3.5 py-2">
                <div className="font-semibold text-primary">{publicCount}</div>
                <div className="text-muted-foreground">
                  {t('writing.guides.statsPublicLabel')}
                </div>
              </div>
              <div className="rounded-xl border border-border bg-surface-subtle px-3.5 py-2">
                <div className="font-semibold text-accent-gold">
                  {classCount}
                </div>
                <div className="text-muted-foreground">
                  {t('writing.guides.statsClassLabel')}
                </div>
              </div>
            </div>

            <Link
              href="/writing/practice"
              className={cn(
                'inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-surface-subtle px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-surface',
                FOCUS_RING_CLASS,
              )}
            >
              <PenTool
                className="h-3.5 w-3.5 text-primary"
                aria-hidden="true"
              />
              <span>{t('writing.guides.openPracticeCta')}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Guest access info banner */}
      {!isAuthenticated && (
        <section
          data-testid="guides-guest-banner"
          className="flex flex-col justify-between gap-4 rounded-xl border border-accent-gold/35 bg-accent-gold-bg p-4 shadow-xs sm:flex-row sm:items-center"
        >
          <div className="space-y-1">
            <p className="text-sm font-semibold text-accent-gold-text">
              {t('writing.guides.guestBannerTitle')}
            </p>
            <p className="text-xs leading-relaxed text-foreground/85">
              {t('writing.guides.guestBannerDesc')}
            </p>
          </div>
          <Link
            href="/login?callbackUrl=%2Fwriting%2Fguides"
            data-testid="guides-guest-login-cta"
            className={cn(
              'inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-hover',
              FOCUS_RING_CLASS,
            )}
          >
            {t('writing.guides.guestBannerCta')}
          </Link>
        </section>
      )}

      {/* Search and category filter */}
      <section className="space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <label htmlFor="writing-guides-search" className="sr-only">
              {t('writing.guides.searchLabel')}
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="writing-guides-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('writing.guides.searchPlaceholder')}
              data-testid="guides-search-input"
              className="pl-9"
            />
          </div>

          <Button
            type="button"
            variant={publicOnly ? 'default' : 'outline'}
            size="sm"
            aria-pressed={publicOnly}
            onClick={() => setPublicOnly((prev) => !prev)}
            data-testid="guides-public-only-toggle"
            className="shrink-0"
          >
            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            {t('writing.guides.publicOnlyLabel')}
          </Button>
        </div>

        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label={t('writing.guides.categoryFilterLabel')}
        >
          <Button
            type="button"
            size="sm"
            variant={selectedCategory === 'all' ? 'default' : 'outline'}
            aria-pressed={selectedCategory === 'all'}
            onClick={() => setSelectedCategory('all')}
            data-testid="guides-category-all"
          >
            {t('writing.guides.category.all')}
          </Button>
          {WRITING_GUIDE_CATEGORIES.map((category) => (
            <Button
              key={category}
              type="button"
              size="sm"
              variant={selectedCategory === category ? 'default' : 'outline'}
              aria-pressed={selectedCategory === category}
              onClick={() => setSelectedCategory(category)}
              data-testid={`guides-category-${category}`}
            >
              {t(CATEGORY_LABEL_KEYS[category])}
            </Button>
          ))}
        </div>
      </section>

      {/* Guide cards */}
      <section className="space-y-3">
        <div className="v3-on-plum flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span data-testid="guides-results-count">
            {t('writing.guides.resultsSummaryPrefix')}:{' '}
            <strong className="text-foreground">{filteredGuides.length}</strong>{' '}
            {t('writing.guides.guideCountUnit')}
          </span>
          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetFilters}
              data-testid="guides-clear-filters"
            >
              {t('writing.guides.clearFilters')}
            </Button>
          )}
        </div>

        {filteredGuides.length === 0 ? (
          <StateFeedback
            kind="empty"
            title={t('writing.guides.emptyTitle')}
            description={t('writing.guides.emptyDesc')}
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={resetFilters}
              >
                {t('writing.guides.clearFilters')}
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredGuides.map((guide) => {
              const subtitle =
                locale === 'en' ? guide.subtitleEn : guide.subtitleVi;
              const description =
                locale === 'en' ? guide.descriptionEn : guide.descriptionVi;
              const highlights =
                locale === 'en' ? guide.highlightsEn : guide.highlightsVi;

              return (
                <article
                  key={guide.slug}
                  data-testid={`guide-card-${guide.slug}`}
                  className="flex flex-col justify-between rounded-xl border border-border bg-surface p-5 shadow-xs transition-colors hover:border-primary/40"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="secondary">{guide.level}</Badge>
                      {guide.isPublic ? (
                        <Badge variant="success">
                          <Globe className="h-3 w-3" aria-hidden="true" />
                          {t('writing.guides.badgePublic')}
                        </Badge>
                      ) : guide.locked ? (
                        <Badge variant="gold">
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          {t('writing.guides.badgeClassRequired')}
                        </Badge>
                      ) : (
                        <Badge variant="secondary">
                          <BookMarked className="h-3 w-3" aria-hidden="true" />
                          {t('writing.guides.badgeClassAccess')}
                        </Badge>
                      )}
                    </div>

                    <div>
                      <h2
                        lang="en"
                        className="text-base font-bold leading-snug text-foreground"
                      >
                        {guide.title}
                      </h2>
                      <p className="mt-1 text-xs font-medium text-primary">
                        {subtitle}
                      </p>
                    </div>

                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {description}
                    </p>

                    <ul className="space-y-1 border-t border-border/70 pt-2.5 text-xs text-foreground/85">
                      {highlights.map((item) => (
                        <li key={item} className="flex items-start gap-1.5">
                          <span
                            className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-4 space-y-3 border-t border-border pt-3">
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Layers
                          className="h-3.5 w-3.5 text-primary"
                          aria-hidden="true"
                        />
                        {guide.stepCount} {t('writing.guides.stepsUnit')}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <BookMarked
                          className="h-3.5 w-3.5 text-primary"
                          aria-hidden="true"
                        />
                        {guide.modelCount} {t('writing.guides.modelsUnit')}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock
                          className="h-3.5 w-3.5 text-primary"
                          aria-hidden="true"
                        />
                        {guide.estimatedMinutes}{' '}
                        {t('writing.guides.minutesUnit')}
                      </span>
                    </div>

                    {!guide.locked ? (
                      <Link
                        href={`/writing/guides/${guide.slug}`}
                        data-testid={`guide-open-${guide.slug}`}
                        className={cn(
                          'inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-hover',
                          FOCUS_RING_CLASS,
                        )}
                      >
                        <span>{t('writing.guides.openGuide')}</span>
                        <ArrowRight
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      </Link>
                    ) : guide.lockReason === 'unauthenticated' ? (
                      <Link
                        href={`/login?callbackUrl=${encodeURIComponent(`/writing/guides/${guide.slug}`)}`}
                        data-testid={`guide-login-${guide.slug}`}
                        className={cn(
                          'inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-accent-gold/30 bg-accent-gold-bg px-3 text-xs font-semibold text-accent-gold-text transition-opacity hover:opacity-90',
                          FOCUS_RING_CLASS,
                        )}
                      >
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('writing.guides.signInToUnlock')}</span>
                      </Link>
                    ) : effectiveRole === 'teacher' ? (
                      <Link
                        href="/teacher/classes"
                        data-testid={`guide-teacher-classes-${guide.slug}`}
                        className={cn(
                          'inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-accent-gold/30 bg-accent-gold-bg px-3 text-xs font-semibold text-accent-gold-text transition-opacity hover:opacity-90',
                          FOCUS_RING_CLASS,
                        )}
                      >
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {t('writing.guides.teacherClassRequiredCta')}
                        </span>
                      </Link>
                    ) : (
                      <Link
                        href="/profile"
                        data-testid={`guide-join-class-${guide.slug}`}
                        className={cn(
                          'inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-accent-gold/30 bg-accent-gold-bg px-3 text-xs font-semibold text-accent-gold-text transition-opacity hover:opacity-90',
                          FOCUS_RING_CLASS,
                        )}
                      >
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('writing.guides.joinClassToUnlock')}</span>
                      </Link>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
