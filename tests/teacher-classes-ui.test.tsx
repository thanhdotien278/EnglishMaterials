import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TeacherClassesLoading from '@/app/(portal)/teacher/classes/loading';
import { AppProviders } from '@/components/providers/app-providers';
import { LanguageToggle } from '@/components/shell/language-toggle';
import { TeacherClassesClient } from '@/components/teacher/teacher-classes-client';
import type { AppSession } from '@/lib/auth';
import type { ClassItem, TeacherOption } from '@/lib/classes/queries';
import { CANONICAL_COURSES } from '@/lib/courses/catalog';

const mockGetServerSession = vi.fn<() => Promise<AppSession | null>>();
const mockRedirect = vi.fn((url: string): never => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
const mockPush = vi.fn();
const mockRefresh = vi.fn();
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
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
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
  {
    id: 'teacher-3',
    name: 'Cô Hạnh',
    email: 'hanh@example.com',
    username: 'teacher_hanh',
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

describe('TeacherClassesPage Server Component & Loading Skeleton', () => {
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
    expect(mockListClassesForUser).toHaveBeenLastCalledWith({
      id: 'admin-1',
      role: 'admin',
    });
    expect(mockListAssignableTeachers).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('create-class-open-button')).toBeInTheDocument();
    expect(screen.getByTestId('class-card-class-1')).toBeInTheDocument();
    expect(screen.getByTestId('assign-teacher-select-class-1')).toHaveTextContent(
      'Thầy Minh (minh@example.com)',
    );
  });

  it('renders route skeleton loader for UX-DR9', () => {
    render(<TeacherClassesLoading />);
    const loader = screen.getByTestId('teacher-classes-loading');
    expect(loader).toHaveAttribute('role', 'status');
    expect(loader).toHaveAttribute('aria-busy', 'true');
  });
});

describe('TeacherClassesClient interactions', () => {
  const originalFetch = globalThis.fetch;
  const originalClipboardDescriptor = Object.getOwnPropertyDescriptor(
    navigator,
    'clipboard',
  );

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalClipboardDescriptor) {
      Object.defineProperty(navigator, 'clipboard', originalClipboardDescriptor);
    } else {
      Reflect.deleteProperty(navigator, 'clipboard');
    }
  });

  it('allows admin to create class, rotate join code, assign/remove teacher, edit class, and toggle active status with exact fetch contracts', async () => {
    const existing = makeClass();
    const newlyCreated = makeClass({
      id: 'class-2',
      code: 'CH-35',
      name: 'Tiếng Anh Chuyên ngành - CH35',
      joinCode: 'CH35-9999',
      aiDailyQuota: 8,
      teachers: [existing.teachers[0]],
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
    const withoutTeacher2 = makeClass({
      joinCode: 'NEWJ-4567',
      teachers: existing.teachers,
    });
    const inactiveExisting = makeClass({
      joinCode: 'NEWJ-4567',
      isActive: false,
      teachers: existing.teachers,
    });
    const reactivatedExisting = makeClass({
      joinCode: 'NEWJ-4567',
      isActive: true,
      teachers: existing.teachers,
    });
    const rotatedWhileEditing = makeClass({
      joinCode: 'ROT8-1111',
      isActive: true,
      teachers: existing.teachers,
    });
    const editedClass = makeClass({
      name: 'Tiếng Anh Cơ bản 1 - Đợt 2',
      joinCode: 'ROT8-1111',
      isActive: true,
      teachers: existing.teachers,
    });
    const editedBlankJoinCode = makeClass({
      name: 'Tiếng Anh Cơ bản 1 - Đợt 3',
      joinCode: 'ROT8-1111',
      isActive: true,
      teachers: existing.teachers,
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
        new Response(JSON.stringify({ class: withoutTeacher2 }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ class: inactiveExisting }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ class: reactivatedExisting }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ class: rotatedWhileEditing }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ class: editedClass }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ class: editedBlankJoinCode }), {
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

    // 1. Create class with initial teacher checkbox + verify cancel first
    fireEvent.click(screen.getByTestId('create-class-open-button'));
    expect(screen.getByTestId('class-form-panel')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('class-form-cancel'));
    expect(screen.queryByTestId('class-form-panel')).not.toBeInTheDocument();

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
    fireEvent.click(screen.getByRole('checkbox', { name: /Cô Lan/i }));
    fireEvent.click(screen.getByTestId('class-form-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('class-card-class-2')).toBeInTheDocument();
    });
    expect(screen.getByTestId('classes-total-count')).toHaveTextContent('2');
    expect(screen.getByTestId('classes-feedback-success')).toHaveTextContent(
      'Đã tạo lớp học mới thành công.',
    );
    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/teacher/classes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId: 'course-ck1',
        code: 'CH-35',
        name: 'Tiếng Anh Chuyên ngành - CH35',
        term: '',
        aiDailyQuota: 8,
        isActive: true,
        teacherIds: ['teacher-1'],
      }),
    });

    // 2. Rotate join code
    fireEvent.click(screen.getByTestId('rotate-join-code-class-1'));
    await waitFor(() => {
      expect(screen.getByTestId('class-join-code-class-1')).toHaveTextContent(
        'NEWJ-4567',
      );
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/teacher/classes/class-1',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rotateJoinCode: true }),
      },
    );

    // 3. Assign second teacher & assert dropdown resets to ""
    const assignSelect = screen.getByTestId(
      'assign-teacher-select-class-1',
    ) as HTMLSelectElement;
    fireEvent.change(assignSelect, {
      target: { value: 'teacher-2' },
    });
    fireEvent.click(screen.getByTestId('assign-teacher-submit-class-1'));
    await waitFor(() => {
      expect(screen.getByTestId('class-teachers-class-1')).toHaveTextContent(
        'Thầy Minh',
      );
    });
    expect(assignSelect.value).toBe('');
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/teacher/classes/class-1/teachers',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teacherId: 'teacher-2' }),
      },
    );

    // 4. Remove teacher & assert pill gone + option returns to dropdown
    fireEvent.click(screen.getByTestId('remove-teacher-class-1-teacher-2'));
    await waitFor(() => {
      expect(
        screen.queryByTestId('remove-teacher-class-1-teacher-2'),
      ).not.toBeInTheDocument();
    });
    expect(
      screen.getByTestId('assign-teacher-select-class-1'),
    ).toHaveTextContent('Thầy Minh (minh@example.com)');
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      '/api/teacher/classes/class-1/teachers?teacherId=teacher-2',
      { method: 'DELETE' },
    );

    // 5. Deactivate & Reactivate class
    fireEvent.click(screen.getByTestId('toggle-active-class-1'));
    await waitFor(() => {
      expect(screen.getByTestId('classes-active-count')).toHaveTextContent('1');
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      5,
      '/api/teacher/classes/class-1',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: false }),
      },
    );

    fireEvent.click(screen.getByTestId('toggle-active-class-1'));
    await waitFor(() => {
      expect(screen.getByTestId('classes-active-count')).toHaveTextContent('2');
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      6,
      '/api/teacher/classes/class-1',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: true }),
      },
    );

    // 6. Edit class: prefilled fields, hidden initial teachers, syncs with card rotate, and omits unchanged/blank joinCode
    fireEvent.click(screen.getByTestId('edit-class-class-1'));
    expect(screen.getByLabelText('Mã lớp')).toHaveValue('CK1-51');
    expect(screen.getByLabelText('Join Code')).toHaveValue('NEWJ-4567');
    expect(
      screen.getByPlaceholderText('Để trống để giữ nguyên Join Code hiện tại'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Phân công giảng viên ban đầu'),
    ).not.toBeInTheDocument();

    // Rotate while edit form is open -> form input updates and PATCH does not revert joinCode
    fireEvent.click(screen.getByTestId('rotate-join-code-class-1'));
    await waitFor(() => {
      expect(screen.getByLabelText('Join Code')).toHaveValue('ROT8-1111');
    });

    fireEvent.change(screen.getByLabelText('Tên lớp học'), {
      target: { value: 'Tiếng Anh Cơ bản 1 - Đợt 2' },
    });
    fireEvent.click(screen.getByTestId('class-form-submit'));
    await waitFor(() => {
      expect(screen.getByTestId('class-card-class-1')).toHaveTextContent(
        'Tiếng Anh Cơ bản 1 - Đợt 2',
      );
    });
    const editCall1Body = JSON.parse(
      (fetchMock.mock.calls[7][1] as RequestInit).body as string,
    );
    expect(editCall1Body).not.toHaveProperty('joinCode');
    expect(editCall1Body.name).toBe('Tiếng Anh Cơ bản 1 - Đợt 2');

    // Clear joinCode to blank on edit -> omitted from PATCH payload
    fireEvent.click(screen.getByTestId('edit-class-class-1'));
    fireEvent.change(screen.getByLabelText('Join Code'), {
      target: { value: '' },
    });
    fireEvent.change(screen.getByLabelText('Tên lớp học'), {
      target: { value: 'Tiếng Anh Cơ bản 1 - Đợt 3' },
    });
    fireEvent.click(screen.getByTestId('class-form-submit'));
    await waitFor(() => {
      expect(screen.getByTestId('class-card-class-1')).toHaveTextContent(
        'Tiếng Anh Cơ bản 1 - Đợt 3',
      );
    });
    const editCall2Body = JSON.parse(
      (fetchMock.mock.calls[8][1] as RequestInit).body as string,
    );
    expect(editCall2Body).not.toHaveProperty('joinCode');

    expect(fetchMock).toHaveBeenCalledTimes(9);
    expect(mockRefresh).toHaveBeenCalledTimes(9);
  });

  it('validates empty quota and tightened join code rules, maps 409 API & network errors, and allows dismissing error toast', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'CLASS_CODE_TAKEN' }), {
          status: 409,
        }),
      )
      .mockRejectedValueOnce(new Error('Network down'));
    globalThis.fetch = fetchMock as typeof fetch;

    render(
      <AppProviders>
        <TeacherClassesClient
          initialClasses={[makeClass()]}
          courses={COURSES}
          availableTeachers={TEACHERS}
          canManage={true}
        />
      </AppProviders>,
    );

    fireEvent.click(screen.getByTestId('create-class-open-button'));

    // Blank aiDailyQuota does not coerce to 0
    fireEvent.change(screen.getByLabelText('Mã lớp'), {
      target: { value: 'CK1-52' },
    });
    fireEvent.change(screen.getByLabelText('Tên lớp học'), {
      target: { value: 'Tiếng Anh Cơ bản 1 - K52' },
    });
    fireEvent.change(screen.getByLabelText('Hạn mức AI / ngày'), {
      target: { value: '   ' },
    });
    fireEvent.click(screen.getByTestId('class-form-submit'));
    await waitFor(() => {
      expect(screen.getByTestId('classes-feedback-error')).toHaveTextContent(
        'Hạn mức AI / ngày phải là số nguyên từ 0 đến 100.',
      );
    });
    expect(screen.getByLabelText('Hạn mức AI / ngày')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(fetchMock).not.toHaveBeenCalled();

    // Tightened JOIN_CODE_REGEX rejects all-hyphens / leading-trailing hyphens
    fireEvent.change(screen.getByLabelText('Hạn mức AI / ngày'), {
      target: { value: '5' },
    });
    fireEvent.change(screen.getByLabelText('Join Code (tùy chọn)'), {
      target: { value: '----' },
    });
    fireEvent.click(screen.getByTestId('class-form-submit'));
    await waitFor(() => {
      expect(screen.getByTestId('classes-feedback-error')).toHaveTextContent(
        'Join Code phải dài 4–24 ký tự (A–Z, 0–9, -), bắt đầu và kết thúc bằng chữ hoặc số.',
      );
    });
    expect(screen.getByLabelText('Join Code (tùy chọn)')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(fetchMock).not.toHaveBeenCalled();

    // API 409 conflict keeps form open & renders mapped error toast
    fireEvent.change(screen.getByLabelText('Join Code (tùy chọn)'), {
      target: { value: 'CK152-2026' },
    });
    fireEvent.click(screen.getByTestId('class-form-submit'));
    await waitFor(() => {
      expect(screen.getByTestId('classes-feedback-error')).toHaveTextContent(
        'Mã lớp này đã tồn tại. Vui lòng chọn mã lớp khác.',
      );
    });
    expect(screen.getByTestId('class-form-panel')).toBeInTheDocument();

    // Network failure renders generic error and dismiss button hides toast
    fireEvent.click(screen.getByTestId('class-form-submit'));
    await waitFor(() => {
      expect(screen.getByTestId('classes-feedback-error')).toHaveTextContent(
        'Không thể xử lý thao tác lớp học. Vui lòng thử lại.',
      );
    });
    fireEvent.click(screen.getByRole('button', { name: 'Đóng thông báo' }));
    await waitFor(() => {
      expect(
        screen.queryByTestId('classes-feedback-error'),
      ).not.toBeInTheDocument();
    });
  });

  it('copies Join Code when clipboard is available and reports error instead of false success when unavailable', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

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

    fireEvent.click(screen.getByTestId('copy-join-code-class-1'));
    await waitFor(() => {
      expect(screen.getByTestId('copy-join-code-class-1')).toHaveTextContent(
        'Đã sao chép',
      );
    });
    expect(writeTextMock).toHaveBeenCalledWith('ABCD-2345');

    // Missing navigator.clipboard shows error toast rather than false Copied state
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    });
    rerender(
      <AppProviders>
        <TeacherClassesClient
          initialClasses={[makeClass({ id: 'class-2', joinCode: 'SAFE-9999' })]}
          courses={COURSES}
          availableTeachers={[]}
          canManage={false}
        />
      </AppProviders>,
    );
    fireEvent.click(screen.getByTestId('copy-join-code-class-2'));
    await waitFor(() => {
      expect(screen.getByTestId('classes-feedback-error')).toHaveTextContent(
        'Không thể sao chép Join Code vào bộ nhớ tạm. Vui lòng sao chép thủ công.',
      );
    });
    expect(screen.getByTestId('copy-join-code-class-2')).toHaveTextContent(
      'Sao chép',
    );
  });

  it('isolates per-class busy state without mislabeling Rotate button and clears stale pendingTeacherByClass', async () => {
    let resolveFirst!: (value: Response) => void;
    let resolveSecond!: (value: Response) => void;
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            resolveSecond = resolve;
          }),
      );
    globalThis.fetch = fetchMock as typeof fetch;

    const class1 = makeClass();
    const class2 = makeClass({
      id: 'class-2',
      code: 'CH-35',
      name: 'CH35 Class',
      joinCode: 'CH35-1111',
    });

    const { rerender } = render(
      <AppProviders>
        <TeacherClassesClient
          initialClasses={[class1, class2]}
          courses={COURSES}
          availableTeachers={TEACHERS}
          canManage={true}
        />
      </AppProviders>,
    );

    // Trigger toggle-active on class-1: Rotate button must NOT show "Đang xoay..."
    fireEvent.click(screen.getByTestId('toggle-active-class-1'));
    expect(screen.getByTestId('toggle-active-class-1')).toBeDisabled();
    expect(screen.getByTestId('rotate-join-code-class-1')).toBeDisabled();
    expect(screen.getByTestId('rotate-join-code-class-1')).toHaveTextContent(
      'Xoay mã',
    );
    expect(screen.getByTestId('toggle-active-class-2')).not.toBeDisabled();

    // Start action on class-2 while class-1 is pending, then resolve class-1 first
    fireEvent.click(screen.getByTestId('toggle-active-class-2'));
    expect(screen.getByTestId('toggle-active-class-2')).toBeDisabled();

    resolveFirst(
      new Response(
        JSON.stringify({ class: { ...class1, isActive: false } }),
        { status: 200 },
      ),
    );
    await waitFor(() => {
      expect(screen.getByTestId('toggle-active-class-1')).not.toBeDisabled();
    });
    // class-2 must stay disabled until resolveSecond
    expect(screen.getByTestId('toggle-active-class-2')).toBeDisabled();

    resolveSecond(
      new Response(
        JSON.stringify({ class: { ...class2, isActive: false } }),
        { status: 200 },
      ),
    );
    await waitFor(() => {
      expect(screen.getByTestId('toggle-active-class-2')).not.toBeDisabled();
    });

    // Stale pendingTeacherByClass when teacher becomes assigned via initialClasses prop
    const select = screen.getByTestId(
      'assign-teacher-select-class-1',
    ) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: 'teacher-2' } });
    expect(screen.getByTestId('assign-teacher-submit-class-1')).toBeEnabled();

    rerender(
      <AppProviders>
        <TeacherClassesClient
          initialClasses={[
            makeClass({
              teachers: [
                ...class1.teachers,
                {
                  id: 'teacher-2',
                  name: 'Thầy Minh',
                  username: 'teacher_minh',
                  email: 'minh@example.com',
                  assignedAt: '2026-11-30T08:10:00.000Z',
                },
              ],
            }),
          ]}
          courses={COURSES}
          availableTeachers={TEACHERS}
          canManage={true}
        />
      </AppProviders>,
    );
    expect(
      (
        screen.getByTestId(
          'assign-teacher-select-class-1',
        ) as HTMLSelectElement
      ).value,
    ).toBe('');
    expect(screen.getByTestId('assign-teacher-submit-class-1')).toBeDisabled();
  });

  it('supports multi-token & teacher search, course/status filters, clearFilters, empty states, and EN locale switching', () => {
    const class1 = makeClass();
    const class2 = makeClass({
      id: 'class-2',
      courseId: 'course-ch',
      courseSlug: 'ch',
      courseTitleVi: 'CH / CK2 · Tiếng Anh B2 (Cao học)',
      courseTitleEn: "CH / CK2 · English B2 (Master's)",
      code: 'CH-35',
      name: 'Lớp Cao học 35',
      joinCode: 'CH35-2026',
      term: 'HK2 2026',
      isActive: false,
      teachers: [
        {
          id: 'teacher-2',
          name: 'Thầy Minh',
          username: 'teacher_minh',
          email: 'minh@example.com',
          assignedAt: '2026-11-30T08:00:00.000Z',
        },
      ],
    });

    const { rerender } = render(
      <AppProviders>
        <LanguageToggle />
        <TeacherClassesClient
          initialClasses={[class1, class2]}
          courses={COURSES}
          availableTeachers={TEACHERS}
          canManage={true}
        />
      </AppProviders>,
    );

    // Search by teacher name & multi-token query
    const searchInput = screen.getByTestId('classes-search-input');
    fireEvent.change(searchInput, { target: { value: 'Cô Lan' } });
    expect(screen.getByTestId('class-card-class-1')).toBeInTheDocument();
    expect(screen.queryByTestId('class-card-class-2')).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'CH-35 HK2' } });
    expect(screen.getByTestId('class-card-class-2')).toBeInTheDocument();
    expect(screen.queryByTestId('class-card-class-1')).not.toBeInTheDocument();
    fireEvent.change(searchInput, { target: { value: '' } });

    // Course & status filters + clearFilters
    fireEvent.change(screen.getByTestId('classes-course-filter'), {
      target: { value: 'course-ch' },
    });
    expect(screen.getByTestId('class-card-class-2')).toBeInTheDocument();
    expect(screen.queryByTestId('class-card-class-1')).not.toBeInTheDocument();

    fireEvent.change(screen.getByTestId('classes-status-filter'), {
      target: { value: 'active' },
    });
    expect(
      screen.getByText('Không có lớp học khớp bộ lọc'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }));
    expect(screen.getByTestId('class-card-class-1')).toBeInTheDocument();
    expect(screen.getByTestId('class-card-class-2')).toBeInTheDocument();

    // Switch to English locale
    fireEvent.click(screen.getByTestId('language-toggle'));
    expect(
      screen.getByRole('heading', { name: 'Class & Teacher Management' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('class-card-class-1')).toHaveTextContent(
      'General English 1 (CK1)',
    );

    // Empty admin state in English
    rerender(
      <AppProviders>
        <LanguageToggle />
        <TeacherClassesClient
          initialClasses={[]}
          courses={COURSES}
          availableTeachers={TEACHERS}
          canManage={true}
        />
      </AppProviders>,
    );
    expect(screen.getByText('No classes created yet')).toBeInTheDocument();

    // Teacher read-only view in English + empty teacher state
    rerender(
      <AppProviders>
        <LanguageToggle />
        <TeacherClassesClient
          initialClasses={[class1]}
          courses={COURSES}
          availableTeachers={[]}
          canManage={false}
        />
      </AppProviders>,
    );
    expect(screen.getByTestId('teacher-scope-banner')).toHaveTextContent(
      'You are viewing classes assigned to you and can copy Join Codes to share with students.',
    );
    expect(
      screen.queryByTestId('rotate-join-code-class-1'),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId('edit-class-class-1')).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('assign-teacher-select-class-1'),
    ).not.toBeInTheDocument();

    rerender(
      <AppProviders>
        <LanguageToggle />
        <TeacherClassesClient
          initialClasses={[]}
          courses={COURSES}
          availableTeachers={[]}
          canManage={false}
        />
      </AppProviders>,
    );
    expect(screen.getByText('No classes assigned to you')).toBeInTheDocument();
  });
});
