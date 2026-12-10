'use client';

import {
  AlertTriangle,
  BookMarked,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Link2,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { toast } from 'sonner';
import { LessonBulkImportDialog } from '@/components/admin/lesson-bulk-import-dialog';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { StateFeedback } from '@/components/ui/state-feedback';
import { LESSON_ACCESS_SCOPES, type LessonAccessScope } from '@/db/schema';
import {
  RESOURCE_TYPES,
  type CourseRecord,
  type CourseSlug,
  type ResourceType,
} from '@/lib/courses/catalog';
import type { MessageKey } from '@/lib/i18n/messages';
import type {
  LessonAccessClassOption,
  LessonAccessStudentOption,
  LessonRecord,
} from '@/lib/lessons/queries';
import {
  extractLessonApiErrorCode,
  isAllowedLessonTargetUrl,
  isInternalLessonUrl,
  isPlaceholderLegacyUrl,
  LESSON_SLUG_REGEX,
  mapLessonApiErrorToMessageKey,
  normalizeLessonSlug,
} from '@/lib/lessons/validation';

const FOCUS_RING_CLASS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

interface AdminLessonsClientProps {
  initialLessons: LessonRecord[];
  courses: CourseRecord[];
  classes: LessonAccessClassOption[];
  students: LessonAccessStudentOption[];
}

type StatusFilter = 'all' | 'active' | 'inactive' | 'placeholder';

function sortLessonRecords(
  list: readonly LessonRecord[],
  courseById: ReadonlyMap<string, CourseRecord>,
): LessonRecord[] {
  return [...list].sort((a, b) => {
    const courseOrderA = courseById.get(a.courseId)?.sortOrder ?? 999;
    const courseOrderB = courseById.get(b.courseId)?.sortOrder ?? 999;
    if (courseOrderA !== courseOrderB) {
      return courseOrderA - courseOrderB;
    }
    if (a.sortOrder !== b.sortOrder) {
      return a.sortOrder - b.sortOrder;
    }
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function AdminLessonsClient({
  initialLessons,
  courses,
  classes,
  students,
}: AdminLessonsClientProps) {
  const router = useRouter();
  const { locale, t } = useLanguage();

  const [lessonList, setLessonList] = useState<LessonRecord[]>(initialLessons);
  const [prevInitialLessons, setPrevInitialLessons] =
    useState<LessonRecord[]>(initialLessons);
  if (prevInitialLessons !== initialLessons) {
    setPrevInitialLessons(initialLessons);
    setLessonList(initialLessons);
  }

  const [searchQuery, setSearchQuery] = useState('');
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [scopeFilter, setScopeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [formMode, setFormMode] = useState<'closed' | 'create' | 'edit'>(
    'closed',
  );
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [courseId, setCourseId] = useState<string>(courses[0]?.id ?? '');
  const [type, setType] = useState<ResourceType>('lesson');
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [unit, setUnit] = useState('');
  const [url, setUrl] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [accessScope, setAccessScope] = useState<LessonAccessScope>('course');
  const [allowedCourseSlugs, setAllowedCourseSlugs] = useState<CourseSlug[]>(
    [],
  );
  const [allowedClassIds, setAllowedClassIds] = useState<string[]>([]);
  const [allowedUserIds, setAllowedUserIds] = useState<string[]>([]);
  const [classSearch, setClassSearch] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSaving, setFormSaving] = useState(false);

  const [bulkOpen, setBulkOpen] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [busyLessonId, setBusyLessonId] = useState<string | null>(null);

  const formPanelRef = useRef<HTMLElement | null>(null);
  const formHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const refreshSeqRef = useRef(0);

  useEffect(() => {
    if (formMode === 'closed') {
      return;
    }
    formPanelRef.current?.scrollIntoView?.({
      behavior: 'smooth',
      block: 'start',
    });
    formHeadingRef.current?.focus?.();
  }, [formMode, editingLessonId]);

  const courseById = useMemo(
    () => new Map(courses.map((course) => [course.id, course])),
    [courses],
  );
  const classById = useMemo(
    () => new Map(classes.map((cls) => [cls.id, cls])),
    [classes],
  );
  const studentById = useMemo(
    () => new Map(students.map((student) => [student.id, student])),
    [students],
  );
  const hiddenUserIds = useMemo(
    () => allowedUserIds.filter((id) => !studentById.has(id)),
    [allowedUserIds, studentById],
  );

  const stats = useMemo(() => {
    let publicCount = 0;
    let courseCount = 0;
    let restrictedCount = 0;
    let placeholderCount = 0;

    for (const item of lessonList) {
      if (item.accessScope === 'public') publicCount += 1;
      else if (item.accessScope === 'course') courseCount += 1;
      else restrictedCount += 1;
      if (isPlaceholderLegacyUrl(item.url)) {
        placeholderCount += 1;
      }
    }

    return {
      total: lessonList.length,
      publicCount,
      courseCount,
      restrictedCount,
      placeholderCount,
    };
  }, [lessonList]);

  const filteredLessons = useMemo(() => {
    const tokens = searchQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return lessonList.filter((item) => {
      if (courseFilter !== 'all' && item.courseSlug !== courseFilter) {
        return false;
      }
      if (typeFilter !== 'all' && item.type !== typeFilter) {
        return false;
      }
      if (scopeFilter !== 'all' && item.accessScope !== scopeFilter) {
        return false;
      }
      if (statusFilter === 'active' && !item.isActive) {
        return false;
      }
      if (statusFilter === 'inactive' && item.isActive) {
        return false;
      }
      if (statusFilter === 'placeholder' && !isPlaceholderLegacyUrl(item.url)) {
        return false;
      }
      if (tokens.length === 0) {
        return true;
      }
      const haystack = [
        item.title,
        item.slug,
        item.unit,
        item.url,
        item.description,
        item.courseSlug,
        item.type,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return tokens.every((token) => haystack.includes(token));
    });
  }, [
    lessonList,
    searchQuery,
    courseFilter,
    typeFilter,
    scopeFilter,
    statusFilter,
  ]);

  const filteredClassOptions = useMemo(() => {
    const q = classSearch.trim().toLowerCase();
    if (!q) return classes;
    return classes.filter(
      (cls) =>
        cls.code.toLowerCase().includes(q) ||
        cls.name.toLowerCase().includes(q) ||
        cls.courseSlug.toLowerCase().includes(q),
    );
  }, [classes, classSearch]);

  const filteredStudentOptions = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (stu) =>
        stu.name.toLowerCase().includes(q) ||
        (stu.username ?? '').toLowerCase().includes(q) ||
        (stu.studentCode ?? '').toLowerCase().includes(q) ||
        stu.email.toLowerCase().includes(q),
    );
  }, [students, studentSearch]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    courseFilter !== 'all' ||
    typeFilter !== 'all' ||
    scopeFilter !== 'all' ||
    statusFilter !== 'all';

  function resetFilters() {
    setSearchQuery('');
    setCourseFilter('all');
    setTypeFilter('all');
    setScopeFilter('all');
    setStatusFilter('all');
  }

  function openCreateForm() {
    if (formSaving) return;
    const defaultCourse = courses[0];
    const maxOrder = lessonList.reduce(
      (max, item) => Math.max(max, item.sortOrder),
      0,
    );
    setFormMode('create');
    setEditingLessonId(null);
    setCourseId(defaultCourse?.id ?? '');
    setType('lesson');
    setTitle('');
    setSlug('');
    setSlugTouched(false);
    setUnit('');
    setUrl('');
    setSortOrder(String(Math.min(maxOrder + 1, 10000)));
    setDescription('');
    setIsActive(true);
    setAccessScope('course');
    setAllowedCourseSlugs([]);
    setAllowedClassIds([]);
    setAllowedUserIds([]);
    setClassSearch('');
    setStudentSearch('');
    setFormError(null);
  }

  function openEditForm(lesson: LessonRecord) {
    if (formSaving) return;
    setFormMode('edit');
    setEditingLessonId(lesson.id);
    setCourseId(lesson.courseId);
    setType(lesson.type);
    setTitle(lesson.title);
    setSlug(lesson.slug);
    setSlugTouched(true);
    setUnit(lesson.unit ?? '');
    setUrl(lesson.url);
    setSortOrder(String(lesson.sortOrder));
    setDescription(lesson.description);
    setIsActive(lesson.isActive);
    setAccessScope(lesson.accessScope);
    setAllowedCourseSlugs(lesson.allowedCourseSlugs);
    setAllowedClassIds(lesson.allowedClassIds);
    setAllowedUserIds(lesson.allowedUserIds);
    setClassSearch('');
    setStudentSearch('');
    setFormError(null);
  }

  function closeForm(force = false) {
    if (!force && formSaving) return;
    setFormMode('closed');
    setEditingLessonId(null);
    setFormError(null);
  }

  const refreshLessonsFromApi = useCallback(async () => {
    const seq = ++refreshSeqRef.current;
    try {
      const response = await fetch('/api/admin/lessons', {
        cache: 'no-store',
      });
      if (seq !== refreshSeqRef.current) {
        return;
      }
      if (!response.ok) {
        router.refresh();
        return;
      }
      const payload = (await response.json().catch(() => null)) as {
        lessons?: LessonRecord[];
      } | null;
      if (seq !== refreshSeqRef.current) {
        return;
      }
      if (payload?.lessons) {
        setLessonList(payload.lessons);
      }
      router.refresh();
    } catch {
      if (seq === refreshSeqRef.current) {
        router.refresh();
      }
    }
  }, [router]);

  function toggleValue(
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    value: string,
  ) {
    setter((prev) =>
      prev.includes(value)
        ? prev.filter((item) => item !== value)
        : [...prev, value],
    );
  }

  function toggleCourseSlugValue(courseSlug: CourseSlug) {
    setAllowedCourseSlugs((prev) =>
      prev.includes(courseSlug)
        ? prev.filter((item) => item !== courseSlug)
        : [...prev, courseSlug],
    );
  }

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (formSaving) return;

    const cleanCourseId = courseId.trim();
    const cleanTitle = title.trim();
    const cleanSlug = normalizeLessonSlug(slug || cleanTitle);
    const cleanUrl = url.trim();
    const cleanUnit = unit.trim();
    const cleanDescription = description.trim();
    const trimmedOrder = sortOrder.trim();

    if (!cleanCourseId) {
      setFormError(t('admin.lessons.error.courseNotFound'));
      return;
    }
    if (cleanTitle.length < 2 || cleanTitle.length > 200) {
      setFormError(t('admin.lessons.error.invalidTitle'));
      return;
    }
    if (!LESSON_SLUG_REGEX.test(cleanSlug)) {
      setFormError(t('admin.lessons.error.invalidSlug'));
      return;
    }
    if (!isAllowedLessonTargetUrl(cleanUrl)) {
      setFormError(t('admin.lessons.error.invalidUrl'));
      return;
    }
    if (cleanUnit.length > 120) {
      setFormError(t('admin.lessons.error.invalidUnit'));
      return;
    }
    if (cleanDescription.length > 1000) {
      setFormError(t('admin.lessons.error.invalidDescription'));
      return;
    }

    const parsedOrder =
      trimmedOrder === '' ? 0 : Number.parseInt(trimmedOrder, 10);
    if (
      (trimmedOrder !== '' && !/^\d+$/.test(trimmedOrder)) ||
      !Number.isFinite(parsedOrder) ||
      parsedOrder < 0 ||
      parsedOrder > 10000
    ) {
      setFormError(t('admin.lessons.error.invalidSortOrder'));
      return;
    }

    setFormSaving(true);
    setFormError(null);

    const payloadBody = {
      courseId: cleanCourseId,
      slug: cleanSlug,
      type,
      title: cleanTitle,
      description: cleanDescription,
      unit: cleanUnit || null,
      url: cleanUrl,
      accessScope,
      allowedCourseSlugs: accessScope === 'course' ? allowedCourseSlugs : [],
      allowedClassIds: accessScope === 'public' ? [] : allowedClassIds,
      allowedUserIds: accessScope === 'public' ? [] : allowedUserIds,
      sortOrder: parsedOrder,
      isActive,
    };

    try {
      const isEdit = formMode === 'edit' && Boolean(editingLessonId);
      const targetUrl = isEdit
        ? `/api/admin/lessons/${encodeURIComponent(editingLessonId!)}`
        : '/api/admin/lessons';
      const method = isEdit ? 'PATCH' : 'POST';

      const response = await fetch(targetUrl, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadBody),
      });

      const payload = (await response.json().catch(() => null)) as {
        lesson?: LessonRecord;
        error?: string;
        issues?: Array<{ path?: string; message?: string }>;
      } | null;

      if (!response.ok || !payload?.lesson) {
        const message = t(
          mapLessonApiErrorToMessageKey(extractLessonApiErrorCode(payload)),
        );
        setFormError(message);
        toast.error(message);
        return;
      }

      const savedLesson = payload.lesson;
      setLessonList((prev) => {
        const exists = prev.some((item) => item.id === savedLesson.id);
        const next = exists
          ? prev.map((item) =>
              item.id === savedLesson.id ? savedLesson : item,
            )
          : [...prev, savedLesson];
        return sortLessonRecords(next, courseById);
      });
      toast.success(
        isEdit
          ? t('admin.lessons.updateSuccess')
          : t('admin.lessons.createSuccess'),
      );
      closeForm(true);
      router.refresh();
    } catch {
      const message = t('admin.lessons.error.generic');
      setFormError(message);
      toast.error(message);
    } finally {
      setFormSaving(false);
    }
  }

  async function handleToggleActive(lesson: LessonRecord) {
    if (busyLessonId || formSaving) return;
    setBusyLessonId(lesson.id);

    try {
      const response = await fetch(
        `/api/admin/lessons/${encodeURIComponent(lesson.id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isActive: !lesson.isActive }),
        },
      );
      const payload = (await response.json().catch(() => null)) as {
        lesson?: LessonRecord;
        error?: string;
        issues?: Array<{ path?: string; message?: string }>;
      } | null;

      if (!response.ok || !payload?.lesson) {
        toast.error(
          t(mapLessonApiErrorToMessageKey(extractLessonApiErrorCode(payload))),
        );
        return;
      }

      const updated = payload.lesson;
      setLessonList((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      if (editingLessonId === updated.id) {
        setIsActive(updated.isActive);
      }
      toast.success(t('admin.lessons.toggleSuccess'));
      router.refresh();
    } catch {
      toast.error(t('admin.lessons.error.generic'));
    } finally {
      setBusyLessonId(null);
    }
  }

  async function handleConfirmDelete(lessonId: string) {
    if (busyLessonId || formSaving) return;
    setBusyLessonId(lessonId);

    try {
      const response = await fetch(
        `/api/admin/lessons/${encodeURIComponent(lessonId)}`,
        {
          method: 'DELETE',
        },
      );
      const payload = (await response.json().catch(() => null)) as {
        deletedId?: string;
        error?: string;
        issues?: Array<{ path?: string; message?: string }>;
      } | null;

      if (!response.ok) {
        toast.error(
          t(mapLessonApiErrorToMessageKey(extractLessonApiErrorCode(payload))),
        );
        return;
      }

      setLessonList((prev) => prev.filter((item) => item.id !== lessonId));
      setPendingDeleteId(null);
      if (editingLessonId === lessonId) {
        closeForm(true);
      }
      toast.success(t('admin.lessons.deleteSuccess'));
      router.refresh();
    } catch {
      toast.error(t('admin.lessons.error.generic'));
    } finally {
      setBusyLessonId(null);
    }
  }

  return (
    <div className="space-y-6" data-testid="admin-lessons-page">
      {/* Header & stats */}
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <Badge variant="gold">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              {t('nav.group.admin')}
            </Badge>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {t('admin.lessons.title')}
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
              {t('admin.lessons.subtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/courses"
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-semibold text-foreground transition-colors hover:bg-surface-subtle ${FOCUS_RING_CLASS}`}
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('admin.lessons.openCoursesHub')}</span>
            </Link>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setBulkOpen(true)}
              data-testid="lesson-bulk-import-open"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('admin.lessons.bulkImportButton')}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={formSaving}
              onClick={openCreateForm}
              data-testid="lesson-create-open"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('admin.lessons.createButton')}</span>
            </Button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-border pt-5 sm:grid-cols-5">
          <div className="rounded-xl bg-surface-subtle px-3.5 py-2.5">
            <div
              className="text-lg font-bold text-foreground"
              data-testid="lessons-stat-total"
            >
              {stats.total}
            </div>
            <div className="text-xs text-muted-foreground">
              {t('admin.lessons.statsTotal')}
            </div>
          </div>
          <div className="rounded-xl bg-surface-subtle px-3.5 py-2.5">
            <div
              className="text-lg font-bold text-success-text"
              data-testid="lessons-stat-public"
            >
              {stats.publicCount}
            </div>
            <div className="text-xs text-muted-foreground">
              {t('admin.lessons.statsPublic')}
            </div>
          </div>
          <div className="rounded-xl bg-surface-subtle px-3.5 py-2.5">
            <div
              className="text-lg font-bold text-primary"
              data-testid="lessons-stat-course"
            >
              {stats.courseCount}
            </div>
            <div className="text-xs text-muted-foreground">
              {t('admin.lessons.statsCourse')}
            </div>
          </div>
          <div className="rounded-xl bg-surface-subtle px-3.5 py-2.5">
            <div
              className="text-lg font-bold text-accent-gold-text"
              data-testid="lessons-stat-restricted"
            >
              {stats.restrictedCount}
            </div>
            <div className="text-xs text-muted-foreground">
              {t('admin.lessons.statsRestricted')}
            </div>
          </div>
          <div className="col-span-2 rounded-xl bg-surface-subtle px-3.5 py-2.5 sm:col-span-1">
            <div
              className="text-lg font-bold text-foreground"
              data-testid="lessons-stat-placeholder"
            >
              {stats.placeholderCount}
            </div>
            <div className="text-xs text-muted-foreground">
              {t('admin.lessons.statsPlaceholder')}
            </div>
          </div>
        </div>
      </section>

      {/* Placeholder warning */}
      {stats.placeholderCount > 0 && (
        <section
          data-testid="lessons-placeholder-banner"
          className="flex flex-col justify-between gap-3 rounded-xl border border-accent-gold/35 bg-accent-gold-bg p-4 shadow-xs sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-accent-gold-text"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-accent-gold-text">
                {t('admin.lessons.placeholderAlertTitle')} (
                {stats.placeholderCount})
              </p>
              <p className="text-xs leading-relaxed text-foreground/85">
                {t('admin.lessons.placeholderAlertDesc')}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setStatusFilter((prev) =>
                prev === 'placeholder' ? 'all' : 'placeholder',
              )
            }
            data-testid="lessons-filter-placeholder-btn"
          >
            {t('admin.lessons.filterPlaceholderOnly')}
          </Button>
        </section>
      )}

      {/* Create / Edit + Access Control Panel */}
      {formMode !== 'closed' && (
        <section
          ref={formPanelRef}
          data-testid="lesson-form-panel"
          className="rounded-2xl border border-primary/40 bg-surface p-6 shadow-sm"
        >
          <div className="mb-4 flex items-center justify-between gap-2 border-b border-border pb-3">
            <h2
              ref={formHeadingRef}
              tabIndex={-1}
              className="text-lg font-bold text-foreground focus:outline-none"
            >
              {formMode === 'edit'
                ? t('admin.lessons.formEditTitle')
                : t('admin.lessons.formCreateTitle')}
            </h2>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={formSaving}
              onClick={() => closeForm()}
            >
              {t('admin.lessons.cancel')}
            </Button>
          </div>

          <form onSubmit={handleFormSubmit} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="lesson-course-id">
                  {t('admin.lessons.fieldCourse')}
                </Label>
                <select
                  id="lesson-course-id"
                  value={courseId}
                  onChange={(event) => setCourseId(event.target.value)}
                  data-testid="lesson-form-course"
                  className={`h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground ${FOCUS_RING_CLASS}`}
                >
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {locale === 'en' ? course.titleEn : course.titleVi}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lesson-type">
                  {t('admin.lessons.fieldType')}
                </Label>
                <select
                  id="lesson-type"
                  value={type}
                  onChange={(event) =>
                    setType(event.target.value as ResourceType)
                  }
                  data-testid="lesson-form-type"
                  className={`h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground ${FOCUS_RING_CLASS}`}
                >
                  {RESOURCE_TYPES.map((itemType) => (
                    <option key={itemType} value={itemType}>
                      {t(`courses.type.${itemType}` as MessageKey)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lesson-sort-order">
                  {t('admin.lessons.fieldSortOrder')}
                </Label>
                <Input
                  id="lesson-sort-order"
                  type="number"
                  min={0}
                  max={10000}
                  value={sortOrder}
                  onChange={(event) => setSortOrder(event.target.value)}
                  data-testid="lesson-form-sort-order"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="lesson-title">
                  {t('admin.lessons.fieldTitle')}
                </Label>
                <Input
                  id="lesson-title"
                  required
                  maxLength={200}
                  value={title}
                  onChange={(event) => {
                    const nextTitle = event.target.value;
                    setTitle(nextTitle);
                    if (!slugTouched) {
                      setSlug(normalizeLessonSlug(nextTitle));
                    }
                  }}
                  placeholder="Unit 5 · Environment & Technology"
                  data-testid="lesson-form-title"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lesson-slug">
                  {t('admin.lessons.fieldSlug')}
                </Label>
                <Input
                  id="lesson-slug"
                  required
                  maxLength={120}
                  value={slug}
                  onChange={(event) => {
                    setSlugTouched(true);
                    setSlug(event.target.value);
                  }}
                  placeholder="ck1-unit-5-environment"
                  data-testid="lesson-form-slug"
                  className="font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lesson-unit">
                  {t('admin.lessons.fieldUnit')}
                </Label>
                <Input
                  id="lesson-unit"
                  maxLength={120}
                  value={unit}
                  onChange={(event) => setUnit(event.target.value)}
                  placeholder="Unit 5 · Environment"
                  data-testid="lesson-form-unit"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="lesson-url">
                  {t('admin.lessons.fieldUrl')}
                </Label>
                <Input
                  id="lesson-url"
                  required
                  maxLength={2048}
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  placeholder={
                    locale === 'en'
                      ? 'https://... or /writing/guides/...'
                      : 'https://... hoặc /writing/guides/...'
                  }
                  data-testid="lesson-form-url"
                  className="font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-3">
                <Label htmlFor="lesson-description">
                  {t('admin.lessons.fieldDescription')}
                </Label>
                <Input
                  id="lesson-description"
                  maxLength={1000}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  data-testid="lesson-form-description"
                />
              </div>
            </div>

            {/* Access Scope & Permissions */}
            <div className="space-y-4 rounded-xl border border-border bg-surface-subtle/40 p-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="lesson-access-scope">
                    {t('admin.lessons.fieldAccessScope')}
                  </Label>
                  <select
                    id="lesson-access-scope"
                    value={accessScope}
                    onChange={(event) =>
                      setAccessScope(event.target.value as LessonAccessScope)
                    }
                    data-testid="lesson-form-access-scope"
                    className={`h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground ${FOCUS_RING_CLASS}`}
                  >
                    {LESSON_ACCESS_SCOPES.map((scope) => (
                      <option key={scope} value={scope}>
                        {t(`admin.lessons.scope.${scope}` as MessageKey)}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-muted-foreground">
                    {t(`admin.lessons.scopeHint.${accessScope}` as MessageKey)}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-5">
                  <input
                    id="lesson-is-active"
                    type="checkbox"
                    checked={isActive}
                    onChange={(event) => setIsActive(event.target.checked)}
                    data-testid="lesson-form-active"
                    className="h-4 w-4 rounded border-border"
                  />
                  <Label htmlFor="lesson-is-active">
                    {t('admin.lessons.fieldActive')}
                  </Label>
                </div>
              </div>

              {accessScope === 'course' && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-foreground">
                    {t('admin.lessons.fieldAllowedCourses')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {courses.map((course) => (
                      <label
                        key={course.id}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs hover:bg-surface-subtle"
                      >
                        <input
                          type="checkbox"
                          checked={allowedCourseSlugs.includes(course.slug)}
                          onChange={() => toggleCourseSlugValue(course.slug)}
                        />
                        <span className="font-semibold">
                          {course.slug.toUpperCase()}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {accessScope !== 'public' && (
                <div className="grid gap-4 md:grid-cols-2">
                  {/* Classes grant */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Label className="text-xs font-semibold">
                        {t('admin.lessons.fieldAllowedClasses')} (
                        {allowedClassIds.length})
                      </Label>
                    </div>
                    <Input
                      value={classSearch}
                      onChange={(event) => setClassSearch(event.target.value)}
                      placeholder={t('admin.lessons.filterClassesPlaceholder')}
                      aria-label={t('admin.lessons.filterClassesPlaceholder')}
                      className="h-8 text-xs"
                    />
                    <div className="max-h-44 space-y-1 overflow-y-auto rounded-lg border border-border bg-surface p-2">
                      {filteredClassOptions.length === 0 ? (
                        <p className="px-2 py-1 text-xs text-muted-foreground">
                          {t('admin.lessons.noClassesOption')}
                        </p>
                      ) : (
                        filteredClassOptions.map((cls) => (
                          <label
                            key={cls.id}
                            data-testid={`lesson-grant-class-${cls.code}`}
                            className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-surface-subtle"
                          >
                            <input
                              type="checkbox"
                              checked={allowedClassIds.includes(cls.id)}
                              onChange={() =>
                                toggleValue(setAllowedClassIds, cls.id)
                              }
                            />
                            <Badge variant="outline" className="font-mono">
                              {cls.code}
                            </Badge>
                            <span className="truncate text-foreground">
                              {cls.name}
                            </span>
                          </label>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Students grant */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Label className="text-xs font-semibold">
                        {t('admin.lessons.fieldAllowedStudents')} (
                        {allowedUserIds.length})
                      </Label>
                    </div>
                    <Input
                      value={studentSearch}
                      onChange={(event) => setStudentSearch(event.target.value)}
                      placeholder={t('admin.lessons.filterStudentsPlaceholder')}
                      aria-label={t('admin.lessons.filterStudentsPlaceholder')}
                      className="h-8 text-xs"
                    />
                    <div className="max-h-44 space-y-1 overflow-y-auto rounded-lg border border-border bg-surface p-2">
                      {hiddenUserIds.map((hiddenId) => (
                        <label
                          key={hiddenId}
                          data-testid={`lesson-grant-hidden-student-${hiddenId}`}
                          className="flex cursor-pointer items-center gap-2 rounded bg-surface-subtle/60 px-2 py-1 text-xs hover:bg-surface-subtle"
                        >
                          <input
                            type="checkbox"
                            checked
                            onChange={() =>
                              toggleValue(setAllowedUserIds, hiddenId)
                            }
                          />
                          <span className="font-mono text-foreground">
                            {hiddenId}
                          </span>
                          <span className="text-muted-foreground">
                            {locale === 'en'
                              ? '(inactive / unavailable)'
                              : '(đã khóa / không khả dụng)'}
                          </span>
                        </label>
                      ))}
                      {filteredStudentOptions.length === 0 &&
                      hiddenUserIds.length === 0 ? (
                        <p className="px-2 py-1 text-xs text-muted-foreground">
                          {t('admin.lessons.noStudentsOption')}
                        </p>
                      ) : (
                        filteredStudentOptions.map((stu) => (
                          <label
                            key={stu.id}
                            data-testid={`lesson-grant-student-${stu.username ?? stu.id}`}
                            className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-surface-subtle"
                          >
                            <input
                              type="checkbox"
                              checked={allowedUserIds.includes(stu.id)}
                              onChange={() =>
                                toggleValue(setAllowedUserIds, stu.id)
                              }
                            />
                            <span className="font-medium text-foreground">
                              {stu.name}
                            </span>
                            <span className="truncate font-mono text-muted-foreground">
                              {stu.username ? `@${stu.username}` : stu.email}
                            </span>
                          </label>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {formError && (
              <div
                role="alert"
                data-testid="lesson-form-error"
                className="flex items-start gap-2 rounded-xl border border-destructive-border bg-destructive-bg p-3 text-xs text-destructive-text"
              >
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={formSaving}
                onClick={() => closeForm()}
              >
                {t('admin.lessons.cancel')}
              </Button>
              <Button
                type="submit"
                disabled={formSaving}
                data-testid="lesson-form-submit"
              >
                {formSaving
                  ? t('admin.lessons.saving')
                  : formMode === 'edit'
                    ? t('admin.lessons.saveUpdate')
                    : t('admin.lessons.saveCreate')}
              </Button>
            </div>
          </form>
        </section>
      )}

      {/* Search & Filters */}
      <section className="space-y-3 rounded-xl border border-border bg-surface p-4">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={t('admin.lessons.searchPlaceholder')}
              aria-label={t('admin.lessons.searchPlaceholder')}
              data-testid="lessons-search-input"
              className="pl-9"
            />
          </div>

          <select
            value={courseFilter}
            onChange={(event) => setCourseFilter(event.target.value)}
            aria-label={t('admin.lessons.allCourses')}
            data-testid="lessons-filter-course"
            className={`h-10 rounded-lg border border-border bg-surface px-3 text-xs text-foreground ${FOCUS_RING_CLASS}`}
          >
            <option value="all">{t('admin.lessons.allCourses')}</option>
            {courses.map((course) => (
              <option key={course.id} value={course.slug}>
                {locale === 'en' ? course.titleEn : course.titleVi}
              </option>
            ))}
          </select>

          <select
            value={scopeFilter}
            onChange={(event) => setScopeFilter(event.target.value)}
            aria-label={t('admin.lessons.allScopes')}
            data-testid="lessons-filter-scope"
            className={`h-10 rounded-lg border border-border bg-surface px-3 text-xs text-foreground ${FOCUS_RING_CLASS}`}
          >
            <option value="all">{t('admin.lessons.allScopes')}</option>
            {LESSON_ACCESS_SCOPES.map((scope) => (
              <option key={scope} value={scope}>
                {t(`admin.lessons.scope.${scope}` as MessageKey)}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as StatusFilter)
            }
            aria-label={t('admin.lessons.allStatuses')}
            data-testid="lessons-filter-status"
            className={`h-10 rounded-lg border border-border bg-surface px-3 text-xs text-foreground ${FOCUS_RING_CLASS}`}
          >
            <option value="all">{t('admin.lessons.allStatuses')}</option>
            <option value="active">{t('admin.lessons.statusActive')}</option>
            <option value="inactive">
              {t('admin.lessons.statusInactive')}
            </option>
            <option value="placeholder">
              {t('admin.lessons.statusPlaceholder')}
            </option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
              aria-label={t('admin.lessons.allTypes')}
              data-testid="lessons-filter-type"
              className={`h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground ${FOCUS_RING_CLASS}`}
            >
              <option value="all">{t('admin.lessons.allTypes')}</option>
              {RESOURCE_TYPES.map((itemType) => (
                <option key={itemType} value={itemType}>
                  {t(`courses.type.${itemType}` as MessageKey)}
                </option>
              ))}
            </select>
            <span data-testid="lessons-results-count">
              {t('courses.resultsSummaryPrefix')}:{' '}
              <strong className="text-foreground">
                {filteredLessons.length}
              </strong>{' '}
              / {lessonList.length}
            </span>
          </div>
          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetFilters}
              data-testid="lessons-clear-filters"
            >
              {t('admin.lessons.clearFilters')}
            </Button>
          )}
        </div>
      </section>

      {/* Lessons list */}
      {filteredLessons.length === 0 ? (
        <StateFeedback
          kind="empty"
          title={t('admin.lessons.emptyTitle')}
          description={t('admin.lessons.emptyDesc')}
          action={
            hasActiveFilters ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={resetFilters}
              >
                {t('admin.lessons.clearFilters')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3" data-testid="admin-lessons-list">
          {filteredLessons.map((lesson) => {
            const course = courseById.get(lesson.courseId);
            const courseLabel = course
              ? locale === 'en'
                ? course.titleEn
                : course.titleVi
              : lesson.courseSlug.toUpperCase();
            const isInternal = isInternalLessonUrl(lesson.url);
            const isPlaceholder = isPlaceholderLegacyUrl(lesson.url);
            const isConfirmingDelete = pendingDeleteId === lesson.id;
            const visibleLinkedCourses =
              lesson.accessScope === 'course' ? lesson.allowedCourseSlugs : [];

            return (
              <article
                key={lesson.id}
                data-testid={`admin-lesson-row-${lesson.id}`}
                className="rounded-xl border border-border bg-surface p-4 transition-colors hover:border-primary/40"
              >
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="secondary">
                        {lesson.courseSlug.toUpperCase()}
                      </Badge>
                      <Badge variant="outline">
                        {t(`courses.type.${lesson.type}` as MessageKey)}
                      </Badge>
                      <Badge
                        variant={
                          lesson.accessScope === 'public'
                            ? 'success'
                            : lesson.accessScope === 'restricted'
                              ? 'gold'
                              : 'secondary'
                        }
                      >
                        {lesson.accessScope === 'public' ? (
                          <Globe className="h-3 w-3" aria-hidden="true" />
                        ) : lesson.accessScope === 'restricted' ? (
                          <Lock className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <BookMarked className="h-3 w-3" aria-hidden="true" />
                        )}
                        {t(
                          `admin.lessons.scope.${lesson.accessScope}` as MessageKey,
                        )}
                      </Badge>
                      {!lesson.isActive && (
                        <Badge variant="destructive">
                          {t('admin.lessons.statusInactive')}
                        </Badge>
                      )}
                      {isInternal ? (
                        <Badge variant="success">
                          {t('admin.lessons.urlKind.internal')}
                        </Badge>
                      ) : isPlaceholder ? (
                        <Badge variant="gold">
                          {t('admin.lessons.urlKind.placeholder')}
                        </Badge>
                      ) : (
                        <Badge variant="outline">
                          {t('admin.lessons.urlKind.external')}
                        </Badge>
                      )}
                    </div>

                    <div>
                      <p className="text-xs text-muted-foreground">
                        {courseLabel}
                        {lesson.unit ? ` · ${lesson.unit}` : ''} ·{' '}
                        <span className="font-mono">{lesson.slug}</span>
                      </p>
                      <h3 className="mt-0.5 text-base font-semibold text-foreground">
                        {lesson.title}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Link2
                        className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <span
                        title={lesson.url}
                        className="truncate font-mono text-primary"
                        data-testid={`admin-lesson-url-${lesson.id}`}
                      >
                        {lesson.url}
                      </span>
                    </div>

                    {lesson.accessScope !== 'public' &&
                      (lesson.allowedClassIds.length > 0 ||
                        lesson.allowedUserIds.length > 0 ||
                        visibleLinkedCourses.length > 0) && (
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <Users className="h-3.5 w-3.5" aria-hidden="true" />
                          {lesson.allowedClassIds.length > 0 && (
                            <Badge
                              variant="outline"
                              className="max-w-full whitespace-normal break-words"
                            >
                              {lesson.allowedClassIds.length}{' '}
                              {t('admin.lessons.countClasses')}:{' '}
                              {lesson.allowedClassIds
                                .map((id) => classById.get(id)?.code ?? id)
                                .join(', ')}
                            </Badge>
                          )}
                          {lesson.allowedUserIds.length > 0 && (
                            <Badge
                              variant="outline"
                              className="max-w-full whitespace-normal break-words"
                            >
                              {lesson.allowedUserIds.length}{' '}
                              {t('admin.lessons.countStudents')}:{' '}
                              {lesson.allowedUserIds
                                .map((id) => {
                                  const student = studentById.get(id);
                                  if (!student) return id;
                                  return student.username
                                    ? `${student.name} (@${student.username})`
                                    : student.name;
                                })
                                .join(', ')}
                            </Badge>
                          )}
                          {visibleLinkedCourses.length > 0 && (
                            <Badge variant="outline">
                              {visibleLinkedCourses
                                .map((s) => s.toUpperCase())
                                .join(', ')}
                            </Badge>
                          )}
                        </div>
                      )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={Boolean(busyLessonId) || formSaving}
                      onClick={() => openEditForm(lesson)}
                      data-testid={`lesson-edit-${lesson.id}`}
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('admin.lessons.editAction')}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={Boolean(busyLessonId) || formSaving}
                      onClick={() => handleToggleActive(lesson)}
                      data-testid={`lesson-toggle-${lesson.id}`}
                    >
                      {lesson.isActive ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{t('admin.lessons.hideAction')}</span>
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{t('admin.lessons.showAction')}</span>
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={Boolean(busyLessonId) || formSaving}
                      onClick={() =>
                        setPendingDeleteId((prev) =>
                          prev === lesson.id ? null : lesson.id,
                        )
                      }
                      data-testid={`lesson-delete-${lesson.id}`}
                    >
                      <Trash2
                        className="h-3.5 w-3.5 text-destructive-text"
                        aria-hidden="true"
                      />
                      <span>{t('admin.lessons.deleteAction')}</span>
                    </Button>
                  </div>
                </div>

                {isConfirmingDelete && (
                  <div
                    role="alertdialog"
                    aria-label={t('admin.lessons.deleteConfirmPrompt')}
                    data-testid={`lesson-delete-confirm-box-${lesson.id}`}
                    className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive-border bg-destructive-bg px-3 py-2 text-xs text-destructive-text"
                  >
                    <span className="font-medium">
                      {t('admin.lessons.deleteConfirmPrompt')}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={Boolean(busyLessonId) || formSaving}
                        onClick={() => setPendingDeleteId(null)}
                      >
                        {t('admin.lessons.cancel')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        disabled={Boolean(busyLessonId) || formSaving}
                        onClick={() => handleConfirmDelete(lesson.id)}
                        data-testid={`lesson-delete-confirm-${lesson.id}`}
                      >
                        {t('admin.lessons.deleteConfirmButton')}
                      </Button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {bulkOpen && (
        <LessonBulkImportDialog
          courses={courses}
          classes={classes}
          students={students}
          onClose={() => setBulkOpen(false)}
          onImported={() => {
            void refreshLessonsFromApi();
          }}
        />
      )}
    </div>
  );
}
