import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TeacherGradingLoading from '@/app/(portal)/teacher/grading/loading';
import { AppProviders } from '@/components/providers/app-providers';
import { LanguageToggle } from '@/components/shell/language-toggle';
import { TeacherGradingClient } from '@/components/teacher/teacher-grading-client';
import type { AppSession } from '@/lib/auth';
import type { ClassItem } from '@/lib/classes/queries';
import {
  summarizeGradingQueue,
  type GradingQueueItem,
  type TeacherAssignmentItem,
  type TeacherRubricOption,
} from '@/lib/grading/queue';

const mockGetServerSession = vi.fn<() => Promise<AppSession | null>>();
const mockRedirect = vi.fn((url: string): never => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
const mockListWorkspace = vi.fn();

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
    refresh: vi.fn(),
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

vi.mock('@/lib/grading/queue-queries', async () => {
  const actual = await vi.importActual<
    typeof import('@/lib/grading/queue-queries')
  >('@/lib/grading/queue-queries');
  return {
    ...actual,
    listTeacherGradingWorkspace: (...args: unknown[]) =>
      mockListWorkspace(...args),
  };
});

const SAMPLE_CLASSES: ClassItem[] = [
  {
    id: 'class-ck1-51',
    courseId: 'course-ck1',
    courseSlug: 'ck1',
    courseTitleVi: 'Tiếng Anh Cơ bản 1 (CK1)',
    courseTitleEn: 'General English 1 (CK1)',
    code: 'CK1-51',
    name: 'Tiếng Anh Cơ bản 1 - K51',
    joinCode: 'CK51-ABCD',
    term: 'HK1 2026-2027',
    aiDailyQuota: 5,
    isActive: true,
    createdAt: '2026-11-30T08:00:00.000Z',
    updatedAt: '2026-11-30T08:00:00.000Z',
    teachers: [],
  },
  {
    id: 'class-ch-35',
    courseId: 'course-ch',
    courseSlug: 'ch',
    courseTitleVi: 'Tiếng Anh Chuyên ngành (CH)',
    courseTitleEn: 'Intermediate General English (CH)',
    code: 'CH-35',
    name: 'Cao học K35',
    joinCode: 'CH35-WXYZ',
    term: 'HK1 2026-2027',
    aiDailyQuota: 5,
    isActive: true,
    createdAt: '2026-11-30T08:00:00.000Z',
    updatedAt: '2026-11-30T08:00:00.000Z',
    teachers: [],
  },
];

const SAMPLE_RUBRICS: TeacherRubricOption[] = [
  {
    id: 'rubric-paragraph',
    code: 'paragraph',
    title: 'Academic Paragraph Rubric',
    maxScore: 10,
  },
  {
    id: 'rubric-vstep-task1',
    code: 'vstep_task1',
    title: 'VSTEP Writing Task 1 Rubric (Letter / Email)',
    maxScore: 10,
  },
];

const SAMPLE_ASSIGNMENTS: TeacherAssignmentItem[] = [
  {
    id: 'assign-1',
    courseId: 'course-ck1',
    classId: 'class-ck1-51',
    classCode: 'CK1-51',
    className: 'Tiếng Anh Cơ bản 1 - K51',
    rubricId: 'rubric-paragraph',
    rubricCode: 'paragraph',
    rubricTitle: 'Academic Paragraph Rubric',
    rubricMaxScore: 10,
    moduleType: 'paragraph',
    title: 'Paragraph Week 4 - Urban Life',
    promptConfig: { prompt: 'Write about city transport.' },
    timeLimitSec: 1800,
    allowRevision: true,
    maxAttempts: 2,
    strictMode: true,
    blockPaste: false,
    status: 'open',
    submissionCount: 3,
    pendingCount: 2,
    flaggedCount: 1,
    createdAt: '2026-11-30T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
  },
  {
    id: 'assign-2',
    courseId: 'course-ch',
    classId: 'class-ch-35',
    classCode: 'CH-35',
    className: 'Cao học K35',
    rubricId: 'rubric-vstep-task1',
    rubricCode: 'vstep_task1',
    rubricTitle: 'VSTEP Writing Task 1 Rubric (Letter / Email)',
    rubricMaxScore: 10,
    moduleType: 'vstep_task1',
    title: 'VSTEP Letter - Library Feedback',
    promptConfig: { prompt: 'Write an email to the library director.' },
    timeLimitSec: 1200,
    allowRevision: false,
    maxAttempts: 1,
    strictMode: false,
    blockPaste: false,
    status: 'draft',
    submissionCount: 1,
    pendingCount: 0,
    flaggedCount: 0,
    createdAt: '2026-11-29T08:00:00.000Z',
    updatedAt: '2026-11-30T08:00:00.000Z',
  },
];

const SAMPLE_SUBMISSIONS: GradingQueueItem[] = [
  {
    submissionId: 'sub-1',
    assignmentId: 'assign-1',
    assignmentTitle: 'Paragraph Week 4 - Urban Life',
    moduleType: 'paragraph',
    classId: 'class-ck1-51',
    classCode: 'CK1-51',
    className: 'Tiếng Anh Cơ bản 1 - K51',
    studentId: 'stu-1',
    studentName: 'Nguyễn Minh An',
    studentUsername: 'ck1_51_hv01',
    studentCode: 'HV01',
    attemptNo: 1,
    wordCount: 152,
    status: 'submitted',
    isFlagged: false,
    telemetry: { tabSwitches: 0, pasteCount: 0, blockedPasteCount: 0 },
    submittedAt: '2026-12-01T07:00:00.000Z',
    totalScore: null,
    maxScore: null,
    graderType: null,
  },
  {
    submissionId: 'sub-2',
    assignmentId: 'assign-1',
    assignmentTitle: 'Paragraph Week 4 - Urban Life',
    moduleType: 'paragraph',
    classId: 'class-ck1-51',
    classCode: 'CK1-51',
    className: 'Tiếng Anh Cơ bản 1 - K51',
    studentId: 'stu-2',
    studentName: 'Trần Thu Hà',
    studentUsername: 'ck1_51_hv07',
    studentCode: 'HV07',
    attemptNo: 2,
    wordCount: 168,
    status: 'ai_graded',
    isFlagged: true,
    telemetry: { tabSwitches: 5, pasteCount: 2, blockedPasteCount: 0 },
    submittedAt: '2026-12-01T08:30:00.000Z',
    totalScore: 7.5,
    maxScore: 10,
    graderType: 'ai',
  },
  {
    submissionId: 'sub-3',
    assignmentId: 'assign-1',
    assignmentTitle: 'Paragraph Week 4 - Urban Life',
    moduleType: 'paragraph',
    classId: 'class-ck1-51',
    classCode: 'CK1-51',
    className: 'Tiếng Anh Cơ bản 1 - K51',
    studentId: 'stu-3',
    studentName: 'Lê Hoàng Nam',
    studentUsername: 'ck1_51_hv09',
    studentCode: 'HV09',
    attemptNo: 1,
    wordCount: 140,
    status: 'teacher_reviewed',
    isFlagged: false,
    telemetry: { tabSwitches: 0, pasteCount: 0, blockedPasteCount: 0 },
    submittedAt: '2026-12-01T09:00:00.000Z',
    totalScore: 8.0,
    maxScore: 10,
    graderType: 'teacher',
  },
  {
    submissionId: 'sub-4',
    assignmentId: 'assign-2',
    assignmentTitle: 'VSTEP Letter - Library Feedback',
    moduleType: 'vstep_task1',
    classId: 'class-ch-35',
    classCode: 'CH-35',
    className: 'Cao học K35',
    studentId: 'stu-4',
    studentName: 'Phạm Quỳnh Chi',
    studentUsername: 'ch_35_hv03',
    studentCode: 'HV03',
    attemptNo: 1,
    wordCount: 132,
    status: 'released',
    isFlagged: false,
    telemetry: { tabSwitches: 0, pasteCount: 0, blockedPasteCount: 0 },
    submittedAt: '2026-12-01T09:15:00.000Z',
    totalScore: 8.5,
    maxScore: 10,
    graderType: 'teacher',
  },
];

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
      studentCode: role === 'student' ? 'HV07' : null,
      preferredLang: 'vi',
      mustChangePassword: false,
    },
  };
}

describe('TeacherGradingClient UI & interactive flows', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders queue metadata, flags, filters by class/status/flag, and links Grade Next Submission', () => {
    render(
      <AppProviders>
        <LanguageToggle />
        <TeacherGradingClient
          initialClasses={SAMPLE_CLASSES}
          rubrics={SAMPLE_RUBRICS}
          initialAssignments={SAMPLE_ASSIGNMENTS}
          initialSubmissions={SAMPLE_SUBMISSIONS}
        />
      </AppProviders>,
    );

    // Summary counters
    expect(screen.getByTestId('stat-pending')).toHaveTextContent('2');
    expect(screen.getByTestId('stat-reviewed')).toHaveTextContent('1');
    expect(screen.getByTestId('stat-released')).toHaveTextContent('1');
    expect(screen.getByTestId('stat-flagged')).toHaveTextContent('1');

    // Grade next points to sub-1 (submitted FIFO)
    expect(screen.getByTestId('grade-next-link')).toHaveAttribute(
      'href',
      '/teacher/grading/sub-1',
    );

    // Flagged telemetry badge visible on sub-2
    expect(screen.getByTestId('flagged-badge-sub-2')).toHaveTextContent(
      'Cảnh báo',
    );
    expect(screen.getByTestId('flagged-badge-sub-2')).toHaveTextContent(
      '5 chuyển tab · 2 lần dán',
    );

    // Filter flagged only -> sub-2 becomes next ungraded
    fireEvent.click(screen.getByTestId('toggle-flagged-only'));
    expect(screen.queryByTestId('queue-row-sub-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('queue-row-sub-2')).toBeInTheDocument();
    expect(screen.getByTestId('grade-next-link')).toHaveAttribute(
      'href',
      '/teacher/grading/sub-2',
    );

    // Reset filters, then filter to released -> Grade Next becomes disabled
    fireEvent.click(screen.getByTestId('reset-queue-filters'));
    fireEvent.click(screen.getByTestId('status-filter-released'));
    expect(screen.getByTestId('queue-row-sub-4')).toBeInTheDocument();
    expect(screen.queryByTestId('queue-row-sub-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('grade-next-disabled')).toBeDisabled();

    // Language toggle switches labels immediately to EN
    fireEvent.click(screen.getByTestId('reset-queue-filters'));
    fireEvent.click(screen.getByTestId('language-toggle'));
    expect(screen.getByText('Grading Queue')).toBeInTheDocument();
    expect(screen.getByText('Grade Next Submission')).toBeInTheDocument();
  });

  it('creates an assignment and toggles assignment open/close status via API', async () => {
    const createdAssignment: TeacherAssignmentItem = {
      id: 'assign-created',
      courseId: 'course-ck1',
      classId: 'class-ck1-51',
      classCode: 'CK1-51',
      className: 'Tiếng Anh Cơ bản 1 - K51',
      rubricId: 'rubric-paragraph',
      rubricCode: 'paragraph',
      rubricTitle: 'Academic Paragraph Rubric',
      rubricMaxScore: 10,
      moduleType: 'paragraph',
      title: 'Midterm Timed Paragraph',
      promptConfig: { prompt: 'Discuss technology in classrooms.' },
      timeLimitSec: 2700,
      allowRevision: true,
      maxAttempts: 3,
      strictMode: true,
      blockPaste: true,
      status: 'open',
      submissionCount: 0,
      pendingCount: 0,
      flaggedCount: 0,
      createdAt: '2026-12-02T08:00:00.000Z',
      updatedAt: '2026-12-02T08:00:00.000Z',
    };

    const openedDraftAssignment: TeacherAssignmentItem = {
      ...SAMPLE_ASSIGNMENTS[1],
      status: 'open',
      updatedAt: '2026-12-02T08:05:00.000Z',
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ assignment: createdAssignment }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ assignment: openedDraftAssignment }),
      });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AppProviders>
        <TeacherGradingClient
          initialClasses={SAMPLE_CLASSES}
          rubrics={SAMPLE_RUBRICS}
          initialAssignments={SAMPLE_ASSIGNMENTS}
          initialSubmissions={SAMPLE_SUBMISSIONS}
        />
      </AppProviders>,
    );

    fireEvent.click(screen.getByTestId('open-create-assignment'));
    expect(screen.getByTestId('assignment-dialog')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Tiêu đề bài tập'), {
      target: { value: 'Midterm Timed Paragraph' },
    });
    fireEvent.change(screen.getByLabelText('Đề bài (Prompt tiếng Anh)'), {
      target: { value: 'Discuss technology in classrooms.' },
    });
    fireEvent.change(
      screen.getByLabelText(
        'Thời gian làm bài (phút, để trống nếu không bấm giờ)',
      ),
      { target: { value: '45' } },
    );

    fireEvent.click(
      screen.getByLabelText('Cho phép học viên nộp bản sửa (Attempt 2+)'),
    );
    fireEvent.change(screen.getByLabelText('Số lần nộp tối đa (2–10)'), {
      target: { value: '3' },
    });
    fireEvent.click(
      screen.getByLabelText(
        'Bật Strict Mode (theo dõi chuyển tab & dán văn bản)',
      ),
    );
    fireEvent.click(
      screen.getByLabelText('Chặn thao tác dán (chỉ áp dụng khi bật Strict Mode)'),
    );

    fireEvent.click(screen.getByTestId('submit-assignment-form'));

    await waitFor(() => {
      expect(
        screen.getByTestId('assignment-card-assign-created'),
      ).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/teacher/assignments',
      expect.objectContaining({
        method: 'POST',
      }),
    );
    expect(screen.getByTestId('grading-toast')).toHaveTextContent(
      'Đã tạo bài tập mới thành công.',
    );

    // Open draft assignment assign-2
    fireEvent.click(screen.getByTestId('open-assignment-assign-2'));
    await waitFor(() => {
      expect(
        screen.getByTestId('close-assignment-assign-2'),
      ).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/teacher/assignments/assign-2',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ status: 'open' }),
      }),
    );
  });
});

describe('TeacherGradingPage Server Component & loading skeleton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('guards access, checks classId scope, renders error fallback, and renders workspace', async () => {
    const { default: TeacherGradingPage } = await import(
      '@/app/(portal)/teacher/grading/page'
    );

    // Unauthenticated redirects to login
    mockGetServerSession.mockResolvedValueOnce(null);
    await expect(TeacherGradingPage()).rejects.toThrow(
      'NEXT_REDIRECT:/login?callbackUrl=%2Fteacher%2Fgrading',
    );

    // Student blocked
    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    const studentView = await TeacherGradingPage();
    const { unmount: unmountStudent } = render(
      <AppProviders>{studentView}</AppProviders>,
    );
    expect(screen.getByTestId('forbidden-view')).toBeInTheDocument();
    unmountStudent();

    // Teacher requesting unassigned classId in query gets ForbiddenView
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    mockListWorkspace.mockResolvedValueOnce({
      status: 'ok',
      classes: [SAMPLE_CLASSES[0]],
      rubrics: SAMPLE_RUBRICS,
      assignments: [SAMPLE_ASSIGNMENTS[0]],
      submissions: SAMPLE_SUBMISSIONS.slice(0, 3),
      summary: summarizeGradingQueue(SAMPLE_SUBMISSIONS.slice(0, 3)),
    });
    const crossClassView = await TeacherGradingPage({
      searchParams: Promise.resolve({ classId: 'class-ch-35' }),
    });
    const { unmount: unmountCross } = render(
      <AppProviders>{crossClassView}</AppProviders>,
    );
    expect(screen.getByTestId('forbidden-view')).toBeInTheDocument();
    unmountCross();

    // DB error fallback preserves page heading
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    mockListWorkspace.mockResolvedValueOnce({ status: 'db_error' });
    const dbErrorView = await TeacherGradingPage();
    const { unmount: unmountDbErr } = render(
      <AppProviders>{dbErrorView}</AppProviders>,
    );
    expect(screen.getByTestId('teacher-grading-error')).toBeInTheDocument();
    expect(screen.getByText('Chấm bài')).toBeInTheDocument();
    unmountDbErr();

    // Successful render
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    mockListWorkspace.mockResolvedValueOnce({
      status: 'ok',
      classes: SAMPLE_CLASSES,
      rubrics: SAMPLE_RUBRICS,
      assignments: SAMPLE_ASSIGNMENTS,
      submissions: SAMPLE_SUBMISSIONS,
      summary: summarizeGradingQueue(SAMPLE_SUBMISSIONS),
    });
    const okView = await TeacherGradingPage();
    const { unmount: unmountOk } = render(<AppProviders>{okView}</AppProviders>);
    expect(screen.getByTestId('teacher-grading-workspace')).toBeInTheDocument();
    expect(screen.getByTestId('queue-row-sub-1')).toBeInTheDocument();
    unmountOk();

    // Loading skeleton renders cleanly
    const { unmount: unmountLoading } = render(<TeacherGradingLoading />);
    expect(screen.getByTestId('teacher-grading-loading')).toBeInTheDocument();
    unmountLoading();
  });
});
