import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/components/providers/app-providers';
import { TeacherClassesClient } from '@/components/teacher/teacher-classes-client';
import type { AppSession } from '@/lib/auth';
import type { ClassItem, TeacherOption } from '@/lib/classes/queries';
import { CANONICAL_COURSES } from '@/lib/courses/catalog';

const mockGetServerSession = vi.fn<() => Promise<AppSession | null>>();
const mockRedirect = vi.fn((url: string): never => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
const mockListClassesForUser = vi.fn();
const mockListAssignableTeachers = vi.fn();
const mockGetCourses = vi.fn();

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

vi.mock('@/lib/classes/queries', async () => {
  const actual = await vi.importActual<typeof import('@/lib/classes/queries')>(
    '@/lib/classes/queries',
  );
  return {
    ...actual,
    listClassesForUser: (...args: unknown[]) => mockListClassesForUser(...args),
    listAssignableTeachers: () => mockListAssignableTeachers(),
  };
});

vi.mock('@/lib/courses/queries', () => ({
  getCourses: () => mockGetCourses(),
}));

const COURSES = [...CANONICAL_COURSES];

const TEACHERS: TeacherOption[] = [
  {
    id: 'teacher-1',
    name: 'Cô Lan',
    email: 'lan@example.com',
    username: 'teacher_lan',
  },
  {
    id: 'teacher-2',
    name: 'Thầy Minh',
    email: 'minh@example.com',
    username: 'teacher_minh',
  },
];

function makeClass(overrides: Partial<ClassItem> = {}): ClassItem {
  return {
    id: 'class-1',
    courseId: 'course-ck1',
    courseSlug: 'ck1',
    courseTitleVi: 'Tiếng Anh Cơ bản 1 (CK1)',
    courseTitleEn: 'General English 1 (CK1)',
    code: 'CK1-51',
    name: 'Tiếng Anh Cơ bản 1 - K51',
    joinCode: 'ABCD-2345',
    term: 'HK1 2026-2027',
    aiDailyQuota: 5,
    isActive: true,
    createdAt: '2026-11-30T08:00:00.000Z',
    updatedAt: '2026-11-30T08:00:00.000Z',
    teachers: [
      {
        id: 'teacher-1',
        name: 'Cô Lan',
        username: 'teacher_lan',
        email: 'lan@example.com',
        assignedAt: '2026-11-30T08:00:00.000Z',
      },
    ],
    ...overrides,
  };
}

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

describe('TeacherClassesPage Server Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCourses.mockResolvedValue(COURSES);
  });

  it('redirects guests, shows 403 to students, shows error state on DB failure, and scopes data by role', async () => {
    const { default: TeacherClassesPage } = await import(
      '@/app/(portal)/teacher/classes/page'
    );

    mockGetServerSession.mockResolvedValueOnce(null);
    await expect(TeacherClassesPage()).rejects.toThrow(
      'NEXT_REDIRECT:/login?callbackUrl=%2Fteacher%2Fclasses',
    );

    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    const studentView = await TeacherClassesPage();
    const { unmount: unmountStudent } = render(
      <AppProviders>{studentView}</AppProviders>,
    );
    expect(screen.getByTestId('forbidden-view')).toBeInTheDocument();
    unmountStudent();

    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 'teacher-1'));
    mockListClassesForUser.mockResolvedValueOnce({ status: 'error' });
    const errView = await TeacherClassesPage();
    const { unmount: unmountErr } = render(
      <AppProviders>{errView}</AppProviders>,
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    unmountErr();

    // Teacher view loads scoped classes and skips listAssignableTeachers
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 'teacher-1'));
    mockListClassesForUser.mockResolvedValueOnce({
      status: 'ok',
      classes: [makeClass()],
    });
    const teacherView = await TeacherClassesPage();
    const { unmount: unmountTeacher } = render(
      <AppProviders>{teacherView}</AppProviders>,
    );
    expect(mockListClassesForUser).toHaveBeenLastCalledWith({
      id: 'teacher-1',
      role: 'teacher',
    });
    expect(mockListAssignableTeachers).not.toHaveBeenCalled();
    expect(screen.getByTestId('teacher-scope-banner')).toBeInTheDocument();
    expect(
      screen.queryByTestId('create-class-open-button'),
    ).not.toBeInTheDocument();
    unmountTeacher();

    // Admin view loads all classes + available teachers
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin', 'admin-1'));
    mockListClassesForUser.mockResolvedValueOnce({
      status: 'ok',
      classes: [makeClass()],
    });
    mockListAssignableTeachers.mockResolvedValueOnce(TEACHERS);
    const adminView = await TeacherClassesPage();
    render(<AppProviders>{adminView}</AppProviders>);
    expect(mockListAssignableTeachers).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('create-class-open-button')).toBeInTheDocument();
  });
});

describe('TeacherClassesClient interactions', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('allows admin to create class, rotate join code, assign/remove teacher, and toggle active status', async () => {
    const existing = makeClass();
    const newlyCreated = makeClass({
      id: 'class-2',
      code: 'CH-35',
      name: 'Tiếng Anh Chuyên ngành - CH35',
      joinCode: 'CH35-9999',
      aiDailyQuota: 8,
      teachers: [],
    });
    const rotatedExisting = makeClass({ joinCode: 'NEWJ-4567' });
    const withTeacher2 = makeClass({
      joinCode: 'NEWJ-4567',
      teachers: [
        ...existing.teachers,
        {
          id: 'teacher-2',
          name: 'Thầy Minh',
          username: 'teacher_minh',
          email: 'minh@example.com',
          assignedAt: '2026-11-30T08:10:00.000Z',
        },
      ],
    });
    const inactiveExisting = makeClass({
      joinCode: 'NEWJ-4567',
      isActive: false,
      teachers: withTeacher2.teachers,
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ class: newlyCreated }), { status: 201 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ class: rotatedExisting }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ class: withTeacher2 }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ class: inactiveExisting }), {
          status: 200,
        }),
      );
    globalThis.fetch = fetchMock as typeof fetch;

    render(
      <AppProviders>
        <TeacherClassesClient
          initialClasses={[existing]}
          courses={COURSES}
          availableTeachers={TEACHERS}
          canManage={true}
        />
      </AppProviders>,
    );

    // Create class
    fireEvent.click(screen.getByTestId('create-class-open-button'));
    fireEvent.change(screen.getByLabelText('Mã lớp'), {
      target: { value: 'ch-35' },
    });
    fireEvent.change(screen.getByLabelText('Tên lớp học'), {
      target: { value: 'Tiếng Anh Chuyên ngành - CH35' },
    });
    fireEvent.change(screen.getByLabelText('Hạn mức AI / ngày'), {
      target: { value: '8' },
    });
    fireEvent.click(screen.getByTestId('class-form-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('class-card-class-2')).toBeInTheDocument();
    });
    expect(screen.getByTestId('classes-total-count')).toHaveTextContent('2');

    // Rotate join code
    fireEvent.click(screen.getByTestId('rotate-join-code-class-1'));
    await waitFor(() => {
      expect(screen.getByTestId('class-join-code-class-1')).toHaveTextContent(
        'NEWJ-4567',
      );
    });

    // Assign second teacher
    fireEvent.change(screen.getByTestId('assign-teacher-select-class-1'), {
      target: { value: 'teacher-2' },
    });
    fireEvent.click(screen.getByTestId('assign-teacher-submit-class-1'));
    await waitFor(() => {
      expect(screen.getByTestId('class-teachers-class-1')).toHaveTextContent(
        'Thầy Minh',
      );
    });

    // Deactivate class
    fireEvent.click(screen.getByTestId('toggle-active-class-1'));
    await waitFor(() => {
      expect(screen.getByTestId('classes-active-count')).toHaveTextContent('1');
    });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('renders read-only scoped class view and empty state for teachers', () => {
    const { rerender } = render(
      <AppProviders>
        <TeacherClassesClient
          initialClasses={[makeClass()]}
          courses={COURSES}
          availableTeachers={[]}
          canManage={false}
        />
      </AppProviders>,
    );

    expect(screen.getByTestId('teacher-scope-banner')).toBeInTheDocument();
    expect(screen.getByTestId('class-card-class-1')).toBeInTheDocument();
    expect(
      screen.queryByTestId('rotate-join-code-class-1'),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId('edit-class-class-1')).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('assign-teacher-select-class-1'),
    ).not.toBeInTheDocument();

    // Filter by search
    fireEvent.change(screen.getByTestId('classes-search-input'), {
      target: { value: 'NONEXISTENT' },
    });
    expect(
      screen.getByText('Không có lớp học khớp bộ lọc'),
    ).toBeInTheDocument();

    // Empty teacher list
    rerender(
      <AppProviders>
        <TeacherClassesClient
          initialClasses={[]}
          courses={COURSES}
          availableTeachers={[]}
          canManage={false}
        />
      </AppProviders>,
    );
    expect(
      screen.getByText('Bạn chưa được phân công lớp nào'),
    ).toBeInTheDocument();
  });
});
