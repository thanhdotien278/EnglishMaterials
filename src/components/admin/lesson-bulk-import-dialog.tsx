'use client';

import { AlertTriangle, CheckCircle2, FileText, Upload, X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LESSON_ACCESS_SCOPES, type LessonAccessScope } from '@/db/schema';
import {
  RESOURCE_TYPES,
  type CourseRecord,
  type CourseSlug,
  type ResourceType,
} from '@/lib/courses/catalog';
import type { MessageKey } from '@/lib/i18n/messages';
import type {
  BulkImportSummary,
  LessonAccessClassOption,
  LessonAccessStudentOption,
} from '@/lib/lessons/queries';
import {
  extractLessonApiErrorCode,
  mapLessonApiErrorToMessageKey,
  parseBulkLessonInput,
  type BulkImportMode,
  type BulkRowErrorCode,
} from '@/lib/lessons/validation';

interface LessonBulkImportDialogProps {
  courses: CourseRecord[];
  classes: LessonAccessClassOption[];
  students: LessonAccessStudentOption[];
  onClose: () => void;
  onImported: () => void;
}

const MAX_BULK_FILE_BYTES = 250_000;
const FOCUS_RING_CLASS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

function buildSampleBulkText(locale: 'vi' | 'en'): string {
  const comment =
    locale === 'en'
      ? '# Supports 1 URL per line or Title | URL | Unit | courseSlug | type | accessScope'
      : '# Hỗ trợ 1 URL mỗi dòng hoặc Tiêu đề | URL | Unit | courseSlug | type | accessScope';
  return [
    comment,
    'Unit 1 Sport & Fitness | https://materials.example.org/ck1-u1-sport | Unit 1 · Sport & Fitness | ck1 | lesson | course',
    'https://materials.example.org/ck1-u2-people',
    'VSTEP Writing Guide | /writing/guides/vstep-writing | Writing Guide | writing | guide | public',
  ].join('\n');
}

function mapRowErrorKey(code: BulkRowErrorCode): MessageKey {
  switch (code) {
    case 'INVALID_URL':
      return 'admin.lessons.bulk.rowError.INVALID_URL';
    case 'INVALID_TITLE':
      return 'admin.lessons.bulk.rowError.INVALID_TITLE';
    case 'INVALID_SLUG':
      return 'admin.lessons.bulk.rowError.INVALID_SLUG';
    case 'INVALID_COURSE':
      return 'admin.lessons.bulk.rowError.INVALID_COURSE';
    case 'INVALID_TYPE':
      return 'admin.lessons.bulk.rowError.INVALID_TYPE';
    case 'INVALID_ACCESS_SCOPE':
      return 'admin.lessons.bulk.rowError.INVALID_ACCESS_SCOPE';
    case 'DUPLICATE_IN_BATCH':
      return 'admin.lessons.bulk.rowError.DUPLICATE_IN_BATCH';
  }
}

export function LessonBulkImportDialog({
  courses,
  classes,
  students,
  onClose,
  onImported,
}: LessonBulkImportDialogProps) {
  const { locale, t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  const [defaultCourseSlug, setDefaultCourseSlug] = useState<CourseSlug>(
    courses[0]?.slug ?? 'ck1',
  );
  const [defaultType, setDefaultType] = useState<ResourceType>('lesson');
  const [defaultAccessScope, setDefaultAccessScope] =
    useState<LessonAccessScope>('course');
  const [defaultUnit, setDefaultUnit] = useState('');
  const [mode, setMode] = useState<BulkImportMode>('upsert');
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [rawText, setRawText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<BulkImportSummary | null>(
    null,
  );

  useEffect(() => {
    headingRef.current?.focus?.();
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !submitting) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, submitting]);

  const parseResult = useMemo(() => {
    if (!rawText.trim()) {
      return null;
    }
    return parseBulkLessonInput(rawText, {
      courseSlug: defaultCourseSlug,
      type: defaultType,
      accessScope: defaultAccessScope,
      unit: defaultUnit || null,
    });
  }, [
    rawText,
    defaultCourseSlug,
    defaultType,
    defaultAccessScope,
    defaultUnit,
  ]);

  const hasNonPublicTarget =
    defaultAccessScope !== 'public' ||
    Boolean(parseResult?.rows.some((row) => row.accessScope !== 'public'));

  const toggleClassId = useCallback((classId: string) => {
    setSelectedClassIds((prev) =>
      prev.includes(classId)
        ? prev.filter((item) => item !== classId)
        : [...prev, classId],
    );
  }, []);

  const toggleUserId = useCallback((userId: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId)
        ? prev.filter((item) => item !== userId)
        : [...prev, userId],
    );
  }, []);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    if (submitting) {
      return;
    }
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    setApiError(null);
    setImportResult(null);
    if (file.size > MAX_BULK_FILE_BYTES) {
      setApiError(t('admin.lessons.bulk.headerError.TOO_MANY_ROWS'));
      return;
    }
    try {
      const content =
        typeof file.text === 'function'
          ? await file.text()
          : await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result ?? ''));
              reader.onerror = () =>
                reject(reader.error ?? new Error('READ_FAILED'));
              reader.readAsText(file, 'UTF-8');
            });
      setRawText(content);
    } catch {
      setApiError(t('admin.lessons.error.generic'));
    }
  }

  async function handleConfirmImport() {
    if (
      submitting ||
      !parseResult ||
      !parseResult.ok ||
      parseResult.validRows.length === 0
    ) {
      return;
    }

    setSubmitting(true);
    setApiError(null);

    try {
      const response = await fetch('/api/admin/lessons/bulk-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText,
          defaultCourseSlug,
          defaultType,
          defaultAccessScope,
          defaultUnit: defaultUnit.trim() || null,
          mode,
          defaultClassIds: hasNonPublicTarget ? selectedClassIds : [],
          defaultUserIds: hasNonPublicTarget ? selectedUserIds : [],
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        import?: BulkImportSummary;
        error?: string;
        issues?: Array<{ path?: string; message?: string }>;
      } | null;

      if (!response.ok || !payload?.import) {
        setApiError(
          t(mapLessonApiErrorToMessageKey(extractLessonApiErrorCode(payload))),
        );
        return;
      }

      setImportResult(payload.import);
      onImported();
    } catch {
      setApiError(t('admin.lessons.error.generic'));
    } finally {
      setSubmitting(false);
    }
  }

  function handleReset() {
    setRawText('');
    setApiError(null);
    setImportResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="lesson-bulk-import-title"
        data-testid="lesson-bulk-import-dialog"
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
          <div className="space-y-1">
            <h2
              ref={headingRef}
              tabIndex={-1}
              id="lesson-bulk-import-title"
              className="text-lg font-bold text-foreground focus:outline-none"
            >
              {t('admin.lessons.bulk.dialogTitle')}
            </h2>
            <p className="text-xs text-muted-foreground">
              {t('admin.lessons.bulk.dialogDesc')}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={submitting}
            onClick={onClose}
            aria-label={t('admin.lessons.bulk.closeButton')}
            data-testid="lesson-bulk-close"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {!importResult ? (
            <>
              {/* Defaults row */}
              <div className="grid gap-3 rounded-xl border border-border bg-surface-subtle/50 p-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                  <Label htmlFor="bulk-default-course">
                    {t('admin.lessons.bulk.defaultCourse')}
                  </Label>
                  <select
                    id="bulk-default-course"
                    disabled={submitting}
                    value={defaultCourseSlug}
                    onChange={(event) =>
                      setDefaultCourseSlug(event.target.value as CourseSlug)
                    }
                    className={`h-9 w-full rounded-lg border border-border bg-surface px-3 text-xs text-foreground disabled:opacity-50 ${FOCUS_RING_CLASS}`}
                    data-testid="bulk-default-course"
                  >
                    {courses.map((course) => (
                      <option key={course.id} value={course.slug}>
                        {locale === 'en' ? course.titleEn : course.titleVi}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="bulk-default-type">
                    {t('admin.lessons.bulk.defaultType')}
                  </Label>
                  <select
                    id="bulk-default-type"
                    disabled={submitting}
                    value={defaultType}
                    onChange={(event) =>
                      setDefaultType(event.target.value as ResourceType)
                    }
                    className={`h-9 w-full rounded-lg border border-border bg-surface px-3 text-xs text-foreground disabled:opacity-50 ${FOCUS_RING_CLASS}`}
                    data-testid="bulk-default-type"
                  >
                    {RESOURCE_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {t(`courses.type.${type}` as MessageKey)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="bulk-default-scope">
                    {t('admin.lessons.bulk.defaultScope')}
                  </Label>
                  <select
                    id="bulk-default-scope"
                    disabled={submitting}
                    value={defaultAccessScope}
                    onChange={(event) =>
                      setDefaultAccessScope(
                        event.target.value as LessonAccessScope,
                      )
                    }
                    className={`h-9 w-full rounded-lg border border-border bg-surface px-3 text-xs text-foreground disabled:opacity-50 ${FOCUS_RING_CLASS}`}
                    data-testid="bulk-default-scope"
                  >
                    {LESSON_ACCESS_SCOPES.map((scope) => (
                      <option key={scope} value={scope}>
                        {t(`admin.lessons.scope.${scope}` as MessageKey)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="bulk-default-unit">
                    {t('admin.lessons.bulk.defaultUnit')}
                  </Label>
                  <Input
                    id="bulk-default-unit"
                    disabled={submitting}
                    maxLength={120}
                    value={defaultUnit}
                    onChange={(event) => setDefaultUnit(event.target.value)}
                    placeholder="Unit 1..."
                    className="h-9 text-xs"
                    data-testid="bulk-default-unit"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2 lg:col-span-4">
                  <Label htmlFor="bulk-mode-select">
                    {t('admin.lessons.bulk.modeLabel')}
                  </Label>
                  <select
                    id="bulk-mode-select"
                    disabled={submitting}
                    value={mode}
                    onChange={(event) =>
                      setMode(event.target.value as BulkImportMode)
                    }
                    className={`h-9 w-full rounded-lg border border-border bg-surface px-3 text-xs text-foreground disabled:opacity-50 sm:max-w-md ${FOCUS_RING_CLASS}`}
                    data-testid="bulk-mode-select"
                  >
                    <option value="upsert">
                      {t('admin.lessons.bulk.modeUpsert')}
                    </option>
                    <option value="create_only">
                      {t('admin.lessons.bulk.modeCreateOnly')}
                    </option>
                  </select>
                </div>
              </div>

              {hasNonPublicTarget &&
                (classes.length > 0 || students.length > 0) && (
                  <div className="grid gap-3 rounded-xl border border-border bg-surface-subtle/30 p-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-foreground">
                        {t('admin.lessons.fieldAllowedClasses')} (
                        {selectedClassIds.length})
                      </p>
                      <div className="max-h-28 space-y-1 overflow-y-auto rounded-lg border border-border bg-surface p-2">
                        {classes.map((cls) => (
                          <label
                            key={cls.id}
                            className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-surface-subtle"
                          >
                            <input
                              type="checkbox"
                              disabled={submitting}
                              checked={selectedClassIds.includes(cls.id)}
                              onChange={() => toggleClassId(cls.id)}
                            />
                            <span className="font-mono font-semibold">
                              {cls.code}
                            </span>
                            <span className="truncate text-muted-foreground">
                              {cls.name}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-foreground">
                        {t('admin.lessons.fieldAllowedStudents')} (
                        {selectedUserIds.length})
                      </p>
                      <div className="max-h-28 space-y-1 overflow-y-auto rounded-lg border border-border bg-surface p-2">
                        {students.map((stu) => (
                          <label
                            key={stu.id}
                            className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-surface-subtle"
                          >
                            <input
                              type="checkbox"
                              disabled={submitting}
                              checked={selectedUserIds.includes(stu.id)}
                              onChange={() => toggleUserId(stu.id)}
                            />
                            <span className="font-medium text-foreground">
                              {stu.name}
                            </span>
                            <span className="font-mono text-muted-foreground">
                              {stu.username ? `@${stu.username}` : stu.email}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

              {/* File + Sample actions */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="lesson-bulk-textarea">
                  {t('admin.lessons.bulk.inputLabel')}
                </Label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".txt,.csv,text/plain,text/csv"
                    disabled={submitting}
                    onClick={(event) => {
                      event.currentTarget.value = '';
                    }}
                    onChange={handleFileChange}
                    className="hidden"
                    id="lesson-bulk-file"
                    data-testid="lesson-bulk-file-input"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={submitting}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    {t('admin.lessons.bulk.loadFile')}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={submitting}
                    onClick={() => {
                      setRawText(buildSampleBulkText(locale));
                      setApiError(null);
                    }}
                    data-testid="lesson-bulk-insert-sample"
                  >
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    {t('admin.lessons.bulk.insertSample')}
                  </Button>
                </div>
              </div>

              <textarea
                id="lesson-bulk-textarea"
                rows={6}
                disabled={submitting}
                value={rawText}
                onChange={(event) => {
                  setRawText(event.target.value);
                  setApiError(null);
                }}
                placeholder={t('admin.lessons.bulk.inputPlaceholder')}
                data-testid="lesson-bulk-textarea"
                className="w-full rounded-xl border border-border bg-surface p-3 font-mono text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              />

              {parseResult?.headerError && (
                <div
                  role="alert"
                  data-testid="lesson-bulk-header-error"
                  className="flex items-start gap-2 rounded-xl border border-destructive-border bg-destructive-bg p-3 text-xs text-destructive-text"
                >
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    {t(
                      `admin.lessons.bulk.headerError.${parseResult.headerError}` as MessageKey,
                    )}
                  </span>
                </div>
              )}

              {apiError && (
                <div
                  role="alert"
                  data-testid="lesson-bulk-api-error"
                  className="flex items-start gap-2 rounded-xl border border-destructive-border bg-destructive-bg p-3 text-xs text-destructive-text"
                >
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{apiError}</span>
                </div>
              )}

              {parseResult && parseResult.rows.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-foreground">
                      {t('admin.lessons.bulk.previewTitle')}
                    </h3>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <Badge variant="outline" data-testid="bulk-preview-total">
                        {t('admin.lessons.bulk.statsTotal')}:{' '}
                        {parseResult.rows.length}
                      </Badge>
                      <Badge variant="success" data-testid="bulk-preview-valid">
                        {t('admin.lessons.bulk.statsValid')}:{' '}
                        {parseResult.validCount}
                      </Badge>
                      {parseResult.invalidCount > 0 && (
                        <Badge
                          variant="destructive"
                          data-testid="bulk-preview-invalid"
                        >
                          {t('admin.lessons.bulk.statsInvalid')}:{' '}
                          {parseResult.invalidCount}
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="max-h-60 overflow-auto rounded-xl border border-border">
                    <table
                      data-testid="lesson-bulk-preview-table"
                      className="w-full border-collapse text-left text-xs"
                    >
                      <thead className="sticky top-0 border-b border-border bg-surface-subtle text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2 font-semibold">
                            {t('admin.lessons.bulk.colRow')}
                          </th>
                          <th className="px-3 py-2 font-semibold">
                            {t('admin.lessons.bulk.colTitle')}
                          </th>
                          <th className="px-3 py-2 font-semibold">
                            {t('admin.lessons.bulk.colSlug')}
                          </th>
                          <th className="px-3 py-2 font-semibold">
                            {t('admin.lessons.bulk.colUrl')}
                          </th>
                          <th className="px-3 py-2 font-semibold">
                            {t('admin.lessons.bulk.colScope')}
                          </th>
                          <th className="px-3 py-2 font-semibold">
                            {t('admin.lessons.bulk.colStatus')}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {parseResult.rows.map((row) => (
                          <tr
                            key={`${row.rowNumber}-${row.slug}-${row.url}`}
                            data-testid={`bulk-preview-row-${row.rowNumber}`}
                            className={row.valid ? '' : 'bg-destructive-bg/40'}
                          >
                            <td className="px-3 py-2 font-mono text-muted-foreground">
                              {row.rowNumber}
                            </td>
                            <td className="px-3 py-2 font-medium text-foreground">
                              {row.title}
                            </td>
                            <td className="px-3 py-2 font-mono text-muted-foreground">
                              {row.slug || '—'}
                            </td>
                            <td className="max-w-xs truncate px-3 py-2 font-mono text-foreground">
                              {row.url}
                            </td>
                            <td className="px-3 py-2">
                              <Badge variant="secondary">
                                {row.courseSlug.toUpperCase()} ·{' '}
                                {t(
                                  `admin.lessons.scope.${row.accessScope}` as MessageKey,
                                )}
                              </Badge>
                            </td>
                            <td className="px-3 py-2">
                              {row.valid ? (
                                <Badge variant="success">
                                  {t('admin.lessons.bulk.rowValid')}
                                </Badge>
                              ) : (
                                <span
                                  data-testid={`bulk-row-error-${row.rowNumber}`}
                                  className="font-medium text-destructive-text"
                                >
                                  {row.errors
                                    .map((code) => t(mapRowErrorKey(code)))
                                    .join(' · ')}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4" data-testid="lesson-bulk-result">
              <div className="flex items-start gap-3 rounded-xl border border-success-border bg-success-bg/50 p-4">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-success-text"
                  aria-hidden="true"
                />
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-foreground">
                    {t('admin.lessons.bulk.resultTitle')}
                  </h3>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <Badge
                      variant="success"
                      data-testid="lesson-bulk-created-count"
                    >
                      {t('admin.lessons.bulk.createdCount')}:{' '}
                      {importResult.createdCount}
                    </Badge>
                    <Badge
                      variant="secondary"
                      data-testid="lesson-bulk-updated-count"
                    >
                      {t('admin.lessons.bulk.updatedCount')}:{' '}
                      {importResult.updatedCount}
                    </Badge>
                    <Badge
                      variant="outline"
                      data-testid="lesson-bulk-skipped-count"
                    >
                      {t('admin.lessons.bulk.skippedCount')}:{' '}
                      {importResult.skippedCount}
                    </Badge>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-6 py-4">
          {!importResult ? (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={onClose}
              >
                {t('admin.lessons.cancel')}
              </Button>
              <Button
                type="button"
                disabled={
                  !parseResult?.ok ||
                  parseResult.validRows.length === 0 ||
                  submitting
                }
                onClick={handleConfirmImport}
                data-testid="lesson-bulk-confirm"
              >
                {submitting
                  ? t('admin.lessons.bulk.importing')
                  : t('admin.lessons.bulk.confirmButton')}
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={handleReset}
                data-testid="lesson-bulk-more"
              >
                {t('admin.lessons.bulk.importMore')}
              </Button>
              <Button
                type="button"
                onClick={onClose}
                data-testid="lesson-bulk-done"
              >
                {t('admin.lessons.bulk.closeButton')}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
