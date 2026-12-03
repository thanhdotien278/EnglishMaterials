'use client';

import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Lock,
  Save,
  Send,
  ShieldAlert,
} from 'lucide-react';
import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
} from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { getModuleTypeLabel } from '@/components/results/formatters';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Toast } from '@/components/ui/toast';
import type { SubmissionTelemetry } from '@/db/schema';
import type { MessageKey } from '@/lib/i18n/messages';
import { countWords } from '@/lib/results/revisions';
import { cn } from '@/lib/utils';
import {
  computeRemainingSeconds,
  formatCountdown,
  formatSavedTimeHHMM,
} from '@/lib/writing/practice-modes';
import {
  assembleSubmissionText,
  mapPracticeApiErrorToMessageKey,
  MAX_PRACTICE_DURATION_SEC,
  MAX_PRACTICE_RECORD_KEY_LENGTH,
  MAX_PRACTICE_SECTION_LENGTH,
  MAX_PRACTICE_SECTIONS,
  MAX_PRACTICE_STEP_KEYS,
  MAX_PRACTICE_TEXT_LENGTH,
  MAX_PRACTICE_TITLE_LENGTH,
  MAX_TELEMETRY_TAB_SWITCHES,
  mergeStepElapsedMonotonic,
  mergeTelemetryMonotonic,
  sanitizeTelemetry,
} from '@/lib/writing/practice-telemetry';
import type {
  PracticeWorkspaceData,
  SubmitPracticeResultData,
} from '@/lib/writing/practice-types';

interface WritingPracticeWorkspaceClientProps {
  workspace: PracticeWorkspaceData;
}

type AutosaveState = 'idle' | 'unsaved' | 'saving' | 'saved' | 'error';

interface LocalBackupPayload {
  updatedAt: string;
  baseServerUpdatedAt: string | null;
  text: string;
  title: string;
  sections: Record<string, string>;
  activeStepIndex: number;
  stepElapsedSec: Record<string, number>;
  durationSec: number;
  telemetry: SubmissionTelemetry;
}

const PROTOTYPE_POLLUTION_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);
const KEEPALIVE_MAX_BYTES = 60 * 1024;
const EMPTY_TELEMETRY: SubmissionTelemetry = {
  tabSwitches: 0,
  pasteEvents: [],
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function sanitizeLocalSections(raw: unknown): Record<string, string> {
  if (!isPlainObject(raw)) {
    return {};
  }
  const clean: Record<string, string> = {};
  let count = 0;
  for (const [key, value] of Object.entries(raw)) {
    const trimmedKey = key.trim();
    if (
      !trimmedKey ||
      trimmedKey.length > MAX_PRACTICE_RECORD_KEY_LENGTH ||
      PROTOTYPE_POLLUTION_KEYS.has(trimmedKey) ||
      typeof value !== 'string'
    ) {
      continue;
    }
    clean[trimmedKey] = value.slice(0, MAX_PRACTICE_SECTION_LENGTH);
    count += 1;
    if (count >= MAX_PRACTICE_SECTIONS) {
      break;
    }
  }
  return clean;
}

function sanitizeLocalStepElapsed(raw: unknown): Record<string, number> {
  if (!isPlainObject(raw)) {
    return {};
  }
  const clean: Record<string, number> = {};
  let count = 0;
  for (const [key, value] of Object.entries(raw)) {
    const trimmedKey = key.trim();
    if (
      !trimmedKey ||
      trimmedKey.length > MAX_PRACTICE_RECORD_KEY_LENGTH ||
      PROTOTYPE_POLLUTION_KEYS.has(trimmedKey) ||
      typeof value !== 'number' ||
      !Number.isFinite(value) ||
      value < 0
    ) {
      continue;
    }
    clean[trimmedKey] = Math.min(MAX_PRACTICE_DURATION_SEC, Math.floor(value));
    count += 1;
    if (count >= MAX_PRACTICE_STEP_KEYS) {
      break;
    }
  }
  return clean;
}

function getBackupStorageKey(workspace: PracticeWorkspaceData): string {
  return `em:writing-practice:v1:${workspace.viewerId}:${workspace.assignment.id}:${workspace.attemptNo}`;
}

function readLocalBackup(
  key: string,
  serverUpdatedAt: string | null,
  strictMode: boolean,
): LocalBackupPayload | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!isPlainObject(parsed) || typeof parsed.updatedAt !== 'string') {
      return null;
    }
    const localMs = Date.parse(parsed.updatedAt);
    if (!Number.isFinite(localMs)) {
      return null;
    }

    const baseServerUpdatedAt =
      typeof parsed.baseServerUpdatedAt === 'string'
        ? parsed.baseServerUpdatedAt
        : null;

    if (serverUpdatedAt) {
      const matchesServerBase =
        baseServerUpdatedAt !== null && baseServerUpdatedAt === serverUpdatedAt;
      if (!matchesServerBase) {
        const serverMs = Date.parse(serverUpdatedAt);
        if (Number.isFinite(serverMs) && localMs <= serverMs) {
          return null;
        }
      }
    }

    return {
      updatedAt: parsed.updatedAt,
      baseServerUpdatedAt,
      text:
        typeof parsed.text === 'string'
          ? parsed.text.slice(0, MAX_PRACTICE_TEXT_LENGTH)
          : '',
      title:
        typeof parsed.title === 'string'
          ? parsed.title.slice(0, MAX_PRACTICE_TITLE_LENGTH)
          : '',
      sections: sanitizeLocalSections(parsed.sections),
      activeStepIndex:
        typeof parsed.activeStepIndex === 'number' &&
        Number.isInteger(parsed.activeStepIndex) &&
        parsed.activeStepIndex >= 0
          ? parsed.activeStepIndex
          : 0,
      stepElapsedSec: sanitizeLocalStepElapsed(parsed.stepElapsedSec),
      durationSec:
        typeof parsed.durationSec === 'number' &&
        Number.isFinite(parsed.durationSec) &&
        parsed.durationSec >= 0
          ? Math.min(MAX_PRACTICE_DURATION_SEC, Math.floor(parsed.durationSec))
          : 0,
      telemetry: strictMode
        ? sanitizeTelemetry(parsed.telemetry)
        : { ...EMPTY_TELEMETRY },
    };
  } catch {
    return null;
  }
}

export function WritingPracticeWorkspaceClient({
  workspace,
}: WritingPracticeWorkspaceClientProps) {
  const { locale, t } = useLanguage();
  const storageKey = useMemo(() => getBackupStorageKey(workspace), [workspace]);
  const isReadOnlyPreview = Boolean(workspace.readOnlyPreview);

  // Deterministic initial state from server draft only (prevents SSR/client hydration mismatch).
  const initialServerState = useMemo(() => {
    const serverDraft = !isReadOnlyPreview ? workspace.draft : null;
    if (serverDraft) {
      return {
        text: serverDraft.text,
        title: serverDraft.title,
        sections: serverDraft.sections,
        activeStepIndex: Math.min(
          serverDraft.practiceState.activeStepIndex,
          Math.max(0, workspace.effectiveSteps.length - 1),
        ),
        stepElapsedSec: serverDraft.practiceState.stepElapsedSec,
        durationSec: Math.min(
          workspace.assignment.timeLimitSec,
          Math.max(0, serverDraft.durationSec),
        ),
        telemetry: workspace.assignment.strictMode
          ? serverDraft.telemetry
          : { ...EMPTY_TELEMETRY },
        savedAt: serverDraft.updatedAt,
      };
    }

    return {
      text: '',
      title: '',
      sections: {} as Record<string, string>,
      activeStepIndex: 0,
      stepElapsedSec: {} as Record<string, number>,
      durationSec: 0,
      telemetry: { ...EMPTY_TELEMETRY },
      savedAt: null as string | null,
    };
  }, [isReadOnlyPreview, workspace]);

  const [text, setText] = useState(initialServerState.text);
  const [title, setTitle] = useState(initialServerState.title);
  const [sections, setSections] = useState<Record<string, string>>(
    initialServerState.sections,
  );
  const [activeStepIndex, setActiveStepIndex] = useState(
    initialServerState.activeStepIndex,
  );
  const [stepElapsedSec, setStepElapsedSec] = useState<Record<string, number>>(
    initialServerState.stepElapsedSec,
  );
  const [durationSec, setDurationSec] = useState(
    initialServerState.durationSec,
  );
  const [telemetry, setTelemetry] = useState<SubmissionTelemetry>(
    initialServerState.telemetry,
  );

  const [autosaveState, setAutosaveState] = useState<AutosaveState>(
    initialServerState.savedAt ? 'saved' : 'idle',
  );
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(
    initialServerState.savedAt,
  );
  const [localBackupRestoreTick, setLocalBackupRestoreTick] = useState(0);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAutoSubmitting, setIsAutoSubmitting] = useState(false);
  const [submitResult, setSubmitResult] =
    useState<SubmitPracticeResultData | null>(null);
  const [errorMessageKey, setErrorMessageKey] = useState<MessageKey | null>(
    null,
  );
  const [toast, setToast] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  // Refs hold the freshest mutable state for timers, unload, and async save/submit calls.
  const latestPayloadRef = useRef({
    text: initialServerState.text,
    title: initialServerState.title,
    sections: initialServerState.sections,
    activeStepIndex: initialServerState.activeStepIndex,
    stepElapsedSec: initialServerState.stepElapsedSec,
    durationSec: initialServerState.durationSec,
    telemetry: initialServerState.telemetry,
  });
  latestPayloadRef.current = {
    text,
    title,
    sections,
    activeStepIndex,
    stepElapsedSec,
    durationSec,
    telemetry,
  };

  const lastSavedAtRef = useRef<string | null>(initialServerState.savedAt);
  const hasHydratedLocalBackupRef = useRef(false);
  const editRevisionRef = useRef(0);
  const isDirtyRef = useRef(false);
  const isSubmittingRef = useRef(false);
  const autoSubmitTriggeredRef = useRef(false);
  const draftAbortControllerRef = useRef<AbortController | null>(null);
  const lastTickMsRef = useRef<number>(Date.now());

  const totalLimitSec = workspace.assignment.timeLimitSec;
  const remainingSec = computeRemainingSeconds(totalLimitSec, durationSec);
  const isTimedOut = remainingSec <= 0;
  const isReadyEditable =
    workspace.state === 'ready' && !submitResult && !isReadOnlyPreview;

  const activeStep =
    workspace.effectiveSteps[activeStepIndex] ?? workspace.effectiveSteps[0];
  const activeStepElapsed = activeStep
    ? (stepElapsedSec[activeStep.id] ?? 0)
    : 0;
  const activeStepRemaining = activeStep
    ? Math.max(0, activeStep.durationSec - activeStepElapsed)
    : 0;

  const mainWordCount = useMemo(() => countWords(text), [text]);
  const notesWordCount = useMemo(
    () => countWords(assembleSubmissionText('', sections)),
    [sections],
  );

  const minWords =
    workspace.assignment.promptConfig.minWords ??
    workspace.modeConfig.recommendedMinWords;
  const maxWords =
    workspace.assignment.promptConfig.maxWords ??
    workspace.modeConfig.recommendedMaxWords;
  const isWordCountInRange =
    mainWordCount >= minWords && mainWordCount <= maxWords;

  const markDirty = useCallback(() => {
    editRevisionRef.current += 1;
    isDirtyRef.current = true;
    setAutosaveState('unsaved');
  }, []);

  const writeLocalBackup = useCallback(() => {
    if (
      !hasHydratedLocalBackupRef.current ||
      !isReadyEditable ||
      typeof window === 'undefined'
    ) {
      return;
    }
    try {
      const payload: LocalBackupPayload = {
        updatedAt: new Date().toISOString(),
        baseServerUpdatedAt: lastSavedAtRef.current,
        ...latestPayloadRef.current,
      };
      window.localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // Ignore storage quota / private mode failures.
    }
  }, [isReadyEditable, storageKey]);

  const clearLocalBackup = useCallback(() => {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // Ignore storage cleanup failures.
    }
  }, [storageKey]);

  // Restore & merge unsynced localStorage backup after hydration so SSR HTML matches client render #1.
  useEffect(() => {
    if (!isReadyEditable) {
      hasHydratedLocalBackupRef.current = true;
      return;
    }
    if (hasHydratedLocalBackupRef.current) {
      return;
    }
    hasHydratedLocalBackupRef.current = true;

    const serverDraft = workspace.draft;
    const localBackup = readLocalBackup(
      storageKey,
      serverDraft?.updatedAt ?? null,
      workspace.assignment.strictMode,
    );
    if (!localBackup) {
      return;
    }

    const maxStepIdx = Math.max(0, workspace.effectiveSteps.length - 1);
    const nextActiveStep = Math.min(localBackup.activeStepIndex, maxStepIdx);
    const mergedSteps = mergeStepElapsedMonotonic(
      serverDraft?.practiceState.stepElapsedSec ?? {},
      localBackup.stepElapsedSec,
    );
    const mergedDuration = Math.min(
      workspace.assignment.timeLimitSec,
      Math.max(serverDraft?.durationSec ?? 0, localBackup.durationSec),
    );
    const mergedTelemetry = workspace.assignment.strictMode
      ? mergeTelemetryMonotonic(
          serverDraft?.telemetry ?? { ...EMPTY_TELEMETRY },
          localBackup.telemetry,
        )
      : { ...EMPTY_TELEMETRY };

    latestPayloadRef.current = {
      text: localBackup.text,
      title: localBackup.title,
      sections: localBackup.sections,
      activeStepIndex: nextActiveStep,
      stepElapsedSec: mergedSteps,
      durationSec: mergedDuration,
      telemetry: mergedTelemetry,
    };

    editRevisionRef.current += 1;
    isDirtyRef.current = true;

    setText(localBackup.text);
    setTitle(localBackup.title);
    setSections(localBackup.sections);
    setActiveStepIndex(nextActiveStep);
    setStepElapsedSec(mergedSteps);
    setDurationSec(mergedDuration);
    setTelemetry(mergedTelemetry);
    setAutosaveState('unsaved');
    setLocalBackupRestoreTick((n) => n + 1);
  }, [
    isReadyEditable,
    storageKey,
    workspace.assignment.strictMode,
    workspace.assignment.timeLimitSec,
    workspace.draft,
    workspace.effectiveSteps.length,
  ]);

  useEffect(() => {
    return () => {
      draftAbortControllerRef.current?.abort();
    };
  }, []);

  const persistDraftNow = useCallback(async (): Promise<boolean> => {
    if (
      !isReadyEditable ||
      isSubmittingRef.current ||
      latestPayloadRef.current.durationSec >= totalLimitSec
    ) {
      return false;
    }

    draftAbortControllerRef.current?.abort();
    const controller = new AbortController();
    draftAbortControllerRef.current = controller;

    const revisionAtStart = editRevisionRef.current;
    setAutosaveState('saving');
    const snapshot = latestPayloadRef.current;

    try {
      const response = await fetch(
        `/api/writing/practice/${encodeURIComponent(workspace.assignment.id)}/draft`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            text: snapshot.text,
            title: snapshot.title || null,
            sections: snapshot.sections,
            activeStepIndex: snapshot.activeStepIndex,
            stepElapsedSec: snapshot.stepElapsedSec,
            durationSec: snapshot.durationSec,
            telemetry: workspace.assignment.strictMode
              ? snapshot.telemetry
              : undefined,
          }),
        },
      );

      if (controller.signal.aborted) {
        return false;
      }

      if (!response.ok) {
        setAutosaveState('error');
        return false;
      }

      const data = (await response.json()) as {
        draft?: { savedAt?: string };
      };
      const savedIso = data.draft?.savedAt ?? new Date().toISOString();
      lastSavedAtRef.current = savedIso;
      setLastSavedAt(savedIso);

      if (editRevisionRef.current === revisionAtStart) {
        isDirtyRef.current = false;
        setAutosaveState('saved');
        clearLocalBackup();
      } else {
        isDirtyRef.current = true;
        setAutosaveState('unsaved');
      }
      return true;
    } catch (error) {
      if ((error as { name?: string })?.name === 'AbortError') {
        return false;
      }
      setAutosaveState('error');
      return false;
    }
  }, [
    clearLocalBackup,
    isReadyEditable,
    totalLimitSec,
    workspace.assignment.id,
    workspace.assignment.strictMode,
  ]);

  const submitEssay = useCallback(
    async (autoSubmit: boolean) => {
      if (!isReadyEditable || isSubmittingRef.current) {
        return;
      }

      isSubmittingRef.current = true;
      setIsSubmitting(true);
      if (autoSubmit) {
        setIsAutoSubmitting(true);
      }
      setErrorMessageKey(null);
      draftAbortControllerRef.current?.abort();

      const snapshot = latestPayloadRef.current;

      try {
        const response = await fetch(
          `/api/writing/practice/${encodeURIComponent(workspace.assignment.id)}/submit`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: snapshot.text,
              title: snapshot.title || null,
              sections: snapshot.sections,
              activeStepIndex: snapshot.activeStepIndex,
              stepElapsedSec: snapshot.stepElapsedSec,
              durationSec: snapshot.durationSec,
              telemetry: workspace.assignment.strictMode
                ? snapshot.telemetry
                : undefined,
              autoSubmit,
            }),
          },
        );

        const body = (await response.json().catch(() => ({}))) as {
          error?: string;
          submission?: SubmitPracticeResultData;
        };

        if (!response.ok || !body.submission) {
          setErrorMessageKey(mapPracticeApiErrorToMessageKey(body.error));
          isSubmittingRef.current = false;
          setIsSubmitting(false);
          setIsAutoSubmitting(false);
          return;
        }

        clearLocalBackup();
        setSubmitResult(body.submission);
        setConfirmSubmit(false);
        setIsSubmitting(false);
        setIsAutoSubmitting(false);
      } catch {
        setErrorMessageKey('writing.practice.error.generic');
        isSubmittingRef.current = false;
        setIsSubmitting(false);
        setIsAutoSubmitting(false);
      }
    },
    [
      clearLocalBackup,
      isReadyEditable,
      workspace.assignment.id,
      workspace.assignment.strictMode,
    ],
  );

  // Drift-free wall-clock synced 1-second timer for total + per-step countdowns.
  useEffect(() => {
    if (!isReadyEditable || isTimedOut) {
      return;
    }
    lastTickMsRef.current = Date.now();

    const interval = window.setInterval(() => {
      const now = Date.now();
      const elapsedMs = now - lastTickMsRef.current;
      if (elapsedMs < 1000) {
        return;
      }
      const deltaSec = Math.floor(elapsedMs / 1000);
      lastTickMsRef.current += deltaSec * 1000;

      setDurationSec((prev) => Math.min(totalLimitSec, prev + deltaSec));

      const currentStep =
        workspace.effectiveSteps[latestPayloadRef.current.activeStepIndex] ??
        workspace.effectiveSteps[0];
      if (currentStep) {
        setStepElapsedSec((prev) => ({
          ...prev,
          [currentStep.id]: (prev[currentStep.id] ?? 0) + deltaSec,
        }));
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [isReadyEditable, isTimedOut, totalLimitSec, workspace.effectiveSteps]);

  // Trigger automatic submission & close confirm bar once remaining time hits 0.
  useEffect(() => {
    if (isReadyEditable && isTimedOut) {
      setConfirmSubmit(false);
      if (!autoSubmitTriggeredRef.current) {
        autoSubmitTriggeredRef.current = true;
        void submitEssay(true);
      }
    }
  }, [isReadyEditable, isTimedOut, submitEssay]);

  // Debounced autosave (1.5s after content changes) + localStorage safety mirror.
  useEffect(() => {
    if (!isReadyEditable || isTimedOut || !isDirtyRef.current) {
      return;
    }
    writeLocalBackup();
    const timer = window.setTimeout(() => {
      void persistDraftNow();
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [
    activeStepIndex,
    isReadyEditable,
    isTimedOut,
    localBackupRestoreTick,
    persistDraftNow,
    sections,
    text,
    title,
    writeLocalBackup,
  ]);

  // Periodic 15s sync to persist timer progress even while reading/thinking.
  useEffect(() => {
    if (!isReadyEditable || isTimedOut) {
      return;
    }
    const interval = window.setInterval(() => {
      if (!isSubmittingRef.current) {
        writeLocalBackup();
        void persistDraftNow();
      }
    }, 15_000);
    return () => window.clearInterval(interval);
  }, [isReadyEditable, isTimedOut, persistDraftNow, writeLocalBackup]);

  // Best-effort keepalive flush on page unload (< 60 KiB keepalive guard).
  useEffect(() => {
    if (!isReadyEditable) {
      return;
    }
    const handlePageHide = () => {
      if (isSubmittingRef.current) {
        return;
      }
      writeLocalBackup();
      const snapshot = latestPayloadRef.current;
      if (snapshot.durationSec >= totalLimitSec) {
        return;
      }
      try {
        const body = JSON.stringify({
          text: snapshot.text,
          title: snapshot.title || null,
          sections: snapshot.sections,
          activeStepIndex: snapshot.activeStepIndex,
          stepElapsedSec: snapshot.stepElapsedSec,
          durationSec: snapshot.durationSec,
          telemetry: workspace.assignment.strictMode
            ? snapshot.telemetry
            : undefined,
        });
        const byteLength =
          typeof TextEncoder !== 'undefined'
            ? new TextEncoder().encode(body).length
            : body.length;
        if (byteLength >= KEEPALIVE_MAX_BYTES) {
          return;
        }
        void fetch(
          `/api/writing/practice/${encodeURIComponent(workspace.assignment.id)}/draft`,
          {
            method: 'PUT',
            keepalive: true,
            headers: { 'Content-Type': 'application/json' },
            body,
          },
        ).catch(() => {});
      } catch {
        // Ignore best-effort unload errors.
      }
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => window.removeEventListener('pagehide', handlePageHide);
  }, [
    isReadyEditable,
    totalLimitSec,
    workspace.assignment.id,
    workspace.assignment.strictMode,
    writeLocalBackup,
  ]);

  // Strict-mode visibilitychange tab-switch listener.
  useEffect(() => {
    if (!isReadyEditable || isTimedOut || !workspace.assignment.strictMode) {
      return;
    }
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        const nextTelemetry: SubmissionTelemetry = {
          ...latestPayloadRef.current.telemetry,
          tabSwitches: Math.min(
            MAX_TELEMETRY_TAB_SWITCHES,
            latestPayloadRef.current.telemetry.tabSwitches + 1,
          ),
        };
        latestPayloadRef.current.telemetry = nextTelemetry;
        setTelemetry(nextTelemetry);
        markDirty();
        writeLocalBackup();
        void persistDraftNow();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () =>
      document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [
    isReadyEditable,
    isTimedOut,
    markDirty,
    persistDraftNow,
    workspace.assignment.strictMode,
    writeLocalBackup,
  ]);

  const handlePaste = useCallback(
    (event: ClipboardEvent<HTMLTextAreaElement | HTMLInputElement>) => {
      if (
        !isReadyEditable ||
        isTimedOut ||
        !workspace.assignment.strictMode
      ) {
        return;
      }

      const pastedText = event.clipboardData?.getData('text') ?? '';
      const chars = Math.min(
        MAX_PRACTICE_TEXT_LENGTH,
        Math.max(0, pastedText.length),
      );
      const blocked = workspace.assignment.blockPaste;

      if (blocked) {
        event.preventDefault();
        setToast({
          variant: 'error',
          message: t('writing.practice.pasteBlockedNotice'),
        });
      }

      const nextTelemetry = sanitizeTelemetry({
        tabSwitches: latestPayloadRef.current.telemetry.tabSwitches,
        pasteEvents: [
          ...latestPayloadRef.current.telemetry.pasteEvents,
          {
            at: new Date().toISOString(),
            chars,
            blocked,
          },
        ],
      });

      latestPayloadRef.current.telemetry = nextTelemetry;
      setTelemetry(nextTelemetry);
      markDirty();
      writeLocalBackup();
      void persistDraftNow();
    },
    [
      isReadyEditable,
      isTimedOut,
      markDirty,
      persistDraftNow,
      t,
      workspace.assignment.blockPaste,
      workspace.assignment.strictMode,
      writeLocalBackup,
    ],
  );

  const handleStepSelect = (nextIndex: number) => {
    if (
      nextIndex < 0 ||
      nextIndex >= workspace.effectiveSteps.length ||
      nextIndex === activeStepIndex
    ) {
      return;
    }
    if (isReadyEditable && !isTimedOut) {
      markDirty();
    }
    setActiveStepIndex(nextIndex);
  };

  if (workspace.state !== 'ready') {
    const isClosed = workspace.state === 'closed';
    const isPendingReview = workspace.state === 'pending_review';
    const headingKey = isClosed
      ? 'writing.practice.closedTitle'
      : isPendingReview
        ? 'writing.practice.pendingReviewTitle'
        : 'writing.practice.lockedTitle';
    const descKey = isClosed
      ? 'writing.practice.closedDesc'
      : isPendingReview
        ? 'writing.practice.pendingReviewDesc'
        : 'writing.practice.lockedDesc';

    return (
      <section
        className="mx-auto max-w-2xl rounded-2xl border border-border bg-surface p-6 text-center shadow-xs sm:p-8"
        data-testid={`workspace-state-${workspace.state}`}
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-surface-subtle text-primary">
          <Lock className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-foreground sm:text-2xl">
          {t(headingKey)}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {t(descKey)}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/writing/practice"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-foreground hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{t('writing.practice.backToHub')}</span>
          </Link>
          {workspace.latestSubmitted ? (
            <Link
              href={`/my-results/${encodeURIComponent(workspace.latestSubmitted.submissionId)}`}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span>{t('writing.practice.viewSubmissionResults')}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      </section>
    );
  }

  if (submitResult) {
    return (
      <section
        role="status"
        className="mx-auto max-w-2xl rounded-2xl border border-emerald-300/60 bg-surface p-6 shadow-xs dark:border-emerald-800/70 sm:p-8"
        data-testid="practice-submitted-card"
      >
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-foreground sm:text-2xl">
            {submitResult.autoSubmitted
              ? t('writing.practice.submittedAutoTitle')
              : t('writing.practice.submittedSuccessTitle')}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {t('writing.practice.submittedSuccessDesc')}
          </p>
        </div>

        <dl className="mt-6 grid grid-cols-3 gap-3 rounded-xl border border-border bg-surface-subtle/60 p-4 text-center">
          <div>
            <dt className="text-xs text-muted-foreground">
              {t('writing.practice.submittedAttempt')}
            </dt>
            <dd className="mt-1 text-base font-bold text-foreground">
              #{submitResult.attemptNo}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">
              {t('writing.practice.submittedWordCount')}
            </dt>
            <dd className="mt-1 text-base font-bold text-foreground">
              {submitResult.wordCount}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">
              {t('writing.practice.submittedDuration')}
            </dt>
            <dd className="mt-1 text-base font-bold text-foreground">
              {formatCountdown(submitResult.durationSec)}
            </dd>
          </div>
        </dl>

        {submitResult.isFlagged ? (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t('writing.practice.submittedFlaggedNotice')}</span>
          </div>
        ) : null}

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/writing/practice"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-foreground hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{t('writing.practice.backToHub')}</span>
          </Link>
          <Link
            href={`/my-results/${encodeURIComponent(submitResult.submissionId)}`}
            data-testid="submitted-view-results-link"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span>{t('writing.practice.viewSubmissionResults')}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    );
  }

  const workspaceHeading = !workspace.assignment.classId
    ? locale === 'en'
      ? workspace.modeConfig.titleEn
      : workspace.modeConfig.titleVi
    : workspace.assignment.title;

  const promptText =
    workspace.assignment.promptConfig.prompt ??
    workspace.modeConfig.defaultPrompt;
  const instructionsText =
    locale === 'en'
      ? (workspace.assignment.promptConfig.instructions ??
        workspace.modeConfig.defaultInstructionsEn)
      : (workspace.assignment.promptConfig.instructionsVi ??
        workspace.assignment.promptConfig.instructions ??
        workspace.modeConfig.defaultInstructionsVi);

  const formattedSavedTime = lastSavedAt
    ? formatSavedTimeHHMM(lastSavedAt)
    : null;

  const autosaveStatusLabel = isReadOnlyPreview
    ? t('writing.practice.teacherPreviewTitle')
    : autosaveState === 'saving'
      ? t('writing.practice.autosaveSaving')
      : autosaveState === 'error'
        ? t('writing.practice.autosaveError')
        : autosaveState === 'unsaved'
          ? t('writing.practice.autosaveUnsaved')
          : autosaveState === 'saved' && formattedSavedTime
            ? t('writing.practice.autosaveSavedAt').replace(
                '{time}',
                formattedSavedTime,
              )
            : t('writing.practice.autosaveIdle');

  return (
    <div className="space-y-5" data-testid="writing-practice-workspace">
      {/* Top Bar: Context, Timers, Word Count & Autosave Status */}
      <section className="rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <Link
              href="/writing/practice"
              className="inline-flex items-center gap-1.5 rounded text-xs font-medium text-muted-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('writing.practice.backToHub')}</span>
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              {workspace.assignment.classCode ? (
                <Badge variant="default">{workspace.assignment.classCode}</Badge>
              ) : (
                <Badge variant="gold">
                  {t('writing.practice.selfPracticeBadge')}
                </Badge>
              )}
              <Badge variant="secondary">
                {getModuleTypeLabel(workspace.assignment.modeId, t)}
              </Badge>
              <Badge variant="outline">
                {t('writing.practice.attemptBadge')
                  .replace('{attempt}', String(workspace.attemptNo))
                  .replace('{max}', String(workspace.assignment.maxAttempts))}
              </Badge>
            </div>
            <h1 className="text-lg font-bold tracking-tight text-foreground sm:text-xl">
              {workspaceHeading}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Total Countdown */}
            <div
              data-testid="total-countdown"
              className={cn(
                'rounded-xl border px-3.5 py-2 text-right',
                remainingSec <= 120 && !isReadOnlyPreview
                  ? 'border-destructive/40 bg-destructive-bg/30 text-destructive-text'
                  : 'border-border bg-surface-subtle/60 text-foreground',
              )}
            >
              <p className="text-[11px] font-medium text-muted-foreground">
                {t('writing.practice.timerTotalLabel')}
              </p>
              <p className="mt-0.5 flex items-center justify-end gap-1.5 font-mono text-lg font-bold tabular-nums">
                <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>{formatCountdown(remainingSec)}</span>
              </p>
            </div>

            {/* Active Step Countdown */}
            {activeStep ? (
              <div
                data-testid="step-countdown"
                className="rounded-xl border border-border bg-surface-subtle/60 px-3.5 py-2 text-right"
              >
                <p className="text-[11px] font-medium text-muted-foreground">
                  {t('writing.practice.timerStepLabel')}
                </p>
                <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-foreground">
                  {activeStepRemaining > 0
                    ? formatCountdown(activeStepRemaining)
                    : '00:00'}
                </p>
              </div>
            ) : null}

            {/* Live Word Counter */}
            <div
              data-testid="live-word-count"
              className="rounded-xl border border-border bg-surface-subtle/60 px-3.5 py-2 text-right"
            >
              <p className="text-[11px] font-medium text-muted-foreground">
                {t('writing.practice.wordCountLabel')}
              </p>
              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-foreground">
                {mainWordCount}
              </p>
              <p
                className={cn(
                  'text-[11px]',
                  isWordCountInRange
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-muted-foreground',
                )}
              >
                {(isWordCountInRange
                  ? t('writing.practice.wordCountInRange')
                  : t('writing.practice.wordCountOutOfRange')
                )
                  .replace('{min}', String(minWords))
                  .replace('{max}', String(maxWords))}
              </p>
              {notesWordCount > 0 ? (
                <p
                  data-testid="step-notes-word-count"
                  className="text-[11px] text-muted-foreground"
                >
                  {t('writing.practice.stepNotesCountHint').replace(
                    '{words}',
                    String(notesWordCount),
                  )}
                </p>
              ) : null}
            </div>
          </div>
        </div>

        {/* Autosave Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <div
            role="status"
            aria-live="polite"
            data-testid="autosave-status"
            className="flex items-center gap-2 text-xs font-medium text-muted-foreground"
          >
            {isReadOnlyPreview ? (
              <Eye className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            ) : (
              <Save className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            )}
            <span>{autosaveStatusLabel}</span>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={
              !isReadyEditable ||
              isSubmitting ||
              isTimedOut ||
              autosaveState === 'saving'
            }
            onClick={() => void persistDraftNow()}
            data-testid="save-draft-button"
            className="gap-1.5"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('writing.practice.saveDraftNow')}</span>
          </Button>
        </div>
      </section>

      {/* Teacher / Admin Read-Only Preview Banner */}
      {isReadOnlyPreview ? (
        <section
          role="status"
          data-testid="teacher-preview-banner"
          className="flex items-start gap-2.5 rounded-2xl border border-primary/35 bg-primary/5 p-4 text-xs leading-relaxed text-foreground shadow-xs"
        >
          <Eye className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <div className="space-y-1">
            <p className="text-sm font-bold">
              {t('writing.practice.teacherPreviewTitle')}
            </p>
            <p className="text-muted-foreground">
              {t('writing.practice.teacherPreviewDesc')}
            </p>
          </div>
        </section>
      ) : null}

      {/* Transparent strict_mode Banner */}
      {workspace.assignment.strictMode ? (
        <section
          role="region"
          aria-label={t('writing.practice.strictBannerTitle')}
          data-testid="strict-mode-banner"
          className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 text-amber-950 shadow-xs dark:border-amber-800 dark:bg-amber-950/35 dark:text-amber-100"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <ShieldAlert
                className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300"
                aria-hidden="true"
              />
              <div className="space-y-1 text-xs leading-relaxed">
                <p className="text-sm font-bold">
                  {t('writing.practice.strictBannerTitle')}
                </p>
                <p>{t('writing.practice.strictBannerDesc')}</p>
                {workspace.assignment.blockPaste ? (
                  <p className="font-semibold text-destructive-text">
                    {t('writing.practice.strictBannerBlockPaste')}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs font-semibold">
              <Badge variant="outline" data-testid="strict-tab-switches-count">
                {t('writing.practice.strictTabSwitchesLabel')}:{' '}
                {telemetry.tabSwitches}
              </Badge>
              <Badge variant="outline" data-testid="strict-paste-events-count">
                {t('writing.practice.strictPasteEventsLabel')}:{' '}
                {telemetry.pasteEvents.length}
              </Badge>
            </div>
          </div>
        </section>
      ) : null}

      {/* Timeout auto-submit progress / retry banner */}
      {isAutoSubmitting ? (
        <div
          role="status"
          data-testid="auto-submit-banner"
          className="rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 text-sm font-semibold text-foreground"
        >
          {t('writing.practice.timeoutSubmitting')}
        </div>
      ) : null}

      {errorMessageKey ? (
        <div
          role="alert"
          data-testid="practice-error-alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive-bg px-4 py-3 text-sm font-medium text-destructive-text"
        >
          <span>{t(errorMessageKey)}</span>
          {isTimedOut && isReadyEditable ? (
            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={() => void submitEssay(true)}
            >
              {t('writing.practice.retryAutoSubmit')}
            </Button>
          ) : null}
        </div>
      ) : null}

      {/* Main 2-Column Distraction-Free Studio */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        {/* Left: Prompt + JSON-driven Step Stepper */}
        <div className="space-y-4">
          <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs">
            <div className="flex items-center gap-2 text-sm font-bold text-foreground">
              <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
              <h2>{t('writing.practice.promptCardTitle')}</h2>
            </div>
            <p
              lang="en"
              className="mt-3 rounded-xl border border-border bg-surface-subtle/50 p-3.5 text-sm leading-relaxed text-foreground"
            >
              {promptText}
            </p>
            <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
              <strong className="text-foreground">
                {t('writing.practice.instructionsLabel')}:{' '}
              </strong>
              {instructionsText}
            </p>
          </section>

          <section
            aria-label={t('writing.practice.stepperHeading')}
            data-testid="practice-stepper"
            className="space-y-3 rounded-2xl border border-border bg-surface p-5 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-foreground">
                {t('writing.practice.stepperHeading')}
              </h2>
              <span className="text-xs font-medium text-muted-foreground">
                {activeStepIndex + 1}/{workspace.effectiveSteps.length}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-2">
              {workspace.effectiveSteps.map((step, index) => {
                const isActive = index === activeStepIndex;
                const stepDone =
                  (stepElapsedSec[step.id] ?? 0) >= step.durationSec;
                const stepMinutes = Math.max(
                  1,
                  Math.round(step.durationSec / 60),
                );
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => handleStepSelect(index)}
                    data-testid={`step-tab-${index}`}
                    aria-current={isActive ? 'step' : undefined}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      isActive
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-surface-subtle/40 text-muted-foreground hover:bg-surface-subtle hover:text-foreground',
                    )}
                  >
                    <span className="truncate">
                      {t('writing.practice.stepLabel')} {step.order}
                    </span>
                    <span className="font-mono text-[11px]">
                      {stepDone ? (
                        <>
                          <span aria-hidden="true">✓</span>
                          <span className="sr-only">
                            {t('writing.practice.stepCompleted')}
                          </span>
                        </>
                      ) : (
                        `${stepMinutes} ${t('writing.practice.minutesUnit')}`
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            {activeStep ? (
              <div
                data-testid="active-step-panel"
                className="space-y-3 rounded-xl border border-border bg-surface-subtle/50 p-4"
              >
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    {locale === 'en' ? activeStep.titleEn : activeStep.titleVi}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    <strong className="text-foreground">
                      {t('writing.practice.stepGoalLabel')}:{' '}
                    </strong>
                    {locale === 'en' ? activeStep.goalEn : activeStep.goalVi}
                  </p>
                </div>

                {(locale === 'en' ? activeStep.tipsEn : activeStep.tipsVi)
                  .length > 0 ? (
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-foreground">
                      {t('writing.practice.stepTipsLabel')}
                    </p>
                    <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                      {(locale === 'en'
                        ? activeStep.tipsEn
                        : activeStep.tipsVi
                      ).map((tip, idx) => (
                        <li key={idx}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {activeStep.starterFrameEn ? (
                  <div className="rounded-lg border border-border bg-surface p-2.5">
                    <p className="text-[11px] font-semibold text-muted-foreground">
                      {t('writing.practice.stepStarterFrameLabel')}
                    </p>
                    <p
                      lang="en"
                      className="mt-1 whitespace-pre-wrap font-mono text-xs text-foreground"
                    >
                      {activeStep.starterFrameEn}
                    </p>
                  </div>
                ) : null}

                <div className="space-y-1.5">
                  <Label htmlFor={`step-notes-${activeStep.id}`} className="text-xs">
                    {t('writing.practice.stepNotesLabel').replace(
                      '{step}',
                      String(activeStep.order),
                    )}
                  </Label>
                  <textarea
                    id={`step-notes-${activeStep.id}`}
                    rows={3}
                    maxLength={MAX_PRACTICE_SECTION_LENGTH}
                    disabled={!isReadyEditable || isSubmitting || isTimedOut}
                    value={sections[activeStep.id] ?? ''}
                    onPaste={handlePaste}
                    onChange={(event) => {
                      const val = event.target.value;
                      markDirty();
                      setSections((prev) => ({
                        ...prev,
                        [activeStep.id]: val,
                      }));
                    }}
                    placeholder={
                      activeStep.placeholderEn ??
                      t('writing.practice.stepNotesPlaceholder')
                    }
                    className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={activeStepIndex <= 0}
                    onClick={() => handleStepSelect(activeStepIndex - 1)}
                  >
                    {t('writing.practice.stepPrev')}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={
                      activeStepIndex >= workspace.effectiveSteps.length - 1
                    }
                    onClick={() => handleStepSelect(activeStepIndex + 1)}
                  >
                    {t('writing.practice.stepNext')}
                  </Button>
                </div>
              </div>
            ) : null}
          </section>
        </div>

        {/* Right: Main Timed Writing Editor + Submit Controls */}
        <section className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-surface p-5 shadow-xs">
          <div className="space-y-4">
            {workspace.modeConfig.supportsTitle ? (
              <div className="space-y-1.5">
                <Label htmlFor="practice-title-input">
                  {t('writing.practice.titleFieldLabel')}
                </Label>
                <Input
                  id="practice-title-input"
                  maxLength={MAX_PRACTICE_TITLE_LENGTH}
                  value={title}
                  disabled={!isReadyEditable || isSubmitting || isTimedOut}
                  onPaste={handlePaste}
                  onChange={(event) => {
                    markDirty();
                    setTitle(event.target.value);
                  }}
                  placeholder={t('writing.practice.titleFieldPlaceholder')}
                />
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="practice-main-editor">
                {t('writing.practice.editorLabel')}
              </Label>
              <textarea
                id="practice-main-editor"
                data-testid="practice-editor"
                lang="en"
                rows={16}
                maxLength={MAX_PRACTICE_TEXT_LENGTH}
                disabled={!isReadyEditable || isSubmitting || isTimedOut}
                value={text}
                onPaste={handlePaste}
                onChange={(event) => {
                  markDirty();
                  setText(event.target.value);
                }}
                placeholder={t('writing.practice.editorPlaceholder')}
                className="min-h-[340px] w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-border pt-4">
            {!confirmSubmit ? (
              <Button
                type="button"
                disabled={!isReadyEditable || isSubmitting || isTimedOut}
                onClick={() => setConfirmSubmit(true)}
                data-testid="practice-submit-button"
                className="gap-2"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>{t('writing.practice.submitButton')}</span>
              </Button>
            ) : (
              <div
                data-testid="practice-submit-confirm-bar"
                className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/35 bg-primary/5 px-3.5 py-2"
              >
                <span className="text-xs font-semibold text-foreground">
                  {t('writing.practice.submitConfirmPrompt')}
                </span>
                <Button
                  type="button"
                  size="sm"
                  disabled={!isReadyEditable || isSubmitting || isTimedOut}
                  onClick={() => void submitEssay(false)}
                  data-testid="practice-submit-confirm-action"
                >
                  {isSubmitting
                    ? t('writing.practice.submitting')
                    : t('writing.practice.submitConfirmAction')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={!isReadyEditable || isSubmitting || isTimedOut}
                  onClick={() => setConfirmSubmit(false)}
                >
                  {t('writing.practice.submitCancelAction')}
                </Button>
              </div>
            )}
          </div>
        </section>
      </div>

      {toast ? (
        <Toast
          variant={toast.variant}
          message={toast.message}
          onDismiss={() => setToast(null)}
          dismissLabel={t('grading.dismissToast')}
          testId="practice-toast"
        />
      ) : null}
    </div>
  );
}
