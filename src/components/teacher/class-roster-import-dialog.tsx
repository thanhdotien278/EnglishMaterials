'use client';

import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { ClassItem } from '@/lib/classes/queries';
import {
  buildCredentialsCsvFilename,
  buildRosterTemplateCsv,
  generateCredentialsCsv,
  MAX_ROSTER_CSV_BYTES,
  parseRosterCsv,
  type RosterCsvParseResult,
  type RosterHeaderErrorCode,
  type RosterRowErrorCode,
} from '@/lib/classes/roster-csv';
import type { RosterImportSummary } from '@/lib/classes/roster-import';
import type { MessageKey } from '@/lib/i18n/messages';

interface ClassRosterImportDialogProps {
  classItem: ClassItem;
  onClose: () => void;
  onImported: () => void;
}

function readFileAsUtf8Text(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('READ_FAILED'));
    reader.readAsText(file, 'UTF-8');
  });
}

function triggerCsvDownload(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  try {
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 0);
  }
}

function mapHeaderErrorKey(
  code: RosterHeaderErrorCode | 'CSV_TOO_LARGE',
): MessageKey {
  switch (code) {
    case 'EMPTY_CSV':
      return 'classes.roster.headerError.EMPTY_CSV';
    case 'ENCODING_ERROR':
      return 'classes.roster.headerError.ENCODING_ERROR';
    case 'MALFORMED_CSV':
      return 'classes.roster.headerError.MALFORMED_CSV';
    case 'MISSING_COLUMNS':
      return 'classes.roster.headerError.MISSING_COLUMNS';
    case 'DUPLICATE_HEADER':
      return 'classes.roster.headerError.DUPLICATE_HEADER';
    case 'NO_DATA_ROWS':
      return 'classes.roster.headerError.NO_DATA_ROWS';
    case 'TOO_MANY_ROWS':
      return 'classes.roster.headerError.TOO_MANY_ROWS';
    case 'CSV_TOO_LARGE':
      return 'classes.roster.headerError.CSV_TOO_LARGE';
  }
}

function mapRowErrorKey(code: RosterRowErrorCode): MessageKey {
  switch (code) {
    case 'MISSING_FULL_NAME':
      return 'classes.roster.rowError.MISSING_FULL_NAME';
    case 'INVALID_FULL_NAME':
      return 'classes.roster.rowError.INVALID_FULL_NAME';
    case 'MISSING_STUDENT_CODE':
      return 'classes.roster.rowError.MISSING_STUDENT_CODE';
    case 'INVALID_STUDENT_CODE':
      return 'classes.roster.rowError.INVALID_STUDENT_CODE';
    case 'DUPLICATE_STUDENT_CODE':
      return 'classes.roster.rowError.DUPLICATE_STUDENT_CODE';
    case 'MISSING_USERNAME':
      return 'classes.roster.rowError.MISSING_USERNAME';
    case 'INVALID_USERNAME':
      return 'classes.roster.rowError.INVALID_USERNAME';
    case 'DUPLICATE_USERNAME':
      return 'classes.roster.rowError.DUPLICATE_USERNAME';
    case 'INVALID_EMAIL':
      return 'classes.roster.rowError.INVALID_EMAIL';
    case 'DUPLICATE_EMAIL':
      return 'classes.roster.rowError.DUPLICATE_EMAIL';
    case 'COLUMN_COUNT_MISMATCH':
      return 'classes.roster.rowError.COLUMN_COUNT_MISMATCH';
  }
}

function mapApiErrorKey(
  status: number,
  code?: string | null,
): MessageKey {
  if (status === 401 || code === 'UNAUTHORIZED') {
    return 'classes.roster.apiError.UNAUTHORIZED';
  }
  if (status === 403 || code === 'FORBIDDEN' || code === 'FORBIDDEN_ORIGIN') {
    return 'classes.roster.apiError.FORBIDDEN';
  }
  switch (code) {
    case 'USER_ROLE_CONFLICT':
      return 'classes.roster.apiError.USER_ROLE_CONFLICT';
    case 'EMAIL_USERNAME_MISMATCH':
      return 'classes.roster.apiError.EMAIL_USERNAME_MISMATCH';
    case 'COURSE_ENROLLMENT_CONFLICT':
      return 'classes.roster.apiError.COURSE_ENROLLMENT_CONFLICT';
    case 'CSV_TOO_LARGE':
      return 'classes.roster.apiError.CSV_TOO_LARGE';
    case 'CLASS_NOT_FOUND':
      return 'classes.roster.apiError.CLASS_NOT_FOUND';
    case 'CONFLICT':
      return 'classes.roster.apiError.CONFLICT';
    case 'DATABASE_UNAVAILABLE':
      return 'classes.roster.apiError.DATABASE_UNAVAILABLE';
    default:
      return 'classes.roster.apiError.generic';
  }
}

export function ClassRosterImportDialog({
  classItem,
  onClose,
  onImported,
}: ClassRosterImportDialogProps) {
  const { t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const readSeqRef = useRef(0);
  const submittingRef = useRef(false);

  const [fileName, setFileName] = useState<string | null>(null);
  const [csvText, setCsvText] = useState<string>('');
  const [parseResult, setParseResult] = useState<RosterCsvParseResult | null>(
    null,
  );
  const [clientHeaderError, setClientHeaderError] = useState<
    'CSV_TOO_LARGE' | null
  >(null);
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [importResult, setImportResult] =
    useState<RosterImportSummary | null>(null);
  const [hasDownloadedCredentials, setHasDownloadedCredentials] =
    useState(false);
  const [pendingDiscardAction, setPendingDiscardAction] = useState<
    'close' | 'reset' | null
  >(null);

  const resetSelection = useCallback(() => {
    readSeqRef.current += 1;
    setFileName(null);
    setCsvText('');
    setParseResult(null);
    setClientHeaderError(null);
    setApiError(null);
    setImportResult(null);
    setHasDownloadedCredentials(false);
    setPendingDiscardAction(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  const hasUndownloadedCredentials = Boolean(
    importResult &&
      importResult.createdCount > 0 &&
      !hasDownloadedCredentials,
  );

  const requestClose = useCallback(() => {
    if (submittingRef.current || submitting) {
      return;
    }
    if (hasUndownloadedCredentials) {
      setPendingDiscardAction('close');
      return;
    }
    onClose();
  }, [hasUndownloadedCredentials, onClose, submitting]);

  const requestReset = useCallback(() => {
    if (submittingRef.current || submitting) {
      return;
    }
    if (hasUndownloadedCredentials) {
      setPendingDiscardAction('reset');
      return;
    }
    resetSelection();
  }, [hasUndownloadedCredentials, resetSelection, submitting]);

  useEffect(() => {
    headingRef.current?.focus?.();
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !submittingRef.current && !submitting) {
        requestClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [requestClose, submitting]);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    const seq = ++readSeqRef.current;
    setApiError(null);
    setImportResult(null);
    setHasDownloadedCredentials(false);
    setPendingDiscardAction(null);
    setFileName(file.name);
    setCsvText('');
    setParseResult(null);

    if (file.size > MAX_ROSTER_CSV_BYTES) {
      setClientHeaderError('CSV_TOO_LARGE');
      return;
    }

    setClientHeaderError(null);
    try {
      const content = await readFileAsUtf8Text(file);
      if (seq !== readSeqRef.current) {
        return;
      }
      setCsvText(content);
      setParseResult(parseRosterCsv(content));
    } catch {
      if (seq !== readSeqRef.current) {
        return;
      }
      setCsvText('');
      setParseResult({
        ok: false,
        headerError: 'MALFORMED_CSV',
        missingColumns: [],
        rows: [],
        validRows: [],
        validCount: 0,
        invalidCount: 0,
      });
    }
  }

  async function handleConfirmImport() {
    if (
      submittingRef.current ||
      !parseResult?.ok ||
      parseResult.validRows.length === 0 ||
      submitting
    ) {
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setApiError(null);

    try {
      const response = await fetch(
        `/api/teacher/classes/${encodeURIComponent(classItem.id)}/roster-import`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ csvText }),
        },
      );

      const payload = (await response.json().catch(() => null)) as {
        import?: RosterImportSummary;
        error?: string;
        rowNumber?: number;
        username?: string;
      } | null;

      if (!response.ok || !payload?.import) {
        const baseMessage = t(mapApiErrorKey(response.status, payload?.error));
        const contextSuffix =
          payload?.rowNumber !== undefined
            ? ` (#${payload.rowNumber}${payload.username ? ` · ${payload.username}` : ''})`
            : '';
        setApiError(`${baseMessage}${contextSuffix}`);
        return;
      }

      setImportResult(payload.import);
      setHasDownloadedCredentials(false);
      setPendingDiscardAction(null);
      onImported();
    } catch {
      setApiError(t('classes.roster.apiError.generic'));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  function handleDownloadTemplate() {
    triggerCsvDownload('mau-danh-sach-lop.csv', buildRosterTemplateCsv());
  }

  function handleDownloadCredentials() {
    if (!importResult) {
      return;
    }
    const csvContent = generateCredentialsCsv(importResult.credentials);
    const filename = buildCredentialsCsvFilename(importResult.classCode);
    triggerCsvDownload(filename, csvContent);
    setHasDownloadedCredentials(true);
    setPendingDiscardAction(null);
  }

  const headerErrorMessage = clientHeaderError
    ? t(mapHeaderErrorKey(clientHeaderError))
    : parseResult?.headerError
      ? `${t(mapHeaderErrorKey(parseResult.headerError))}${
          parseResult.missingColumns.length > 0
            ? ` ${parseResult.missingColumns.join(', ')}`
            : ''
        }`
      : null;

  const showResetButton = Boolean(
    parseResult || clientHeaderError || fileName,
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="roster-import-dialog-title"
        data-testid="roster-import-dialog"
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="font-mono">
                {classItem.code}
              </Badge>
              <span className="text-xs text-muted-foreground">
                {classItem.name}
              </span>
            </div>
            <h2
              ref={headingRef}
              tabIndex={-1}
              id="roster-import-dialog-title"
              className="text-lg font-bold text-foreground focus:outline-none"
            >
              {t('classes.roster.dialogTitle')}
            </h2>
            <p className="text-xs text-muted-foreground">
              {t('classes.roster.dialogDesc')}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={submitting}
            onClick={requestClose}
            aria-label={t('classes.roster.closeAria')}
            data-testid="roster-import-close"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {!importResult ? (
            <>
              {/* Upload bar & template download */}
              <div className="flex flex-col gap-3 rounded-xl border border-dashed border-border bg-surface-subtle/60 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <label
                    htmlFor="roster-csv-file"
                    className="flex items-center gap-2 text-sm font-semibold text-foreground"
                  >
                    <Upload className="h-4 w-4 text-primary" aria-hidden="true" />
                    {t('classes.roster.fileLabel')}
                  </label>
                  <p className="text-xs text-muted-foreground">
                    {t('classes.roster.fileHint')}
                  </p>
                  <input
                    ref={fileInputRef}
                    id="roster-csv-file"
                    type="file"
                    accept=".csv,text/csv"
                    disabled={submitting}
                    onClick={(event) => {
                      event.currentTarget.value = '';
                    }}
                    onChange={handleFileChange}
                    data-testid="roster-csv-file-input"
                    className="mt-2 block w-full text-xs text-foreground file:mr-3 file:cursor-pointer file:rounded-lg file:border file:border-border file:bg-surface file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground hover:file:bg-surface-subtle"
                  />
                  {fileName && (
                    <p className="text-xs font-medium text-primary">
                      {t('classes.roster.selectedFilePrefix')} {fileName}
                    </p>
                  )}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadTemplate}
                  data-testid="roster-download-template"
                >
                  <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                  {t('classes.roster.templateButton')}
                </Button>
              </div>

              {headerErrorMessage && (
                <div
                  role="alert"
                  data-testid="roster-header-error"
                  className="flex items-start gap-2.5 rounded-xl border border-destructive-border bg-destructive-bg p-3.5 text-xs text-destructive-text"
                >
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{headerErrorMessage}</span>
                </div>
              )}

              {apiError && (
                <div
                  role="alert"
                  data-testid="roster-api-error"
                  className="flex items-start gap-2.5 rounded-xl border border-destructive-border bg-destructive-bg p-3.5 text-xs text-destructive-text"
                >
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{apiError}</span>
                </div>
              )}

              {/* Preview Table */}
              {parseResult && parseResult.rows.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-foreground">
                      {t('classes.roster.previewSummaryTitle')}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Badge variant="outline" data-testid="roster-preview-total">
                        {t('classes.roster.statsTotal')}: {parseResult.rows.length}
                      </Badge>
                      <Badge variant="success" data-testid="roster-preview-valid">
                        {t('classes.roster.statsValid')}: {parseResult.validCount}
                      </Badge>
                      {parseResult.invalidCount > 0 && (
                        <Badge
                          variant="destructive"
                          data-testid="roster-preview-invalid"
                        >
                          {t('classes.roster.statsInvalid')}:{' '}
                          {parseResult.invalidCount}
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-border">
                    <table
                      data-testid="roster-preview-table"
                      className="w-full border-collapse text-left text-xs"
                    >
                      <thead className="border-b border-border bg-surface-subtle text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2 font-semibold">
                            {t('classes.roster.colRow')}
                          </th>
                          <th className="px-3 py-2 font-semibold">
                            {t('classes.roster.colFullName')}
                          </th>
                          <th className="px-3 py-2 font-semibold">
                            {t('classes.roster.colStudentCode')}
                          </th>
                          <th className="px-3 py-2 font-semibold">
                            {t('classes.roster.colUsername')}
                          </th>
                          <th className="px-3 py-2 font-semibold">
                            {t('classes.roster.colEmail')}
                          </th>
                          <th className="px-3 py-2 font-semibold">
                            {t('classes.roster.colStatus')}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {parseResult.rows.map((row) => (
                          <tr
                            key={`${row.rowNumber}-${row.username || row.studentCode}`}
                            data-testid={`roster-preview-row-${row.rowNumber}`}
                            className={row.valid ? '' : 'bg-destructive-bg/40'}
                          >
                            <td className="px-3 py-2 font-mono text-muted-foreground">
                              {row.rowNumber}
                            </td>
                            <td className="px-3 py-2 font-medium text-foreground">
                              {row.fullName || '—'}
                            </td>
                            <td className="px-3 py-2 font-mono text-foreground">
                              {row.studentCode || '—'}
                            </td>
                            <td className="px-3 py-2 font-mono text-foreground">
                              {row.username || '—'}
                            </td>
                            <td className="px-3 py-2 text-muted-foreground">
                              {row.email ?? '—'}
                            </td>
                            <td className="px-3 py-2">
                              {row.valid ? (
                                <Badge variant="success">
                                  {t('classes.roster.rowValid')}
                                </Badge>
                              ) : (
                                <span className="font-medium text-destructive-text">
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
            /* Result + Credential Sheet Export */
            <div className="space-y-4" data-testid="roster-import-result">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-success-border bg-success-bg/50 p-4">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="mt-0.5 h-5 w-5 shrink-0 text-success-text"
                    aria-hidden="true"
                  />
                  <div>
                    <h3 className="text-sm font-bold text-foreground">
                      {t('classes.roster.resultTitle')}
                    </h3>
                    <div className="mt-1.5 flex flex-wrap gap-2 text-xs">
                      <Badge variant="success" data-testid="roster-created-count">
                        {t('classes.roster.createdCountLabel')}:{' '}
                        {importResult.createdCount}
                      </Badge>
                      <Badge variant="secondary" data-testid="roster-linked-count">
                        {t('classes.roster.linkedCountLabel')}:{' '}
                        {importResult.linkedCount}
                      </Badge>
                      <Badge variant="outline" data-testid="roster-existing-count">
                        {t('classes.roster.alreadyEnrolledCountLabel')}:{' '}
                        {importResult.alreadyEnrolledCount}
                      </Badge>
                    </div>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="gold"
                  onClick={handleDownloadCredentials}
                  data-testid="roster-download-credentials"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {t('classes.roster.downloadCredentialsButton')}
                </Button>
              </div>

              {importResult.createdCount > 0 && (
                <div
                  data-testid="roster-onetime-warning"
                  className="flex items-start gap-2.5 rounded-xl border border-accent-gold/30 bg-accent-gold-bg/40 p-3.5 text-xs text-foreground"
                >
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-accent-gold-text"
                    aria-hidden="true"
                  />
                  <span>{t('classes.roster.oneTimeWarning')}</span>
                </div>
              )}

              {pendingDiscardAction && (
                <div
                  role="alertdialog"
                  aria-label={t('classes.roster.closeConfirmWarning')}
                  data-testid="roster-discard-confirm"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive-border bg-destructive-bg p-3.5 text-xs text-destructive-text"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="font-medium">
                      {t('classes.roster.closeConfirmWarning')}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setPendingDiscardAction(null)}
                      data-testid="roster-discard-stay"
                    >
                      {t('classes.roster.closeConfirmStay')}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={() => {
                        if (pendingDiscardAction === 'reset') {
                          resetSelection();
                        } else {
                          onClose();
                        }
                      }}
                      data-testid="roster-discard-proceed"
                    >
                      {t('classes.roster.closeConfirmProceed')}
                    </Button>
                  </div>
                </div>
              )}

              <div className="overflow-x-auto rounded-xl border border-border">
                <table
                  data-testid="roster-result-table"
                  className="w-full border-collapse text-left text-xs"
                >
                  <thead className="border-b border-border bg-surface-subtle text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-semibold">
                        {t('classes.roster.colFullName')}
                      </th>
                      <th className="px-3 py-2 font-semibold">
                        {t('classes.roster.colStudentCode')}
                      </th>
                      <th className="px-3 py-2 font-semibold">
                        {t('classes.roster.colUsername')}
                      </th>
                      <th className="px-3 py-2 font-semibold">
                        {t('classes.roster.colStatus')}
                      </th>
                      <th className="px-3 py-2 font-semibold">
                        {t('classes.roster.colTempPassword')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {importResult.credentials.map((entry) => (
                      <tr key={`${entry.rowNumber}-${entry.username || entry.studentCode}`}>
                        <td className="px-3 py-2 font-medium text-foreground">
                          {entry.fullName}
                        </td>
                        <td className="px-3 py-2 font-mono text-foreground">
                          {entry.studentCode}
                        </td>
                        <td className="px-3 py-2 font-mono text-foreground">
                          {entry.username || '—'}
                        </td>
                        <td className="px-3 py-2">
                          <Badge
                            variant={
                              entry.outcome === 'created'
                                ? 'success'
                                : 'secondary'
                            }
                          >
                            {t(`classes.roster.outcome.${entry.outcome}`)}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 font-mono font-semibold text-foreground">
                          {entry.tempPassword ??
                            t('classes.roster.existingPasswordDash')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-6 py-4">
          {!importResult ? (
            <>
              <div>
                {showResetButton && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={submitting}
                    onClick={requestReset}
                    data-testid="roster-reset-button"
                  >
                    {t('classes.roster.resetButton')}
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={submitting}
                  onClick={requestClose}
                >
                  {t('classes.cancelButton')}
                </Button>
                <Button
                  type="button"
                  disabled={
                    !parseResult?.ok ||
                    parseResult.validRows.length === 0 ||
                    submitting
                  }
                  onClick={handleConfirmImport}
                  data-testid="roster-import-confirm"
                >
                  {submitting
                    ? t('classes.roster.importing')
                    : t('classes.roster.confirmButton')}
                </Button>
              </div>
            </>
          ) : (
            <div className="ml-auto flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={requestReset}
                data-testid="roster-import-another"
              >
                {t('classes.roster.resetButton')}
              </Button>
              <Button
                type="button"
                onClick={requestClose}
                data-testid="roster-import-done"
              >
                {t('classes.roster.closeButton')}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
