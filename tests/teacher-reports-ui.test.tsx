import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TeacherReportsLoading from '@/app/(portal)/teacher/reports/loading';
import TeacherReportsPage from '@/app/(portal)/teacher/reports/page';
import { AppProviders } from '@/components/providers/app-providers';
import { LanguageToggle } from '@/components/shell/language-toggle';
import { TeacherReportsClient } from '@/components/teacher/teacher-reports-client';
import type { AppSession } from '@/lib/auth';
import {
  buildClassAssignmentReport,
  toClientTeacherReportsPayload,
  type ClientTeacherReportsPayload,
  type TeacherReportsPayload,
} from '@/lib/grading/analytics';
import { getCanonicalRubricByCode } from '@/lib/grading/rubrics-catalog';

const mockGetServerSession = vi.fn<() => Promise<AppSession | null>>();
const mockRedirect = vi.fn((url: string): never => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
const mockGetTeacherReportsData = vi.fn();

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

vi.mock('@/lib/grading/reports-service', async () => {
  const actual = await vi.importActual<
    typeof import('@/lib/grading/reports-service')
  >('@/lib/grading/reports-service');
  return {
    ...actual,
    getTeacherReportsData: (...args: unknown[]) =>
      mockGetTeacherReportsData(...args),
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

function makePayload(
  overrides: Partial<ClientTeacherReportsPayload> = {},
): ClientTeacherReportsPayload {
  const classOne = {
    id: 'class-1',
    code: 'CK1-51',
    name: 'Tiếng Anh Cơ bản 1 - K51',
    term: 'HK1 2026-2027',
    courseTitleVi: 'Tiếng Anh Cơ bản 1',
    courseTitleEn: 'General English 1',
    isActive: true,
  };
  const classTwo = {
    id: 'class-2',
    code: 'CH-35',
    name: 'Cao học 35',
    term: 'HK1 2026-2027',
    courseTitleVi: 'Tiếng Anh Cao học',
    courseTitleEn: 'Graduate English',
    isActive: true,
  };
  const assignmentOne = {
    id: 'assign-1',
    classId: 'class-1',
    title: 'Paragraph Week 4',
    moduleType: 'paragraph',
    status: 'open' as const,
    allowRevision: true,
    maxAttempts: 2,
    rubricId: PARAGRAPH_RUBRIC.id,
    rubricCode: PARAGRAPH_RUBRIC.code,
    rubricTitle: PARAGRAPH_RUBRIC.title,
    rubricMaxScore: PARAGRAPH_RUBRIC.maxScore,
    updatedAt: '2026-12-01T09:00:00.000Z',
  };
  const assignmentTwo = {
    id: 'assign-2',
    classId: 'class-1',
    title: 'Paragraph Week 5',
    moduleType: 'paragraph',
    status: 'open' as const,
    allowRevision: true,
    maxAttempts: 2,
    rubricId: PARAGRAPH_RUBRIC.id,
    rubricCode: PARAGRAPH_RUBRIC.code,
    rubricTitle: PARAGRAPH_RUBRIC.title,
    rubricMaxScore: PARAGRAPH_RUBRIC.maxScore,
    updatedAt: '2026-12-02T09:00:00.000Z',
  };

  const report = buildClassAssignmentReport({
    classInfo: classOne,
    assignment: assignmentOne,
    rubric: {
      id: PARAGRAPH_RUBRIC.id,
      code: PARAGRAPH_RUBRIC.code,
      title: PARAGRAPH_RUBRIC.title,
      maxScore: PARAGRAPH_RUBRIC.maxScore,
      criteria: [...PARAGRAPH_RUBRIC.criteria],
      errorCodes: [...PARAGRAPH_RUBRIC.errorCodes],
    },
    enrollments: [
      {
        studentId: 'stu-1',
        studentName: 'Nguyễn Minh An',
        studentUsername: 'hv01',
        studentCode: 'HV01',
      },
      {
        studentId: 'stu-2',
        studentName: 'Trần Thị Bình',
        studentUsername: 'hv02',
        studentCode: 'HV02',
      },
    ],
    submissions: [
      {
        submissionId: 'sub-1',
        assignmentId: 'assign-1',
        studentId: 'stu-1',
        studentName: 'Nguyễn Minh An',
        studentUsername: 'hv01',
        studentCode: 'HV01',
        attemptNo: 1,
        status: 'released',
        wordCount: 150,
        isFlagged: false,
        submittedAt: '2026-12-01T08:00:00.000Z',
      },
      {
        submissionId: 'sub-2',
        assignmentId: 'assign-1',
        studentId: 'stu-2',
        studentName: 'Trần Thị Bình',
        studentUsername: 'hv02',
        studentCode: 'HV02',
        attemptNo: 1,
        status: 'teacher_reviewed',
        wordCount: 140,
        isFlagged: false,
        submittedAt: '2026-12-01T08:15:00.000Z',
      },
    ],
    grades: [
      {
        submissionId: 'sub-1',
        graderType: 'teacher',
        totalScore: 9,
        maxScore: 10,
        criteriaScores: PARAGRAPH_RUBRIC.criteria.map((c) => ({
          key: c.key,
          label: c.label,
          score: 2.25,
          max: c.max,
        })),
        inlineAnnotations: [
          {
            id: 'ann-1',
            start: 0,
            end: 5,
            quote: 'he go',
            errorCode: 'GR',
            comment: 'Sai chia động từ',
            suggestion: 'he goes',
          },
        ],
        isReleased: true,
        releasedAt: '2026-12-02T08:00:00.000Z',
      },
      {
        submissionId: 'sub-2',
        graderType: 'teacher',
        totalScore: 7,
        maxScore: 10,
        criteriaScores: PARAGRAPH_RUBRIC.criteria.map((c) => ({
          key: c.key,
          label: c.label,
          score: 1.75,
          max: c.max,
        })),
        inlineAnnotations: [
          {
            id: 'ann-2',
            start: 0,
            end: 6,
            quote: 'was go',
            errorCode: 'GR',
            comment: 'Lỗi thì quá khứ',
            suggestion: 'went',
          },
        ],
        isReleased: false,
        releasedAt: null,
      },
    ],
  });

  const fullPayload: TeacherReportsPayload = {
    classes: [classOne, classTwo],
    selectedClassId: 'class-1',
    assignments: [assignmentOne, assignmentTwo],
    selectedAssignmentId: 'assign-1',
    report,
  };

  return {
    ...toClientTeacherReportsPayload(fullPayload),
    ...overrides,
  };
}

function renderWithProviders(node: ReactNode) {
  return render(<AppProviders>{node}</AppProviders>);
}

describe('Teacher reports page & UI (Story 4.3)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('enforces RBAC, handles forbidden/db_error/invalid params fallback preserving valid classId, and renders loading skeleton', async () => {
    renderWithProviders(<TeacherReportsLoading />);
    expect(screen.getByTestId('teacher-reports-loading')).toBeInTheDocument();
    cleanup();

    mockGetServerSession.mockResolvedValueOnce(null);
    await expect(TeacherReportsPage()).rejects.toThrow(
      'NEXT_REDIRECT:/login?callbackUrl=%2Fteacher%2Freports',
    );

    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    const studentPage = await TeacherReportsPage();
    renderWithProviders(studentPage);
    expect(screen.getByTestId('forbidden-view')).toBeInTheDocument();
    cleanup();

    // Unassigned class for teacher => ForbiddenView on isolated DOM
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    mockGetTeacherReportsData.mockResolvedValueOnce({ status: 'forbidden' });
    const forbiddenPage = await TeacherReportsPage({
      searchParams: Promise.resolve({ classId: 'class-other' }),
    });
    renderWithProviders(forbiddenPage);
    expect(screen.getByTestId('forbidden-view')).toBeInTheDocument();
    cleanup();

    // Mismatched assignmentId with valid classId falls back while preserving classId
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    mockGetTeacherReportsData
      .mockResolvedValueOnce({
        status: 'bad_request',
        code: 'ASSIGNMENT_CLASS_MISMATCH',
      })
      .mockResolvedValueOnce({
        status: 'ok',
        data: { ...makePayload(), report: null } as unknown as TeacherReportsPayload,
      });

    const recoveredPage = await TeacherReportsPage({
      searchParams: Promise.resolve({
        classId: 'class-1',
        assignmentId: 'stale-assign',
      }),
    });
    renderWithProviders(recoveredPage);
    expect(screen.getByTestId('teacher-reports-client')).toBeInTheDocument();
    expect(mockGetTeacherReportsData).toHaveBeenNthCalledWith(
      3,
      { id: 'admin-1', role: 'admin' },
      { classId: 'class-1' },
    );
    cleanup();

    // DB error renders TeacherReportsError preserving heading
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    mockGetTeacherReportsData.mockResolvedValueOnce({ status: 'db_error' });
    const errorPage = await TeacherReportsPage();
    renderWithProviders(errorPage);
    expect(screen.getByTestId('teacher-reports-error')).toBeInTheDocument();
  });

  it('renders KPIs, score distribution, criterion averages, first-attempt leaderboard, Common Mistakes, assignment/class switching, CSV export, and VI/EN toggle', async () => {
    const initial = makePayload();
    // Mark first criterion as having 0 graded entries to verify dash rendering
    if (initial.report) {
      initial.report.criterionAverages[0] = {
        ...initial.report.criterionAverages[0],
        averageScore: 0,
        averagePercent: 0,
        gradedCount: 0,
      };
    }

    const assignTwoPayload = makePayload({
      selectedAssignmentId: 'assign-2',
    });
    if (assignTwoPayload.report) {
      assignTwoPayload.report.summary.averageScore = 9.2;
      assignTwoPayload.report.assignment = assignTwoPayload.assignments[1];
    }

    const classTwoPayload = makePayload({
      selectedClassId: 'class-2',
      assignments: [],
      selectedAssignmentId: null,
      report: null,
    });

    const createObjectUrlSpy = vi.fn(() => 'blob:mock-report');
    const revokeObjectUrlSpy = vi.fn();
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: createObjectUrlSpy,
      revokeObjectURL: revokeObjectUrlSpy,
    });

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('format=csv')) {
        return new Response('\uFEFFMã HV,Họ tên\r\nHV01,Nguyễn Minh An', {
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="bao-cao-ck1-51-week4.csv"',
          },
        });
      }
      if (url.includes('assignmentId=assign-2')) {
        return new Response(JSON.stringify(assignTwoPayload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('classId=class-2')) {
        return new Response(JSON.stringify(classTwoPayload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(initial), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderWithProviders(
      <div>
        <LanguageToggle />
        <TeacherReportsClient initialData={initial} />
      </div>,
    );

    expect(screen.getByTestId('report-completion-rate')).toHaveTextContent('100%');
    expect(screen.getByTestId('report-average-score')).toHaveTextContent('8 / 10');
    expect(screen.getByTestId('report-released-count')).toHaveTextContent('1');
    expect(screen.getByTestId('report-total-annotations')).toHaveTextContent('2');
    expect(screen.getByTestId('score-distribution-section')).toBeInTheDocument();
    expect(screen.getByTestId('criterion-averages-section')).toHaveTextContent('—');
    expect(screen.getByTestId('leaderboard-row-stu-1')).toHaveTextContent('#1');
    expect(screen.getByTestId('leaderboard-row-stu-2')).toHaveTextContent('#2');
    expect(screen.getByTestId('common-mistake-GR')).toHaveTextContent('2 lượt');
    expect(screen.getByTestId('common-mistake-GR')).toHaveTextContent('he go');

    // Switch assignment inside the same class
    fireEvent.change(screen.getByTestId('report-assignment-select'), {
      target: { value: 'assign-2' },
    });
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/teacher/reports?classId=class-1&assignmentId=assign-2',
        expect.objectContaining({ method: 'GET', cache: 'no-store' }),
      );
    });
    await waitFor(() => {
      expect(screen.getByTestId('report-average-score')).toHaveTextContent('9.2 / 10');
    });

    // Switch VI -> EN
    fireEvent.click(screen.getByTestId('language-toggle'));
    expect(
      screen.getByRole('button', { name: /Export CSV/i }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('common-mistake-GR')).toHaveTextContent('2 hits');

    // Export CSV
    fireEvent.click(screen.getByTestId('export-report-csv-button'));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/teacher/reports?classId=class-1&assignmentId=assign-2&format=csv&locale=en',
        expect.objectContaining({ method: 'GET', cache: 'no-store' }),
      );
    });
    await waitFor(() => {
      expect(screen.getByTestId('teacher-reports-toast')).toHaveTextContent(
        'CSV grade sheet downloaded successfully.',
      );
    });
    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:mock-report');
    });

    // Switch class -> renders empty assignments state cleanly
    fireEvent.change(screen.getByTestId('report-class-select'), {
      target: { value: 'class-2' },
    });
    await waitFor(() => {
      expect(
        screen.getByText('No assignments in this class yet'),
      ).toBeInTheDocument();
    });
    expect(screen.getByTestId('export-report-csv-button')).toBeDisabled();
  });

  it('shows error toast and preserves existing report data when CSV export or filter refresh fails', async () => {
    const initial = makePayload();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ error: 'DATABASE_UNAVAILABLE' }), {
          status: 503,
        }),
      ),
    );

    renderWithProviders(<TeacherReportsClient initialData={initial} />);

    // Failed report refresh preserves current data and surfaces error alert
    fireEvent.change(screen.getByTestId('report-class-select'), {
      target: { value: 'class-2' },
    });
    await waitFor(() => {
      expect(screen.getByTestId('teacher-reports-toast')).toHaveTextContent(
        'Không thể tải báo cáo lớp lúc này.',
      );
    });
    expect(screen.getByTestId('report-average-score')).toHaveTextContent('8 / 10');

    // Failed CSV export surfaces error alert
    fireEvent.click(screen.getByTestId('export-report-csv-button'));
    await waitFor(() => {
      expect(screen.getByTestId('teacher-reports-toast')).toHaveTextContent(
        'Không thể xuất file CSV.',
      );
    });
  });
});
