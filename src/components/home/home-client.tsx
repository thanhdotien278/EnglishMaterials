'use client';

import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckSquare,
  ClipboardList,
  ExternalLink,
  Globe,
  GraduationCap,
  Lock,
  PenTool,
  Shield,
  Sparkles,
  User,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, type ComponentType } from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import type { ShellUser } from '@/components/shell/app-topbar';
import { Badge } from '@/components/ui/badge';
import type { StudentEnrollmentItem } from '@/lib/classes/enrollments';
import {
  COURSE_DESCRIPTIONS,
  type CourseHubResource,
  type CourseRecord,
  type CourseSlug,
} from '@/lib/courses/catalog';
import {
  getUnlockedCourseSlugs,
  LEGACY_RESOURCES,
  projectResourcesForViewer,
} from '@/lib/courses/legacy-resources';
import {
  isInternalLessonUrl,
  isProtectedLessonOpenPath,
  isSafeLessonUrl,
} from '@/lib/lessons/validation';
import type { MessageKey } from '@/lib/i18n/messages';
import { ROLE_LABEL_KEYS, type UserRole } from '@/lib/navigation';
import { cn } from '@/lib/utils';

const FOCUS_RING_CLASS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

interface QuickAction {
  id: string;
  href: string;
  titleKey: MessageKey;
  descKey: MessageKey;
  icon: ComponentType<{ className?: string }>;
}

const ROLE_QUICK_ACTIONS: Record<Exclude<UserRole, 'guest'>, QuickAction[]> = {
  student: [
    {
      id: 'courses',
      href: '/courses',
      titleKey: 'home.quickAction.coursesTitle',
      descKey: 'home.quickAction.coursesDesc',
      icon: BookOpen,
    },
    {
      id: 'my-results',
      href: '/my-results',
      titleKey: 'home.quickAction.myResultsTitle',
      descKey: 'home.quickAction.myResultsDesc',
      icon: ClipboardList,
    },
    {
      id: 'writing-practice',
      href: '/writing/practice',
      titleKey: 'home.quickAction.writingTitle',
      descKey: 'home.quickAction.writingDesc',
      icon: PenTool,
    },
    {
      id: 'profile',
      href: '/profile',
      titleKey: 'home.quickAction.profileTitle',
      descKey: 'home.quickAction.profileDesc',
      icon: User,
    },
  ],
  teacher: [
    {
      id: 'teacher-hub',
      href: '/teacher',
      titleKey: 'home.quickAction.teacherHubTitle',
      descKey: 'home.quickAction.teacherHubDesc',
      icon: GraduationCap,
    },
    {
      id: 'teacher-grading',
      href: '/teacher/grading',
      titleKey: 'home.quickAction.teacherGradingTitle',
      descKey: 'home.quickAction.teacherGradingDesc',
      icon: CheckSquare,
    },
    {
      id: 'teacher-classes',
      href: '/teacher/classes',
      titleKey: 'home.quickAction.teacherClassesTitle',
      descKey: 'home.quickAction.teacherClassesDesc',
      icon: Users,
    },
    {
      id: 'teacher-reports',
      href: '/teacher/reports',
      titleKey: 'home.quickAction.teacherReportsTitle',
      descKey: 'home.quickAction.teacherReportsDesc',
      icon: BarChart3,
    },
    {
      id: 'courses',
      href: '/courses',
      titleKey: 'home.quickAction.coursesTitle',
      descKey: 'home.quickAction.coursesDesc',
      icon: BookOpen,
    },
  ],
  admin: [
    {
      id: 'teacher-hub',
      href: '/teacher',
      titleKey: 'home.quickAction.teacherHubTitle',
      descKey: 'home.quickAction.teacherHubDesc',
      icon: GraduationCap,
    },
    {
      id: 'teacher-classes',
      href: '/teacher/classes',
      titleKey: 'home.quickAction.teacherClassesTitle',
      descKey: 'home.quickAction.teacherClassesDesc',
      icon: Users,
    },
    {
      id: 'teacher-grading',
      href: '/teacher/grading',
      titleKey: 'home.quickAction.teacherGradingTitle',
      descKey: 'home.quickAction.teacherGradingDesc',
      icon: CheckSquare,
    },
    {
      id: 'teacher-reports',
      href: '/teacher/reports',
      titleKey: 'home.quickAction.teacherReportsTitle',
      descKey: 'home.quickAction.teacherReportsDesc',
      icon: BarChart3,
    },
    {
      id: 'courses',
      href: '/courses',
      titleKey: 'home.quickAction.coursesTitle',
      descKey: 'home.quickAction.coursesDesc',
      icon: BookOpen,
    },
    {
      id: 'admin',
      href: '/admin',
      titleKey: 'home.quickAction.adminTitle',
      descKey: 'home.quickAction.adminDesc',
      icon: Shield,
    },
  ],
};

function getRoleDashboardDescKey(role: Exclude<UserRole, 'guest'>): MessageKey {
  if (role === 'teacher') {
    return 'home.dashboardTeacherDesc';
  }
  if (role === 'admin') {
    return 'home.dashboardAdminDesc';
  }
  return 'home.dashboardStudentDesc';
}

interface HomeStats {
  totalCourses: number;
  publicResourcesCount: number;
  totalResourcesCount: number;
}

function StatsStrip({
  stats,
  t,
  testId,
}: {
  stats: HomeStats;
  t: (key: MessageKey) => string;
  testId: string;
}) {
  return (
    <div
      data-testid={testId}
      className="grid gap-3 border-t border-border pt-5 sm:grid-cols-3"
    >
      <div className="rounded-xl bg-surface-subtle px-4 py-3">
        <div className="text-lg font-bold text-foreground">
          {stats.totalCourses}
        </div>
        <div className="text-xs text-muted-foreground">
          {t('home.statsCoursesLabel')}
        </div>
      </div>
      <div className="rounded-xl bg-surface-subtle px-4 py-3">
        <div className="text-lg font-bold text-primary">
          {stats.publicResourcesCount}
        </div>
        <div className="text-xs text-muted-foreground">
          {t('home.statsPublicLabel')}
        </div>
      </div>
      <div className="rounded-xl bg-surface-subtle px-4 py-3">
        <div className="text-lg font-bold text-foreground">
          {stats.totalResourcesCount}
        </div>
        <div className="text-xs text-muted-foreground">
          {t('home.statsTotalLabel')}
        </div>
      </div>
    </div>
  );
}

interface HomeClientProps {
  user: ShellUser | null;
  courses: CourseRecord[];
  featuredPublicResources: CourseHubResource[];
  enrolledClasses?: StudentEnrollmentItem[];
  unlockedCourseSlugs?: CourseSlug[];
  stats: HomeStats;
}

export function HomeClient({
  user,
  courses,
  featuredPublicResources,
  enrolledClasses = [],
  unlockedCourseSlugs,
  stats,
}: HomeClientProps) {
  const { locale, t } = useLanguage();

  const authenticatedRole: Exclude<UserRole, 'guest'> | null =
    user && user.role !== 'guest' ? user.role : null;

  const unlockedCourseSet = useMemo(() => {
    if (unlockedCourseSlugs) {
      return new Set<CourseSlug>(unlockedCourseSlugs);
    }
    if (!authenticatedRole) {
      return new Set<CourseSlug>();
    }
    if (authenticatedRole === 'admin') {
      return new Set<CourseSlug>(courses.map((course) => course.slug));
    }
    const scopedResources = projectResourcesForViewer(LEGACY_RESOURCES, {
      role: authenticatedRole,
      accessibleCourseSlugs: enrolledClasses
        .filter((item) => item.status === 'active')
        .map((item) => item.courseSlug),
    });
    return new Set<CourseSlug>(
      getUnlockedCourseSlugs(scopedResources, authenticatedRole),
    );
  }, [unlockedCourseSlugs, authenticatedRole, courses, enrolledClasses]);

  return (
    <div className="space-y-8">
      {/* Guest Overview vs Role-Aware Authenticated Dashboard */}
      {!authenticatedRole || !user ? (
        <section
          data-testid="guest-hero"
          className="rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8"
        >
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
            <Link
              href="/courses"
              data-testid="guest-cta-courses"
              className={cn(
                'inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover',
                FOCUS_RING_CLASS,
              )}
            >
              <span>{t('home.ctaExploreCourses')}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/login"
              data-testid="guest-cta-login"
              className={cn(
                'inline-flex h-10 items-center justify-center rounded-lg border border-border bg-surface px-4 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle',
                FOCUS_RING_CLASS,
              )}
            >
              {t('home.ctaSignIn')}
            </Link>
            <Link
              href="/register"
              data-testid="guest-cta-register"
              className={cn(
                'inline-flex h-10 items-center justify-center rounded-lg px-3 text-sm font-medium text-primary transition-colors hover:bg-surface-subtle',
                FOCUS_RING_CLASS,
              )}
            >
              {t('home.ctaRegister')}
            </Link>
          </div>

          <div className="mt-6">
            <StatsStrip stats={stats} t={t} testId="guest-stats" />
          </div>
        </section>
      ) : (
        <section
          data-testid="role-dashboard"
          className="space-y-5 rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="gold">{t('home.dashboardEyebrow')}</Badge>
                <Badge variant="secondary" data-testid="dashboard-role-badge">
                  {t(ROLE_LABEL_KEYS[authenticatedRole])}
                </Badge>
                {user.username && (
                  <Badge variant="outline">@{user.username}</Badge>
                )}
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {t('home.dashboardGreeting')}, {user.name}
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
                {t(getRoleDashboardDescKey(authenticatedRole))}
              </p>
            </div>

            <Link
              href="/courses"
              className={cn(
                'inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover',
                FOCUS_RING_CLASS,
              )}
            >
              <span>{t('home.ctaExploreCourses')}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <StatsStrip stats={stats} t={t} testId="dashboard-stats" />

          {user.mustChangePassword && (
            <div
              data-testid="home-must-change-password-banner"
              className="flex flex-col justify-between gap-3 rounded-xl border border-accent-gold/30 bg-accent-gold-bg/60 p-4 sm:flex-row sm:items-center"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-accent-gold-text"
                  aria-hidden="true"
                />
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-accent-gold-text">
                    {t('home.mustChangePasswordTitle')}
                  </p>
                  <p className="text-xs text-foreground/85">
                    {t('home.mustChangePasswordDesc')}
                  </p>
                </div>
              </div>
              <Link
                href="/profile"
                className={cn(
                  'inline-flex h-8 shrink-0 items-center justify-center rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-hover',
                  FOCUS_RING_CLASS,
                )}
              >
                {t('home.mustChangePasswordCta')}
              </Link>
            </div>
          )}

          <div className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              {t('home.quickActionsTitle')}
            </h2>
            <div
              className={cn(
                'grid gap-3 sm:grid-cols-2',
                authenticatedRole === 'student'
                  ? 'lg:grid-cols-4'
                  : 'lg:grid-cols-3',
              )}
            >
              {ROLE_QUICK_ACTIONS[authenticatedRole].map((action) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={action.id}
                    href={action.href}
                    data-testid={`quick-action-${action.id}`}
                    className={cn(
                      'group flex flex-col justify-between rounded-xl border border-border bg-background p-4 transition-colors hover:border-primary/50 hover:bg-surface-subtle',
                      FOCUS_RING_CLASS,
                    )}
                  >
                    <div className="space-y-2">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-subtle text-primary">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <h3 className="text-sm font-semibold text-foreground">
                        {t(action.titleKey)}
                      </h3>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {t(action.descKey)}
                      </p>
                    </div>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary">
                      <ArrowRight
                        className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>

          {(authenticatedRole === 'student' || enrolledClasses.length > 0) && (
            <div
              data-testid="dashboard-enrolled-classes"
              className="space-y-3 border-t border-border pt-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                    {t('home.myClassesTitle')}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {t('home.myClassesSubtitle')}
                  </p>
                </div>
                <Link
                  href="/profile#join-class"
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md text-xs font-semibold text-primary hover:underline',
                    FOCUS_RING_CLASS,
                  )}
                >
                  <span>{t('home.myClassesJoinCta')}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              {enrolledClasses.length === 0 ? (
                <div
                  data-testid="dashboard-enrolled-classes-empty"
                  className="flex flex-col justify-between gap-3 rounded-xl border border-dashed border-border bg-background p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-foreground">
                      {t('home.myClassesEmptyTitle')}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t('home.myClassesEmptyDesc')}
                    </p>
                  </div>
                  <Link
                    href="/profile#join-class"
                    className={cn(
                      'inline-flex h-8 shrink-0 items-center justify-center rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-hover',
                      FOCUS_RING_CLASS,
                    )}
                  >
                    {t('home.myClassesEmptyCta')}
                  </Link>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {enrolledClasses.map((item) => {
                    const courseTitle =
                      locale === 'en' ? item.courseTitleEn : item.courseTitleVi;

                    return (
                      <article
                        key={item.id}
                        data-testid={`dashboard-enrolled-class-${item.classCode}`}
                        className="flex flex-col justify-between rounded-xl border border-border bg-background p-4"
                      >
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="secondary">{item.classCode}</Badge>
                            <Badge variant="gold">
                              {t('home.myClassesStudentCodeLabel')}:{' '}
                              {item.studentCodeInClass}
                            </Badge>
                          </div>
                          <h3 className="text-sm font-semibold text-foreground">
                            {item.className}
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            {courseTitle}
                            {item.term ? ` · ${item.term}` : ''}
                          </p>
                        </div>

                        <div className="mt-3 border-t border-border pt-2.5">
                          <Link
                            href={`/courses?course=${item.courseSlug}`}
                            className={cn(
                              'inline-flex items-center gap-1 rounded-md text-xs font-semibold text-primary hover:underline',
                              FOCUS_RING_CLASS,
                            )}
                          >
                            <span>{t('home.myClassesOpenCourse')}</span>
                            <ArrowRight
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </Link>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* 6 Core Courses Directory */}
      <section className="space-y-4">
        <div className="v3-on-plum flex flex-wrap items-end justify-between gap-2">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-foreground sm:text-xl">
              {t('home.programsTitle')}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t('home.programsSubtitle')}
            </p>
          </div>
          <Link
            href="/courses"
            className={cn(
              'inline-flex items-center gap-1 rounded-md text-xs font-semibold text-primary hover:underline',
              FOCUS_RING_CLASS,
            )}
          >
            <span>{t('home.featuredViewAll')}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((course) => {
            const title = locale === 'en' ? course.titleEn : course.titleVi;
            const desc =
              locale === 'en'
                ? COURSE_DESCRIPTIONS[course.slug].en
                : COURSE_DESCRIPTIONS[course.slug].vi;
            const isCourseClassLocked =
              !course.isPublic &&
              Boolean(authenticatedRole) &&
              !unlockedCourseSet.has(course.slug);

            return (
              <article
                key={course.id}
                data-testid={`home-course-${course.slug}`}
                className="flex flex-col justify-between rounded-xl border border-border bg-surface p-5 transition-colors hover:border-primary/40"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="secondary">
                      {t('home.programLevelLabel')}: {course.level}
                    </Badge>
                    <Badge
                      variant={
                        course.isPublic
                          ? 'success'
                          : !authenticatedRole || isCourseClassLocked
                            ? 'gold'
                            : 'secondary'
                      }
                    >
                      {course.isPublic ? (
                        <>
                          <Globe className="h-3 w-3" aria-hidden="true" />
                          {t('courses.badgePublic')}
                        </>
                      ) : !authenticatedRole ? (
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
                  <h3 className="mt-3 text-base font-bold text-foreground">
                    {title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    {desc}
                  </p>
                </div>

                <div className="mt-4 border-t border-border pt-3">
                  {isCourseClassLocked ? (
                    <Link
                      href={
                        authenticatedRole === 'teacher'
                          ? '/teacher/classes'
                          : '/profile#join-class'
                      }
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-md text-xs font-semibold text-accent-gold-text hover:underline',
                        FOCUS_RING_CLASS,
                      )}
                    >
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {authenticatedRole === 'teacher'
                          ? t('courses.teacherClassRequiredCta')
                          : t('courses.joinClassToUnlock')}
                      </span>
                    </Link>
                  ) : (
                    <Link
                      href={`/courses?course=${course.slug}`}
                      aria-label={`${title} — ${t('home.programViewResources')}`}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-md text-xs font-semibold text-primary hover:underline',
                        FOCUS_RING_CLASS,
                      )}
                    >
                      <span>{t('home.programViewResources')}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Featured Public English Materials */}
      <section className="space-y-4">
        <div className="v3-on-plum space-y-1">
          <h2 className="text-lg font-bold text-foreground sm:text-xl">
            {t('home.featuredTitle')}
          </h2>
          <p className="text-sm text-muted-foreground">
            {authenticatedRole
              ? t('home.featuredSubtitleAuthenticated')
              : t('home.featuredSubtitle')}
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {featuredPublicResources.map((item) => (
            <article
              key={item.id}
              data-testid={`featured-resource-${item.id}`}
              className="flex flex-col justify-between rounded-xl border border-border bg-surface p-5 transition-colors hover:border-primary/40"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="secondary">
                    {item.courseSlug.toUpperCase()}
                  </Badge>
                  <Badge variant="success">
                    <Globe className="h-3 w-3" aria-hidden="true" />
                    {t('courses.badgePublic')}
                  </Badge>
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
              {item.externalUrl && isSafeLessonUrl(item.externalUrl) && (
                <div className="mt-4 border-t border-border pt-3">
                  {isInternalLessonUrl(item.externalUrl) &&
                  !isProtectedLessonOpenPath(item.externalUrl) ? (
                    <Link
                      href={item.externalUrl}
                      aria-label={`${item.title} — ${t('courses.openNewTab')}`}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-md text-xs font-semibold text-primary hover:underline',
                        FOCUS_RING_CLASS,
                      )}
                    >
                      <span>{t('courses.openNewTab')}</span>
                      <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  ) : (
                    <a
                      href={item.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${item.title} — ${t('courses.openNewTabAria')}`}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-md text-xs font-semibold text-primary hover:underline',
                        FOCUS_RING_CLASS,
                      )}
                    >
                      <span>{t('courses.openNewTab')}</span>
                      <ExternalLink
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                    </a>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
