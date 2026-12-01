'use client';

import { ArrowRight, BookOpen, CheckCircle2, GraduationCap } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { StudentEnrollmentItem } from '@/lib/classes/enrollments';
import {
  joinClassSchema,
  mapJoinApiErrorToMessageKey,
} from '@/lib/classes/validation';
import type { MessageKey } from '@/lib/i18n/messages';

interface JoinClassSectionProps {
  initialEnrollments: StudentEnrollmentItem[];
  defaultStudentCode?: string | null;
}

export function JoinClassSection({
  initialEnrollments,
  defaultStudentCode,
}: JoinClassSectionProps) {
  const router = useRouter();
  const { locale, t } = useLanguage();

  const [enrollments, setEnrollments] =
    useState<StudentEnrollmentItem[]>(initialEnrollments);
  const [joinCode, setJoinCode] = useState('');
  const [studentCodeInClass, setStudentCodeInClass] = useState(
    defaultStudentCode ?? '',
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  const [successKey, setSuccessKey] = useState<MessageKey | null>(null);

  async function handleJoinSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorKey(null);
    setSuccessKey(null);

    const parsed = joinClassSchema.safeParse({
      joinCode,
      studentCodeInClass,
    });

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setErrorKey(mapJoinApiErrorToMessageKey(firstIssue?.message));
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/classes/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });

      const payload = (await response.json().catch(() => null)) as {
        enrollment?: StudentEnrollmentItem;
        error?: string;
        code?: string;
      } | null;

      if (!response.ok || !payload?.enrollment) {
        setErrorKey(
          mapJoinApiErrorToMessageKey(payload?.code ?? payload?.error),
        );
        return;
      }

      const nextEnrollment = payload.enrollment;
      setEnrollments((prev) => [
        nextEnrollment,
        ...prev.filter((item) => item.id !== nextEnrollment.id),
      ]);
      setJoinCode('');
      setStudentCodeInClass(nextEnrollment.studentCodeInClass);
      setSuccessKey('profile.joinSuccess');
      router.refresh();
    } catch {
      setErrorKey('profile.joinError.generic');
    } finally {
      setSubmitting(false);
    }
  }

  const errorMessage = errorKey ? t(errorKey) : null;
  const successMessage = successKey ? t(successKey) : null;

  return (
    <section
      id="join-class"
      data-testid="join-class-section"
      className="grid gap-6 lg:grid-cols-2"
    >
      <div className="rounded-2xl border border-border bg-surface p-6 shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-foreground">
              {t('profile.joinClassTitle')}
            </h2>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t('profile.joinClassDesc')}
          </p>
        </div>

        <form onSubmit={handleJoinSubmit} className="mt-5 space-y-4" noValidate>
          {errorMessage && (
            <div
              role="alert"
              data-testid="join-class-error"
              className="rounded-lg border border-destructive/30 bg-destructive-bg p-3 text-sm text-destructive-text"
            >
              {errorMessage}
            </div>
          )}
          {successMessage && (
            <div
              role="status"
              data-testid="join-class-success"
              className="flex items-center gap-2 rounded-lg bg-success-bg p-3 text-sm text-success-text"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{successMessage}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="join-class-code">{t('profile.joinCodeLabel')}</Label>
            <Input
              id="join-class-code"
              name="joinCode"
              type="text"
              value={joinCode}
              onChange={(event) => setJoinCode(event.target.value)}
              placeholder={t('profile.joinCodePlaceholder')}
              aria-invalid={
                errorKey === 'profile.joinError.joinCodeRequired' ||
                errorKey === 'profile.joinError.invalidJoinCode' ||
                errorKey === 'profile.joinError.notFound'
                  ? true
                  : undefined
              }
              disabled={submitting}
              required
            />
            <p className="text-xs text-muted-foreground">
              {t('profile.joinCodeHint')}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="join-student-code">
              {t('profile.joinStudentCodeLabel')}
            </Label>
            <Input
              id="join-student-code"
              name="studentCodeInClass"
              type="text"
              value={studentCodeInClass}
              onChange={(event) => setStudentCodeInClass(event.target.value)}
              placeholder={t('profile.joinStudentCodePlaceholder')}
              aria-invalid={
                errorKey === 'profile.joinError.studentCodeRequired' ||
                errorKey === 'profile.joinError.invalidStudentCode'
                  ? true
                  : undefined
              }
              disabled={submitting}
              required
            />
            <p className="text-xs text-muted-foreground">
              {t('profile.joinStudentCodeHint')}
            </p>
          </div>

          <Button
            type="submit"
            disabled={submitting}
            data-testid="join-class-submit"
          >
            {submitting
              ? t('profile.joiningButton')
              : t('profile.joinSubmitButton')}
          </Button>
        </form>
      </div>

      <div
        data-testid="profile-enrolled-classes"
        className="rounded-2xl border border-border bg-surface p-6 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-foreground">
              {t('profile.myClassesTitle')}
            </h2>
          </div>
          <Badge variant="secondary">
            {enrollments.length} {t('profile.myClassesCountSuffix')}
          </Badge>
        </div>

        {enrollments.length === 0 ? (
          <div
            data-testid="profile-enrolled-classes-empty"
            className="mt-5 rounded-xl border border-dashed border-border bg-surface-subtle/60 p-5 text-center"
          >
            <p className="text-sm font-semibold text-foreground">
              {t('profile.myClassesEmptyTitle')}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {t('profile.myClassesEmptyDesc')}
            </p>
          </div>
        ) : (
          <ul className="mt-5 space-y-3">
            {enrollments.map((item) => {
              const courseTitle =
                locale === 'en' ? item.courseTitleEn : item.courseTitleVi;

              return (
                <li
                  key={item.id}
                  data-testid={`profile-enrolled-class-${item.classCode}`}
                  className="rounded-xl border border-border bg-surface-subtle/60 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">{item.classCode}</Badge>
                        <Badge variant="gold">
                          {t('profile.enrolledStudentCodePrefix')}:{' '}
                          {item.studentCodeInClass}
                        </Badge>
                        <Badge variant={item.classIsActive ? 'success' : 'outline'}>
                          {item.classIsActive
                            ? t('classes.statusActive')
                            : t('classes.statusInactive')}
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
                  </div>
                  <div className="mt-3 border-t border-border pt-2.5">
                    <Link
                      href={`/courses?course=${item.courseSlug}`}
                      className="inline-flex items-center gap-1 rounded-md text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                    >
                      <span>{t('profile.enrolledCourseLink')}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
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
