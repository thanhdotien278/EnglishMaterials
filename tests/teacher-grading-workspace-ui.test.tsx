import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TeacherGradingDetailPage from '@/app/(portal)/teacher/grading/[submissionId]/page';
import TeacherGradingWorkspaceLoading from '@/app/(portal)/teacher/grading/[submissionId]/loading';
import { InlineAnnotator } from '@/components/grading/inline-annotator';
import { AppProviders } from '@/components/providers/app-providers';
import { LanguageToggle } from '@/components/shell/language-toggle';
import { TeacherGradingClient } from '@/components/teacher/teacher-grading-client';
import { TeacherGradingWorkspaceClient } from '@/components/teacher/teacher-grading-workspace-client';
import type { AppSession } from '@/lib/auth';
import type { ClassItem } from '@/lib/classes/queries';
import type {
  GradingQueueItem,
  TeacherAssignmentItem,
  TeacherRubricOption,
} from '@/lib/grading/queue';
import {
  getCanonicalRubricByCode,
  STANDARD_ERROR_CODES,
} from '@/lib/grading/rubrics-catalog';
import type { TeacherSubmissionDetail } from '@/lib/grading/workspace';

const mockGetServerSession = vi.fn<() => Promise<AppSession | null>>();
const mockRedirect = vi.fn((url: string): never => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
const mockGetTeacherSubmissionDetail = vi.fn();
const mockRouterRefresh = vi.fn();

vi.mock('@/lib/auth', () => ({
  getServerSession: () => mockGetServerSession(),
}));

vi.mock('next/headers', () => ({
  headers: async () => ({
    get: () => null,
  }),
}));

vi.mock('next/navigation', () => ({
  redirect: (url: string) => mockRedirect(url),
  useRouter: () => ({
    push: vi.fn(),
    refresh: mockRouterRefresh,
  }),
}));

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

vi.mock('@/lib/grading/workspace-service', async () => {
  const actual = await vi.importActual<
    typeof import('@/lib/grading/workspace-service')
  >('@/lib/grading/workspace-service');
  return {
    ...actual,
    getTeacherSubmissionDetail: (...args: unknown[]) =>
      mockGetTeacherSubmissionDetail(...args),
  };
});

const PARAGRAPH_RUBRIC = getCanonicalRubricByCode('paragraph')!;

function makeSession(
  role: 'student' | 'teacher' | 'admin',
  id = `${role}-1`,
): AppSession {
  return {
    user: {
      id,
      name: `${role} User`,
      email: `${role}@example.com`,
      username: `${role}_user`,
      displayUsername: `${role}_user`,
      role,
      studentCode: null,
      preferredLang: 'vi',
      mustChangePassword: false,
    },
  };
}

function makeDetail(
  overrides: Partial<TeacherSubmissionDetail> = {},
): TeacherSubmissionDetail {
  return {
    submissionId: 'sub-2',
    assignmentId: 'assign-1',
    assignmentTitle: 'Academic Paragraph - Week 4',
    assignmentStatus: 'open',
    moduleType: 'paragraph',
    allowRevision: true,
    maxAttempts: 3,
    promptConfig: {
      prompt: 'Discuss one benefit of lifelong learning.',
      instructionsVi: 'Viết 120–150 từ tiếng Anh học thuật.',
    },
    classId: 'class-1',
    classCode: 'CK1-51',
    className: 'CK1 - K51',
    courseId: 'course-ck1',
    courseTitleVi: 'Tiếng Anh Cơ bản 1',
    courseTitleEn: 'General English 1',
    studentId: 'stu-1',
    studentName: 'Nguyễn Minh An',
    studentUsername: 'ck1_51_hv01',
    studentCode: 'HV01',
    attemptNo: 2,
    wordCount: 9,
    durationSec: 450,
    status: 'submitted',
    isFlagged: true,
    telemetry: {
      tabSwitches: 4,
      pasteCount: 2,
      blockedPasteCount: 1,
      pasteEvents: [
        { at: '2026-12-01T08:00:00.000Z', chars: 120, blocked: false },
        { at: '2026-12-01T08:01:00.000Z', chars: 80, blocked: true },
      ],
    },
    submittedAt: '2026-12-01T08:10:00.000Z',
    essayText: 'Lifelong learning help students grow steadily every day.',
    essayTitle: 'Learning Matters',
    rubric: {
      id: 'rubric-paragraph',
      code: 'paragraph',
      title: PARAGRAPH_RUBRIC.title,
      maxScore: PARAGRAPH_RUBRIC.maxScore,
      criteria: [...PARAGRAPH_RUBRIC.criteria],
      errorCodes: [...STANDARD_ERROR_CODES],
    },
    teacherGrade: null,
    aiGrade: null,
    attempts: [
      {
        submissionId: 'sub-1',
        attemptNo: 1,
        status: 'released',
        submittedAt: '2026-11-30T08:00:00.000Z',
        totalScore: 6.5,
        maxScore: 10,
        isReleased: true,
      },
      {
        submissionId: 'sub-2',
        attemptNo: 2,
        status: 'submitted',
        submittedAt: '2026-12-01T08:10:00.000Z',
        totalScore: null,
        maxScore: null,
        isReleased: false,
      },
    ],
    previousGradedAttempt: {
      submissionId: 'sub-1',
      attemptNo: 1,
      totalScore: 6.5,
      maxScore: 10,
      criteriaScores: PARAGRAPH_RUBRIC.criteria.map((c) => ({
        key: c.key,
        label: c.label,
        score: Math.min(1.5, c.max),
        max: c.max,
      })),
    },
    progression: null,
    nextUngradedSubmissionId: 'sub-3',
    ...overrides,
  };
}

describe('Story 4.2: InlineAnnotator & TeacherGradingWorkspaceClient UI', () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockGetServerSession.mockReset();
    mockRedirect.mockClear();
    mockGetTeacherSubmissionDetail.mockReset();
    mockRouterRefresh.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('InlineAnnotator creates, edits, and deletes inline annotations from text selection', () => {
    const essay = 'Lifelong learning help students grow steadily.';
    const onChange = vi.fn();

    render(
      <AppProviders>
        <InlineAnnotator
          text={essay}
          annotations={[
            {
              id: 'ann-1',
              start: 18,
              end: 22,
              quote: 'help',
              errorCode: 'GR',
              comment: 'Use third-person singular "helps".',
              suggestion: 'helps',
            },
          ]}
          errorCodes={[...STANDARD_ERROR_CODES]}
          onChange={onChange}
        />
      </AppProviders>,
    );

    // Edit existing annotation
    fireEvent.click(screen.getByTestId('edit-annotation-ann-1'));
    expect(screen.getByTestId('annotation-editor-toolbar')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('annotation-comment-input'), {
      target: { value: 'Subject-verb agreement needed.' },
    });
    fireEvent.click(screen.getByTestId('annotation-save-button'));
    expect(onChange).toHaveBeenCalledWith([
      expect.objectContaining({
        id: 'ann-1',
        comment: 'Subject-verb agreement needed.',
      }),
    ]);

    // Delete existing annotation
    fireEvent.click(screen.getByTestId('delete-annotation-ann-1'));
    expect(onChange).toHaveBeenLastCalledWith([]);

    // Create new annotation from DOM Selection on "Lifelong learning"
    const textContainer = screen.getByTestId('annotator-selectable-text');
    const firstSpan = textContainer.querySelector('[data-seg-text="true"]')!;
    const textNode = firstSpan.firstChild!;
    const range = document.createRange();
    range.setStart(textNode, 0);
    range.setEnd(textNode, 17);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);

    fireEvent.mouseUp(textContainer);
    expect(screen.getByTestId('annotation-draft-quote')).toHaveTextContent(
      'Lifelong learning',
    );
    fireEvent.change(screen.getByTestId('annotation-error-code-select'), {
      target: { value: 'VOC' },
    });
    fireEvent.change(screen.getByTestId('annotation-comment-input'), {
      target: { value: 'Consider a more specific phrase.' },
    });
    fireEvent.change(screen.getByTestId('annotation-suggestion-input'), {
      target: { value: 'Continuous education' },
    });
    fireEvent.click(screen.getByTestId('annotation-save-button'));

    expect(onChange).toHaveBeenLastCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          start: 0,
          end: 17,
          quote: 'Lifelong learning',
          errorCode: 'VOC',
          comment: 'Consider a more specific phrase.',
          suggestion: 'Continuous education',
        }),
      ]),
    );

    // Empty comment triggers validation error, and Escape closes editor toolbar
    const secondRange = document.createRange();
    secondRange.setStart(textNode, 0);
    secondRange.setEnd(textNode, 8);
    selection.removeAllRanges();
    selection.addRange(secondRange);
    fireEvent.mouseUp(textContainer);
    fireEvent.click(screen.getByTestId('annotation-save-button'));
    expect(screen.getByTestId('annotation-draft-error')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(
      screen.queryByTestId('annotation-editor-toolbar'),
    ).not.toBeInTheDocument();

    // Cross-segment selection ending inside <sup data-ignore-offset="true"> resolves exact UTF-16 offset
    const highlightWrapper = screen.getByTestId('annotator-highlight-ann-1');
    const supBadge = highlightWrapper.querySelector(
      '[data-ignore-offset="true"]',
    )!;
    const crossRange = document.createRange();
    crossRange.setStart(firstSpan.firstChild!, 9); // "learning help"
    crossRange.setEnd(supBadge.firstChild!, 1);
    selection.removeAllRanges();
    selection.addRange(crossRange);
    fireEvent.mouseUp(textContainer);
    expect(screen.getByTestId('annotation-draft-quote')).toHaveTextContent(
      'learning help',
    );
  });

  it('TeacherGradingWorkspaceClient renders split view, telemetry alert, live total calculation, draft & release actions, AI prefill, and error states', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          submissionId: 'sub-2',
          submissionStatus: 'teacher_reviewed',
          grade: {
            id: 'grade-2',
            graderType: 'teacher',
            totalScore: 2,
            maxScore: 10,
            criteriaScores: PARAGRAPH_RUBRIC.criteria.map((c, idx) => ({
              key: c.key,
              label: c.label,
              score: idx === 0 ? 2 : 0,
              max: c.max,
              comment: '',
            })),
            inlineAnnotations: [],
            modelRewrite:
              'Continuous learning helps students grow steadily every day.',
            overallFeedback: 'Clear improvement over Attempt 1.',
            isReleased: false,
            releasedAt: null,
            updatedAt: '2026-12-02T08:00:00.000Z',
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          submissionId: 'sub-2',
          submissionStatus: 'released',
          grade: {
            id: 'grade-2',
            graderType: 'teacher',
            totalScore: 2,
            maxScore: 10,
            criteriaScores: PARAGRAPH_RUBRIC.criteria.map((c, idx) => ({
              key: c.key,
              label: c.label,
              score: idx === 0 ? 2 : 0,
              max: c.max,
              comment: '',
            })),
            inlineAnnotations: [],
            modelRewrite:
              'Continuous learning helps students grow steadily every day.',
            overallFeedback: 'Clear improvement over Attempt 1.',
            isReleased: true,
            releasedAt: '2026-12-02T09:00:00.000Z',
            updatedAt: '2026-12-02T09:00:00.000Z',
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        json: async () => ({
          error: 'VALIDATION_ERROR',
          issues: [{ message: 'Invalid score' }],
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AppProviders>
        <LanguageToggle />
        <TeacherGradingWorkspaceClient
          detail={makeDetail({
            aiGrade: {
              id: 'ai-1',
              graderType: 'ai',
              totalScore: 4,
              maxScore: 10,
              criteriaScores: PARAGRAPH_RUBRIC.criteria.map((c) => ({
                key: c.key,
                label: c.label,
                score: 1,
                max: c.max,
                comment: 'AI comment',
              })),
              inlineAnnotations: [],
              modelRewrite: 'AI rewrite text',
              overallFeedback: 'AI overall feedback',
              isReleased: false,
              releasedAt: null,
              updatedAt: '2026-12-01T08:30:00.000Z',
            },
          })}
        />
      </AppProviders>,
    );

    expect(screen.getByTestId('grading-split-left')).toBeInTheDocument();
    expect(screen.getByTestId('grading-split-right')).toBeInTheDocument();
    expect(screen.getByTestId('ai-prefill-notice')).toBeInTheDocument();
    expect(screen.getByTestId('workspace-live-total')).toHaveTextContent(
      '4 / 10',
    );
    expect(screen.getByTestId('telemetry-warning-card')).toBeInTheDocument();
    expect(screen.getByTestId('telemetry-tab-switches')).toHaveTextContent('4');
    expect(screen.getByTestId('telemetry-paste-events')).toHaveTextContent('2');
    expect(screen.getByTestId('teacher-attempt-switcher')).toBeInTheDocument();
    expect(screen.getByTestId('workspace-next-ungraded-link')).toHaveAttribute(
      'href',
      '/teacher/grading/sub-3',
    );

    // Updating a criterion score immediately updates live total, and reset restores AI seed
    const firstCriterionKey = PARAGRAPH_RUBRIC.criteria[0].key;
    for (const c of PARAGRAPH_RUBRIC.criteria) {
      fireEvent.change(screen.getByTestId(`criterion-score-input-${c.key}`), {
        target: { value: c.key === firstCriterionKey ? '2' : '0' },
      });
    }
    expect(screen.getByTestId('workspace-live-total')).toHaveTextContent(
      '2 / 10',
    );

    fireEvent.click(
      screen.getByRole('button', { name: /khôi phục gợi ý ai/i }),
    );
    expect(screen.getByTestId('workspace-live-total')).toHaveTextContent(
      '4 / 10',
    );

    for (const c of PARAGRAPH_RUBRIC.criteria) {
      fireEvent.change(screen.getByTestId(`criterion-score-input-${c.key}`), {
        target: { value: c.key === firstCriterionKey ? '2' : '0' },
      });
    }
    fireEvent.change(screen.getByTestId('workspace-model-rewrite'), {
      target: {
        value: 'Continuous learning helps students grow steadily every day.',
      },
    });
    fireEvent.change(screen.getByTestId('workspace-overall-feedback'), {
      target: { value: 'Clear improvement over Attempt 1.' },
    });

    // Save draft
    fireEvent.click(screen.getByTestId('save-draft-button'));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/teacher/grading/sub-2',
        expect.objectContaining({
          method: 'PUT',
        }),
      );
    });
    const draftBody = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(draftBody.action).toBe('draft');
    expect(screen.getByTestId('workspace-status-badge')).toHaveTextContent(
      'Đã chấm nháp',
    );
    expect(screen.queryByTestId('ai-prefill-notice')).not.toBeInTheDocument();

    // Release grade
    fireEvent.click(screen.getByTestId('release-grade-button'));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    const releaseBody = JSON.parse(fetchMock.mock.calls[1][1].body as string);
    expect(releaseBody.action).toBe('release');
    expect(screen.getByTestId('workspace-status-badge')).toHaveTextContent(
      'Đã công bố',
    );
    expect(screen.getByTestId('release-grade-button')).toHaveTextContent(
      'Cập nhật & giữ công bố',
    );

    // Language toggle switches labels cleanly to English
    fireEvent.click(screen.getByRole('button', { name: /chuyển ngôn ngữ/i }));
    expect(screen.getByTestId('save-draft-button')).toHaveTextContent(
      'Save Draft',
    );
    expect(screen.getByTestId('release-grade-button')).toHaveTextContent(
      'Update Released Grade',
    );

    // Error response displays workspace-form-error with issue detail
    fireEvent.click(screen.getByTestId('release-grade-button'));
    await waitFor(() => {
      expect(screen.getByTestId('workspace-form-error')).toHaveTextContent(
        'Invalid score',
      );
    });
  });

  it('Server Page /teacher/grading/[submissionId] handles forbidden, ok (admin), not_found, db_error, and loading skeleton', async () => {
    const { container } = render(<TeacherGradingWorkspaceLoading />);
    expect(container.querySelector('[aria-busy="true"]')).toBeInTheDocument();

    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    const studentPage = await TeacherGradingDetailPage({
      params: Promise.resolve({ submissionId: 'sub-2' }),
    });
    render(<AppProviders>{studentPage}</AppProviders>);
    expect(screen.getByText(/không có quyền/i)).toBeInTheDocument();

    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    mockGetTeacherSubmissionDetail.mockResolvedValueOnce({
      status: 'forbidden',
    });
    const unassignedPage = await TeacherGradingDetailPage({
      params: Promise.resolve({ submissionId: 'sub-2' }),
    });
    render(<AppProviders>{unassignedPage}</AppProviders>);
    expect(
      screen.getAllByText(/không có quyền/i).length,
    ).toBeGreaterThanOrEqual(1);

    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    mockGetTeacherSubmissionDetail.mockResolvedValueOnce({
      status: 'not_found',
    });
    const notFoundPage = await TeacherGradingDetailPage({
      params: Promise.resolve({ submissionId: 'sub-missing' }),
    });
    render(<AppProviders>{notFoundPage}</AppProviders>);
    expect(screen.getByTestId('teacher-grading-not-found')).toBeInTheDocument();

    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    mockGetTeacherSubmissionDetail.mockResolvedValueOnce({
      status: 'db_error',
    });
    const dbErrPage = await TeacherGradingDetailPage({
      params: Promise.resolve({ submissionId: 'sub-2' }),
    });
    render(<AppProviders>{dbErrPage}</AppProviders>);
    expect(screen.getByTestId('teacher-grading-error')).toBeInTheDocument();

    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    mockGetTeacherSubmissionDetail.mockResolvedValueOnce({
      status: 'ok',
      detail: makeDetail(),
    });
    const okPage = await TeacherGradingDetailPage({
      params: Promise.resolve({ submissionId: 'sub-2' }),
    });
    render(<AppProviders>{okPage}</AppProviders>);
    expect(mockGetTeacherSubmissionDetail).toHaveBeenLastCalledWith(
      { id: 'admin-1', role: 'admin' },
      'sub-2',
    );
    expect(screen.getByTestId('teacher-grading-workspace')).toBeInTheDocument();
  });

  it('TeacherGradingClient supports scoped Batch Release for teacher_reviewed submissions', async () => {
    const classes: ClassItem[] = [
      {
        id: 'class-ck1-51',
        courseId: 'course-ck1',
        courseSlug: 'ck1',
        courseTitleVi: 'CK1',
        courseTitleEn: 'CK1',
        code: 'CK1-51',
        name: 'CK1 - K51',
        joinCode: 'CK51-ABCD',
        term: 'HK1',
        aiDailyQuota: 5,
        isActive: true,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
        teachers: [],
      },
      {
        id: 'class-ch-35',
        courseId: 'course-ch',
        courseSlug: 'ch',
        courseTitleVi: 'CH',
        courseTitleEn: 'CH',
        code: 'CH-35',
        name: 'CH - K35',
        joinCode: 'CH35-WXYZ',
        term: 'HK1',
        aiDailyQuota: 5,
        isActive: true,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
        teachers: [],
      },
    ];
    const rubrics: TeacherRubricOption[] = [
      {
        id: 'rubric-p',
        code: 'paragraph',
        title: 'Paragraph Rubric',
        maxScore: 10,
      },
    ];
    const assignments: TeacherAssignmentItem[] = [
      {
        id: 'assign-1',
        courseId: 'course-ck1',
        classId: 'class-ck1-51',
        classCode: 'CK1-51',
        className: 'CK1 - K51',
        rubricId: 'rubric-p',
        rubricCode: 'paragraph',
        rubricTitle: 'Paragraph Rubric',
        rubricMaxScore: 10,
        moduleType: 'paragraph',
        title: 'Task 1',
        promptConfig: {},
        timeLimitSec: null,
        allowRevision: false,
        maxAttempts: 1,
        strictMode: false,
        blockPaste: false,
        status: 'open',
        submissionCount: 2,
        pendingCount: 0,
        flaggedCount: 0,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ];
    const submissions: GradingQueueItem[] = [
      {
        submissionId: 'sub-rev-1',
        assignmentId: 'assign-1',
        assignmentTitle: 'Task 1',
        moduleType: 'paragraph',
        classId: 'class-ck1-51',
        classCode: 'CK1-51',
        className: 'CK1 - K51',
        studentId: 'stu-1',
        studentName: 'Nguyễn Minh An',
        studentUsername: 'hv01',
        studentCode: 'HV01',
        attemptNo: 1,
        wordCount: 140,
        status: 'teacher_reviewed',
        isFlagged: false,
        telemetry: { tabSwitches: 0, pasteCount: 0, blockedPasteCount: 0 },
        submittedAt: '2026-12-01T08:00:00.000Z',
        totalScore: 8.5,
        maxScore: 10,
        graderType: 'teacher',
      },
    ];

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        releasedCount: 1,
        releasedSubmissionIds: ['sub-rev-1'],
        releasedAt: '2026-12-02T09:00:00.000Z',
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AppProviders>
        <TeacherGradingClient
          initialClasses={classes}
          rubrics={rubrics}
          initialAssignments={assignments}
          initialSubmissions={submissions}
        />
      </AppProviders>,
    );

    // Disabled when >1 class and no scope selected
    expect(screen.getByTestId('batch-release-button')).toBeDisabled();

    // Select CK1-51 class filter -> enables Batch Release (1)
    fireEvent.change(screen.getByLabelText('Lọc theo lớp'), {
      target: { value: 'class-ck1-51' },
    });
    const batchBtn = screen.getByTestId('batch-release-button');
    expect(batchBtn).not.toBeDisabled();
    expect(batchBtn).toHaveTextContent('(1)');

    fireEvent.click(batchBtn);
    fireEvent.click(screen.getByTestId('batch-release-confirm-button'));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/teacher/grading/batch-release',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ classId: 'class-ck1-51' }),
        }),
      );
    });

    await waitFor(() => {
      expect(screen.getByTestId('stat-reviewed')).toHaveTextContent('0');
      expect(screen.getByTestId('stat-released')).toHaveTextContent('1');
    });
  });

  it('TeacherGradingWorkspaceClient runs AI Pre-grade button and populates rubric scores, annotations, rewrite, and feedback', async () => {
    const detail = makeDetail({
      aiGrade: null,
      teacherGrade: null,
      status: 'submitted',
    });

    const quote = 'help';
    const start = detail.essayText.indexOf(quote);
    const end = start + quote.length;
    expect(start).toBeGreaterThanOrEqual(0);

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        submissionId: detail.submissionId,
        submissionStatus: 'ai_graded',
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        quota: { unlimited: true, used: 0, quota: null, remaining: null },
        grade: {
          id: 'grade-ai-new',
          graderType: 'ai',
          totalScore: 8.5,
          maxScore: 10,
          criteriaScores: PARAGRAPH_RUBRIC.criteria.map((c, idx) => ({
            key: c.key,
            label: c.label,
            score: idx === 0 ? 2.5 : 2,
            max: c.max,
            comment: `AI comment ${c.key}`,
          })),
          inlineAnnotations: [
            {
              id: 'ann-1',
              start,
              end,
              quote,
              errorCode: 'GR',
              comment: 'Use third-person singular "helps".',
              suggestion: 'helps',
            },
          ],
          modelRewrite: 'AI model rewrite paragraph.',
          overallFeedback: 'AI overall feedback summary.',
          isReleased: false,
          releasedAt: null,
          updatedAt: '2026-12-03T10:00:00.000Z',
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AppProviders>
        <TeacherGradingWorkspaceClient detail={detail} />
      </AppProviders>,
    );

    const aiButton = screen.getByTestId('ai-pregrade-button');
    expect(aiButton).toHaveTextContent('Tiền chấm AI');

    fireEvent.click(aiButton);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/ai/grade',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ submissionId: detail.submissionId }),
        }),
      );
    });

    await waitFor(() => {
      expect(screen.getByTestId('workspace-live-total')).toHaveTextContent(
        '8.5 / 10',
      );
    });
    expect(screen.getByTestId('workspace-model-rewrite')).toHaveValue(
      'AI model rewrite paragraph.',
    );
    expect(screen.getByTestId('workspace-overall-feedback')).toHaveValue(
      'AI overall feedback summary.',
    );
    expect(
      screen.getByTestId('annotation-list-item-ann-1'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('annotator-highlight-ann-1')).toHaveTextContent(
      'help',
    );
    expect(screen.getByTestId('ai-prefill-notice')).toBeInTheDocument();
    expect(screen.getByTestId('workspace-status-badge')).toHaveTextContent(
      'AI đã chấm',
    );
    expect(mockRouterRefresh).toHaveBeenCalled();

    // Edit a criterion score, then click "Khôi phục gợi ý AI" to verify reset works even when detail.aiGrade started null
    const firstScoreInput = screen.getByTestId(
      `criterion-score-input-${PARAGRAPH_RUBRIC.criteria[0]!.key}`,
    );
    fireEvent.change(firstScoreInput, { target: { value: '1' } });
    expect(screen.getByTestId('workspace-live-total')).toHaveTextContent(
      '7 / 10',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Khôi phục gợi ý AI' }));
    expect(screen.getByTestId('workspace-live-total')).toHaveTextContent(
      '8.5 / 10',
    );

    // Re-running AI with isReleased: true updates releasedAt label in header
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        submissionId: detail.submissionId,
        submissionStatus: 'released',
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        quota: { unlimited: true, used: 0, quota: null, remaining: null },
        grade: {
          id: 'grade-ai-new',
          graderType: 'ai',
          totalScore: 9,
          maxScore: 10,
          criteriaScores: PARAGRAPH_RUBRIC.criteria.map((c) => ({
            key: c.key,
            label: c.label,
            score: 2.25,
            max: c.max,
            comment: 'Updated',
          })),
          inlineAnnotations: [],
          modelRewrite: 'Updated rewrite.',
          overallFeedback: 'Updated feedback.',
          isReleased: true,
          releasedAt: '2026-12-03T11:30:00.000Z',
          updatedAt: '2026-12-03T11:30:00.000Z',
        },
      }),
    });
    fireEvent.click(aiButton);
    await waitFor(() => {
      expect(screen.getByTestId('workspace-status-badge')).toHaveTextContent(
        'Đã công bố',
      );
    });
    expect(screen.getByText(/Công bố lúc:/)).toBeInTheDocument();

    // Error state when AI pre-grade returns 502 with issues[0].message
    fetchMock.mockResolvedValueOnce({
      ok: false,
      json: async () => ({
        error: 'AI_INVALID_OUTPUT',
        message: {
          vi: 'Kết quả chấm từ AI không đúng chuẩn Rubric.',
          en: 'The AI output did not match the Rubric contract.',
        },
        issues: [{ message: 'QUOTE_MISMATCH' }],
      }),
    });
    fireEvent.click(aiButton);
    await waitFor(() => {
      expect(screen.getByTestId('workspace-form-error')).toHaveTextContent(
        'Kết quả chấm từ AI không đúng chuẩn Rubric. (QUOTE_MISMATCH)',
      );
    });
  });

  it('TeacherGradingWorkspaceClient initializes releasedAt from aiGrade and preserves teacher releasedAt across AI Pre-grade', async () => {
    const aiReleasedDetail = makeDetail({
      status: 'released',
      teacherGrade: null,
      aiGrade: {
        id: 'grade-ai-released',
        graderType: 'ai',
        totalScore: 8,
        maxScore: 10,
        criteriaScores: PARAGRAPH_RUBRIC.criteria.map((c) => ({
          key: c.key,
          label: c.label,
          score: 2,
          max: c.max,
          comment: 'Instant AI release',
        })),
        inlineAnnotations: [],
        modelRewrite: 'AI rewrite',
        overallFeedback: 'AI feedback',
        isReleased: true,
        releasedAt: '2026-12-03T09:00:00.000Z',
        updatedAt: '2026-12-03T09:00:00.000Z',
      },
    });

    const { unmount } = render(
      <AppProviders>
        <TeacherGradingWorkspaceClient detail={aiReleasedDetail} />
      </AppProviders>,
    );
    expect(screen.getByTestId('workspace-status-badge')).toHaveTextContent(
      'Đã công bố',
    );
    expect(screen.getByText(/Công bố lúc:/)).toBeInTheDocument();
    expect(screen.getByTestId('ai-prefill-notice')).toBeInTheDocument();
    unmount();

    const teacherReleasedDetail = makeDetail({
      status: 'released',
      aiGrade: null,
      teacherGrade: {
        id: 'grade-teacher-released',
        graderType: 'teacher',
        totalScore: 8.5,
        maxScore: 10,
        criteriaScores: PARAGRAPH_RUBRIC.criteria.map((c, idx) => ({
          key: c.key,
          label: c.label,
          score: idx === 0 ? 2.5 : 2,
          max: c.max,
          comment: 'Teacher released comment',
        })),
        inlineAnnotations: [],
        modelRewrite: 'Teacher rewrite',
        overallFeedback: 'Teacher feedback',
        isReleased: true,
        releasedAt: '2026-12-02T09:00:00.000Z',
        updatedAt: '2026-12-02T09:00:00.000Z',
      },
    });

    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        submissionId: teacherReleasedDetail.submissionId,
        submissionStatus: 'released',
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        quota: { unlimited: true, used: 0, quota: null, remaining: null },
        grade: {
          id: 'grade-ai-unreleased',
          graderType: 'ai',
          totalScore: 7.5,
          maxScore: 10,
          criteriaScores: PARAGRAPH_RUBRIC.criteria.map((c, idx) => ({
            key: c.key,
            label: c.label,
            score: idx === 0 ? 2.5 : 1.75,
            max: c.max,
            comment: 'AI suggestion',
          })),
          inlineAnnotations: [],
          modelRewrite: 'AI rewrite suggestion',
          overallFeedback: 'AI feedback suggestion',
          isReleased: false,
          releasedAt: null,
          updatedAt: '2026-12-03T12:00:00.000Z',
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AppProviders>
        <TeacherGradingWorkspaceClient detail={teacherReleasedDetail} />
      </AppProviders>,
    );

    expect(screen.getByText(/Công bố lúc:/)).toBeInTheDocument();
    expect(screen.queryByTestId('ai-prefill-notice')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('ai-pregrade-button'));

    await waitFor(() => {
      expect(screen.getByTestId('ai-prefill-notice')).toBeInTheDocument();
    });
    expect(screen.getByTestId('workspace-status-badge')).toHaveTextContent(
      'Đã công bố',
    );
    expect(screen.getByText(/Công bố lúc:/)).toBeInTheDocument();
    expect(screen.getByTestId('workspace-model-rewrite')).toHaveValue(
      'AI rewrite suggestion',
    );
  });

  it('shows active AI model badge, admin-only provider/model picker, and 10-point conversion for 25-point rubric', async () => {
    const rubric5c = {
      id: 'rubric-paragraph-analytic-5',
      code: 'paragraph_analytic_5',
      title: 'Rubric Đoạn văn 5 tiêu chí (0–25 · B1–B2)',
      maxScore: 25,
      criteria: [
        {
          key: 'task_fulfilment',
          label: 'Task Fulfilment & Relevance',
          labelVi: 'Hoàn thành nhiệm vụ',
          max: 5,
          description: 'Task',
          descriptionVi: 'Nhiệm vụ',
        },
        {
          key: 'paragraph_structure',
          label: 'Paragraph Structure & Development',
          labelVi: 'Cấu trúc đoạn',
          max: 5,
          description: 'Structure',
          descriptionVi: 'Cấu trúc',
        },
        {
          key: 'organisation_cohesion',
          label: 'Organisation, Coherence & Cohesion',
          labelVi: 'Tổ chức & Mạch lạc',
          max: 5,
          description: 'Cohesion',
          descriptionVi: 'Mạch lạc',
        },
        {
          key: 'lexical_resource',
          label: 'Lexical Resource',
          labelVi: 'Từ vựng',
          max: 5,
          description: 'Lexical',
          descriptionVi: 'Từ vựng',
        },
        {
          key: 'grammatical_accuracy',
          label: 'Grammatical Range & Accuracy',
          labelVi: 'Ngữ pháp',
          max: 5,
          description: 'Grammar',
          descriptionVi: 'Ngữ pháp',
        },
      ],
      errorCodes: [...PARAGRAPH_RUBRIC.errorCodes],
    };

    const detail25 = makeDetail({
      rubric: rubric5c,
      teacherGrade: null,
      aiGrade: {
        id: 'grade-ai-25',
        graderType: 'ai',
        totalScore: 20,
        maxScore: 25,
        criteriaScores: rubric5c.criteria.map((c) => ({
          key: c.key,
          label: c.label,
          score: 4,
          max: 5,
          comment: 'Tốt.',
        })),
        inlineAnnotations: [],
        modelRewrite: 'Model rewrite.',
        overallFeedback: 'Feedback.',
        isReleased: false,
        releasedAt: null,
        updatedAt: '2026-12-09T10:00:00.000Z',
      },
    });

    const aiOptions = {
      activeProvider: 'openai' as const,
      providers: {
        gemini: {
          provider: 'gemini' as const,
          model: 'gemini-2.5-flash',
          configured: true,
          keySource: 'db' as const,
          recommendedModels: ['gemini-2.5-flash', 'gemini-2.5-pro'],
        },
        openai: {
          provider: 'openai' as const,
          model: 'gpt-4o',
          configured: true,
          keySource: 'env' as const,
          recommendedModels: ['gpt-4o', 'gpt-4o-mini'],
        },
        anthropic: {
          provider: 'anthropic' as const,
          model: 'claude-sonnet-4-6',
          configured: false,
          keySource: 'none' as const,
          recommendedModels: ['claude-sonnet-4-6', 'claude-haiku-4-5'],
        },
      },
    };

    // 1. Teacher sees only configured providers (openai + gemini, not unconfigured anthropic) and sends selection
    const teacherFetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        submissionId: detail25.submissionId,
        submissionStatus: 'ai_graded',
        provider: 'gemini',
        model: 'gemini-2.5-pro',
        quota: { unlimited: true, used: 0, quota: null, remaining: null },
        grade: detail25.aiGrade,
      }),
    });
    vi.stubGlobal('fetch', teacherFetchMock);

    const { rerender, unmount } = render(
      <AppProviders>
        <TeacherGradingWorkspaceClient
          detail={detail25}
          aiOptions={aiOptions}
          actorRole="teacher"
        />
      </AppProviders>,
    );
    expect(screen.getByTestId('active-ai-model-badge')).toHaveTextContent(
      'ChatGPT · gpt-4o',
    );
    expect(screen.getByTestId('workspace-scaled-ten-score')).toHaveTextContent(
      '8 / 10',
    );
    const teacherProviderSelect = screen.getByTestId(
      'workspace-ai-provider-select',
    ) as HTMLSelectElement;
    const teacherProviderValues = Array.from(teacherProviderSelect.options).map(
      (opt) => opt.value,
    );
    expect(teacherProviderValues).toEqual(['gemini', 'openai']);
    fireEvent.change(teacherProviderSelect, { target: { value: 'gemini' } });
    fireEvent.change(screen.getByTestId('workspace-ai-model-select'), {
      target: { value: 'gemini-2.5-pro' },
    });
    expect(screen.getByTestId('active-ai-model-badge')).toHaveTextContent(
      'Gemini · gemini-2.5-pro',
    );
    fireEvent.click(screen.getByTestId('ai-pregrade-button'));

    await waitFor(() => {
      expect(teacherFetchMock).toHaveBeenCalledWith(
        '/api/ai/grade',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            submissionId: detail25.submissionId,
            provider: 'gemini',
            model: 'gemini-2.5-pro',
          }),
        }),
      );
    });

    // Rerendering with a fresh aiOptions object (as happens after router.refresh) preserves selection
    rerender(
      <AppProviders>
        <TeacherGradingWorkspaceClient
          detail={detail25}
          aiOptions={{
            ...aiOptions,
            providers: {
              ...aiOptions.providers,
              gemini: { ...aiOptions.providers.gemini },
              openai: { ...aiOptions.providers.openai },
              anthropic: { ...aiOptions.providers.anthropic },
            },
          }}
          actorRole="teacher"
        />
      </AppProviders>,
    );
    expect(
      (screen.getByTestId('workspace-ai-provider-select') as HTMLSelectElement)
        .value,
    ).toBe('gemini');
    expect(
      (screen.getByTestId('workspace-ai-model-select') as HTMLSelectElement)
        .value,
    ).toBe('gemini-2.5-pro');

    // Only falls back when the selected provider becomes unconfigured
    rerender(
      <AppProviders>
        <TeacherGradingWorkspaceClient
          detail={detail25}
          aiOptions={{
            ...aiOptions,
            providers: {
              ...aiOptions.providers,
              gemini: {
                ...aiOptions.providers.gemini,
                configured: false,
                keySource: 'none',
              },
            },
          }}
          actorRole="teacher"
        />
      </AppProviders>,
    );
    expect(
      (screen.getByTestId('workspace-ai-provider-select') as HTMLSelectElement)
        .value,
    ).toBe('openai');
    expect(
      (screen.getByTestId('workspace-ai-model-select') as HTMLSelectElement)
        .value,
    ).toBe('gpt-4o');
    unmount();

    // 1b. When activeProvider is unconfigured, teacher picker defaults to the first configured provider
    const fallbackConfiguredOptions = {
      activeProvider: 'openai' as const,
      providers: {
        gemini: {
          ...aiOptions.providers.gemini,
          configured: false,
          keySource: 'none' as const,
        },
        openai: {
          ...aiOptions.providers.openai,
          configured: false,
          keySource: 'none' as const,
        },
        anthropic: {
          ...aiOptions.providers.anthropic,
          configured: true,
          keySource: 'db' as const,
        },
      },
    };
    const { unmount: unmountFallback } = render(
      <AppProviders>
        <TeacherGradingWorkspaceClient
          detail={detail25}
          aiOptions={fallbackConfiguredOptions}
          actorRole="teacher"
        />
      </AppProviders>,
    );
    expect(
      (screen.getByTestId('workspace-ai-provider-select') as HTMLSelectElement)
        .value,
    ).toBe('anthropic');
    expect(
      (screen.getByTestId('workspace-ai-model-select') as HTMLSelectElement)
        .value,
    ).toBe('claude-sonnet-4-6');
    expect(screen.getByTestId('active-ai-model-badge')).toHaveTextContent(
      'Claude · claude-sonnet-4-6',
    );
    unmountFallback();

    // 1c. When no providers have API keys configured, teacher sees no picker
    const unconfiguredOptions = {
      activeProvider: 'openai' as const,
      providers: {
        gemini: {
          ...aiOptions.providers.gemini,
          configured: false,
          keySource: 'none' as const,
        },
        openai: {
          ...aiOptions.providers.openai,
          configured: false,
          keySource: 'none' as const,
        },
        anthropic: {
          ...aiOptions.providers.anthropic,
          configured: false,
          keySource: 'none' as const,
        },
      },
    };
    const { unmount: unmountNone } = render(
      <AppProviders>
        <TeacherGradingWorkspaceClient
          detail={detail25}
          aiOptions={unconfiguredOptions}
          actorRole="teacher"
        />
      </AppProviders>,
    );
    expect(
      screen.queryByTestId('workspace-ai-provider-select'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('workspace-ai-model-select'),
    ).not.toBeInTheDocument();
    unmountNone();

    // 2. Admin sees all providers & model picker and sends override on AI Pre-grade
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        submissionId: detail25.submissionId,
        submissionStatus: 'ai_graded',
        provider: 'openai',
        model: 'gpt-4o-mini',
        quota: { unlimited: true, used: 0, quota: null, remaining: null },
        grade: detail25.aiGrade,
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AppProviders>
        <TeacherGradingWorkspaceClient
          detail={detail25}
          aiOptions={aiOptions}
          actorRole="admin"
        />
      </AppProviders>,
    );

    const providerSelect = screen.getByTestId(
      'workspace-ai-provider-select',
    ) as HTMLSelectElement;
    const modelSelect = screen.getByTestId(
      'workspace-ai-model-select',
    ) as HTMLSelectElement;
    expect(Array.from(providerSelect.options).map((o) => o.value)).toEqual([
      'gemini',
      'openai',
      'anthropic',
    ]);
    fireEvent.change(providerSelect, { target: { value: 'anthropic' } });
    expect(modelSelect.value).toBe('claude-sonnet-4-6');

    fireEvent.change(providerSelect, { target: { value: 'openai' } });
    expect(modelSelect.value).toBe('gpt-4o');
    fireEvent.change(modelSelect, { target: { value: 'gpt-4o-mini' } });
    fireEvent.click(screen.getByTestId('ai-pregrade-button'));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/ai/grade',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            submissionId: detail25.submissionId,
            provider: 'openai',
            model: 'gpt-4o-mini',
          }),
        }),
      );
    });
    await waitFor(() => {
      expect(screen.getByTestId('ai-prefill-notice')).toHaveTextContent(
        'ChatGPT · gpt-4o-mini',
      );
    });
  });
});
