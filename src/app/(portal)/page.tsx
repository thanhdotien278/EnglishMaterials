'use client';

import { BookOpen, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { StateFeedback } from '@/components/ui/state-feedback';

const SAMPLE_ENGLISH_MATERIALS = [
  {
    code: 'IELTS-W2',
    title: 'IELTS Academic Writing Task 2 — Argumentative Essays',
    description:
      'Analyze thesis cohesion, topic sentences, and academic lexical resource with authentic Band 8+ models.',
    level: 'B2 – C1',
  },
  {
    code: 'LIFE-PRE',
    title: 'Life Pre-Intermediate — Everyday Listening & Speaking',
    description:
      'Build natural fluency through structured dialogues, intonation drills, and contextual vocabulary.',
    level: 'A2 – B1',
  },
  {
    code: 'PRON-01',
    title: 'English Pronunciation & Word Stress Foundations',
    description:
      'Master minimal pairs, schwa reduction, and sentence rhythm for clear international communication.',
    level: 'A1 – B1',
  },
] as const;

export default function PortalHomePage() {
  const { t } = useLanguage();
  const [bookmarks, setBookmarks] = useState(0);
  const [note, setNote] = useState('');
  const [previewState, setPreviewState] = useState<'empty' | 'loading' | 'error'>('empty');

  return (
    <div className="space-y-8">
      {/* Purple & Gold Academic Hero */}
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="gold">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            {t('home.eyebrow')}
          </Badge>
        </div>

        <h1 className="mt-4 max-w-3xl text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {t('home.heroTitle')}
        </h1>

        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          {t('home.heroDesc')}
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <a
            href="#ui-patterns"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t('home.ctaExplore')}
          </a>
          <span className="text-xs font-medium text-muted-foreground">
            {t('home.ctaThemeHint')}
          </span>
        </div>
      </section>

      {/* English-preserved learning materials */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-foreground sm:text-xl">
            {t('home.tracksTitle')}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t('home.tracksSubtitle')}
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {SAMPLE_ENGLISH_MATERIALS.map((item) => (
            <article
              key={item.code}
              className="flex flex-col justify-between rounded-xl border border-border bg-surface p-5 transition-colors hover:border-primary/40"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="secondary">{item.code}</Badge>
                  <Badge variant="gold">{t('home.trackStatusOpen')}</Badge>
                </div>
                <h3
                  lang="en"
                  className="mt-3 text-base font-semibold leading-snug text-foreground"
                >
                  {item.title}
                </h3>
                <p
                  lang="en"
                  className="mt-2 text-xs leading-relaxed text-muted-foreground"
                >
                  {item.description}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  {t('home.trackLevelLabel')}:
                </span>
                <span lang="en" className="font-semibold text-foreground">
                  {item.level}
                </span>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Interactive State Preservation Check */}
      <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
        <h2 className="text-base font-bold text-foreground">
          {t('home.sandboxTitle')}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('home.sandboxDesc')}
        </p>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-foreground">
              {t('home.sandboxCounterLabel')}:{' '}
              <strong data-testid="sandbox-counter" className="text-primary">
                {bookmarks}
              </strong>
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setBookmarks((count) => count + 1)}
              data-testid="sandbox-increment"
            >
              {t('home.sandboxIncrement')}
            </Button>
          </div>

          <input
            type="text"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={t('home.sandboxNotePlaceholder')}
            data-testid="sandbox-note-input"
            className="h-9 flex-1 rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      </section>

      {/* Standardized Feedback States */}
      <section id="ui-patterns" className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-foreground sm:text-xl">
            {t('home.statesTitle')}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t('home.statesSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant={previewState === 'empty' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setPreviewState('empty')}
            data-testid="state-preview-empty"
          >
            {t('state.emptyTitle')}
          </Button>
          <Button
            type="button"
            variant={previewState === 'loading' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setPreviewState('loading')}
            data-testid="state-preview-loading"
          >
            {t('state.loadingTitle')}
          </Button>
          <Button
            type="button"
            variant={previewState === 'error' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setPreviewState('error')}
            data-testid="state-preview-error"
          >
            {t('state.errorTitle')}
          </Button>
        </div>

        <StateFeedback
          kind={previewState}
          onRetry={
            previewState === 'error'
              ? () => setPreviewState('loading')
              : undefined
          }
        />
      </section>
    </div>
  );
}
