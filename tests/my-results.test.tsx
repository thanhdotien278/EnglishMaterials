import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AnnotatedEssayViewer,
  buildAnnotatedSegments,
} from '@/components/grading/annotated-essay-viewer';
import { AppProviders } from '@/components/providers/app-providers';
import {
  formatResultDate,
  formatScoreValue,
  getModuleTypeLabel,
} from '@/components/results/formatters';
import { MyResultsClient } from '@/components/results/my-results-client';
import { ResultDetailClient } from '@/components/results/result-detail-client';
import { AppShell } from '@/components/shell/app-shell';
import { LanguageToggle } from '@/components/shell/language-toggle';
import type { AppSession } from '@/lib/auth';
import type { InlineAnnotation } from '@/lib/grading/rubric';
import { STANDARD_ERROR_CODES } from '@/lib/grading/rubrics-catalog';
import { getMessage } from '@/lib/i18n/messages';
import type {
  StudentResultListItem,
  StudentResultsListResult,
  StudentSubmissionDetail,
  StudentSubmissionDetailResult,
} from '@/lib/results/queries';

const mockGetServerSession = vi.fn<() => Promise<AppSession | null>>();
const mockRedirect = vi.fn((url: string): never => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
const mockNotFound = vi.fn((): never => {
  throw new Error('NEXT_NOT_FOUND');
});
const mockListStudentResults = vi.fn<
  (studentId: string) => Promise<StudentResultsListResult>
>();
const mockGetStudentSubmissionDetail = vi.fn<
  (submissionId: string, studentId: string) => Promise<StudentSubmissionDetailResult>
>();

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
  notFound: () => mockNotFound(),
  usePathname: () => '/my-results',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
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

vi.mock('@/lib/results/queries', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/results/queries')>();
  return {
    ...actual,
    listStudentResults: (studentId: string) => mockListStudentResults(studentId),
    getStudentSubmissionDetail: (submissionId: string, studentId: string) =>
      mockGetStudentSubmissionDetail(submissionId, studentId),
  };
});

function makeStudentSession(id = 'student-1'): AppSession {
  return {
    user: {
      id,
      name: 'Nguyễn Minh Anh',
      email: 'anh@example.com',
      username: 'ck1_51_hv07',
      displayUsername: 'ck1_51_hv07',
      role: 'student',
      studentCode: 'HV07',
      preferredLang: 'vi',
      mustChangePassword: false,
    },
  };
}

function makeSampleListItems(): StudentResultListItem[] {
  return [
    {
      submissionId: 'sub-1',
      assignmentId: 'asg-1',
      assignmentTitle: 'CK1 Paragraph 1 — Hometown',
      moduleType: 'paragraph',
      attemptNo: 1,
      wordCount: 142,
      submissionStatus: 'released',
      resultStatus: 'released',
      submittedAt: '2026-11-28T08:00:00.000Z',
      classId: 'cls-ck1',
      classCode: 'CK1-51',
      className: 'General English 1 - K51',
      courseId: 'course-ck1',
      courseSlug: 'ck1',
      courseTitleVi: 'Tiếng Anh Cơ bản 1 (CK1)',
      courseTitleEn: 'General English 1 (CK1)',
      rubricTitle: 'Academic Paragraph Rubric',
      rubricMaxScore: 10,
      grade: {
        id: 'g-1',
        graderType: 'teacher',
        totalScore: 8.5,
        maxScore: 10,
        releasedAt: '2026-12-01T09:00:00.000Z',
        annotationCount: 2,
      },
      scoreDelta: null,
      previousAttemptNo: null,
    },
    {
      submissionId: 'sub-2',
      assignmentId: 'asg-2',
      assignmentTitle: 'CH35 VSTEP Letter — Conference Registration',
      moduleType: 'vstep_task1',
      attemptNo: 1,
      wordCount: 165,
      submissionStatus: 'submitted',
      resultStatus: 'pending',
      submittedAt: '2026-12-01T14:00:00.000Z',
      classId: 'cls-ch35',
      classCode: 'CH-35',
      className: 'Graduate English CH35',
      courseId: 'course-ch',
      courseSlug: 'ch',
      courseTitleVi: 'Tiếng Anh Chuyên ngành (CH)',
      courseTitleEn: 'Graduate English (CH)',
      rubricTitle: 'VSTEP Writing Task 1 Rubric (Letter / Email)',
      rubricMaxScore: 10,
      grade: null,
      scoreDelta: null,
      previousAttemptNo: null,
    },
  ];
}

function makeReleasedDetail(
  overrides: Partial<StudentSubmissionDetail> = {},
): StudentSubmissionDetail {
  return {
    submissionId: 'sub-1',
    assignmentId: 'asg-1',
    assignmentTitle: 'CK1 Paragraph 1 — Benefits of Reading',
    assignmentStatus: 'open',
    moduleType: 'paragraph',
    attemptNo: 1,
    allowRevision: true,
    maxAttempts: 2,
    wordCount: 142,
    durationSec: 1120,
    submissionStatus: 'released',
    resultStatus: 'released',
    submittedAt: '2026-11-28T08:00:00.000Z',
    essayText: 'Reading books have many benefit for university students every day.',
    essayTitle: 'Why Reading Matters',
    essaySections: null,
    promptConfig: {
      instructionsVi: 'Viết 1 đoạn văn học thuật khoảng 120–150 từ.',
      prompt: 'Write an academic paragraph about the benefits of reading.',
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
    ],
    rubricErrorCodes: [...STANDARD_ERROR_CODES],
    grade: {
      id: 'grade-1',
      graderType: 'teacher',
      totalScore: 8.25,
      maxScore: 10,
      criteriaScores: [
        {
          key: 'task_response',
          label: 'Task Response & Idea Development',
          score: 2.25,
          max: 2.5,
          comment: 'Clear topic sentence and supporting details.',
        },
        {
          key: 'grammar_accuracy',
          label: 'Grammatical Range & Accuracy',
          score: 1.75,
          max: 2.5,
          comment: 'Watch subject-verb agreement with gerund subjects.',
        },
      ],
      inlineAnnotations: [
        {
          id: 'ann-gr-1',
          start: 14,
          end: 31,
          quote: 'have many benefit',
          errorCode: 'GR',
          comment: 'Gerund subject takes singular verb and plural noun after many.',
          suggestion: 'has many benefits',
        },
      ],
      modelRewrite:
        'Reading books offers numerous cognitive and academic benefits for university students.',
      overallFeedback: 'Ý tưởng tốt, bố cục rõ ràng. Chú ý chia động từ số ít.',
      releasedAt: '2026-12-01T09:00:00.000Z',
    },
    attempts: [
      {
        submissionId: 'sub-1',
        attemptNo: 1,
        submissionStatus: 'released',
        resultStatus: 'released',
        submittedAt: '2026-11-28T08:00:00.000Z',
        totalScore: 8.25,
        maxScore: 10,
        releasedAt: '2026-12-01T09:00:00.000Z',
      },
    ],
    latestAttemptNo: 1,
    hasPendingAttempt: false,
    canSubmitRevision: true,
    previousReleasedAttempt: null,
    progression: null,
    ...overrides,
  };
}

describe('Results formatters — decimal rounding, hydration-safe timezone, prototype safety', () => {
  it('formats scores cleanly without trailing .0 or -0 and formats dates deterministically in Asia/Ho_Chi_Minh', () => {
    expect(formatScoreValue(8)).toBe('8');
    expect(formatScoreValue(8.004)).toBe('8');
    expect(formatScoreValue(8.999)).toBe('9');
    expect(formatScoreValue(-0.001)).toBe('0');
    expect(formatScoreValue(8.5)).toBe('8.5');
    expect(formatScoreValue(8.25)).toBe('8.25');
    expect(formatScoreValue(Number.NaN)).toBe('0');

    // 18:00 UTC on Dec 1 is 01:00 ICT on Dec 2 in Asia/Ho_Chi_Minh
    expect(formatResultDate('2026-12-01T18:00:00.000Z', 'vi')).toBe('02/12/2026');
    expect(formatResultDate('invalid-date', 'vi')).toBeNull();
    expect(formatResultDate(null, 'en')).toBeNull();

    // Prototype property names fall back safely instead of resolving Object.prototype
    expect(
      getModuleTypeLabel('toString', (key) => getMessage('vi', key)),
    ).toBe('toString');
    expect(
      getModuleTypeLabel('paragraph', (key) => getMessage('en', key)),
    ).toBe('Academic Paragraph');
  });
});

describe('AnnotatedEssayViewer — XSS safety, keyboard/mouse a11y, and edge cases', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders XSS payloads safely as plain text without executing or injecting HTML elements', () => {
    const xssEssay =
      'Students write <script>alert("xss")</script> and <img src=x onerror=alert(1)> in class.';
    const start = xssEssay.indexOf('<script>');
    const end = start + '<script>alert("xss")</script>'.length;

    render(
      <AppProviders>
        <AnnotatedEssayViewer
          text={xssEssay}
          annotations={[
            {
              id: 'ann-xss',
              start,
              end,
              quote: '<script>alert("xss")</script>',
              errorCode: 'REG',
              comment: 'Avoid raw HTML <script>alert(2)</script> tags.',
              suggestion: 'academic terminology',
            },
          ]}
        />
      </AppProviders>,
    );

    const viewer = screen.getByTestId('annotated-essay-viewer');
    expect(viewer.querySelector('script')).toBeNull();
    expect(viewer.querySelector('img')).toBeNull();
    expect(screen.getByTestId('annotated-essay-text')).toHaveTextContent(
      '<script>alert("xss")</script>',
    );

    // Open XSS annotation and verify comment is also rendered purely as text
    fireEvent.click(screen.getByTestId('annotation-trigger-ann-xss'));
    expect(viewer.querySelector('script')).toBeNull();
    expect(screen.getByTestId('annotation-detail-panel')).toHaveTextContent(
      'Avoid raw HTML <script>alert(2)</script> tags.',
    );
  });

  it('opens detail panel via mouse click or keyboard-focusable button and closes on Escape while restoring focus', () => {
    const detail = makeReleasedDetail();

    render(
      <AppProviders>
        <AnnotatedEssayViewer
          text={detail.essayText}
          annotations={detail.grade!.inlineAnnotations}
        />
      </AppProviders>,
    );

    const trigger = screen.getByTestId('annotation-trigger-ann-gr-1');
    expect(trigger.tagName).toBe('BUTTON');
    expect(trigger).toHaveAttribute('type', 'button');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('annotation-detail-panel')).not.toBeInTheDocument();

    // Open via click
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const panel = screen.getByTestId('annotation-detail-panel');
    expect(panel).toHaveTextContent('GR · Ngữ pháp');
    expect(panel).toHaveTextContent(
      'Gerund subject takes singular verb and plural noun after many.',
    );
    expect(panel).toHaveTextContent('has many benefits');

    // Close via Escape and restore focus to trigger button
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('annotation-detail-panel')).not.toBeInTheDocument();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(document.activeElement).toBe(trigger);

    // Re-open on focused button and close via close button
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByTestId('annotation-detail-panel')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('annotation-panel-close'));
    expect(screen.queryByTestId('annotation-detail-panel')).not.toBeInTheDocument();
  });

  it('handles overlapping spans with unique testids, visible unplaced notes, empty arrays, and UTF-16 surrogate pairs', () => {
    const overlapText = 'Many students goes quickly to school.';
    const overlapping: InlineAnnotation[] = [
      {
        id: 'ann-1',
        start: 5,
        end: 18,
        quote: 'students goes',
        errorCode: 'GR',
        comment: 'Plural subject requires go.',
        suggestion: 'students go',
      },
      {
        id: 'ann-2',
        start: 14,
        end: 26,
        quote: 'goes quickly',
        errorCode: 'VOC',
        comment: 'Use a stronger academic verb.',
        suggestion: 'hurry',
      },
      {
        id: 'ann-oob',
        start: 999,
        end: 1200,
        quote: 'out of bounds',
        errorCode: 'SP',
        comment: 'Out of bounds note should still be visible on screen and print',
        suggestion: 'fixed',
      },
    ];

    const segResult = buildAnnotatedSegments(overlapText, overlapping);
    expect(segResult.placedAnnotations).toHaveLength(2);
    expect(segResult.unplacedAnnotations).toHaveLength(1);
    const overlapSlice = segResult.segments.find(
      (s) => s.kind === 'annotation' && s.annotations.length === 2,
    );
    expect(overlapSlice).toBeDefined();
    expect(overlapSlice?.text).toBe('goes');

    const { container } = render(
      <AppProviders>
        <AnnotatedEssayViewer text={overlapText} annotations={overlapping} />
      </AppProviders>,
    );

    // Zero nested <button> elements and unique data-testid values
    expect(container.querySelectorAll('button button')).toHaveLength(0);
    expect(screen.getAllByTestId('annotation-trigger-ann-1')).toHaveLength(1);
    expect(screen.getByTestId('annotation-trigger-ann-1-14')).toBeInTheDocument();

    // Clicking the overlapping slice shows both overlapping annotations
    fireEvent.click(screen.getByTestId('annotation-trigger-ann-1-14'));
    expect(screen.getByTestId('annotation-overlap-notice')).toBeInTheDocument();
    expect(screen.getByTestId('annotation-detail-item-ann-1')).toBeInTheDocument();
    expect(screen.getByTestId('annotation-detail-item-ann-2')).toBeInTheDocument();

    // Unplaced annotations are visible on screen AND in print list
    expect(screen.getByTestId('unplaced-annotations-list')).toHaveTextContent(
      'Out of bounds note should still be visible on screen and print',
    );
    expect(screen.getByTestId('annotation-print-list')).toHaveTextContent(
      'Out of bounds note should still be visible on screen and print',
    );

    // Surrogate-pair safety with astral emoji + Vietnamese diacritics
    const unicodeText = 'Học tốt 🎓 tiếng Anh!';
    const emojiStart = unicodeText.indexOf('🎓');
    const unicodeSegs = buildAnnotatedSegments(unicodeText, [
      {
        id: 'ann-uni',
        start: emojiStart + 1,
        end: emojiStart + 5,
        quote: 'bad',
        errorCode: 'COH',
        comment: 'Unicode safe',
        suggestion: 'ok',
      },
    ]);
    const reconstructed = unicodeSegs.segments.map((s) => s.text).join('');
    expect(reconstructed).toBe(unicodeText);
    const annSeg = unicodeSegs.segments.find((s) => s.kind === 'annotation');
    expect(annSeg?.text.startsWith('🎓')).toBe(true);
  });

  it('renders all 8 standard error code groups, unknown custom code fallback, and empty annotations notice', () => {
    const sample = 'One two three four five six seven eight nine.';
    const allNine: InlineAnnotation[] = [
      { id: '1', start: 0, end: 3, quote: 'One', errorCode: 'GR', comment: 'c1', suggestion: 's1' },
      { id: '2', start: 4, end: 7, quote: 'two', errorCode: 'VOC', comment: 'c2', suggestion: 's2' },
      { id: '3', start: 8, end: 13, quote: 'three', errorCode: 'COH', comment: 'c3', suggestion: 's3' },
      { id: '4', start: 14, end: 18, quote: 'four', errorCode: 'SP', comment: 'c4', suggestion: 's4' },
      { id: '5', start: 19, end: 23, quote: 'five', errorCode: 'TR', comment: 'c5', suggestion: 's5' },
      { id: '6', start: 24, end: 27, quote: 'six', errorCode: 'PUNC', comment: 'c6', suggestion: 's6' },
      { id: '7', start: 28, end: 33, quote: 'seven', errorCode: 'REG', comment: 'c7', suggestion: 's7' },
      { id: '8', start: 34, end: 39, quote: 'eight', errorCode: 'ORG', comment: 'c8', suggestion: 's8' },
      { id: '9', start: 40, end: 44, quote: 'nine', errorCode: 'CUSTOM', comment: '', suggestion: '' },
    ];

    const { unmount } = render(
      <AppProviders>
        <AnnotatedEssayViewer text={sample} annotations={allNine} />
      </AppProviders>,
    );

    for (const code of ['GR', 'VOC', 'COH', 'SP', 'TR', 'PUNC', 'REG', 'ORG', 'CUSTOM']) {
      expect(screen.getByTestId(`legend-code-${code}`)).toBeInTheDocument();
    }
    // Print-safe light color override class present even when Dark mode is toggled
    expect(screen.getByTestId('annotation-trigger-1')).toHaveClass('print:bg-red-100');
    unmount();

    render(
      <AppProviders>
        <AnnotatedEssayViewer text="Clean essay without errors." annotations={[]} />
      </AppProviders>,
    );
    expect(screen.getByTestId('annotator-empty-notice')).toBeInTheDocument();
  });
});

describe('/my-results list UI, filtering, empty state, and Server Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it('displays summary cards, links to detail pages, filters by class/module/status/search, and clears filters', () => {
    const items = makeSampleListItems();

    render(
      <AppProviders>
        <LanguageToggle />
        <MyResultsClient
          items={items}
          summary={{
            totalSubmissions: 2,
            completedCount: 1,
            pendingCount: 1,
            averageScore: 8.5,
            averageMaxScore: 10,
            recentlyReleasedCount: 1,
            latestReleased: {
              submissionId: 'sub-1',
              assignmentTitle: 'CK1 Paragraph 1 — Hometown',
              releasedAt: '2026-12-01T09:00:00.000Z',
              totalScore: 8.5,
              maxScore: 10,
            },
          }}
          filters={{
            classes: [
              { id: 'cls-ch35', code: 'CH-35', name: 'Graduate English CH35' },
              { id: 'cls-ck1', code: 'CK1-51', name: 'General English 1 - K51' },
            ],
            moduleTypes: ['paragraph', 'vstep_task1'],
          }}
        />
      </AppProviders>,
    );

    expect(screen.getByTestId('summary-completed-value')).toHaveTextContent('1');
    expect(screen.getByTestId('summary-average-value')).toHaveTextContent('8.5 / 10');
    expect(screen.getByTestId('summary-recent-value')).toHaveTextContent('1');
    expect(screen.getByTestId('summary-card-recent')).toHaveTextContent(
      'trong 7 ngày gần nhất',
    );
    expect(screen.getByTestId('result-card-sub-1')).toBeInTheDocument();
    expect(screen.getByTestId('result-card-sub-2')).toBeInTheDocument();
    expect(screen.getByTestId('result-score-sub-2')).toHaveTextContent('Chờ công bố');

    // Verify navigation links to /my-results/[submissionId]
    expect(screen.getByTestId('result-open-sub-1')).toHaveAttribute(
      'href',
      '/my-results/sub-1',
    );
    expect(screen.getByTestId('result-open-sub-2')).toHaveAttribute(
      'href',
      '/my-results/sub-2',
    );

    // Filter by status = released
    fireEvent.change(screen.getByTestId('results-filter-status'), {
      target: { value: 'released' },
    });
    expect(screen.getByTestId('result-card-sub-1')).toBeInTheDocument();
    expect(screen.queryByTestId('result-card-sub-2')).not.toBeInTheDocument();

    // Filter by class = CH-35 (combined with released => 0 results)
    fireEvent.change(screen.getByTestId('results-filter-class'), {
      target: { value: 'cls-ch35' },
    });
    expect(screen.queryByTestId('result-card-sub-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('results-empty-clear-filters')).toBeInTheDocument();

    // Clear filters restores both
    fireEvent.click(screen.getByTestId('results-empty-clear-filters'));
    expect(screen.getByTestId('result-card-sub-1')).toBeInTheDocument();
    expect(screen.getByTestId('result-card-sub-2')).toBeInTheDocument();

    // Filter by moduleType = vstep_task1
    fireEvent.change(screen.getByTestId('results-filter-module'), {
      target: { value: 'vstep_task1' },
    });
    expect(screen.queryByTestId('result-card-sub-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('result-card-sub-2')).toBeInTheDocument();

    // Clear and search by title
    fireEvent.click(screen.getByTestId('results-clear-filters'));
    fireEvent.change(screen.getByTestId('results-search-input'), {
      target: { value: 'Hometown' },
    });
    expect(screen.getByTestId('result-card-sub-1')).toBeInTheDocument();
    expect(screen.queryByTestId('result-card-sub-2')).not.toBeInTheDocument();

    // Switch VI -> EN
    fireEvent.click(screen.getByTestId('language-toggle'));
    expect(screen.getByText('My Learning Results')).toBeInTheDocument();
    expect(screen.getByText('Clear filters')).toBeInTheDocument();
  });

  it('renders bilingual UX-DR9 empty state with /profile and /courses links when student has no results', () => {
    render(
      <AppProviders>
        <LanguageToggle />
        <MyResultsClient
          items={[]}
          summary={{
            totalSubmissions: 0,
            completedCount: 0,
            pendingCount: 0,
            averageScore: null,
            averageMaxScore: null,
            recentlyReleasedCount: 0,
            latestReleased: null,
          }}
          filters={{ classes: [], moduleTypes: [] }}
        />
      </AppProviders>,
    );

    expect(
      screen.getByText('Chưa có bài chấm nào được công bố'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('empty-cta-profile')).toHaveAttribute(
      'href',
      '/profile',
    );
    expect(screen.getByTestId('empty-cta-courses')).toHaveAttribute(
      'href',
      '/courses',
    );

    fireEvent.click(screen.getByTestId('language-toggle'));
    expect(screen.getByText('No graded results released yet')).toBeInTheDocument();
  });

  it('wires MyResultsPage Server Component for ok and db_error states plus skeleton loader', async () => {
    const { default: MyResultsPage } = await import(
      '@/app/(portal)/my-results/page'
    );
    const { default: MyResultsLoading } = await import(
      '@/app/(portal)/my-results/loading'
    );

    // DB error branch
    mockGetServerSession.mockResolvedValueOnce(makeStudentSession('stu-42'));
    mockListStudentResults.mockResolvedValueOnce({ status: 'db_error' });

    const errorEl = await MyResultsPage();
    expect(mockListStudentResults).toHaveBeenCalledWith('stu-42');
    const { unmount: unmountErr } = render(<AppProviders>{errorEl}</AppProviders>);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Không thể tải danh sách kết quả',
    );
    unmountErr();

    // Happy path branch
    mockGetServerSession.mockResolvedValueOnce(makeStudentSession('stu-42'));
    mockListStudentResults.mockResolvedValueOnce({
      status: 'ok',
      items: makeSampleListItems(),
      summary: {
        totalSubmissions: 2,
        completedCount: 1,
        pendingCount: 1,
        averageScore: 8.5,
        averageMaxScore: 10,
        recentlyReleasedCount: 1,
        latestReleased: null,
      },
      filters: { classes: [], moduleTypes: ['paragraph', 'vstep_task1'] },
    });
    const okEl = await MyResultsPage();
    expect(mockListStudentResults).toHaveBeenLastCalledWith('stu-42');
    const { unmount: unmountOk } = render(<AppProviders>{okEl}</AppProviders>);
    expect(screen.getByTestId('my-results-page')).toBeInTheDocument();
    expect(screen.getByTestId('result-card-sub-1')).toBeInTheDocument();
    unmountOk();

    // Skeleton loader
    render(<MyResultsLoading />);
    expect(screen.getByTestId('my-results-loading')).toHaveAttribute(
      'aria-busy',
      'true',
    );
  });
});

describe('/my-results/[submissionId] detail page, RBAC/IDOR, pending state, print PDF, and VI/EN', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it('wires StudentResultDetailPage for redirect, 403 Forbidden, 404 notFound, db_error, ok, and loading skeleton', async () => {
    const { default: StudentResultDetailPage } = await import(
      '@/app/(portal)/my-results/[submissionId]/page'
    );
    const { default: StudentResultDetailLoading } = await import(
      '@/app/(portal)/my-results/[submissionId]/loading'
    );

    // Unauthenticated redirects to login with callbackUrl
    mockGetServerSession.mockResolvedValueOnce(null);
    await expect(
      StudentResultDetailPage({ params: Promise.resolve({ submissionId: 'sub-99' }) }),
    ).rejects.toThrow('NEXT_REDIRECT:/login?callbackUrl=%2Fmy-results%2Fsub-99');

    // IDOR -> ForbiddenView (403)
    mockGetServerSession.mockResolvedValueOnce(makeStudentSession('student-attacker'));
    mockGetStudentSubmissionDetail.mockResolvedValueOnce({ status: 'forbidden' });
    const forbiddenView = await StudentResultDetailPage({
      params: Promise.resolve({ submissionId: ' sub-other ' }),
    });
    expect(mockGetStudentSubmissionDetail).toHaveBeenCalledWith(
      'sub-other',
      'student-attacker',
    );
    const { unmount: unmountForbidden } = render(
      <AppProviders>{forbiddenView}</AppProviders>,
    );
    expect(screen.getByTestId('forbidden-view')).toBeInTheDocument();
    unmountForbidden();

    // Missing -> notFound() (404)
    mockGetServerSession.mockResolvedValueOnce(makeStudentSession());
    mockGetStudentSubmissionDetail.mockResolvedValueOnce({ status: 'not_found' });
    await expect(
      StudentResultDetailPage({
        params: Promise.resolve({ submissionId: 'non-existent' }),
      }),
    ).rejects.toThrow('NEXT_NOT_FOUND');

    // DB error -> ResultsErrorFeedback detail variant
    mockGetServerSession.mockResolvedValueOnce(makeStudentSession('student-1'));
    mockGetStudentSubmissionDetail.mockResolvedValueOnce({ status: 'db_error' });
    const dbErrView = await StudentResultDetailPage({
      params: Promise.resolve({ submissionId: 'sub-1' }),
    });
    const { unmount: unmountDbErr } = render(
      <AppProviders>{dbErrView}</AppProviders>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Không thể tải chi tiết bài làm',
    );
    unmountDbErr();

    // Happy path -> ResultDetailClient with studentCodeInClass preferred over account studentCode
    mockGetServerSession.mockResolvedValueOnce(makeStudentSession('student-1'));
    mockGetStudentSubmissionDetail.mockResolvedValueOnce({
      status: 'ok',
      detail: makeReleasedDetail({ studentCodeInClass: 'HV99' }),
    });
    const okView = await StudentResultDetailPage({
      params: Promise.resolve({ submissionId: 'sub-1' }),
    });
    expect(mockGetStudentSubmissionDetail).toHaveBeenLastCalledWith(
      'sub-1',
      'student-1',
    );
    const { unmount: unmountOk } = render(<AppProviders>{okView}</AppProviders>);
    expect(screen.getByTestId('result-detail-page')).toHaveTextContent('Nguyễn Minh Anh');
    expect(screen.getByTestId('result-detail-page')).toHaveTextContent('HV99');
    expect(screen.getByTestId('result-detail-back')).toHaveAttribute(
      'href',
      '/my-results',
    );
    unmountOk();

    // Loading skeleton
    render(<StudentResultDetailLoading />);
    expect(screen.getByTestId('result-detail-loading')).toHaveAttribute(
      'aria-busy',
      'true',
    );
  });

  it('shows submitted essay and pending banner without any scores when grade is null', () => {
    const pendingDetail = makeReleasedDetail({
      submissionStatus: 'teacher_reviewed',
      resultStatus: 'pending',
      grade: null,
    });

    render(
      <AppProviders>
        <ResultDetailClient
          detail={pendingDetail}
          studentName="Nguyễn Minh Anh"
          studentCode="HV07"
        />
      </AppProviders>,
    );

    expect(screen.getByTestId('result-pending-notice')).toBeInTheDocument();
    expect(screen.getByTestId('pending-essay-text')).toHaveTextContent(
      pendingDetail.essayText,
    );
    expect(screen.queryByTestId('detail-total-score-card')).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('rubric-criteria-breakdown'),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId('model-rewrite-section')).not.toBeInTheDocument();
    expect(screen.queryByTestId('print-result-button')).not.toBeInTheDocument();
  });

  it('renders full released Rubric report, triggers window.print(), preserves English academic text on VI/EN toggle, and marks shell chrome print:hidden', () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    const detail = makeReleasedDetail();

    render(
      <AppProviders>
        <AppShell role="student">
          <ResultDetailClient
            detail={detail}
            studentName="Nguyễn Minh Anh"
            studentCode="HV07"
          />
        </AppShell>
      </AppProviders>,
    );

    // Shell chrome hidden in print (UX-DR7)
    expect(screen.getByTestId('desktop-sidebar')).toHaveClass('print:hidden');
    expect(document.querySelector('header')).toHaveClass('print:hidden');
    expect(screen.getByTestId('result-detail-back')).toHaveAttribute(
      'href',
      '/my-results',
    );

    // Rubric breakdown + scores
    expect(screen.getByTestId('detail-total-score-card')).toHaveTextContent(
      '8.25 / 10',
    );
    const taskCriterion = screen.getByTestId('rubric-criterion-task_response');
    expect(taskCriterion).toHaveTextContent('Task Response & Idea Development');
    expect(taskCriterion).toHaveTextContent('Đáp ứng đề & Phát triển ý');
    expect(taskCriterion).toHaveTextContent('2.25 / 2.5');
    expect(within(taskCriterion).getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '2.25',
    );

    // Feedback & Model Rewrite
    expect(screen.getByTestId('overall-feedback-section')).toHaveTextContent(
      'Ý tưởng tốt, bố cục rõ ràng.',
    );
    expect(screen.getByTestId('model-rewrite-text')).toHaveTextContent(
      'Reading books offers numerous cognitive and academic benefits for university students.',
    );

    // Print / Save PDF calls window.print()
    fireEvent.click(screen.getByTestId('print-result-button'));
    expect(printSpy).toHaveBeenCalledTimes(1);

    // Switch VI -> EN updates UI chrome labels while preserving English academic content (FR2)
    fireEvent.click(screen.getByTestId('language-toggle'));
    expect(screen.getByTestId('print-result-button')).toHaveTextContent(
      'Print / Save PDF',
    );
    expect(screen.getByText('Criterion-by-Criterion Rubric Breakdown')).toBeInTheDocument();
    expect(screen.getByTestId('model-rewrite-text')).toHaveTextContent(
      'Reading books offers numerous cognitive and academic benefits for university students.',
    );

    printSpy.mockRestore();
  });
});
