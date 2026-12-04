import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/components/providers/app-providers';
import { MyResultsClient } from '@/components/results/my-results-client';
import { ResultDetailClient } from '@/components/results/result-detail-client';
import { LanguageToggle } from '@/components/shell/language-toggle';
import { STANDARD_ERROR_CODES } from '@/lib/grading/rubrics-catalog';
import type {
  StudentResultListItem,
  StudentSubmissionDetail,
} from '@/lib/results/queries';
import { computeAttemptProgression } from '@/lib/results/revisions';

const mockPush = vi.fn();
const mockRefresh = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
  usePathname: () => '/my-results/sub-2',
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

function makeAttempt2Detail(
  overrides: Partial<StudentSubmissionDetail> = {},
): StudentSubmissionDetail {
  const attempt1Grade = {
    totalScore: 7.8,
    maxScore: 10,
    criteriaScores: [
      {
        key: 'task_response',
        label: 'Task Response & Idea Development',
        score: 1.75,
        max: 2.5,
      },
      {
        key: 'grammar_accuracy',
        label: 'Grammatical Range & Accuracy',
        score: 2.25,
        max: 2.5,
      },
      {
        key: 'cohesion',
        label: 'Coherence & Cohesion',
        score: 2.0,
        max: 2.5,
      },
    ],
  };

  const attempt2Grade = {
    id: 'grade-2',
    graderType: 'teacher' as const,
    totalScore: 8.5,
    maxScore: 10,
    criteriaScores: [
      {
        key: 'task_response',
        label: 'Task Response & Idea Development',
        score: 2.25,
        max: 2.5,
        comment: 'Much clearer thesis and examples.',
      },
      {
        key: 'grammar_accuracy',
        label: 'Grammatical Range & Accuracy',
        score: 2.0,
        max: 2.5,
        comment: 'Minor tense inconsistency in sentence 3.',
      },
      {
        key: 'cohesion',
        label: 'Coherence & Cohesion',
        score: 2.0,
        max: 2.5,
        comment: 'Consistent transition signals.',
      },
    ],
    inlineAnnotations: [
      {
        id: 'ann-1',
        start: 14,
        end: 31,
        quote: 'have many benefit',
        errorCode: 'GR',
        comment: 'Use singular verb with gerund subject.',
        suggestion: 'has many benefits',
      },
    ],
    modelRewrite: 'Reading books offers numerous cognitive benefits for students.',
    overallFeedback: 'Tiến bộ rõ rệt ở bố cục và triển khai ý.',
    releasedAt: '2026-12-01T12:00:00.000Z',
  };

  return {
    submissionId: 'sub-2',
    assignmentId: 'asg-1',
    assignmentTitle: 'CK1 Paragraph 1 — Benefits of Reading',
    assignmentStatus: 'open',
    moduleType: 'paragraph',
    attemptNo: 2,
    allowRevision: true,
    maxAttempts: 3,
    wordCount: 158,
    durationSec: 1200,
    submissionStatus: 'released',
    resultStatus: 'released',
    submittedAt: '2026-12-01T08:00:00.000Z',
    essayText: 'Reading books have many benefit for university students every day.',
    essayTitle: 'Why Reading Matters',
    essaySections: null,
    promptConfig: {
      instructionsVi: 'Viết 1 đoạn văn học thuật khoảng 120–150 từ.',
      prompt: 'Discuss the benefits of reading.',
      minWords: 120,
      maxWords: 150,
    },
    classId: 'cls-ck1',
    classCode: 'CK1-51',
    className: 'General English 1 - K51',
    studentCodeInClass: 'HV07',
    courseId: 'course-ck1',
    courseSlug: 'ck1',
    courseTitleVi: 'Tiếng Anh Cơ bản 1 (CK1)',
    courseTitleEn: 'General English 1 (CK1)',
    rubricId: 'rubric-paragraph',
    rubricCode: 'paragraph',
    rubricTitle: 'Academic Paragraph Rubric',
    rubricMaxScore: 10,
    rubricCriteria: [
      {
        key: 'task_response',
        label: 'Task Response & Idea Development',
        labelVi: 'Đáp ứng đề & Phát triển ý',
        max: 2.5,
        description: 'Answers prompt directly.',
        descriptionVi: 'Trả lời sát đề.',
      },
      {
        key: 'grammar_accuracy',
        label: 'Grammatical Range & Accuracy',
        labelVi: 'Độ đa dạng & Chính xác ngữ pháp',
        max: 2.5,
        description: 'Accurate grammar.',
        descriptionVi: 'Chính xác ngữ pháp.',
      },
      {
        key: 'cohesion',
        label: 'Coherence & Cohesion',
        labelVi: 'Mạch lạc & Liên kết',
        max: 2.5,
        description: 'Logical flow.',
        descriptionVi: 'Bố cục mạch lạc.',
      },
    ],
    rubricErrorCodes: [...STANDARD_ERROR_CODES],
    grade: attempt2Grade,
    attempts: [
      {
        submissionId: 'sub-1',
        attemptNo: 1,
        submissionStatus: 'released',
        resultStatus: 'released',
        submittedAt: '2026-11-28T08:00:00.000Z',
        totalScore: 7.8,
        maxScore: 10,
        releasedAt: '2026-11-29T10:00:00.000Z',
      },
      {
        submissionId: 'sub-2',
        attemptNo: 2,
        submissionStatus: 'released',
        resultStatus: 'released',
        submittedAt: '2026-12-01T08:00:00.000Z',
        totalScore: 8.5,
        maxScore: 10,
        releasedAt: '2026-12-01T12:00:00.000Z',
      },
    ],
    latestAttemptNo: 2,
    hasPendingAttempt: false,
    canSubmitRevision: true,
    previousReleasedAttempt: {
      submissionId: 'sub-1',
      attemptNo: 1,
      totalScore: 7.8,
      maxScore: 10,
      releasedAt: '2026-11-29T10:00:00.000Z',
    },
    progression: computeAttemptProgression(attempt2Grade, attempt1Grade),
    ...overrides,
  };
}

describe('Revision Loop & Score Progression UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it('renders AttemptSwitcher, total & per-criterion deltas (+0.7, +0.5, -0.25, 0.0), and switches VI/EN', () => {
    const detail = makeAttempt2Detail();

    render(
      <AppProviders>
        <LanguageToggle />
        <ResultDetailClient
          detail={detail}
          studentName="Nguyễn Minh Anh"
          studentCode="HV07"
        />
      </AppProviders>,
    );

    const switcher = screen.getByTestId('attempt-switcher');
    expect(switcher).toHaveClass('print:hidden');
    expect(screen.getByTestId('attempt-tab-1')).toHaveAttribute(
      'href',
      '/my-results/sub-1',
    );
    expect(screen.getByTestId('attempt-tab-1')).toHaveTextContent('7.8/10');
    expect(screen.getByTestId('attempt-tab-2')).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByTestId('attempt-tab-2')).toHaveTextContent('8.5/10');

    // Total and criterion deltas
    expect(screen.getByTestId('total-score-delta')).toHaveTextContent('+0.7');
    expect(screen.getByTestId('criterion-delta-task_response')).toHaveTextContent(
      '+0.5',
    );
    expect(
      screen.getByTestId('criterion-delta-grammar_accuracy'),
    ).toHaveTextContent('-0.25');
    expect(screen.getByTestId('criterion-delta-cohesion')).toHaveTextContent(
      '0.0',
    );

    // Revision button visible for Attempt 3
    expect(screen.getByTestId('open-revision-button')).toHaveTextContent(
      'Nộp bản sửa (Attempt 3)',
    );

    // Switch VI -> EN
    fireEvent.click(screen.getByTestId('language-toggle'));
    expect(screen.getByTestId('open-revision-button')).toHaveTextContent(
      'Submit revision (Attempt 3)',
    );
    expect(screen.getByTestId('detail-total-score-card')).toHaveTextContent(
      'vs Attempt #1',
    );
  });

  it('hides AttemptSwitcher when < 2 attempts and hides the revision button when canSubmitRevision is false', () => {
    const singleAttempt = makeAttempt2Detail({
      submissionId: 'sub-1',
      attemptNo: 1,
      latestAttemptNo: 1,
      allowRevision: false,
      canSubmitRevision: false,
      attempts: [
        {
          submissionId: 'sub-1',
          attemptNo: 1,
          submissionStatus: 'released',
          resultStatus: 'released',
          submittedAt: '2026-11-28T08:00:00.000Z',
          totalScore: 8.5,
          maxScore: 10,
          releasedAt: '2026-11-29T10:00:00.000Z',
        },
      ],
      previousReleasedAttempt: null,
      progression: null,
    });

    const { unmount } = render(
      <AppProviders>
        <ResultDetailClient
          detail={singleAttempt}
          studentName="Nguyễn Minh Anh"
          studentCode="HV07"
        />
      </AppProviders>,
    );
    expect(screen.queryByTestId('attempt-switcher')).not.toBeInTheDocument();
    expect(screen.queryByTestId('open-revision-button')).not.toBeInTheDocument();
    unmount();

    render(
      <AppProviders>
        <ResultDetailClient
          detail={makeAttempt2Detail({
            maxAttempts: 2,
            latestAttemptNo: 2,
            canSubmitRevision: false,
          })}
          studentName="Nguyễn Minh Anh"
          studentCode="HV07"
        />
      </AppProviders>,
    );
    expect(screen.queryByTestId('open-revision-button')).not.toBeInTheDocument();
  });

  it('opens 2-column RevisionWorkspace (print:hidden), sends exact JSON payload, locks against double-submit after 201, calls router.refresh(), and resets state on submissionId change', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            submissionId: 'sub-3',
            attemptNo: 3,
            submission: {
              submissionId: 'sub-3',
              assignmentId: 'asg-1',
              classId: 'cls-ck1',
              attemptNo: 3,
              wordCount: 11,
              status: 'submitted',
              submittedAt: '2026-12-02T09:00:00.000Z',
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    const { rerender } = render(
      <AppProviders>
        <ResultDetailClient
          detail={makeAttempt2Detail()}
          studentName="Nguyễn Minh Anh"
          studentCode="HV07"
        />
      </AppProviders>,
    );

    fireEvent.click(screen.getByTestId('open-revision-button'));

    const workspace = screen.getByTestId('revision-workspace');
    expect(workspace).toHaveClass('print:hidden');
    expect(screen.getByTestId('revision-reference-column')).toBeInTheDocument();
    expect(screen.getByTestId('revision-error-checklist')).toHaveTextContent(
      'has many benefits',
    );

    // Submitting empty text triggers client validation without hitting fetch
    fireEvent.click(screen.getByTestId('revision-submit-button'));
    expect(screen.getByTestId('revision-form-error')).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();

    // Editing title clears validation error
    fireEvent.change(screen.getByTestId('revision-title-input'), {
      target: { value: 'Revised Title' },
    });
    expect(screen.queryByTestId('revision-form-error')).not.toBeInTheDocument();

    // Copy original essay and verify live word count updates
    fireEvent.click(screen.getByTestId('revision-copy-original'));
    expect(screen.getByTestId('revision-text-input')).toHaveValue(
      'Reading books have many benefit for university students every day.',
    );
    expect(screen.getByTestId('revision-word-count')).toHaveTextContent('10 từ');

    // Edit essay and submit
    fireEvent.change(screen.getByTestId('revision-text-input'), {
      target: {
        value:
          'Reading books has many benefits for university students in daily life.',
      },
    });
    expect(screen.getByTestId('revision-word-count')).toHaveTextContent('11 từ');

    fireEvent.click(screen.getByTestId('revision-submit-button'));

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/my-results/sub-3');
      expect(mockRefresh).toHaveBeenCalledTimes(1);
    });

    // Verify exact fetch URL, headers, and parsed JSON body
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [fetchUrl, fetchInit] = fetchSpy.mock.calls[0];
    expect(fetchUrl).toBe('/api/my-results/sub-2/revisions');
    expect(fetchInit?.method).toBe('POST');
    expect(fetchInit?.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(JSON.parse(String(fetchInit?.body))).toEqual({
      text: 'Reading books has many benefits for university students in daily life.',
      title: 'Revised Title',
    });

    // Submit button remains disabled after 201 to prevent double-submit
    expect(screen.getByTestId('revision-submit-button')).toBeDisabled();
    fireEvent.click(screen.getByTestId('revision-submit-button'));
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Toast is visible and print:hidden
    const toastEl = screen.getByTestId('revision-toast');
    expect(toastEl).toHaveTextContent('Đã nộp bản sửa thành công');
    expect(toastEl).toHaveClass('print:hidden');

    // Switching to another submissionId resets workspace open state and toast
    rerender(
      <AppProviders>
        <ResultDetailClient
          detail={makeAttempt2Detail({ submissionId: 'sub-1', attemptNo: 1 })}
          studentName="Nguyễn Minh Anh"
          studentCode="HV07"
        />
      </AppProviders>,
    );
    expect(screen.queryByTestId('revision-workspace')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByTestId('revision-toast')).not.toBeInTheDocument();
    });

    fetchSpy.mockRestore();
  });

  it('surfaces localized API errors via alert/toast on concurrent 409 and renders pending AttemptSwitcher tab consistently', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'PENDING_REVISION_EXISTS' }), {
          status: 409,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    // 1. Consistent pending detail fixture: viewing pending sub-2 alongside released sub-1
    const { unmount } = render(
      <AppProviders>
        <ResultDetailClient
          detail={makeAttempt2Detail({
            submissionId: 'sub-2',
            attemptNo: 2,
            submissionStatus: 'submitted',
            resultStatus: 'pending',
            grade: null,
            hasPendingAttempt: true,
            canSubmitRevision: false,
            previousReleasedAttempt: null,
            progression: null,
            attempts: [
              {
                submissionId: 'sub-1',
                attemptNo: 1,
                submissionStatus: 'released',
                resultStatus: 'released',
                submittedAt: '2026-11-28T08:00:00.000Z',
                totalScore: 7.8,
                maxScore: 10,
                releasedAt: '2026-11-29T10:00:00.000Z',
              },
              {
                submissionId: 'sub-2',
                attemptNo: 2,
                submissionStatus: 'submitted',
                resultStatus: 'pending',
                submittedAt: '2026-12-01T08:00:00.000Z',
                totalScore: null,
                maxScore: null,
                releasedAt: null,
              },
            ],
          })}
          studentName="Nguyễn Minh Anh"
          studentCode="HV07"
        />
      </AppProviders>,
    );
    expect(screen.getByTestId('attempt-tab-pending-2')).toHaveTextContent(
      'Chờ công bố',
    );
    expect(screen.queryByTestId('open-revision-button')).not.toBeInTheDocument();
    unmount();

    // 2. Concurrent 409 error when submitting from an eligible released attempt
    render(
      <AppProviders>
        <ResultDetailClient
          detail={makeAttempt2Detail()}
          studentName="Nguyễn Minh Anh"
          studentCode="HV07"
        />
      </AppProviders>,
    );

    fireEvent.click(screen.getByTestId('open-revision-button'));
    fireEvent.change(screen.getByTestId('revision-text-input'), {
      target: { value: 'Another attempt body.' },
    });
    fireEvent.click(screen.getByTestId('revision-submit-button'));

    await waitFor(() => {
      expect(screen.getByTestId('revision-form-error')).toHaveTextContent(
        'Bạn đang có một bản sửa chờ chấm điểm',
      );
      expect(screen.getByTestId('revision-toast')).toHaveTextContent(
        'Bạn đang có một bản sửa chờ chấm điểm',
      );
    });
    expect(mockPush).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('shows positive, negative, and zero score delta badges with comparison aria-label on /my-results cards', () => {
    const items: StudentResultListItem[] = [
      {
        submissionId: 'sub-4',
        assignmentId: 'asg-1',
        assignmentTitle: 'CK1 Paragraph 1',
        moduleType: 'paragraph',
        attemptNo: 4,
        wordCount: 162,
        submissionStatus: 'released',
        resultStatus: 'released',
        submittedAt: '2026-12-02T08:00:00.000Z',
        classId: 'cls-1',
        classCode: 'CK1-51',
        className: 'CK1-51',
        courseId: 'c-1',
        courseSlug: 'ck1',
        courseTitleVi: 'CK1',
        courseTitleEn: 'CK1',
        rubricTitle: 'Academic Paragraph Rubric',
        rubricMaxScore: 10,
        grade: {
          id: 'g-4',
          graderType: 'teacher',
          totalScore: 8.25,
          maxScore: 10,
          releasedAt: '2026-12-02T12:00:00.000Z',
          annotationCount: 1,
        },
        scoreDelta: 0,
        previousAttemptNo: 3,
      },
      {
        submissionId: 'sub-3',
        assignmentId: 'asg-1',
        assignmentTitle: 'CK1 Paragraph 1',
        moduleType: 'paragraph',
        attemptNo: 3,
        wordCount: 160,
        submissionStatus: 'released',
        resultStatus: 'released',
        submittedAt: '2026-12-01T14:00:00.000Z',
        classId: 'cls-1',
        classCode: 'CK1-51',
        className: 'CK1-51',
        courseId: 'c-1',
        courseSlug: 'ck1',
        courseTitleVi: 'CK1',
        courseTitleEn: 'CK1',
        rubricTitle: 'Academic Paragraph Rubric',
        rubricMaxScore: 10,
        grade: {
          id: 'g-3',
          graderType: 'teacher',
          totalScore: 8.25,
          maxScore: 10,
          releasedAt: '2026-12-01T16:00:00.000Z',
          annotationCount: 2,
        },
        scoreDelta: -0.25,
        previousAttemptNo: 2,
      },
      {
        submissionId: 'sub-2',
        assignmentId: 'asg-1',
        assignmentTitle: 'CK1 Paragraph 1',
        moduleType: 'paragraph',
        attemptNo: 2,
        wordCount: 158,
        submissionStatus: 'released',
        resultStatus: 'released',
        submittedAt: '2026-12-01T08:00:00.000Z',
        classId: 'cls-1',
        classCode: 'CK1-51',
        className: 'CK1-51',
        courseId: 'c-1',
        courseSlug: 'ck1',
        courseTitleVi: 'CK1',
        courseTitleEn: 'CK1',
        rubricTitle: 'Academic Paragraph Rubric',
        rubricMaxScore: 10,
        grade: {
          id: 'g-2',
          graderType: 'teacher',
          totalScore: 8.5,
          maxScore: 10,
          releasedAt: '2026-12-01T12:00:00.000Z',
          annotationCount: 1,
        },
        scoreDelta: 0.7,
        previousAttemptNo: 1,
      },
      {
        submissionId: 'sub-1',
        assignmentId: 'asg-1',
        assignmentTitle: 'CK1 Paragraph 1',
        moduleType: 'paragraph',
        attemptNo: 1,
        wordCount: 140,
        submissionStatus: 'released',
        resultStatus: 'released',
        submittedAt: '2026-11-28T08:00:00.000Z',
        classId: 'cls-1',
        classCode: 'CK1-51',
        className: 'CK1-51',
        courseId: 'c-1',
        courseSlug: 'ck1',
        courseTitleVi: 'CK1',
        courseTitleEn: 'CK1',
        rubricTitle: 'Academic Paragraph Rubric',
        rubricMaxScore: 10,
        grade: {
          id: 'g-1',
          graderType: 'teacher',
          totalScore: 7.8,
          maxScore: 10,
          releasedAt: '2026-11-29T10:00:00.000Z',
          annotationCount: 3,
        },
        scoreDelta: null,
        previousAttemptNo: null,
      },
    ];

    render(
      <AppProviders>
        <MyResultsClient
          items={items}
          summary={{
            totalSubmissions: 4,
            completedCount: 4,
            pendingCount: 0,
            averageScore: 8.2,
            averageMaxScore: 10,
            recentlyReleasedCount: 4,
            latestReleased: null,
          }}
          filters={{ classes: [], moduleTypes: ['paragraph'] }}
        />
      </AppProviders>,
    );

    expect(screen.getByTestId('result-score-delta-sub-2')).toHaveTextContent(
      '+0.7',
    );
    expect(screen.getByTestId('result-score-delta-sub-2')).toHaveAttribute(
      'aria-label',
      'Tiến bộ điểm: +0.7 (so với Attempt #1)',
    );
    expect(screen.getByTestId('result-score-delta-sub-3')).toHaveTextContent(
      '-0.25',
    );
    expect(screen.getByTestId('result-score-delta-sub-4')).toHaveTextContent(
      '0.0',
    );
    expect(
      screen.queryByTestId('result-score-delta-sub-1'),
    ).not.toBeInTheDocument();
  });
});
