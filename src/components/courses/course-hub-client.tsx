'use client';

import {
  BookOpen,
  ExternalLink,
  Globe,
  Lock,
  Search,
  Settings2,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { StateFeedback } from '@/components/ui/state-feedback';
import {
  COURSE_DESCRIPTIONS,
  filterCourseResources,
  RESOURCE_TYPES,
  type CourseHubResource,
  type CourseRecord,
  type CourseSlug,
  type ResourceType,
} from '@/lib/courses/catalog';
import { getUnlockedCourseSlugs } from '@/lib/courses/legacy-resources';
import type { MessageKey } from '@/lib/i18n/messages';
import {
  isInternalLessonUrl,
  isProtectedLessonOpenPath,
  isSafeLessonUrl,
} from '@/lib/lessons/validation';
import { normalizeRole, type UserRole } from '@/lib/navigation';
import { cn } from '@/lib/utils';

const FOCUS_RING_CLASS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

const RESOURCE_TYPE_LABEL_KEYS: Record<ResourceType, MessageKey> = {
  handbook: 'courses.type.handbook',
  lesson: 'courses.type.lesson',
  'review-test': 'courses.type.review-test',
  'mock-test': 'courses.type.mock-test',
  guide: 'courses.type.guide',
  practice: 'courses.type.practice',
  speaking: 'courses.type.speaking',
  library: 'courses.type.library',
};

interface CourseHubClientProps {
  courses: CourseRecord[];
  resources: CourseHubResource[];
  isAuthenticated: boolean;
  viewerRole?: UserRole;
  initialCourse?: CourseSlug | 'all';
  initialQuery?: string;
  initialType?: ResourceType | 'all';
}

export function CourseHubClient({
  courses,
  resources,
  isAuthenticated,
  viewerRole,
  initialCourse = 'all',
  initialQuery = '',
  initialType = 'all',
}: CourseHubClientProps) {
  const { locale, t } = useLanguage();
  const effectiveRole: UserRole = normalizeRole(
    viewerRole ?? (isAuthenticated ? 'student' : 'guest'),
  );
  const [selectedCourse, setSelectedCourse] = useState<CourseSlug | 'all'>(
    initialCourse,
  );
  const [selectedType, setSelectedType] = useState<ResourceType | 'all'>(
    initialType,
  );
  const [query, setQuery] = useState(initialQuery);
  const [publicOnly, setPublicOnly] = useState(false);

  const unlockedCourseSet = useMemo(
    () => new Set(getUnlockedCourseSlugs(resources, effectiveRole)),
    [resources, effectiveRole],
  );

  const [prevInitialFilters, setPrevInitialFilters] = useState({
    course: initialCourse,
    type: initialType,
    query: initialQuery,
  });
  if (
    prevInitialFilters.course !== initialCourse ||
    prevInitialFilters.type !== initialType ||
    prevInitialFilters.query !== initialQuery
  ) {
    setPrevInitialFilters({
      course: initialCourse,
      type: initialType,
      query: initialQuery,
    });
    setSelectedCourse(initialCourse);
    setSelectedType(initialType);
    setQuery(initialQuery);
  }

  const courseStats = useMemo(() => {
    const matching = filterCourseResources(
      resources,
      {
        courseSlug: 'all',
        type: selectedType,
        query,
        publicOnly,
      },
      courses,
    );
    const counts = new Map<CourseSlug, { total: number; open: number }>();
    for (const item of matching) {
      const prev = counts.get(item.courseSlug) ?? { total: 0, open: 0 };
      counts.set(item.courseSlug, {
        total: prev.total + 1,
        open: prev.open + (item.locked ? 0 : 1),
      });
    }
    return counts;
  }, [resources, courses, selectedType, query, publicOnly]);

  const courseTitleMap = useMemo(() => {
    const map = new Map<CourseSlug, string>();
    for (const course of courses) {
      map.set(course.slug, locale === 'en' ? course.titleEn : course.titleVi);
    }
    return map;
  }, [courses, locale]);

  const availableTypes = useMemo(() => {
    const present = new Set(resources.map((item) => item.type));
    return RESOURCE_TYPES.filter((type) => present.has(type));
  }, [resources]);

  const filteredResources = useMemo(
    () =>
      filterCourseResources(
        resources,
        {
          courseSlug: selectedCourse,
          type: selectedType,
          query,
          publicOnly,
        },
        courses,
      ),
    [resources, courses, selectedCourse, selectedType, query, publicOnly],
  );

  const publicCount = useMemo(
    () => resources.filter((item) => item.isPublic).length,
    [resources],
  );

  const loginHref = useMemo(() => {
    const params = new URLSearchParams();
    if (selectedCourse !== 'all') {
      params.set('course', selectedCourse);
    }
    if (selectedType !== 'all') {
      params.set('type', selectedType);
    }
    const trimmedQuery = query.trim();
    if (trimmedQuery) {
      params.set('q', trimmedQuery);
    }
    const qs = params.toString();
    const callbackUrl = qs ? `/courses?${qs}` : '/courses';
    return `/login?callbackUrl=${encodeURIComponent(callbackUrl)}`;
  }, [selectedCourse, selectedType, query]);

  const hasActiveFilters =
    selectedCourse !== 'all' ||
    selectedType !== 'all' ||
    query.trim().length > 0 ||
    publicOnly;

  function resetFilters() {
    setSelectedCourse('all');
    setSelectedType('all');
    setQuery('');
    setPublicOnly(false);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <Badge variant="gold">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              {t('nav.courses')}
            </Badge>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {t('courses.title')}
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
              {t('courses.subtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="rounded-xl border border-border bg-surface-subtle px-3.5 py-2.5">
              <div className="font-semibold text-foreground">
                {courses.length}
              </div>
              <div className="text-muted-foreground">
                {t('home.statsCoursesLabel')}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-surface-subtle px-3.5 py-2.5">
              <div className="font-semibold text-primary">{publicCount}</div>
              <div className="text-muted-foreground">
                {t('home.statsPublicLabel')}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-surface-subtle px-3.5 py-2.5">
              <div className="font-semibold text-foreground">
                {resources.length}
              </div>
              <div className="text-muted-foreground">
                {t('home.statsTotalLabel')}
              </div>
            </div>
            {effectiveRole === 'admin' && (
              <Link
                href="/admin/lessons"
                data-testid="courses-manage-lessons-link"
                className={cn(
                  'inline-flex h-9 items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/10 px-3.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/15',
                  FOCUS_RING_CLASS,
                )}
              >
                <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('courses.manageLessonsLink')}</span>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Guest access notice */}
      {!isAuthenticated && (
        <section
          data-testid="courses-guest-banner"
          className="flex flex-col justify-between gap-4 rounded-xl border border-accent-gold/35 bg-accent-gold-bg p-4 shadow-xs sm:flex-row sm:items-center"
        >
          <div className="space-y-1">
            <p className="text-sm font-semibold text-accent-gold-text">
              {t('courses.guestBannerTitle')}
            </p>
            <p className="text-xs leading-relaxed text-foreground/85">
              {t('courses.guestBannerDesc')}
            </p>
          </div>
          <Link
            href={loginHref}
            data-testid="courses-guest-login-cta"
            className={cn(
              'inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-hover',
              FOCUS_RING_CLASS,
            )}
          >
            {t('courses.guestBannerCta')}
          </Link>
        </section>
      )}

      {/* 6 Course cards selector */}
      <section className="space-y-3">
        <div className="v3-on-plum flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-foreground sm:text-lg">
            {t('home.programsTitle')}
          </h2>
          <Button
            type="button"
            variant={selectedCourse === 'all' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setSelectedCourse('all')}
            data-testid="course-filter-all"
          >
            {t('courses.allCourses')} ({resources.length})
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((course) => {
            const isSelected = selectedCourse === course.slug;
            const title = locale === 'en' ? course.titleEn : course.titleVi;
            const desc =
              locale === 'en'
                ? COURSE_DESCRIPTIONS[course.slug].en
                : COURSE_DESCRIPTIONS[course.slug].vi;
            const stat = courseStats.get(course.slug) ?? { total: 0, open: 0 };
            const isCourseClassLocked =
              !course.isPublic &&
              isAuthenticated &&
              !unlockedCourseSet.has(course.slug);

            return (
              <div
                key={course.id}
                className={cn(
                  'flex flex-col justify-between rounded-xl border transition-colors',
                  isSelected
                    ? 'border-primary bg-surface-subtle ring-2 ring-ring/30'
                    : 'border-border bg-surface hover:border-primary/40',
                )}
              >
                <button
                  type="button"
                  onClick={() =>
                    setSelectedCourse((prev) =>
                      prev === course.slug ? 'all' : course.slug,
                    )
                  }
                  aria-pressed={isSelected}
                  data-testid={`course-card-${course.slug}`}
                  className={cn(
                    'flex flex-1 flex-col justify-between rounded-xl p-4 text-left cursor-pointer',
                    FOCUS_RING_CLASS,
                  )}
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="secondary">{course.level}</Badge>
                      <Badge
                        variant={
                          course.isPublic
                            ? 'success'
                            : !isAuthenticated || isCourseClassLocked
                              ? 'gold'
                              : 'secondary'
                        }
                      >
                        {course.isPublic ? (
                          <>
                            <Globe className="h-3 w-3" aria-hidden="true" />
                            {t('courses.badgePublic')}
                          </>
                        ) : !isAuthenticated ? (
                          <>
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            {t('courses.badgeLoginRequired')}
                          </>
                        ) : isCourseClassLocked ? (
                          <>
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            {t('courses.badgeClassRequired')}
                          </>
                        ) : (
                          <>
                            <BookOpen className="h-3 w-3" aria-hidden="true" />
                            {t('courses.badgeClassAccess')}
                          </>
                        )}
                      </Badge>
                    </div>
                    <h3 className="text-sm font-bold text-foreground">
                      {title}
                    </h3>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {desc}
                    </p>
                  </div>

                  <div className="mt-3 flex w-full items-center justify-between border-t border-border/70 pt-2.5 text-xs font-medium text-muted-foreground">
                    <span
                      data-testid={`course-count-${course.slug}`}
                      className="inline-flex items-center gap-1.5"
                    >
                      <BookOpen
                        className="h-3.5 w-3.5 text-primary"
                        aria-hidden="true"
                      />
                      {publicOnly || stat.open === stat.total
                        ? `${stat.total} ${t('courses.resourceCountLabel')}`
                        : `${stat.open} ${t('courses.openCountShort')} / ${stat.total} ${t('courses.resourceCountLabel')}`}
                    </span>
                    <span className="text-primary">
                      {course.slug.toUpperCase()}
                    </span>
                  </div>
                </button>

                {isCourseClassLocked && (
                  <div className="border-t border-border/70 px-4 py-2.5">
                    <Link
                      href={
                        effectiveRole === 'teacher'
                          ? '/teacher/classes'
                          : '/profile#join-class'
                      }
                      data-testid={`course-join-${course.slug}`}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-md text-xs font-semibold text-accent-gold-text hover:underline',
                        FOCUS_RING_CLASS,
                      )}
                    >
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      <span>
                        {effectiveRole === 'teacher'
                          ? t('courses.teacherClassRequiredCta')
                          : t('courses.joinClassToUnlock')}
                      </span>
                    </Link>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Search and filter controls */}
      <section className="space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <label htmlFor="course-hub-search" className="sr-only">
              {t('courses.searchLabel')}
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="course-hub-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('courses.searchPlaceholder')}
              data-testid="course-search-input"
              className="pl-9"
            />
          </div>

          <Button
            type="button"
            variant={publicOnly ? 'default' : 'outline'}
            size="sm"
            aria-pressed={publicOnly}
            onClick={() => setPublicOnly((prev) => !prev)}
            data-testid="public-only-toggle"
            className="shrink-0"
          >
            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            {t('courses.publicOnlyLabel')}
          </Button>
        </div>

        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label={t('courses.typeFilterLabel')}
        >
          <Button
            type="button"
            variant={selectedType === 'all' ? 'default' : 'outline'}
            size="sm"
            aria-pressed={selectedType === 'all'}
            onClick={() => setSelectedType('all')}
            data-testid="resource-type-filter-all"
          >
            {t('courses.type.all')}
          </Button>
          {availableTypes.map((type) => (
            <Button
              key={type}
              type="button"
              variant={selectedType === type ? 'default' : 'outline'}
              size="sm"
              aria-pressed={selectedType === type}
              onClick={() => setSelectedType(type)}
              data-testid={`resource-type-filter-${type}`}
            >
              {t(RESOURCE_TYPE_LABEL_KEYS[type])}
            </Button>
          ))}
        </div>
      </section>

      {/* Results list */}
      <section className="space-y-3">
        <div className="v3-on-plum flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span data-testid="courses-results-count">
            {t('courses.resultsSummaryPrefix')}:{' '}
            <strong className="text-foreground">
              {filteredResources.length}
            </strong>{' '}
            {t('courses.resourceCountLabel')}
          </span>
          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetFilters}
              data-testid="clear-course-filters"
            >
              {t('courses.clearFilters')}
            </Button>
          )}
        </div>

        {filteredResources.length === 0 ? (
          <StateFeedback
            kind="empty"
            title={t('courses.emptyTitle')}
            description={t('courses.emptyDesc')}
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={resetFilters}
              >
                {t('courses.clearFilters')}
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredResources.map((resource) => {
              const courseLabel =
                courseTitleMap.get(resource.courseSlug) ??
                resource.courseSlug.toUpperCase();

              return (
                <article
                  key={resource.id}
                  data-testid={`resource-card-${resource.id}`}
                  className="flex flex-col justify-between rounded-xl border border-border bg-surface p-5 transition-colors hover:border-primary/40"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="secondary">
                        {t(RESOURCE_TYPE_LABEL_KEYS[resource.type])}
                      </Badge>
                      {resource.isPublic ? (
                        <Badge variant="success">
                          <Globe className="h-3 w-3" aria-hidden="true" />
                          {t('courses.badgePublic')}
                        </Badge>
                      ) : resource.locked &&
                        resource.lockReason === 'class_required' ? (
                        <Badge variant="gold">
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          {t('courses.badgeClassRequired')}
                        </Badge>
                      ) : resource.locked ? (
                        <Badge variant="gold">
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          {t('courses.badgeLoginRequired')}
                        </Badge>
                      ) : (
                        <Badge variant="secondary">
                          <BookOpen className="h-3 w-3" aria-hidden="true" />
                          {t('courses.badgeClassAccess')}
                        </Badge>
                      )}
                    </div>

                    <p className="mt-2.5 text-[11px] font-medium text-muted-foreground">
                      {courseLabel}
                      {resource.unit ? ` · ${resource.unit}` : ''}
                    </p>

                    <h3
                      lang="en"
                      className="mt-1.5 text-base font-semibold leading-snug text-foreground"
                    >
                      {resource.title}
                    </h3>

                    <p
                      lang="en"
                      className="mt-2 text-xs leading-relaxed text-muted-foreground"
                    >
                      {resource.description}
                    </p>
                  </div>

                  <div className="mt-4 border-t border-border pt-3">
                    {!resource.locked ? (
                      resource.externalUrl &&
                      isSafeLessonUrl(resource.externalUrl) ? (
                        isInternalLessonUrl(resource.externalUrl) &&
                        !isProtectedLessonOpenPath(resource.externalUrl) ? (
                          <Link
                            href={resource.externalUrl}
                            aria-label={`${resource.title} — ${t('courses.openNewTab')}`}
                            data-testid={`resource-open-${resource.id}`}
                            className={cn(
                              'inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-hover',
                              FOCUS_RING_CLASS,
                            )}
                          >
                            <span>{t('courses.openNewTab')}</span>
                            <BookOpen
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </Link>
                        ) : (
                          <a
                            href={resource.externalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`${resource.title} — ${t('courses.openNewTabAria')}`}
                            data-testid={`resource-open-${resource.id}`}
                            className={cn(
                              'inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-hover',
                              FOCUS_RING_CLASS,
                            )}
                          >
                            <span>{t('courses.openNewTab')}</span>
                            <ExternalLink
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </a>
                        )
                      ) : null
                    ) : resource.lockReason === 'class_required' &&
                      effectiveRole === 'teacher' ? (
                      <Link
                        href="/teacher/classes"
                        data-testid={`resource-teacher-classes-${resource.id}`}
                        className={cn(
                          'inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-accent-gold/30 bg-accent-gold-bg px-3 text-xs font-semibold text-accent-gold-text transition-opacity hover:opacity-90',
                          FOCUS_RING_CLASS,
                        )}
                      >
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('courses.teacherClassRequiredCta')}</span>
                      </Link>
                    ) : resource.lockReason === 'class_required' ? (
                      <Link
                        href="/profile#join-class"
                        data-testid={`resource-join-${resource.id}`}
                        className={cn(
                          'inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-accent-gold/30 bg-accent-gold-bg px-3 text-xs font-semibold text-accent-gold-text transition-opacity hover:opacity-90',
                          FOCUS_RING_CLASS,
                        )}
                      >
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('courses.joinClassToUnlock')}</span>
                      </Link>
                    ) : (
                      <Link
                        href={loginHref}
                        data-testid={`resource-login-${resource.id}`}
                        className={cn(
                          'inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-accent-gold/30 bg-accent-gold-bg px-3 text-xs font-semibold text-accent-gold-text transition-opacity hover:opacity-90',
                          FOCUS_RING_CLASS,
                        )}
                      >
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('courses.signInToUnlock')}</span>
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
