'use client';

import {
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  GraduationCap,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { StateFeedback } from '@/components/ui/state-feedback';
import type { ClassItem, TeacherOption } from '@/lib/classes/queries';
import {
  createClassSchema,
  DEFAULT_AI_DAILY_QUOTA,
  mapClassApiErrorToMessageKey,
  MAX_AI_DAILY_QUOTA,
  updateClassSchema,
} from '@/lib/classes/validation';
import type { CourseRecord } from '@/lib/courses/catalog';
import type { MessageKey } from '@/lib/i18n/messages';

interface TeacherClassesClientProps {
  initialClasses: ClassItem[];
  courses: CourseRecord[];
  availableTeachers: TeacherOption[];
  canManage: boolean;
}

type StatusFilter = 'all' | 'active' | 'inactive';

function sortClasses(list: ClassItem[]): ClassItem[] {
  return [...list].sort((a, b) => {
    if (a.isActive !== b.isActive) {
      return a.isActive ? -1 : 1;
    }
    return a.code.localeCompare(b.code);
  });
}

function upsertClass(list: ClassItem[], nextItem: ClassItem): ClassItem[] {
  const exists = list.some((item) => item.id === nextItem.id);
  const updated = exists
    ? list.map((item) => (item.id === nextItem.id ? nextItem : item))
    : [...list, nextItem];
  return sortClasses(updated);
}

export function TeacherClassesClient({
  initialClasses,
  courses,
  availableTeachers,
  canManage,
}: TeacherClassesClientProps) {
  const { locale, t } = useLanguage();

  const [classList, setClassList] = useState<ClassItem[]>(() =>
    sortClasses(initialClasses),
  );

  useEffect(() => {
    setClassList(sortClasses(initialClasses));
  }, [initialClasses]);
  const [searchQuery, setSearchQuery] = useState('');
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [formMode, setFormMode] = useState<'closed' | 'create' | 'edit'>(
    'closed',
  );
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [courseId, setCourseId] = useState<string>(courses[0]?.id ?? '');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [term, setTerm] = useState('');
  const [aiDailyQuota, setAiDailyQuota] = useState(
    String(DEFAULT_AI_DAILY_QUOTA),
  );
  const [joinCode, setJoinCode] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [selectedTeacherIds, setSelectedTeacherIds] = useState<string[]>([]);

  const [formSaving, setFormSaving] = useState(false);
  const [busyClassId, setBusyClassId] = useState<string | null>(null);
  const [copiedClassId, setCopiedClassId] = useState<string | null>(null);
  const [pendingTeacherByClass, setPendingTeacherByClass] = useState<
    Record<string, string>
  >({});

  const [feedbackErrorKey, setFeedbackErrorKey] = useState<MessageKey | null>(
    null,
  );
  const [feedbackSuccessKey, setFeedbackSuccessKey] =
    useState<MessageKey | null>(null);

  const filteredClasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return classList.filter((item) => {
      if (courseFilter !== 'all' && item.courseId !== courseFilter) {
        return false;
      }
      if (statusFilter === 'active' && !item.isActive) {
        return false;
      }
      if (statusFilter === 'inactive' && item.isActive) {
        return false;
      }
      if (!q) {
        return true;
      }
      const haystack = [
        item.code,
        item.name,
        item.term,
        item.joinCode,
        item.courseTitleVi,
        item.courseTitleEn,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [classList, searchQuery, courseFilter, statusFilter]);

  const activeCount = useMemo(
    () => classList.filter((item) => item.isActive).length,
    [classList],
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    courseFilter !== 'all' ||
    statusFilter !== 'all';

  function resetMessages() {
    setFeedbackErrorKey(null);
    setFeedbackSuccessKey(null);
  }

  function openCreateForm() {
    resetMessages();
    setFormMode('create');
    setEditingClassId(null);
    setCourseId(courses[0]?.id ?? '');
    setCode('');
    setName('');
    setTerm('');
    setAiDailyQuota(String(DEFAULT_AI_DAILY_QUOTA));
    setJoinCode('');
    setIsActive(true);
    setSelectedTeacherIds([]);
  }

  function openEditForm(item: ClassItem) {
    resetMessages();
    setFormMode('edit');
    setEditingClassId(item.id);
    setCourseId(item.courseId);
    setCode(item.code);
    setName(item.name);
    setTerm(item.term);
    setAiDailyQuota(String(item.aiDailyQuota));
    setJoinCode(item.joinCode);
    setIsActive(item.isActive);
    setSelectedTeacherIds([]);
  }

  function closeForm() {
    setFormMode('closed');
    setEditingClassId(null);
  }

  function toggleInitialTeacher(teacherId: string) {
    setSelectedTeacherIds((prev) =>
      prev.includes(teacherId)
        ? prev.filter((id) => id !== teacherId)
        : [...prev, teacherId],
    );
  }

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) {
      return;
    }
    resetMessages();

    const parsedQuota = Number(aiDailyQuota);
    if (!Number.isFinite(parsedQuota)) {
      setFeedbackErrorKey('classes.error.validation');
      return;
    }

    if (formMode === 'create') {
      const parsed = createClassSchema.safeParse({
        courseId,
        code,
        name,
        term,
        aiDailyQuota: parsedQuota,
        isActive,
        joinCode,
        teacherIds: selectedTeacherIds,
      });

      if (!parsed.success) {
        setFeedbackErrorKey('classes.error.validation');
        return;
      }

      setFormSaving(true);
      try {
        const response = await fetch('/api/teacher/classes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(parsed.data),
        });
        const payload = (await response.json().catch(() => null)) as {
          class?: ClassItem;
          error?: string;
        } | null;

        if (!response.ok || !payload?.class) {
          setFeedbackErrorKey(mapClassApiErrorToMessageKey(payload?.error));
          return;
        }

        setClassList((prev) => upsertClass(prev, payload.class!));
        setFeedbackSuccessKey('classes.successCreated');
        closeForm();
      } catch {
        setFeedbackErrorKey('classes.error.generic');
      } finally {
        setFormSaving(false);
      }
      return;
    }

    if (formMode === 'edit' && editingClassId) {
      const trimmedJoinCode = joinCode.trim();
      const parsed = updateClassSchema.safeParse({
        courseId,
        code,
        name,
        term,
        aiDailyQuota: parsedQuota,
        isActive,
        ...(trimmedJoinCode ? { joinCode: trimmedJoinCode } : {}),
      });

      if (!parsed.success) {
        setFeedbackErrorKey('classes.error.validation');
        return;
      }

      setFormSaving(true);
      try {
        const response = await fetch(`/api/teacher/classes/${editingClassId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(parsed.data),
        });
        const payload = (await response.json().catch(() => null)) as {
          class?: ClassItem;
          error?: string;
        } | null;

        if (!response.ok || !payload?.class) {
          setFeedbackErrorKey(mapClassApiErrorToMessageKey(payload?.error));
          return;
        }

        setClassList((prev) => upsertClass(prev, payload.class!));
        setFeedbackSuccessKey('classes.successUpdated');
        closeForm();
      } catch {
        setFeedbackErrorKey('classes.error.generic');
      } finally {
        setFormSaving(false);
      }
    }
  }

  async function handleRotateJoinCode(classId: string) {
    if (!canManage) {
      return;
    }
    resetMessages();
    setBusyClassId(classId);
    try {
      const response = await fetch(`/api/teacher/classes/${classId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rotateJoinCode: true }),
      });
      const payload = (await response.json().catch(() => null)) as {
        class?: ClassItem;
        error?: string;
      } | null;

      if (!response.ok || !payload?.class) {
        setFeedbackErrorKey(mapClassApiErrorToMessageKey(payload?.error));
        return;
      }

      setClassList((prev) => upsertClass(prev, payload.class!));
      setFeedbackSuccessKey('classes.successRotated');
    } catch {
      setFeedbackErrorKey('classes.error.generic');
    } finally {
      setBusyClassId(null);
    }
  }

  async function handleToggleActive(item: ClassItem) {
    if (!canManage) {
      return;
    }
    resetMessages();
    setBusyClassId(item.id);
    try {
      const response = await fetch(`/api/teacher/classes/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      const payload = (await response.json().catch(() => null)) as {
        class?: ClassItem;
        error?: string;
      } | null;

      if (!response.ok || !payload?.class) {
        setFeedbackErrorKey(mapClassApiErrorToMessageKey(payload?.error));
        return;
      }

      setClassList((prev) => upsertClass(prev, payload.class!));
      setFeedbackSuccessKey('classes.successUpdated');
    } catch {
      setFeedbackErrorKey('classes.error.generic');
    } finally {
      setBusyClassId(null);
    }
  }

  async function handleAssignTeacher(classId: string) {
    if (!canManage) {
      return;
    }
    const teacherId = pendingTeacherByClass[classId];
    if (!teacherId) {
      return;
    }
    resetMessages();
    setBusyClassId(classId);
    try {
      const response = await fetch(`/api/teacher/classes/${classId}/teachers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teacherId }),
      });
      const payload = (await response.json().catch(() => null)) as {
        class?: ClassItem;
        error?: string;
      } | null;

      if (!response.ok || !payload?.class) {
        setFeedbackErrorKey(mapClassApiErrorToMessageKey(payload?.error));
        return;
      }

      setClassList((prev) => upsertClass(prev, payload.class!));
      setPendingTeacherByClass((prev) => ({ ...prev, [classId]: '' }));
      setFeedbackSuccessKey('classes.successTeacherAssigned');
    } catch {
      setFeedbackErrorKey('classes.error.generic');
    } finally {
      setBusyClassId(null);
    }
  }

  async function handleRemoveTeacher(classId: string, teacherId: string) {
    if (!canManage) {
      return;
    }
    resetMessages();
    setBusyClassId(classId);
    try {
      const response = await fetch(
        `/api/teacher/classes/${classId}/teachers?teacherId=${encodeURIComponent(teacherId)}`,
        { method: 'DELETE' },
      );
      const payload = (await response.json().catch(() => null)) as {
        class?: ClassItem;
        error?: string;
      } | null;

      if (!response.ok || !payload?.class) {
        setFeedbackErrorKey(mapClassApiErrorToMessageKey(payload?.error));
        return;
      }

      setClassList((prev) => upsertClass(prev, payload.class!));
      setFeedbackSuccessKey('classes.successTeacherRemoved');
    } catch {
      setFeedbackErrorKey('classes.error.generic');
    } finally {
      setBusyClassId(null);
    }
  }

  async function handleCopyJoinCode(item: ClassItem) {
    try {
      await navigator.clipboard?.writeText(item.joinCode);
      setCopiedClassId(item.id);
      setTimeout(() => {
        setCopiedClassId((prev) => (prev === item.id ? null : prev));
      }, 2000);
    } catch {}
  }

  function clearFilters() {
    setSearchQuery('');
    setCourseFilter('all');
    setStatusFilter('all');
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={canManage ? 'gold' : 'secondary'}>
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                {canManage
                  ? t('classes.scopeAdminBadge')
                  : t('classes.scopeTeacherBadge')}
              </Badge>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {t('classes.title')}
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
              {t('classes.subtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl border border-border bg-surface-subtle px-3.5 py-2 text-xs">
              <div
                data-testid="classes-total-count"
                className="font-semibold text-foreground"
              >
                {classList.length}
              </div>
              <div className="text-muted-foreground">
                {t('classes.statsTotal')}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-surface-subtle px-3.5 py-2 text-xs">
              <div
                data-testid="classes-active-count"
                className="font-semibold text-primary"
              >
                {activeCount}
              </div>
              <div className="text-muted-foreground">
                {t('classes.statsActive')}
              </div>
            </div>
            {canManage && (
              <Button
                type="button"
                onClick={openCreateForm}
                data-testid="create-class-open-button"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t('classes.createButton')}
              </Button>
            )}
          </div>
        </div>
      </section>

      {!canManage && (
        <div
          data-testid="teacher-scope-banner"
          className="flex items-start gap-3 rounded-xl border border-border bg-surface-subtle/70 p-4 text-xs text-muted-foreground"
        >
          <GraduationCap
            className="mt-0.5 h-4 w-4 shrink-0 text-primary"
            aria-hidden="true"
          />
          <p>{t('classes.teacherScopeNotice')}</p>
        </div>
      )}

      {feedbackErrorKey && (
        <div
          role="alert"
          data-testid="classes-feedback-error"
          className="rounded-xl border border-destructive/30 bg-destructive-bg p-3.5 text-sm text-destructive-text"
        >
          {t(feedbackErrorKey)}
        </div>
      )}

      {feedbackSuccessKey && (
        <div
          role="status"
          data-testid="classes-feedback-success"
          className="flex items-center gap-2 rounded-xl bg-success-bg p-3.5 text-sm text-success-text"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t(feedbackSuccessKey)}</span>
        </div>
      )}

      {/* Admin create/edit form */}
      {canManage && formMode !== 'closed' && (
        <section
          data-testid="class-form-panel"
          className="rounded-2xl border border-primary/30 bg-surface p-6 shadow-xs"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-foreground">
                {formMode === 'create'
                  ? t('classes.formCreateTitle')
                  : t('classes.formEditTitle')}
              </h2>
              <p className="text-xs text-muted-foreground">
                {t('classes.formDesc')}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={closeForm}
              data-testid="class-form-cancel"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              {t('classes.cancelButton')}
            </Button>
          </div>

          <form
            onSubmit={handleFormSubmit}
            className="mt-5 grid gap-4 md:grid-cols-2"
            noValidate
          >
            <div className="space-y-1.5">
              <Label htmlFor="class-course-id">{t('classes.fieldCourse')}</Label>
              <select
                id="class-course-id"
                name="courseId"
                value={courseId}
                onChange={(event) => setCourseId(event.target.value)}
                disabled={formSaving}
                className="flex h-10 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {locale === 'en' ? course.titleEn : course.titleVi} (
                    {course.slug.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="class-code">{t('classes.fieldCode')}</Label>
              <Input
                id="class-code"
                name="code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder={t('classes.fieldCodePlaceholder')}
                disabled={formSaving}
                required
              />
              <p className="text-[11px] text-muted-foreground">
                {t('classes.fieldCodeHint')}
              </p>
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="class-name">{t('classes.fieldName')}</Label>
              <Input
                id="class-name"
                name="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={t('classes.fieldNamePlaceholder')}
                disabled={formSaving}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="class-term">{t('classes.fieldTerm')}</Label>
              <Input
                id="class-term"
                name="term"
                value={term}
                onChange={(event) => setTerm(event.target.value)}
                placeholder={t('classes.fieldTermPlaceholder')}
                disabled={formSaving}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="class-quota">{t('classes.fieldQuota')}</Label>
              <Input
                id="class-quota"
                name="aiDailyQuota"
                type="number"
                min={0}
                max={MAX_AI_DAILY_QUOTA}
                value={aiDailyQuota}
                onChange={(event) => setAiDailyQuota(event.target.value)}
                disabled={formSaving}
              />
              <p className="text-[11px] text-muted-foreground">
                {t('classes.fieldQuotaHint')}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="class-join-code">
                {t('classes.fieldJoinCode')}
              </Label>
              <Input
                id="class-join-code"
                name="joinCode"
                value={joinCode}
                onChange={(event) => setJoinCode(event.target.value)}
                placeholder={t('classes.fieldJoinCodePlaceholder')}
                disabled={formSaving}
              />
              <p className="text-[11px] text-muted-foreground">
                {t('classes.fieldJoinCodeHint')}
              </p>
            </div>

            <div className="flex items-center gap-2 pt-6">
              <input
                id="class-is-active"
                type="checkbox"
                checked={isActive}
                onChange={(event) => setIsActive(event.target.checked)}
                disabled={formSaving}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              <Label htmlFor="class-is-active" className="cursor-pointer">
                {t('classes.fieldIsActive')}
              </Label>
            </div>

            {formMode === 'create' && availableTeachers.length > 0 && (
              <div className="space-y-2 md:col-span-2">
                <Label>{t('classes.fieldTeachers')}</Label>
                <div className="flex flex-wrap gap-2">
                  {availableTeachers.map((teacher) => {
                    const checked = selectedTeacherIds.includes(teacher.id);
                    return (
                      <label
                        key={teacher.id}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface-subtle px-3 py-1.5 text-xs text-foreground"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleInitialTeacher(teacher.id)}
                          disabled={formSaving}
                          className="h-3.5 w-3.5 rounded border-border accent-primary"
                        />
                        <span>{teacher.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center gap-3 md:col-span-2">
              <Button
                type="submit"
                disabled={formSaving}
                data-testid="class-form-submit"
              >
                {formSaving
                  ? t('classes.saving')
                  : formMode === 'create'
                    ? t('classes.submitCreate')
                    : t('classes.submitUpdate')}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={closeForm}
                disabled={formSaving}
              >
                {t('classes.cancelButton')}
              </Button>
            </div>
          </form>
        </section>
      )}

      {/* Search & Filters */}
      {classList.length > 0 && (
        <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 md:flex-row md:items-center">
          <div className="relative flex-1">
            <label htmlFor="classes-search" className="sr-only">
              {t('classes.searchLabel')}
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="classes-search"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={t('classes.searchPlaceholder')}
              data-testid="classes-search-input"
              className="pl-9"
            />
          </div>

          <select
            aria-label={t('classes.fieldCourse')}
            value={courseFilter}
            onChange={(event) => setCourseFilter(event.target.value)}
            data-testid="classes-course-filter"
            className="h-10 rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <option value="all">{t('classes.filterCourseAll')}</option>
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {locale === 'en' ? course.titleEn : course.titleVi}
              </option>
            ))}
          </select>

          <select
            aria-label={t('classes.filterStatusAll')}
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as StatusFilter)
            }
            data-testid="classes-status-filter"
            className="h-10 rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <option value="all">{t('classes.filterStatusAll')}</option>
            <option value="active">{t('classes.filterStatusActive')}</option>
            <option value="inactive">
              {t('classes.filterStatusInactive')}
            </option>
          </select>
        </section>
      )}

      {/* Class list or empty state */}
      {classList.length === 0 ? (
        <StateFeedback
          kind="empty"
          title={
            canManage
              ? t('classes.emptyAdminTitle')
              : t('classes.emptyTeacherTitle')
          }
          description={
            canManage
              ? t('classes.emptyAdminDesc')
              : t('classes.emptyTeacherDesc')
          }
          action={
            canManage ? (
              <Button type="button" onClick={openCreateForm}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t('classes.createButton')}
              </Button>
            ) : undefined
          }
        />
      ) : filteredClasses.length === 0 ? (
        <StateFeedback
          kind="empty"
          title={t('classes.emptyFilterTitle')}
          description={t('classes.emptyFilterDesc')}
          action={
            hasActiveFilters ? (
              <Button type="button" variant="outline" onClick={clearFilters}>
                {t('classes.clearFilters')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filteredClasses.map((item) => {
            const isBusy = busyClassId === item.id;
            const assignedIds = new Set(item.teachers.map((tr) => tr.id));
            const unassignedTeachers = availableTeachers.filter(
              (tr) => !assignedIds.has(tr.id),
            );
            const selectedPendingTeacher = pendingTeacherByClass[item.id] ?? '';

            return (
              <article
                key={item.id}
                data-testid={`class-card-${item.id}`}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-surface p-5 shadow-xs"
              >
                <div className="space-y-4">
                  {/* Top row */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="font-mono">
                          {item.code}
                        </Badge>
                        <Badge variant={item.isActive ? 'success' : 'secondary'}>
                          {item.isActive
                            ? t('classes.statusActive')
                            : t('classes.statusInactive')}
                        </Badge>
                      </div>
                      <h2 className="text-lg font-bold text-foreground">
                        {item.name}
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        {locale === 'en'
                          ? item.courseTitleEn
                          : item.courseTitleVi}{' '}
                        · {item.term ? item.term : t('classes.termEmpty')}
                      </p>
                    </div>

                    <div className="rounded-lg border border-border bg-surface-subtle px-3 py-1.5 text-right text-xs">
                      <div className="text-muted-foreground">
                        {t('classes.quotaLabel')}
                      </div>
                      <div className="font-semibold text-foreground">
                        {item.aiDailyQuota} {t('classes.quotaUnit')}
                      </div>
                    </div>
                  </div>

                  {/* Join code block */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent-gold/25 bg-accent-gold-bg/40 px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <KeyRound
                        className="h-4 w-4 text-accent-gold-text"
                        aria-hidden="true"
                      />
                      <div>
                        <div className="text-[11px] font-medium text-muted-foreground">
                          {t('classes.joinCodeLabel')}
                        </div>
                        <div
                          data-testid={`class-join-code-${item.id}`}
                          className="font-mono text-base font-bold tracking-wider text-foreground"
                        >
                          {item.joinCode}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleCopyJoinCode(item)}
                        data-testid={`copy-join-code-${item.id}`}
                      >
                        {copiedClassId === item.id ? (
                          <>
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            {t('classes.copiedJoinCode')}
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            {t('classes.copyJoinCode')}
                          </>
                        )}
                      </Button>
                      {canManage && (
                        <Button
                          type="button"
                          variant="gold"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => handleRotateJoinCode(item.id)}
                          data-testid={`rotate-join-code-${item.id}`}
                        >
                          <RefreshCw
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          {isBusy
                            ? t('classes.rotatingJoinCode')
                            : t('classes.rotateJoinCode')}
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Assigned teachers */}
                  <div
                    data-testid={`class-teachers-${item.id}`}
                    className="space-y-2.5"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Users
                        className="h-3.5 w-3.5 text-primary"
                        aria-hidden="true"
                      />
                      <span>{t('classes.teachersLabel')}</span>
                    </div>

                    {item.teachers.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        {t('classes.noTeachersAssigned')}
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {item.teachers.map((teacher) => (
                          <span
                            key={teacher.id}
                            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-subtle px-3 py-1 text-xs text-foreground"
                          >
                            <span className="font-medium">{teacher.name}</span>
                            {teacher.username && (
                              <span className="text-muted-foreground">
                                @{teacher.username}
                              </span>
                            )}
                            {canManage && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleRemoveTeacher(item.id, teacher.id)
                                }
                                aria-label={`${t('classes.removeTeacherAria')}: ${teacher.name}`}
                                data-testid={`remove-teacher-${item.id}-${teacher.id}`}
                                className="ml-0.5 rounded-full p-0.5 text-muted-foreground transition-colors hover:bg-destructive-bg hover:text-destructive-text"
                              >
                                <X className="h-3 w-3" aria-hidden="true" />
                              </button>
                            )}
                          </span>
                        ))}
                      </div>
                    )}

                    {canManage && unassignedTeachers.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <select
                          aria-label={t('classes.assignTeacherPlaceholder')}
                          value={selectedPendingTeacher}
                          onChange={(event) =>
                            setPendingTeacherByClass((prev) => ({
                              ...prev,
                              [item.id]: event.target.value,
                            }))
                          }
                          disabled={isBusy}
                          data-testid={`assign-teacher-select-${item.id}`}
                          className="h-9 flex-1 rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                        >
                          <option value="">
                            {t('classes.assignTeacherPlaceholder')}
                          </option>
                          {unassignedTeachers.map((teacher) => (
                            <option key={teacher.id} value={teacher.id}>
                              {teacher.name} ({teacher.email})
                            </option>
                          ))}
                        </select>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isBusy || !selectedPendingTeacher}
                          onClick={() => handleAssignTeacher(item.id)}
                          data-testid={`assign-teacher-submit-${item.id}`}
                        >
                          <UserPlus
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          {t('classes.assignTeacherButton')}
                        </Button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Card footer actions */}
                {canManage && (
                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => openEditForm(item)}
                      data-testid={`edit-class-${item.id}`}
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('classes.editButton')}
                    </Button>
                    <Button
                      type="button"
                      variant={item.isActive ? 'secondary' : 'default'}
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleToggleActive(item)}
                      data-testid={`toggle-active-${item.id}`}
                    >
                      {item.isActive
                        ? t('classes.deactivateButton')
                        : t('classes.activateButton')}
                    </Button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
