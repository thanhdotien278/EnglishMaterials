'use client';

import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Edit3,
  FileText,
  Filter,
  Lock,
  LockOpen,
  Plus,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { useLanguage } from '@/components/providers/language-provider';
import {
  formatResultDate,
  formatScoreValue,
  getModuleTypeLabel,
} from '@/components/results/formatters';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { StateFeedback } from '@/components/ui/state-feedback';
import type { AssignmentStatus } from '@/db/schema';
import type { ClassItem } from '@/lib/classes/queries';
import {
  createAssignmentSchema,
  filterGradingQueue,
  findNextUngradedSubmission,
  mapAssignmentApiErrorToMessageKey,
  QUEUE_SUBMISSION_STATUSES,
  sortGradingQueue,
  summarizeGradingQueue,
  updateAssignmentSchema,
  type GradingQueueFilters,
  type GradingQueueItem,
  type QueueSubmissionStatus,
  type TeacherAssignmentItem,
  type TeacherRubricOption,
} from '@/lib/grading/queue';
import {
  mapGradingWorkspaceErrorToMessageKey,
  type BatchReleaseResponseData,
} from '@/lib/grading/workspace';
import type { MessageKey } from '@/lib/i18n/messages';
import { cn } from '@/lib/utils';

interface TeacherGradingClientProps {
  initialClasses: ClassItem[];
  rubrics: TeacherRubricOption[];
  initialAssignments: TeacherAssignmentItem[];
  initialSubmissions: GradingQueueItem[];
  initialFilters?: Partial<GradingQueueFilters>;
}

type AssignmentFormField =
  | 'classId'
  | 'rubricId'
  | 'title'
  | 'prompt'
  | 'timeLimitMinutes'
  | 'maxAttempts'
  | 'blockPaste';

function sortAssignments(
  list: TeacherAssignmentItem[],
): TeacherAssignmentItem[] {
  return [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function upsertAssignment(
  list: TeacherAssignmentItem[],
  nextItem: TeacherAssignmentItem,
): TeacherAssignmentItem[] {
  const exists = list.some((item) => item.id === nextItem.id);
  const updated = exists
    ? list.map((item) => (item.id === nextItem.id ? nextItem : item))
    : [nextItem, ...list];
  return sortAssignments(updated);
}

function mapAssignmentValidationIssue(issue?: {
  message?: string;
}): {
  field: AssignmentFormField | null;
  messageKey: MessageKey;
} {
  switch (issue?.message) {
    case 'CLASS_REQUIRED':
    case 'CLASS_NOT_FOUND':
      return { field: 'classId', messageKey: 'grading.error.classNotFound' };
    case 'RUBRIC_REQUIRED':
    case 'RUBRIC_NOT_FOUND':
      return { field: 'rubricId', messageKey: 'grading.error.rubricNotFound' };
    case 'INVALID_ASSIGNMENT_TITLE':
      return { field: 'title', messageKey: 'grading.error.invalidTitle' };
    case 'INVALID_TIME_LIMIT':
      return {
        field: 'timeLimitMinutes',
        messageKey: 'grading.error.invalidTimeLimit',
      };
    case 'INVALID_MAX_ATTEMPTS':
      return {
        field: 'maxAttempts',
        messageKey: 'grading.error.invalidMaxAttempts',
      };
    case 'BLOCK_PASTE_REQUIRES_STRICT_MODE':
      return {
        field: 'blockPaste',
        messageKey: 'grading.error.blockPasteRequiresStrict',
      };
    case 'INVALID_WORD_RANGE':
      return { field: null, messageKey: 'grading.error.invalidWordRange' };
    default:
      return { field: null, messageKey: 'grading.error.validation' };
  }
}

function getAssignmentStatusBadge(
  status: AssignmentStatus,
  t: (key: MessageKey) => string,
): { variant: 'success' | 'gold' | 'secondary'; label: string } {
  switch (status) {
    case 'open':
      return { variant: 'success', label: t('grading.assignmentStatusOpen') };
    case 'closed':
      return {
        variant: 'secondary',
        label: t('grading.assignmentStatusClosed'),
      };
    default:
      return { variant: 'gold', label: t('grading.assignmentStatusDraft') };
  }
}

function getSubmissionStatusBadge(
  status: QueueSubmissionStatus,
  t: (key: MessageKey) => string,
): {
  variant: 'gold' | 'secondary' | 'default' | 'success';
  label: string;
} {
  switch (status) {
    case 'submitted':
      return { variant: 'gold', label: t('grading.statusSubmitted') };
    case 'ai_graded':
      return { variant: 'default', label: t('grading.statusAiGraded') };
    case 'teacher_reviewed':
      return {
        variant: 'secondary',
        label: t('grading.statusTeacherReviewed'),
      };
    case 'released':
      return { variant: 'success', label: t('grading.statusReleased') };
  }
}

async function requestAssignmentMutation(
  url: string,
  init: RequestInit,
): Promise<
  | { ok: true; assignment: TeacherAssignmentItem }
  | { ok: false; errorKey: MessageKey }
> {
  try {
    const response = await fetch(url, init);
    const payload = (await response.json().catch(() => null)) as {
      assignment?: TeacherAssignmentItem;
      error?: string;
    } | null;

    if (!response.ok || !payload?.assignment) {
      return {
        ok: false,
        errorKey: mapAssignmentApiErrorToMessageKey(payload?.error),
      };
    }

    return { ok: true, assignment: payload.assignment };
  } catch {
    return { ok: false, errorKey: 'grading.error.generic' };
  }
}

export function TeacherGradingClient({
  initialClasses,
  rubrics,
  initialAssignments,
  initialSubmissions,
  initialFilters,
}: TeacherGradingClientProps) {
  const { locale, t } = useLanguage();
  const router = useRouter();

  const [assignmentsList, setAssignmentsList] = useState<
    TeacherAssignmentItem[]
  >(() => sortAssignments(initialAssignments));

  useEffect(() => {
    setAssignmentsList(sortAssignments(initialAssignments));
  }, [initialAssignments]);

  const [submissionsList, setSubmissionsList] = useState<GradingQueueItem[]>(
    () => sortGradingQueue(initialSubmissions),
  );

  useEffect(() => {
    setSubmissionsList(sortGradingQueue(initialSubmissions));
  }, [initialSubmissions]);

  const [classFilter, setClassFilter] = useState<string>(
    initialFilters?.classId || 'all',
  );
  const [assignmentFilter, setAssignmentFilter] = useState<string>(
    initialFilters?.assignmentId || 'all',
  );
  const [statusFilter, setStatusFilter] = useState<
    'all' | QueueSubmissionStatus
  >(initialFilters?.status || 'all');
  const [flaggedOnly, setFlaggedOnly] = useState<boolean>(
    Boolean(initialFilters?.flaggedOnly),
  );

  const [formMode, setFormMode] = useState<'closed' | 'create' | 'edit'>(
    'closed',
  );
  const [editingAssignmentId, setEditingAssignmentId] = useState<string | null>(
    null,
  );
  const [formClassId, setFormClassId] = useState<string>(
    initialClasses[0]?.id ?? '',
  );
  const [formRubricId, setFormRubricId] = useState<string>(
    rubrics[0]?.id ?? '',
  );
  const [formTitle, setFormTitle] = useState('');
  const [formPrompt, setFormPrompt] = useState('');
  const [formInstructions, setFormInstructions] = useState('');
  const [formTimeLimitMinutes, setFormTimeLimitMinutes] = useState('');
  const [formStatus, setFormStatus] = useState<AssignmentStatus>('open');
  const [formAllowRevision, setFormAllowRevision] = useState(false);
  const [formMaxAttempts, setFormMaxAttempts] = useState('2');
  const [formStrictMode, setFormStrictMode] = useState(false);
  const [formBlockPaste, setFormBlockPaste] = useState(false);

  const [formErrorKey, setFormErrorKey] = useState<MessageKey | null>(null);
  const [invalidField, setInvalidField] = useState<AssignmentFormField | null>(
    null,
  );
  const [isSavingForm, setIsSavingForm] = useState(false);
  const [togglingAssignmentId, setTogglingAssignmentId] = useState<
    string | null
  >(null);
  const [confirmBatchRelease, setConfirmBatchRelease] = useState(false);
  const [isBatchReleasing, setIsBatchReleasing] = useState(false);

  const visibleAssignments = useMemo(() => {
    if (classFilter === 'all') {
      return assignmentsList;
    }
    return assignmentsList.filter((item) => item.classId === classFilter);
  }, [assignmentsList, classFilter]);

  const classScopedSubmissions = useMemo(() => {
    if (classFilter === 'all') {
      return submissionsList;
    }
    return submissionsList.filter((item) => item.classId === classFilter);
  }, [submissionsList, classFilter]);

  const classScopedSummary = useMemo(
    () => summarizeGradingQueue(classScopedSubmissions),
    [classScopedSubmissions],
  );

  const filteredSubmissions = useMemo(
    () =>
      filterGradingQueue(submissionsList, {
        classId: classFilter,
        assignmentId: assignmentFilter,
        status: statusFilter,
        flaggedOnly,
      }),
    [submissionsList, classFilter, assignmentFilter, statusFilter, flaggedOnly],
  );

  const nextUngraded = useMemo(
    () => findNextUngradedSubmission(filteredSubmissions),
    [filteredSubmissions],
  );

  const hasActiveFilters =
    classFilter !== 'all' ||
    assignmentFilter !== 'all' ||
    statusFilter !== 'all' ||
    flaggedOnly;

  const effectiveBatchClassId =
    classFilter !== 'all'
      ? classFilter
      : initialClasses.length === 1
        ? initialClasses[0]?.id
        : undefined;
  const effectiveBatchAssignmentId =
    assignmentFilter !== 'all' ? assignmentFilter : undefined;
  const hasBatchReleaseScope = Boolean(
    effectiveBatchClassId || effectiveBatchAssignmentId,
  );

  const batchReleaseCandidatesCount = useMemo(() => {
    if (!hasBatchReleaseScope) {
      return 0;
    }
    return submissionsList.filter((item) => {
      if (item.status !== 'teacher_reviewed') {
        return false;
      }
      if (effectiveBatchClassId && item.classId !== effectiveBatchClassId) {
        return false;
      }
      if (
        effectiveBatchAssignmentId &&
        item.assignmentId !== effectiveBatchAssignmentId
      ) {
        return false;
      }
      return true;
    }).length;
  }, [
    submissionsList,
    hasBatchReleaseScope,
    effectiveBatchClassId,
    effectiveBatchAssignmentId,
  ]);

  function handleClassFilterChange(nextClassId: string) {
    setClassFilter(nextClassId);
    setConfirmBatchRelease(false);
    if (nextClassId !== 'all' && assignmentFilter !== 'all') {
      const selectedAssignment = assignmentsList.find(
        (item) => item.id === assignmentFilter,
      );
      if (selectedAssignment && selectedAssignment.classId !== nextClassId) {
        setAssignmentFilter('all');
      }
    }
  }

  function handleResetFilters() {
    setClassFilter('all');
    setAssignmentFilter('all');
    setStatusFilter('all');
    setFlaggedOnly(false);
    setConfirmBatchRelease(false);
  }

  function openCreateDialog() {
    const defaultClass =
      classFilter !== 'all'
        ? classFilter
        : (initialClasses[0]?.id ?? '');
    setFormMode('create');
    setEditingAssignmentId(null);
    setFormClassId(defaultClass);
    setFormRubricId(rubrics[0]?.id ?? '');
    setFormTitle('');
    setFormPrompt('');
    setFormInstructions('');
    setFormTimeLimitMinutes('');
    setFormStatus('open');
    setFormAllowRevision(false);
    setFormMaxAttempts('2');
    setFormStrictMode(false);
    setFormBlockPaste(false);
    setFormErrorKey(null);
    setInvalidField(null);
  }

  function openEditDialog(item: TeacherAssignmentItem) {
    setFormMode('edit');
    setEditingAssignmentId(item.id);
    setFormClassId(item.classId);
    setFormRubricId(item.rubricId);
    setFormTitle(item.title);
    setFormPrompt(item.promptConfig.prompt ?? '');
    setFormInstructions(item.promptConfig.instructions ?? '');
    setFormTimeLimitMinutes(
      item.timeLimitSec ? String(Math.round(item.timeLimitSec / 60)) : '',
    );
    setFormStatus(item.status);
    setFormAllowRevision(item.allowRevision);
    setFormMaxAttempts(String(item.allowRevision ? Math.max(item.maxAttempts, 2) : 2));
    setFormStrictMode(item.strictMode);
    setFormBlockPaste(item.strictMode ? item.blockPaste : false);
    setFormErrorKey(null);
    setInvalidField(null);
  }

  function closeFormDialog() {
    setFormMode('closed');
    setEditingAssignmentId(null);
    setFormErrorKey(null);
    setInvalidField(null);
  }

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormErrorKey(null);
    setInvalidField(null);

    const trimmedMinutes = formTimeLimitMinutes.trim();
    let parsedTimeLimitSec: number | null = null;
    if (trimmedMinutes.length > 0) {
      const numericMinutes = Number(trimmedMinutes);
      if (
        !Number.isFinite(numericMinutes) ||
        !Number.isInteger(numericMinutes) ||
        numericMinutes < 1 ||
        numericMinutes > 240
      ) {
        setInvalidField('timeLimitMinutes');
        setFormErrorKey('grading.error.invalidTimeLimit');
        return;
      }
      parsedTimeLimitSec = numericMinutes * 60;
    }

    let parsedMaxAttempts = 1;
    if (formAllowRevision) {
      const numericAttempts = Number(formMaxAttempts.trim());
      if (
        !Number.isFinite(numericAttempts) ||
        !Number.isInteger(numericAttempts) ||
        numericAttempts < 2 ||
        numericAttempts > 10
      ) {
        setInvalidField('maxAttempts');
        setFormErrorKey('grading.error.invalidMaxAttempts');
        return;
      }
      parsedMaxAttempts = numericAttempts;
    }

    const promptConfig = {
      ...(formPrompt.trim() ? { prompt: formPrompt.trim() } : {}),
      ...(formInstructions.trim()
        ? { instructions: formInstructions.trim() }
        : {}),
    };

    if (formMode === 'create') {
      const parsed = createAssignmentSchema.safeParse({
        classId: formClassId,
        rubricId: formRubricId,
        title: formTitle,
        promptConfig,
        timeLimitSec: parsedTimeLimitSec,
        allowRevision: formAllowRevision,
        maxAttempts: parsedMaxAttempts,
        strictMode: formStrictMode,
        blockPaste: formStrictMode ? formBlockPaste : false,
        status: formStatus,
      });

      if (!parsed.success) {
        const mapped = mapAssignmentValidationIssue(parsed.error.issues[0]);
        setInvalidField(mapped.field);
        setFormErrorKey(mapped.messageKey);
        return;
      }

      setIsSavingForm(true);
      const response = await requestAssignmentMutation(
        '/api/teacher/assignments',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(parsed.data),
        },
      );
      setIsSavingForm(false);

      if (!response.ok) {
        setFormErrorKey(response.errorKey);
        return;
      }

      setAssignmentsList((prev) => upsertAssignment(prev, response.assignment));
      closeFormDialog();
      toast.success(t('grading.toastCreated'), {
        id: 'grading-toast',
        testId: 'grading-toast',
        duration: 5000,
      });
      return;
    }

    if (formMode === 'edit' && editingAssignmentId) {
      const parsed = updateAssignmentSchema.safeParse({
        rubricId: formRubricId,
        title: formTitle,
        promptConfig,
        timeLimitSec: parsedTimeLimitSec,
        allowRevision: formAllowRevision,
        maxAttempts: parsedMaxAttempts,
        strictMode: formStrictMode,
        blockPaste: formStrictMode ? formBlockPaste : false,
        status: formStatus,
      });

      if (!parsed.success) {
        const mapped = mapAssignmentValidationIssue(parsed.error.issues[0]);
        setInvalidField(mapped.field);
        setFormErrorKey(mapped.messageKey);
        return;
      }

      setIsSavingForm(true);
      const response = await requestAssignmentMutation(
        `/api/teacher/assignments/${encodeURIComponent(editingAssignmentId)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(parsed.data),
        },
      );
      setIsSavingForm(false);

      if (!response.ok) {
        setFormErrorKey(response.errorKey);
        return;
      }

      setAssignmentsList((prev) => upsertAssignment(prev, response.assignment));
      closeFormDialog();
      toast.success(t('grading.toastUpdated'), {
        id: 'grading-toast',
        testId: 'grading-toast',
        duration: 5000,
      });
    }
  }

  async function handleToggleAssignmentStatus(
    item: TeacherAssignmentItem,
    nextStatus: 'open' | 'closed',
  ) {
    setTogglingAssignmentId(item.id);
    const response = await requestAssignmentMutation(
      `/api/teacher/assignments/${encodeURIComponent(item.id)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      },
    );
    setTogglingAssignmentId(null);

    if (!response.ok) {
      toast.error(t(response.errorKey), {
        id: 'grading-toast',
        testId: 'grading-toast',
        duration: Infinity,
      });
      return;
    }

    setAssignmentsList((prev) => upsertAssignment(prev, response.assignment));
    toast.success(
      nextStatus === 'open'
        ? t('grading.toastOpened')
        : t('grading.toastClosed'),
      {
        id: 'grading-toast',
        testId: 'grading-toast',
        duration: 5000,
      },
    );
  }

  async function handleBatchRelease() {
    if (!hasBatchReleaseScope || batchReleaseCandidatesCount === 0 || isBatchReleasing) {
      return;
    }

    setIsBatchReleasing(true);
    try {
      const response = await fetch('/api/teacher/grading/batch-release', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classId: effectiveBatchClassId,
          assignmentId: effectiveBatchAssignmentId,
        }),
      });

      const payload = (await response.json().catch(() => null)) as
        | BatchReleaseResponseData
        | { error?: string }
        | null;

      if (!response.ok || !payload || !('releasedSubmissionIds' in payload)) {
        const errorCode =
          payload && 'error' in payload ? payload.error : undefined;
        toast.error(t(mapGradingWorkspaceErrorToMessageKey(errorCode)), {
          id: 'grading-toast',
          testId: 'grading-toast',
          duration: Infinity,
        });
        return;
      }

      const releasedSet = new Set(payload.releasedSubmissionIds);
      if (releasedSet.size > 0) {
        setSubmissionsList((prev) =>
          sortGradingQueue(
            prev.map((item) =>
              releasedSet.has(item.submissionId)
                ? { ...item, status: 'released' }
                : item,
            ),
          ),
        );
      }

      setConfirmBatchRelease(false);
      if (payload.releasedCount > 0) {
        toast.success(
          t('grading.batchReleaseSuccess').replace(
            '{count}',
            String(payload.releasedCount),
          ),
          {
            id: 'grading-toast',
            testId: 'grading-toast',
            duration: 5000,
          },
        );
        router.refresh();
      } else {
        toast.error(t('grading.batchReleaseEmpty'), {
          id: 'grading-toast',
          testId: 'grading-toast',
          duration: Infinity,
        });
      }
    } catch {
      toast.error(t('grading.error.generic'), {
        id: 'grading-toast',
        testId: 'grading-toast',
        duration: Infinity,
      });
    } finally {
      setIsBatchReleasing(false);
    }
  }

  return (
    <div className="space-y-6" data-testid="teacher-grading-workspace">
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <Badge variant="gold" className="gap-1.5">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('grading.badge')}</span>
            </Badge>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {t('nav.teacherGrading')}
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {t('grading.subtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {nextUngraded ? (
              <Link
                href={`/teacher/grading/${nextUngraded.submissionId}`}
                data-testid="grade-next-link"
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                <span>{t('grading.gradeNext')}</span>
                <span className="rounded-full bg-primary-foreground/20 px-2 py-0.5 text-xs">
                  {nextUngraded.studentCode ?? nextUngraded.studentName} · A
                  {nextUngraded.attemptNo}
                </span>
              </Link>
            ) : (
              <Button
                type="button"
                disabled
                data-testid="grade-next-disabled"
                className="gap-2"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>{t('grading.gradeNextEmpty')}</span>
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              onClick={openCreateDialog}
              disabled={initialClasses.length === 0 || rubrics.length === 0}
              data-testid="open-create-assignment"
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{t('grading.createAssignment')}</span>
            </Button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-border bg-surface-subtle px-4 py-3">
            <p className="text-xs font-medium text-muted-foreground">
              {t('grading.statPending')}
            </p>
            <p
              className="mt-1 text-2xl font-bold text-foreground"
              data-testid="stat-pending"
            >
              {classScopedSummary.pendingReview}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-surface-subtle px-4 py-3">
            <p className="text-xs font-medium text-muted-foreground">
              {t('grading.statReviewed')}
            </p>
            <p
              className="mt-1 text-2xl font-bold text-foreground"
              data-testid="stat-reviewed"
            >
              {classScopedSummary.teacherReviewed}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-surface-subtle px-4 py-3">
            <p className="text-xs font-medium text-muted-foreground">
              {t('grading.statReleased')}
            </p>
            <p
              className="mt-1 text-2xl font-bold text-success-text"
              data-testid="stat-released"
            >
              {classScopedSummary.released}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-surface-subtle px-4 py-3">
            <p className="text-xs font-medium text-muted-foreground">
              {t('grading.statFlagged')}
            </p>
            <p
              className={cn(
                'mt-1 text-2xl font-bold',
                classScopedSummary.flagged > 0
                  ? 'text-destructive-text'
                  : 'text-foreground',
              )}
              data-testid="stat-flagged"
            >
              {classScopedSummary.flagged}
            </p>
          </div>
        </div>
      </section>

      {initialClasses.length === 0 ? (
        <StateFeedback
          kind="empty"
          title={t('grading.emptyNoClassesTitle')}
          description={t('grading.emptyNoClassesDesc')}
          action={
            <Link
              href="/teacher/classes"
              className="inline-flex h-9 items-center justify-center rounded-lg border border-border bg-surface px-4 text-sm font-semibold text-foreground hover:bg-surface-subtle"
            >
              {t('grading.goToClasses')}
            </Link>
          }
        />
      ) : (
        <>
          <section
            aria-labelledby="teacher-assignments-heading"
            className="space-y-3 rounded-2xl border border-border bg-surface p-5 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2
                  id="teacher-assignments-heading"
                  className="text-base font-bold text-foreground"
                >
                  {t('grading.assignmentsTitle')}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {t('grading.assignmentsSubtitle')}
                </p>
              </div>
              <Badge variant="secondary">{visibleAssignments.length}</Badge>
            </div>

            {visibleAssignments.length === 0 ? (
              <StateFeedback
                kind="empty"
                title={t('grading.noAssignmentsTitle')}
                description={t('grading.noAssignmentsDesc')}
                action={
                  <Button
                    type="button"
                    size="sm"
                    onClick={openCreateDialog}
                    disabled={rubrics.length === 0}
                    className="gap-1.5"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>{t('grading.createAssignment')}</span>
                  </Button>
                }
              />
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {visibleAssignments.map((assignment) => {
                  const statusBadge = getAssignmentStatusBadge(
                    assignment.status,
                    t,
                  );
                  const isBusy = togglingAssignmentId === assignment.id;
                  const isSelected = assignmentFilter === assignment.id;
                  const timeLimitMinutes = assignment.timeLimitSec
                    ? Math.round(assignment.timeLimitSec / 60)
                    : null;

                  return (
                    <article
                      key={assignment.id}
                      data-testid={`assignment-card-${assignment.id}`}
                      className={cn(
                        'flex flex-col justify-between gap-3 rounded-xl border bg-surface-subtle/60 p-4 transition-colors',
                        isSelected
                          ? 'border-primary ring-1 ring-primary/30'
                          : 'border-border',
                      )}
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant="outline">
                                {assignment.classCode}
                              </Badge>
                              <Badge variant={statusBadge.variant}>
                                {statusBadge.label}
                              </Badge>
                              <Badge variant="secondary">
                                {getModuleTypeLabel(assignment.moduleType, t)}
                              </Badge>
                            </div>
                            <h3 className="text-sm font-bold text-foreground">
                              {assignment.title}
                            </h3>
                            <p className="text-xs text-muted-foreground">
                              {assignment.rubricTitle} ·{' '}
                              {formatScoreValue(assignment.rubricMaxScore)} pts
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
                          {assignment.allowRevision ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-0.5 font-medium text-foreground">
                              <RotateCcw
                                className="h-3 w-3 text-primary"
                                aria-hidden="true"
                              />
                              {t('grading.badgeMaxAttempts').replace(
                                '{count}',
                                String(assignment.maxAttempts),
                              )}
                            </span>
                          ) : null}
                          {assignment.strictMode ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-0.5 font-medium text-foreground">
                              <ShieldAlert
                                className="h-3 w-3 text-amber-600 dark:text-amber-400"
                                aria-hidden="true"
                              />
                              {t('grading.badgeStrictMode')}
                            </span>
                          ) : null}
                          {assignment.blockPaste ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-destructive/30 bg-destructive-bg/50 px-2 py-0.5 font-medium text-destructive-text">
                              {t('grading.badgeBlockPaste')}
                            </span>
                          ) : null}
                          {timeLimitMinutes ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-0.5 font-medium text-foreground">
                              <Clock
                                className="h-3 w-3 text-primary"
                                aria-hidden="true"
                              />
                              {t('grading.badgeTimeLimit').replace(
                                '{minutes}',
                                String(timeLimitMinutes),
                              )}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span>
                            <strong className="text-foreground">
                              {assignment.submissionCount}
                            </strong>{' '}
                            {t('grading.badgeSubmissionsCount')}
                          </span>
                          <span>·</span>
                          <span>
                            <strong className="text-foreground">
                              {assignment.pendingCount}
                            </strong>{' '}
                            {t('grading.badgePendingCount')}
                          </span>
                          {assignment.flaggedCount > 0 ? (
                            <>
                              <span>·</span>
                              <span className="font-semibold text-destructive-text">
                                {assignment.flaggedCount}{' '}
                                {t('grading.badgeFlaggedCount')}
                              </span>
                            </>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setClassFilter(assignment.classId);
                              setAssignmentFilter(assignment.id);
                              setConfirmBatchRelease(false);
                            }}
                            data-testid={`filter-assignment-${assignment.id}`}
                          >
                            {t('grading.filterByAssignment')}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => openEditDialog(assignment)}
                            data-testid={`edit-assignment-${assignment.id}`}
                            className="gap-1"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t('grading.editAssignment')}</span>
                          </Button>
                          {assignment.status === 'open' ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() =>
                                handleToggleAssignmentStatus(
                                  assignment,
                                  'closed',
                                )
                              }
                              data-testid={`close-assignment-${assignment.id}`}
                              className="gap-1"
                            >
                              <Lock
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>{t('grading.closeAssignment')}</span>
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              disabled={isBusy}
                              onClick={() =>
                                handleToggleAssignmentStatus(assignment, 'open')
                              }
                              data-testid={`open-assignment-${assignment.id}`}
                              className="gap-1"
                            >
                              <LockOpen
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>{t('grading.openAssignment')}</span>
                            </Button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <section
            aria-labelledby="grading-queue-heading"
            className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2
                  id="grading-queue-heading"
                  className="text-base font-bold text-foreground"
                >
                  {t('grading.queueTitle')}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {t('grading.queueSubtitle')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!confirmBatchRelease ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={
                      !hasBatchReleaseScope ||
                      batchReleaseCandidatesCount === 0 ||
                      isBatchReleasing
                    }
                    onClick={() => setConfirmBatchRelease(true)}
                    data-testid="batch-release-button"
                    title={
                      !hasBatchReleaseScope
                        ? t('grading.batchReleaseSelectScope')
                        : undefined
                    }
                    className="gap-1.5"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {t('grading.batchReleaseButton')} ({batchReleaseCandidatesCount})
                    </span>
                  </Button>
                ) : (
                  <div
                    data-testid="batch-release-confirm-bar"
                    className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/35 bg-primary/5 px-3 py-1.5"
                  >
                    <span className="text-xs font-semibold text-foreground">
                      {t('grading.batchReleaseConfirmPrompt').replace(
                        '{count}',
                        String(batchReleaseCandidatesCount),
                      )}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      disabled={isBatchReleasing}
                      onClick={handleBatchRelease}
                      data-testid="batch-release-confirm-button"
                    >
                      {isBatchReleasing
                        ? t('grading.saving')
                        : t('grading.batchReleaseConfirmAction')}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={isBatchReleasing}
                      onClick={() => setConfirmBatchRelease(false)}
                      data-testid="batch-release-cancel-button"
                    >
                      {t('grading.cancel')}
                    </Button>
                  </div>
                )}

                {hasActiveFilters ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={handleResetFilters}
                    data-testid="reset-queue-filters"
                    className="gap-1.5"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('grading.resetFilters')}</span>
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="grid gap-3 rounded-xl border border-border bg-surface-subtle/50 p-3.5 md:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="queue-class-filter" className="text-xs">
                  {t('grading.filterClass')}
                </Label>
                <select
                  id="queue-class-filter"
                  value={classFilter}
                  onChange={(event) =>
                    handleClassFilterChange(event.target.value)
                  }
                  className="h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="all">{t('grading.filterClassAll')}</option>
                  {initialClasses.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.code} — {cls.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="queue-assignment-filter" className="text-xs">
                  {t('grading.filterAssignment')}
                </Label>
                <select
                  id="queue-assignment-filter"
                  value={assignmentFilter}
                  onChange={(event) => {
                    setAssignmentFilter(event.target.value);
                    setConfirmBatchRelease(false);
                  }}
                  className="h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="all">
                    {t('grading.filterAssignmentAll')}
                  </option>
                  {visibleAssignments.map((assignment) => (
                    <option key={assignment.id} value={assignment.id}>
                      {assignment.classCode} · {assignment.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-end">
                <Button
                  type="button"
                  variant={flaggedOnly ? 'destructive' : 'outline'}
                  aria-pressed={flaggedOnly}
                  onClick={() => setFlaggedOnly((prev) => !prev)}
                  data-testid="toggle-flagged-only"
                  className="w-full justify-between gap-2"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                    <span>{t('grading.filterFlaggedOnly')}</span>
                  </span>
                  <Badge
                    variant={flaggedOnly ? 'secondary' : 'destructive'}
                    className="ml-auto"
                  >
                    {classScopedSummary.flagged}
                  </Badge>
                </Button>
              </div>
            </div>

            <div
              className="flex flex-wrap items-center gap-2"
              role="group"
              aria-label={t('grading.filterStatus')}
            >
              <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('grading.filterStatus')}:</span>
              </span>
              <Button
                type="button"
                size="sm"
                variant={statusFilter === 'all' ? 'default' : 'outline'}
                onClick={() => setStatusFilter('all')}
                data-testid="status-filter-all"
              >
                {t('grading.filterStatusAll')} ({classScopedSummary.total})
              </Button>
              {QUEUE_SUBMISSION_STATUSES.map((statusKey) => {
                const count =
                  statusKey === 'submitted'
                    ? classScopedSummary.submitted
                    : statusKey === 'ai_graded'
                      ? classScopedSummary.aiGraded
                      : statusKey === 'teacher_reviewed'
                        ? classScopedSummary.teacherReviewed
                        : classScopedSummary.released;
                const badgeMeta = getSubmissionStatusBadge(statusKey, t);
                return (
                  <Button
                    key={statusKey}
                    type="button"
                    size="sm"
                    variant={statusFilter === statusKey ? 'default' : 'outline'}
                    onClick={() => setStatusFilter(statusKey)}
                    data-testid={`status-filter-${statusKey}`}
                  >
                    {badgeMeta.label} ({count})
                  </Button>
                );
              })}
            </div>

            {filteredSubmissions.length === 0 ? (
              <StateFeedback
                kind="empty"
                title={t('grading.emptyQueueTitle')}
                description={t('grading.emptyQueueDesc')}
                action={
                  hasActiveFilters ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleResetFilters}
                    >
                      {t('grading.resetFilters')}
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border">
                <table
                  className="w-full border-collapse text-left text-sm"
                  data-testid="grading-queue-table"
                >
                  <thead>
                    <tr className="border-b border-border bg-surface-subtle text-xs font-semibold text-muted-foreground">
                      <th className="px-4 py-3">{t('grading.colStudent')}</th>
                      <th className="px-4 py-3">
                        {t('grading.colAssignment')}
                      </th>
                      <th className="px-4 py-3">{t('grading.colAttempt')}</th>
                      <th className="px-4 py-3">{t('grading.colWords')}</th>
                      <th className="px-4 py-3">
                        {t('grading.colSubmittedAt')}
                      </th>
                      <th className="px-4 py-3">{t('grading.colStatus')}</th>
                      <th className="px-4 py-3">{t('grading.colFlags')}</th>
                      <th className="px-4 py-3 text-right">
                        {t('grading.colAction')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredSubmissions.map((item) => {
                      const statusMeta = getSubmissionStatusBadge(
                        item.status,
                        t,
                      );
                      const submittedLabel = formatResultDate(
                        item.submittedAt,
                        locale,
                      );
                      const isUngraded =
                        item.status === 'submitted' ||
                        item.status === 'ai_graded';

                      return (
                        <tr
                          key={item.submissionId}
                          data-testid={`queue-row-${item.submissionId}`}
                          className={cn(
                            'transition-colors hover:bg-surface-subtle/60',
                            item.isFlagged && 'bg-destructive-bg/15',
                          )}
                        >
                          <td className="px-4 py-3 align-top">
                            <p className="font-semibold text-foreground">
                              {item.studentName}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {item.studentCode ?? t('grading.noStudentCode')}
                              {item.studentUsername
                                ? ` · @${item.studentUsername}`
                                : ''}
                            </p>
                          </td>
                          <td className="px-4 py-3 align-top">
                            <p className="font-medium text-foreground">
                              {item.assignmentTitle}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {item.classCode} ·{' '}
                              {getModuleTypeLabel(item.moduleType, t)}
                            </p>
                          </td>
                          <td className="px-4 py-3 align-top whitespace-nowrap">
                            <Badge variant="outline">
                              Attempt {item.attemptNo}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 align-top whitespace-nowrap text-muted-foreground">
                            <span className="font-medium text-foreground">
                              {item.wordCount}
                            </span>{' '}
                            {t('grading.wordsUnit')}
                          </td>
                          <td className="px-4 py-3 align-top whitespace-nowrap text-xs text-muted-foreground">
                            {submittedLabel ?? '—'}
                          </td>
                          <td className="px-4 py-3 align-top whitespace-nowrap">
                            <div className="flex flex-col items-start gap-1">
                              <Badge variant={statusMeta.variant}>
                                {statusMeta.label}
                              </Badge>
                              {item.totalScore !== null &&
                              item.maxScore !== null ? (
                                <span className="text-xs font-semibold text-foreground">
                                  {formatScoreValue(item.totalScore)} /{' '}
                                  {formatScoreValue(item.maxScore)}
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-4 py-3 align-top">
                            {item.isFlagged ? (
                              <div
                                className="space-y-1"
                                data-testid={`flagged-badge-${item.submissionId}`}
                              >
                                <Badge variant="destructive" className="gap-1">
                                  <AlertTriangle
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                  <span>{t('grading.flaggedBadge')}</span>
                                </Badge>
                                {(item.telemetry.tabSwitches > 0 ||
                                  item.telemetry.pasteCount > 0) && (
                                  <p className="text-[11px] text-destructive-text">
                                    {item.telemetry.tabSwitches}{' '}
                                    {t('grading.telemetryTabs')} ·{' '}
                                    {item.telemetry.pasteCount}{' '}
                                    {t('grading.telemetryPastes')}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                {t('grading.noFlag')}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right align-top whitespace-nowrap">
                            <Link
                              href={`/teacher/grading/${item.submissionId}`}
                              data-testid={`grade-action-${item.submissionId}`}
                              className={cn(
                                'inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                isUngraded
                                  ? 'bg-primary text-primary-foreground hover:bg-primary-hover'
                                  : 'border border-border bg-surface text-foreground hover:bg-surface-subtle',
                              )}
                            >
                              {isUngraded ? (
                                <>
                                  <BookOpenCheck
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                  <span>{t('grading.actionGrade')}</span>
                                </>
                              ) : (
                                <>
                                  <FileText
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                  <span>{t('grading.actionReview')}</span>
                                </>
                              )}
                              <ArrowRight
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {formMode !== 'closed' ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="assignment-dialog-title"
          data-testid="assignment-dialog"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-border bg-surface p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
              <h2
                id="assignment-dialog-title"
                className="text-lg font-bold text-foreground"
              >
                {formMode === 'create'
                  ? t('grading.formCreateTitle')
                  : t('grading.formEditTitle')}
              </h2>
              <button
                type="button"
                onClick={closeFormDialog}
                aria-label={t('grading.cancel')}
                className="rounded-lg p-1 text-muted-foreground hover:bg-surface-subtle hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="mt-4 space-y-4">
              {formErrorKey ? (
                <div
                  role="alert"
                  data-testid="assignment-form-error"
                  className="rounded-xl border border-destructive/30 bg-destructive-bg px-3.5 py-2.5 text-xs font-medium text-destructive-text"
                >
                  {t(formErrorKey)}
                </div>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="assignment-class-select">
                    {t('grading.fieldClass')}
                  </Label>
                  <select
                    id="assignment-class-select"
                    value={formClassId}
                    disabled={formMode === 'edit'}
                    onChange={(event) => setFormClassId(event.target.value)}
                    aria-invalid={invalidField === 'classId'}
                    className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {initialClasses.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.code} — {cls.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="assignment-rubric-select">
                    {t('grading.fieldRubric')}
                  </Label>
                  <select
                    id="assignment-rubric-select"
                    value={formRubricId}
                    onChange={(event) => setFormRubricId(event.target.value)}
                    aria-invalid={invalidField === 'rubricId'}
                    className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {rubrics.map((rubric) => (
                      <option key={rubric.id} value={rubric.id}>
                        {rubric.title} ({formatScoreValue(rubric.maxScore)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="assignment-title-input">
                  {t('grading.fieldTitle')}
                </Label>
                <Input
                  id="assignment-title-input"
                  value={formTitle}
                  onChange={(event) => setFormTitle(event.target.value)}
                  placeholder={t('grading.fieldTitlePlaceholder')}
                  aria-invalid={invalidField === 'title'}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="assignment-prompt-input">
                  {t('grading.fieldPrompt')}
                </Label>
                <textarea
                  id="assignment-prompt-input"
                  rows={3}
                  value={formPrompt}
                  onChange={(event) => setFormPrompt(event.target.value)}
                  placeholder={t('grading.fieldPromptPlaceholder')}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="assignment-instructions-input">
                  {t('grading.fieldInstructions')}
                </Label>
                <textarea
                  id="assignment-instructions-input"
                  rows={2}
                  value={formInstructions}
                  onChange={(event) => setFormInstructions(event.target.value)}
                  placeholder={t('grading.fieldInstructionsPlaceholder')}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="assignment-timelimit-input">
                    {t('grading.fieldTimeLimitMinutes')}
                  </Label>
                  <Input
                    id="assignment-timelimit-input"
                    type="number"
                    min={1}
                    max={240}
                    value={formTimeLimitMinutes}
                    onChange={(event) =>
                      setFormTimeLimitMinutes(event.target.value)
                    }
                    aria-invalid={invalidField === 'timeLimitMinutes'}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="assignment-status-select">
                    {t('grading.fieldStatus')}
                  </Label>
                  <select
                    id="assignment-status-select"
                    value={formStatus}
                    onChange={(event) =>
                      setFormStatus(event.target.value as AssignmentStatus)
                    }
                    className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="draft">
                      {t('grading.assignmentStatusDraft')}
                    </option>
                    <option value="open">
                      {t('grading.assignmentStatusOpen')}
                    </option>
                    <option value="closed">
                      {t('grading.assignmentStatusClosed')}
                    </option>
                  </select>
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-border bg-surface-subtle/50 p-3.5">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground">
                  <input
                    type="checkbox"
                    checked={formAllowRevision}
                    onChange={(event) =>
                      setFormAllowRevision(event.target.checked)
                    }
                    className="h-4 w-4 rounded border-border accent-primary"
                  />
                  <span>{t('grading.fieldAllowRevision')}</span>
                </label>

                {formAllowRevision ? (
                  <div className="space-y-1.5 pl-6">
                    <Label htmlFor="assignment-max-attempts-input">
                      {t('grading.fieldMaxAttempts')}
                    </Label>
                    <Input
                      id="assignment-max-attempts-input"
                      type="number"
                      min={2}
                      max={10}
                      value={formMaxAttempts}
                      onChange={(event) =>
                        setFormMaxAttempts(event.target.value)
                      }
                      aria-invalid={invalidField === 'maxAttempts'}
                      className="max-w-36"
                    />
                  </div>
                ) : null}

                <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground">
                  <input
                    type="checkbox"
                    checked={formStrictMode}
                    onChange={(event) => {
                      const next = event.target.checked;
                      setFormStrictMode(next);
                      if (!next) {
                        setFormBlockPaste(false);
                      }
                    }}
                    className="h-4 w-4 rounded border-border accent-primary"
                  />
                  <span>{t('grading.fieldStrictMode')}</span>
                </label>

                <label
                  className={cn(
                    'flex items-center gap-2.5 pl-6 text-sm font-medium',
                    formStrictMode
                      ? 'cursor-pointer text-foreground'
                      : 'cursor-not-allowed text-muted-foreground opacity-70',
                  )}
                >
                  <input
                    type="checkbox"
                    checked={formBlockPaste}
                    disabled={!formStrictMode}
                    onChange={(event) =>
                      setFormBlockPaste(event.target.checked)
                    }
                    className="h-4 w-4 rounded border-border accent-primary"
                  />
                  <span>{t('grading.fieldBlockPaste')}</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-border pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={closeFormDialog}
                  disabled={isSavingForm}
                >
                  {t('grading.cancel')}
                </Button>
                <Button
                  type="submit"
                  disabled={isSavingForm}
                  data-testid="submit-assignment-form"
                >
                  {isSavingForm
                    ? t('grading.saving')
                    : formMode === 'create'
                      ? t('grading.saveCreate')
                      : t('grading.saveEdit')}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
