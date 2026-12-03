import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/components/providers/app-providers';
import { useLanguage } from '@/components/providers/language-provider';
import { WritingPracticeErrorFeedback } from '@/components/writing/writing-practice-error-feedback';
import { WritingPracticeHubClient } from '@/components/writing/writing-practice-hub-client';
import { WritingPracticeWorkspaceClient } from '@/components/writing/writing-practice-workspace-client';
import { LOCALE_STORAGE_KEY } from '@/lib/i18n/messages';
import {
  buildEffectiveSteps,
  CANONICAL_PRACTICE_ASSIGNMENTS,
  getPracticeModeConfig,
} from '@/lib/writing/practice-modes';
import { MAX_PRACTICE_TEXT_LENGTH } from '@/lib/writing/practice-telemetry';
import type {
  PracticeHubData,
  PracticeWorkspaceData,
} from '@/lib/writing/practice-types';

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const originalVisibilityDescriptor = Object.getOwnPropertyDescriptor(
  Document.prototype,
  'visibilityState',
);

function LocaleToggleHarness({ children }: { children: ReactNode }) {
  const { locale, toggleLocale } = useLanguage();
  return (
    <>
      <button
        type="button"
        data-testid="test-toggle-locale"
        onClick={toggleLocale}
      >
        {locale}
      </button>
      {children}
    </>
  );
}

function makeHubData(
  overrides: Partial<PracticeHubData> = {},
): PracticeHubData {
  return {
    classAssignments: [
      {
        assignmentId: 'assign-ck1-1',
        classId: 'class-ck1-51',
        classCode: 'CK1-51',
        className: 'CK1 Cohort 51',
        courseSlug: 'ck1',
        modeId: 'vstep_task1',
        moduleType: 'vstep_task1',
        title: 'Task 1 · Thank-you Email to Workshop Host',
        rubricTitle: 'VSTEP Writing Task 1 Rubric',
        timeLimitSec: 1200,
        stepCount: 7,
        strictMode: true,
        blockPaste: true,
        allowRevision: false,
        maxAttempts: 1,
        draftInProgress: true,
        draftUpdatedAt: '2026-12-03T07:15:00.000Z',
        submittedCount: 0,
        latestSubmissionId: null,
        latestStatus: null,
        latestIsReleased: false,
        latestAttemptNo: 1,
        canStartNewAttempt: true,
      },
    ],
    selfPracticeModes: CANONICAL_PRACTICE_ASSIGNMENTS.map((template) => {
      const mode = getPracticeModeConfig(template.modeId);
      return {
        assignmentId: template.id,
        modeId: template.modeId,
        titleVi: mode.titleVi,
        titleEn: mode.titleEn,
        subtitleVi: mode.subtitleVi,
        subtitleEn: mode.subtitleEn,
        timeLimitSec: template.timeLimitSec,
        stepCount: mode.steps.length,
        recommendedMinWords: mode.recommendedMinWords,
        recommendedMaxWords: mode.recommendedMaxWords,
        maxAttempts: template.maxAttempts,
        draftInProgress: false,
        draftUpdatedAt: null,
        submittedCount: 0,
        latestSubmissionId: null,
        latestAttemptNo: 0,
        canStartNewAttempt: true,
      };
    }),
    ...overrides,
  };
}

function makeWorkspaceData(
  overrides: Partial<PracticeWorkspaceData> = {},
): PracticeWorkspaceData {
  const modeConfig = getPracticeModeConfig(
    overrides.assignment?.modeId ?? 'vstep_task1',
  );
  const timeLimitSec = overrides.assignment?.timeLimitSec ?? 1200;
  const base: PracticeWorkspaceData = {
    state: 'ready',
    viewerId: 'student-1',
    readOnlyPreview: false,
    assignment: {
      id: 'assign-vstep-1',
      title: 'VSTEP Task 1 · Workshop Email',
      courseId: 'course-writing',
      courseSlug: 'writing',
      classId: 'class-ck1-51',
      classCode: 'CK1-51',
      className: 'CK1 Cohort 51',
      rubricId: 'rubric-vstep-task1',
      rubricCode: 'vstep_task1',
      rubricTitle: 'VSTEP Writing Task 1 Rubric',
      moduleType: 'vstep_task1',
      modeId: 'vstep_task1',
      promptConfig: {
        prompt: 'Write an email thanking Ms. Lan for the workshop.',
        minWords: 120,
        maxWords: 180,
      },
      timeLimitSec,
      allowRevision: false,
      maxAttempts: 1,
      strictMode: false,
      blockPaste: false,
      status: 'open',
    },
    modeConfig,
    effectiveSteps: buildEffectiveSteps(modeConfig, timeLimitSec),
    attemptNo: 1,
    draft: null,
    latestSubmitted: null,
  };

  return {
    ...base,
    ...overrides,
    assignment: {
      ...base.assignment,
      ...(overrides.assignment ?? {}),
    },
  };
}

describe('WritingPracticeHubClient', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders class assignments with strict_mode badges and all 5 timed self-practice modes', () => {
    render(
      <AppProviders>
        <WritingPracticeHubClient data={makeHubData()} viewerRole="student" />
      </AppProviders>,
    );

    expect(screen.getByTestId('writing-practice-hub')).toBeInTheDocument();
    expect(
      screen.getByTestId('class-assignment-card-assign-ck1-1'),
    ).toBeInTheDocument();
    expect(screen.getByText('CK1-51')).toBeInTheDocument();
    expect(screen.getByTestId('mode-card-sentence')).toBeInTheDocument();
    expect(screen.getByTestId('mode-card-vstep_task1')).toBeInTheDocument();
    expect(screen.getByTestId('mode-card-paragraph')).toBeInTheDocument();
    expect(screen.getByTestId('mode-card-essay')).toBeInTheDocument();
    expect(screen.getByTestId('mode-card-life_pre_hp')).toBeInTheDocument();
  });

  it('eliminates duplicate /my-results links on locked cards and tailors empty state by viewerRole', () => {
    const lockedHub = makeHubData({
      classAssignments: [
        {
          ...makeHubData().classAssignments[0]!,
          assignmentId: 'assign-locked-released',
          draftInProgress: false,
          submittedCount: 1,
          latestSubmissionId: 'sub-rel-1',
          latestStatus: 'teacher_reviewed',
          latestIsReleased: true,
          canStartNewAttempt: false,
        },
        {
          ...makeHubData().classAssignments[0]!,
          assignmentId: 'assign-revisable',
          allowRevision: true,
          maxAttempts: 3,
          draftInProgress: false,
          submittedCount: 1,
          latestSubmissionId: 'sub-rel-2',
          latestStatus: 'released',
          latestIsReleased: true,
          canStartNewAttempt: true,
        },
      ],
    });

    const { unmount } = render(
      <AppProviders>
        <WritingPracticeHubClient data={lockedHub} viewerRole="student" />
      </AppProviders>,
    );

    const lockedCard = screen.getByTestId(
      'class-assignment-card-assign-locked-released',
    );
    const lockedResultLinks = lockedCard.querySelectorAll(
      'a[href="/my-results/sub-rel-1"]',
    );
    expect(lockedResultLinks).toHaveLength(1);
    expect(
      screen.getByTestId('start-assignment-assign-locked-released'),
    ).toHaveAttribute('href', '/my-results/sub-rel-1');

    // Revisable card has 1 secondary link to result + 1 primary link to workspace
    expect(
      screen.getByTestId('view-latest-result-assign-revisable'),
    ).toHaveAttribute('href', '/my-results/sub-rel-2');
    expect(
      screen.getByTestId('start-assignment-assign-revisable'),
    ).toHaveAttribute('href', '/writing/practice/assign-revisable');
    unmount();

    // Teacher empty state points to /teacher/grading (not /profile Join Code)
    render(
      <AppProviders>
        <WritingPracticeHubClient
          data={makeHubData({ classAssignments: [] })}
          viewerRole="teacher"
        />
      </AppProviders>,
    );
    expect(screen.getByTestId('class-empty-cta')).toHaveAttribute(
      'href',
      '/teacher/grading',
    );
  });
});

describe('WritingPracticeWorkspaceClient', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    if (originalVisibilityDescriptor) {
      Object.defineProperty(
        document,
        'visibilityState',
        originalVisibilityDescriptor,
      );
    } else {
      delete (document as unknown as { visibilityState?: unknown })
        .visibilityState;
    }
  });

  it('restores server draft on reload, updates live word count, and autosaves with HH:MM indicator', async () => {
    vi.useFakeTimers();

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/draft')) {
        return new Response(
          JSON.stringify({
            draft: {
              submissionId: 'sub-draft-1',
              attemptNo: 1,
              wordCount: 9,
              durationSec: 300,
              isFlagged: false,
              telemetry: { tabSwitches: 0, pasteEvents: [] },
              savedAt: '2026-12-03T08:15:00.000Z',
            },
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const workspace = makeWorkspaceData({
      draft: {
        submissionId: 'sub-draft-1',
        attemptNo: 1,
        text: 'Dear Ms. Lan, thank you for organizing the workshop.',
        title: 'Workshop Gratitude',
        sections: { 'vstep-step-1': 'Tone: Semi-formal' },
        practiceState: {
          activeStepIndex: 1,
          stepElapsedSec: { 'vstep-step-1': 120, 'vstep-step-2': 180 },
        },
        wordCount: 9,
        durationSec: 300,
        telemetry: { tabSwitches: 0, pasteEvents: [] },
        isFlagged: false,
        updatedAt: '2026-12-03T08:10:00.000Z',
      },
    });

    render(
      <AppProviders>
        <WritingPracticeWorkspaceClient workspace={workspace} />
      </AppProviders>,
    );

    expect(screen.getByTestId('practice-editor')).toHaveValue(
      'Dear Ms. Lan, thank you for organizing the workshop.',
    );
    expect(screen.getByTestId('total-countdown')).toHaveTextContent('15:00');
    expect(screen.getByTestId('step-tab-6')).toBeInTheDocument();
    expect(screen.getByTestId('live-word-count')).toHaveTextContent('9');

    fireEvent.change(screen.getByTestId('practice-editor'), {
      target: {
        value:
          'Dear Ms. Lan, thank you very much for organizing the inspiring academic workshop.',
      },
    });
    expect(screen.getByTestId('live-word-count')).toHaveTextContent('13');
    expect(screen.getByTestId('autosave-status')).toHaveTextContent(
      'Chưa lưu thay đổi',
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/writing/practice/assign-vstep-1/draft',
      expect.objectContaining({ method: 'PUT' }),
    );
    expect(screen.getByTestId('autosave-status').textContent).toMatch(
      /\d{2}:\d{2}/,
    );
  });

  it('restores sanitized localStorage backup post-hydration, ignores corrupt payloads, and syncs dirty backup to server', async () => {
    vi.useFakeTimers();

    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) => {
        return new Response(
          JSON.stringify({
            draft: { savedAt: '2026-12-03T08:25:00.000Z' },
          }),
          { status: 200 },
        );
      },
    );
    vi.stubGlobal('fetch', fetchMock);

    const workspace = makeWorkspaceData({
      assignment: {
        ...makeWorkspaceData().assignment,
        strictMode: true,
      },
      draft: {
        submissionId: 'sub-draft-1',
        attemptNo: 1,
        text: 'Server text',
        title: 'Server Title',
        sections: { 'vstep-step-1': 'Old note' },
        practiceState: {
          activeStepIndex: 0,
          stepElapsedSec: { 'vstep-step-1': 80 },
        },
        wordCount: 2,
        durationSec: 100,
        telemetry: { tabSwitches: 2, pasteEvents: [] },
        isFlagged: false,
        updatedAt: '2026-12-03T08:10:00.000Z',
      },
    });

    const storageKey = `em:writing-practice:v1:${workspace.viewerId}:${workspace.assignment.id}:${workspace.attemptNo}`;
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        updatedAt: '2026-12-03T08:12:00.000Z',
        baseServerUpdatedAt: '2026-12-03T08:10:00.000Z',
        text: 'Recovered local essay text',
        title: 'Recovered Title',
        sections: {
          'vstep-step-1': 'Updated local outline',
          badNumber: 42,
          __proto__: 'polluted',
        },
        activeStepIndex: 2,
        stepElapsedSec: { 'vstep-step-1': 30, 'vstep-step-2': 50 },
        durationSec: 60,
        telemetry: { tabSwitches: 1, pasteEvents: [] },
      }),
    );

    render(
      <AppProviders>
        <WritingPracticeWorkspaceClient workspace={workspace} />
      </AppProviders>,
    );

    // Restored local text, monotonic duration/stepElapsed/tabSwitches, and unsaved status
    expect(screen.getByTestId('practice-editor')).toHaveValue(
      'Recovered local essay text',
    );
    expect(screen.getByTestId('total-countdown')).toHaveTextContent('18:20'); // 1200 - max(100, 60) = 1100s -> 18:20
    expect(
      screen.getByTestId('strict-tab-switches-count'),
    ).toHaveTextContent('2');
    expect(screen.getByTestId('autosave-status')).toHaveTextContent(
      'Chưa lưu thay đổi',
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/writing/practice/assign-vstep-1/draft',
      expect.objectContaining({ method: 'PUT' }),
    );
    const putBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body ?? '{}'));
    expect(putBody.sections).toEqual({ 'vstep-step-1': 'Updated local outline' });
    expect(putBody.telemetry.tabSwitches).toBe(2);
    expect(window.localStorage.getItem(storageKey)).toBeNull();
  });

  it('safely ignores corrupt array-sections or invalid JSON in localStorage', () => {
    const workspace = makeWorkspaceData();
    const storageKey = `em:writing-practice:v1:${workspace.viewerId}:${workspace.assignment.id}:${workspace.attemptNo}`;
    window.localStorage.setItem(storageKey, '{corrupt-json');

    const { unmount } = render(
      <AppProviders>
        <WritingPracticeWorkspaceClient workspace={workspace} />
      </AppProviders>,
    );
    expect(screen.getByTestId('practice-editor')).toHaveValue('');
    expect(screen.getByTestId('autosave-status')).toHaveTextContent(
      'Sẵn sàng tự động lưu nháp',
    );
    unmount();

    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        updatedAt: '2026-12-03T09:00:00.000Z',
        text: 'Valid text with array sections',
        sections: ['not-an-object'],
      }),
    );
    render(
      <AppProviders>
        <WritingPracticeWorkspaceClient workspace={workspace} />
      </AppProviders>,
    );
    expect(screen.getByTestId('practice-editor')).toHaveValue(
      'Valid text with array sections',
    );
  });

  it('tracks visibilitychange tab switches, clamps >50k paste, and respects strictMode=false / blockPaste=false', async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) => {
        return new Response(
          JSON.stringify({
            draft: {
              submissionId: 'sub-draft-strict',
              attemptNo: 1,
              wordCount: 0,
              durationSec: 5,
              isFlagged: true,
              telemetry: { tabSwitches: 1, pasteEvents: [] },
              savedAt: '2026-12-03T08:15:00.000Z',
            },
          }),
          { status: 200 },
        );
      },
    );
    vi.stubGlobal('fetch', fetchMock);

    // 1. strictMode=true, blockPaste=true
    const strictWorkspace = makeWorkspaceData({
      assignment: {
        ...makeWorkspaceData().assignment,
        strictMode: true,
        blockPaste: true,
      },
    });

    const { unmount: unmountStrict } = render(
      <AppProviders>
        <WritingPracticeWorkspaceClient workspace={strictWorkspace} />
      </AppProviders>,
    );

    expect(screen.getByTestId('strict-mode-banner')).toBeInTheDocument();

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(
      screen.getByTestId('strict-tab-switches-count'),
    ).toHaveTextContent('1');

    const editor = screen.getByTestId('practice-editor');
    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(pasteEvent, 'clipboardData', {
      value: {
        getData: () => 'Copied academic essay paragraph from external website.',
      },
    });

    await act(async () => {
      editor.dispatchEvent(pasteEvent);
    });

    expect(pasteEvent.defaultPrevented).toBe(true);
    expect(
      screen.getByTestId('strict-paste-events-count'),
    ).toHaveTextContent('1');
    expect(screen.getByTestId('practice-toast')).toBeInTheDocument();
    unmountStrict();

    // 2. strictMode=true, blockPaste=false with >50k paste clamps chars to 50_000 without blocking
    fetchMock.mockClear();
    const allowPasteStrict = makeWorkspaceData({
      assignment: {
        ...makeWorkspaceData().assignment,
        strictMode: true,
        blockPaste: false,
      },
    });
    const { unmount: unmountAllowStrict } = render(
      <AppProviders>
        <WritingPracticeWorkspaceClient workspace={allowPasteStrict} />
      </AppProviders>,
    );
    const hugePaste = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(hugePaste, 'clipboardData', {
      value: {
        getData: () => 'a'.repeat(MAX_PRACTICE_TEXT_LENGTH + 5000),
      },
    });
    await act(async () => {
      screen.getByTestId('practice-editor').dispatchEvent(hugePaste);
    });
    expect(hugePaste.defaultPrevented).toBe(false);
    const draftPayload = JSON.parse(
      String(fetchMock.mock.calls[0]?.[1]?.body ?? '{}'),
    );
    expect(draftPayload.telemetry.pasteEvents[0].chars).toBe(
      MAX_PRACTICE_TEXT_LENGTH,
    );
    unmountAllowStrict();

    // 3. strictMode=false hides strict banner and does not block/track paste
    fetchMock.mockClear();
    const relaxedWorkspace = makeWorkspaceData({
      assignment: {
        ...makeWorkspaceData().assignment,
        strictMode: false,
        blockPaste: false,
      },
    });
    render(
      <AppProviders>
        <WritingPracticeWorkspaceClient workspace={relaxedWorkspace} />
      </AppProviders>,
    );
    expect(screen.queryByTestId('strict-mode-banner')).not.toBeInTheDocument();
    const relaxedPaste = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(relaxedPaste, 'clipboardData', {
      value: { getData: () => 'Normal practice paste' },
    });
    await act(async () => {
      screen.getByTestId('practice-editor').dispatchEvent(relaxedPaste);
    });
    expect(relaxedPaste.defaultPrevented).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('handles manual submit confirm/cancel, empty submit validation error, and autoSubmit network retry', async () => {
    vi.useFakeTimers();

    // 1. Manual submit confirm / cancel / validation error
    const manualFetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'PRACTICE_TEXT_REQUIRED' }), {
          status: 400,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            submission: {
              submissionId: 'sub-manual-1',
              assignmentId: 'assign-vstep-1',
              classId: 'class-ck1-51',
              attemptNo: 1,
              wordCount: 4,
              durationSec: 5,
              isFlagged: false,
              telemetry: { tabSwitches: 0, pasteEvents: [] },
              status: 'submitted',
              submittedAt: '2026-12-03T08:15:00.000Z',
              autoSubmitted: false,
            },
          }),
          { status: 201 },
        ),
      );
    vi.stubGlobal('fetch', manualFetch);

    const { unmount } = render(
      <AppProviders>
        <WritingPracticeWorkspaceClient workspace={makeWorkspaceData()} />
      </AppProviders>,
    );

    fireEvent.click(screen.getByTestId('practice-submit-button'));
    expect(screen.getByTestId('practice-submit-confirm-bar')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Tiếp tục viết'));
    expect(
      screen.queryByTestId('practice-submit-confirm-bar'),
    ).not.toBeInTheDocument();

    // Trigger empty submit -> PRACTICE_TEXT_REQUIRED alert
    fireEvent.click(screen.getByTestId('practice-submit-button'));
    await act(async () => {
      fireEvent.click(screen.getByTestId('practice-submit-confirm-action'));
    });
    expect(screen.getByTestId('practice-error-alert')).toHaveTextContent(
      'Vui lòng nhập nội dung bài viết trước khi nộp.',
    );

    // Type text and confirm manual submit -> submitted card
    fireEvent.change(screen.getByTestId('practice-editor'), {
      target: { value: 'Complete manual submission essay.' },
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('practice-submit-confirm-action'));
    });
    expect(screen.getByTestId('practice-submitted-card')).toHaveAttribute(
      'role',
      'status',
    );
    unmount();

    // 2. Auto-submit network failure + Retry button
    const retryFetch = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network offline'))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            submission: {
              submissionId: 'sub-auto-retry',
              assignmentId: 'assign-vstep-1',
              classId: 'class-ck1-51',
              attemptNo: 1,
              wordCount: 5,
              durationSec: 10,
              isFlagged: false,
              telemetry: { tabSwitches: 0, pasteEvents: [] },
              status: 'submitted',
              submittedAt: '2026-12-03T08:20:00.000Z',
              autoSubmitted: true,
            },
          }),
          { status: 201 },
        ),
      );
    vi.stubGlobal('fetch', retryFetch);

    const timeoutWorkspace = makeWorkspaceData({
      assignment: {
        ...makeWorkspaceData().assignment,
        timeLimitSec: 10,
      },
      draft: {
        submissionId: 'sub-draft-timeout',
        attemptNo: 1,
        text: 'Dear Ms. Lan, thank you.',
        title: '',
        sections: {},
        practiceState: { activeStepIndex: 0, stepElapsedSec: {} },
        wordCount: 5,
        durationSec: 8,
        telemetry: { tabSwitches: 0, pasteEvents: [] },
        isFlagged: false,
        updatedAt: '2026-12-03T08:19:50.000Z',
      },
    });

    render(
      <AppProviders>
        <WritingPracticeWorkspaceClient workspace={timeoutWorkspace} />
      </AppProviders>,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });

    expect(screen.getByTestId('practice-error-alert')).toBeInTheDocument();
    expect(screen.getByTestId('save-draft-button')).toBeDisabled();
    const retryBtn = screen.getByText('Thử nộp lại ngay');
    await act(async () => {
      fireEvent.click(retryBtn);
    });

    expect(screen.getByTestId('practice-submitted-card')).toBeInTheDocument();
    expect(
      screen.getByTestId('submitted-view-results-link'),
    ).toHaveAttribute('href', '/my-results/sub-auto-retry');
  });

  it('renders closed, submitted_locked, pending_review, and readOnlyPreview teacher states properly', () => {
    for (const state of [
      'closed',
      'submitted_locked',
      'pending_review',
    ] as const) {
      const { unmount } = render(
        <AppProviders>
          <WritingPracticeWorkspaceClient
            workspace={makeWorkspaceData({
              state,
              latestSubmitted: {
                submissionId: 'sub-prev-1',
                attemptNo: 1,
                status: 'submitted',
                wordCount: 150,
                durationSec: 900,
                submittedAt: '2026-12-03T07:00:00.000Z',
                isReleased: false,
              },
            })}
          />
        </AppProviders>,
      );
      expect(screen.getByTestId(`workspace-state-${state}`)).toBeInTheDocument();
      unmount();
    }

    // Teacher read-only preview: banner visible, controls disabled, steps still browsable
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(
      <AppProviders>
        <WritingPracticeWorkspaceClient
          workspace={makeWorkspaceData({ readOnlyPreview: true })}
        />
      </AppProviders>,
    );

    expect(screen.getByTestId('teacher-preview-banner')).toBeInTheDocument();
    expect(screen.getByTestId('practice-editor')).toBeDisabled();
    expect(screen.getByTestId('save-draft-button')).toBeDisabled();
    expect(screen.getByTestId('practice-submit-button')).toBeDisabled();

    fireEvent.click(screen.getByTestId('step-tab-2'));
    expect(screen.getByTestId('step-tab-2')).toHaveAttribute(
      'aria-current',
      'step',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('switches workspace heading and stepper minute unit cleanly between VI and EN', () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'vi');
    const selfPractice = makeWorkspaceData({
      assignment: {
        ...makeWorkspaceData().assignment,
        id: 'practice-vstep-task1',
        classId: null,
        classCode: null,
        className: null,
      },
    });

    render(
      <AppProviders>
        <LocaleToggleHarness>
          <WritingPracticeWorkspaceClient workspace={selfPractice} />
        </LocaleToggleHarness>
      </AppProviders>,
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      selfPractice.modeConfig.titleVi,
    );
    expect(screen.getByTestId('step-tab-0')).toHaveTextContent('phút');

    fireEvent.click(screen.getByTestId('test-toggle-locale'));

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      selfPractice.modeConfig.titleEn,
    );
    expect(screen.getByTestId('step-tab-0')).toHaveTextContent('min');
  });

  it('prevents stale autosave response from clearing dirty state when user edits in-flight, and keeps notes/editor counts clear', async () => {
    vi.useFakeTimers();

    let resolveDraftFetch: ((res: Response) => void) | null = null;
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveDraftFetch = resolve;
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AppProviders>
        <WritingPracticeWorkspaceClient workspace={makeWorkspaceData()} />
      </AppProviders>,
    );

    // Step notes count shows separately without inflating/dropping main editor count
    const stepNotes = screen.getByLabelText(/Ghi chú/);
    fireEvent.change(stepNotes, { target: { value: 'Note one two three' } });
    expect(screen.getByTestId('live-word-count')).toHaveTextContent('0');
    expect(screen.getByTestId('step-notes-word-count')).toHaveTextContent('4');

    fireEvent.change(screen.getByTestId('practice-editor'), {
      target: { value: 'First sentence.' },
    });
    expect(screen.getByTestId('live-word-count')).toHaveTextContent('2');

    // Start in-flight PUT /draft
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1550);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // User types more BEFORE first PUT resolves
    fireEvent.change(screen.getByTestId('practice-editor'), {
      target: { value: 'First sentence. Second sentence added.' },
    });

    await act(async () => {
      resolveDraftFetch?.(
        new Response(
          JSON.stringify({
            draft: { savedAt: '2026-12-03T08:15:00.000Z' },
          }),
          { status: 200 },
        ),
      );
      await Promise.resolve();
    });

    // Must remain unsaved (not falsely marked saved by older response)
    expect(screen.getByTestId('autosave-status')).toHaveTextContent(
      'Chưa lưu thay đổi',
    );
  });

  it('closes confirm submit dialog automatically when countdown expires and renders bilingual error feedback', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            submission: {
              submissionId: 'sub-timeout-close',
              assignmentId: 'assign-vstep-1',
              classId: 'class-ck1-51',
              attemptNo: 1,
              wordCount: 3,
              durationSec: 5,
              isFlagged: false,
              telemetry: { tabSwitches: 0, pasteEvents: [] },
              status: 'submitted',
              submittedAt: '2026-12-03T08:20:00.000Z',
              autoSubmitted: true,
            },
          }),
          { status: 201 },
        ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const { unmount } = render(
      <AppProviders>
        <WritingPracticeWorkspaceClient
          workspace={makeWorkspaceData({
            assignment: {
              ...makeWorkspaceData().assignment,
              timeLimitSec: 5,
            },
            draft: {
              submissionId: 'sub-draft-close',
              attemptNo: 1,
              text: 'Three word draft',
              title: '',
              sections: {},
              practiceState: { activeStepIndex: 0, stepElapsedSec: {} },
              wordCount: 3,
              durationSec: 4,
              telemetry: { tabSwitches: 0, pasteEvents: [] },
              isFlagged: false,
              updatedAt: '2026-12-03T08:19:55.000Z',
            },
          })}
        />
      </AppProviders>,
    );

    fireEvent.click(screen.getByTestId('practice-submit-button'));
    expect(screen.getByTestId('practice-submit-confirm-bar')).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });

    expect(
      screen.queryByTestId('practice-submit-confirm-bar'),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('practice-submitted-card')).toBeInTheDocument();
    unmount();

    // Bilingual error feedback component
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
    render(
      <AppProviders>
        <WritingPracticeErrorFeedback showBackToHub />
      </AppProviders>,
    );
    expect(screen.getByText('Unable to Load Writing Studio')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Back to Writing Studio' }),
    ).toHaveAttribute('href', '/writing/practice');
  });
});
