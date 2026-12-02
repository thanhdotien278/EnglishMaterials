'use client';

import { ArrowLeft, Lock, User, Users } from 'lucide-react';
import Link from 'next/link';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import type { UserRole } from '@/lib/navigation';

interface WritingGuideLockedViewProps {
  title: string;
  viewerRole?: UserRole;
  requiredCourseSlugs?: readonly string[];
  requiredClassCodes?: readonly string[];
}

export function WritingGuideLockedView({
  title,
  viewerRole = 'student',
  requiredCourseSlugs = [],
  requiredClassCodes = [],
}: WritingGuideLockedViewProps) {
  const { t } = useLanguage();
  const isTeacher = viewerRole === 'teacher';

  return (
    <section
      role="alert"
      data-testid="writing-guide-access-denied"
      className="mx-auto max-w-xl rounded-2xl border border-accent-gold/35 bg-surface p-6 text-center shadow-xs sm:p-8"
    >
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent-gold-bg text-accent-gold-text">
        <Lock className="h-6 w-6" aria-hidden="true" />
      </div>

      <div className="mt-4 flex justify-center">
        <Badge variant="gold">{t('writing.guides.badgeClassRequired')}</Badge>
      </div>

      <h1 className="mt-3 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
        {t('writing.guides.lockedTitle')}
      </h1>

      <p lang="en" className="mt-1.5 text-sm font-semibold text-primary">
        {title}
      </p>

      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {isTeacher
          ? t('writing.guides.lockedTeacherDesc')
          : t('writing.guides.lockedDesc')}
      </p>

      {requiredCourseSlugs.length > 0 && (
        <p className="mt-3 text-xs font-medium text-foreground">
          {t('writing.guides.lockedCoursesLabel')}:{' '}
          <span className="font-bold uppercase">
            {requiredCourseSlugs.join(' / ')}
          </span>
        </p>
      )}

      {requiredClassCodes.length > 0 && (
        <p className="mt-1.5 text-xs font-medium text-foreground">
          {t('writing.guides.lockedClassesLabel')}:{' '}
          <span className="font-bold uppercase">
            {requiredClassCodes.join(' / ')}
          </span>
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          href={isTeacher ? '/teacher/classes' : '/profile'}
          data-testid="writing-guide-locked-action"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {isTeacher ? (
            <Users className="h-4 w-4" aria-hidden="true" />
          ) : (
            <User className="h-4 w-4" aria-hidden="true" />
          )}
          <span>
            {isTeacher
              ? t('writing.guides.teacherClassRequiredCta')
              : t('writing.guides.lockedJoinAction')}
          </span>
        </Link>
        <Link
          href="/writing/guides"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>{t('writing.guides.backToHub')}</span>
        </Link>
      </div>
    </section>
  );
}
