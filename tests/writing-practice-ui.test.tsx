import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/components/providers/app-providers';
import { WritingPracticeHubClient } from '@/components/writing/writing-practice-hub-client';
import { WritingPracticeWorkspaceClient } from '@/components/writing/writing-practice-workspace-client';
import {
  buildEffectiveSteps,
  CANONICAL_PRACTICE_ASSIGNMENTS,
  getPracticeModeConfig,
} from '@/lib/writing/practice-modes';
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

function makeHubData(): PracticeHubData {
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
        draftInProgress: false,
        draftUpdatedAt: null,
        submittedCount: 0,
        latestSubmissionId: null,
        latestAttemptNo: 0,
      };
    }),
  };
}

function makeWorkspaceData(
  overrides: Partial<PracticeWorkspaceData> = {},
): PracticeWorkspaceData {
  const modeConfig = getPracticeModeConfig('vstep_task1');
  const timeLimitSec = overrides.assignment?.timeLimitSec ?? 1200;
  const base: PracticeWorkspaceData = {
    state: 'ready',
    viewerId: 'student-1',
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
});

describe('WritingPracticeWorkspaceClient', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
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

    // Restored text, remaining time (1200 - 300 = 900 -> 15:00), and 7 steps
    expect(screen.getByTestId('practice-editor')).toHaveValue(
      'Dear Ms. Lan, thank you for organizing the workshop.',
    );
    expect(screen.getByTestId('total-countdown')).toHaveTextContent('15:00');
    expect(screen.getByTestId('step-tab-6')).toBeInTheDocument();
    expect(screen.getByTestId('live-word-count')).toHaveTextContent('9');

    // Type more words -> live word count updates + debounced autosave fires at 1.5s
    fireEvent.change(screen.getByTestId('practice-editor'), {
      target: {
        value:
          'Dear Ms. Lan, thank you very much for organizing the inspiring academic workshop.',
      },
    });
    expect(screen.getByTestId('live-word-count')).toHaveTextContent('13');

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

  it('tracks visibilitychange tab switches, logs and blocks paste in strict_mode', async () => {
    const fetchMock = vi.fn(async () => {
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
    });
    vi.stubGlobal('fetch', fetchMock);

    const workspace = makeWorkspaceData({
      assignment: {
        ...makeWorkspaceData().assignment,
        strictMode: true,
        blockPaste: true,
      },
    });

    render(
      <AppProviders>
        <WritingPracticeWorkspaceClient workspace={workspace} />
      </AppProviders>,
    );

    expect(screen.getByTestId('strict-mode-banner')).toBeInTheDocument();

    // Simulate switching tab away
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

    // Simulate paste event -> blocked + logged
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
  });

  it('auto-submits automatically when countdown reaches 00:00', async () => {
    vi.useFakeTimers();

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, _init?: RequestInit) => {
        const url = String(input);
      if (url.endsWith('/submit')) {
        return new Response(
          JSON.stringify({
            submission: {
              submissionId: 'sub-auto-1',
              assignmentId: 'assign-vstep-1',
              classId: 'class-ck1-51',
              attemptNo: 1,
              wordCount: 5,
              durationSec: 1200,
              isFlagged: false,
              telemetry: { tabSwitches: 0, pasteEvents: [] },
              status: 'submitted',
              submittedAt: '2026-12-03T08:20:00.000Z',
              autoSubmitted: true,
            },
          }),
          { status: 201 },
        );
      }
      return new Response(
        JSON.stringify({ draft: { savedAt: '2026-12-03T08:19:59.000Z' } }),
        { status: 200 },
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const workspace = makeWorkspaceData({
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
        <WritingPracticeWorkspaceClient workspace={workspace} />
      </AppProviders>,
    );

    expect(screen.getByTestId('total-countdown')).toHaveTextContent('00:02');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });

    const submitCall = fetchMock.mock.calls.find((call) =>
      String(call[0]).endsWith('/submit'),
    );
    expect(submitCall).toBeDefined();
    const sentBody = JSON.parse(String(submitCall?.[1]?.body ?? '{}'));
    expect(sentBody.autoSubmit).toBe(true);

    expect(
      screen.getByTestId('practice-submitted-card'),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId('submitted-view-results-link'),
    ).toHaveAttribute('href', '/my-results/sub-auto-1');
  });
});
