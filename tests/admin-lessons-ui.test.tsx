import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminLessonsClient } from '@/components/admin/admin-lessons-client';
import { AppProviders } from '@/components/providers/app-providers';
import { CANONICAL_COURSES } from '@/lib/courses/catalog';
import type {
  LessonAccessClassOption,
  LessonAccessStudentOption,
  LessonRecord,
} from '@/lib/lessons/queries';

const mockRouterRefresh = vi.fn();
const mockFetch = vi.fn();
const mockRequirePageAccess = vi.fn();
const mockListLessonsForAdmin = vi.fn();
const mockListLessonAccessOptions = vi.fn();
const mockGetCourses = vi.fn();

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

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: mockRouterRefresh,
  }),
  usePathname: () => '/admin/lessons',
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/lib/rbac', () => ({
  requirePageAccess: (opts: unknown) => mockRequirePageAccess(opts),
}));

vi.mock('@/lib/lessons/queries', () => ({
  listLessonsForAdmin: () => mockListLessonsForAdmin(),
  listLessonAccessOptions: () => mockListLessonAccessOptions(),
}));

vi.mock('@/lib/courses/queries', () => ({
  getCourses: () => mockGetCourses(),
}));

const SAMPLE_COURSES = [...CANONICAL_COURSES];

const SAMPLE_CLASSES: LessonAccessClassOption[] = [
  {
    id: 'class-ck1-vip',
    code: 'CK1-VIP',
    name: 'CK1 VIP Cohort',
    courseId: 'course-ck1',
    courseSlug: 'ck1',
    isActive: true,
  },
];

const SAMPLE_STUDENTS: LessonAccessStudentOption[] = [
  {
    id: 'stu-active-1',
    name: 'Nguyen Van A',
    username: 'demo_student',
    email: 'student@example.com',
    studentCode: 'HV01',
    classIds: ['class-ck1-vip'],
  },
];

const SAMPLE_LESSONS: LessonRecord[] = [
  {
    id: 'les-writing-public',
    courseId: 'course-writing',
    courseSlug: 'writing',
    slug: 'vstep-writing-guide',
    type: 'guide',
    title: 'VSTEP Writing Guide',
    description: 'Public writing guide',
    unit: 'Guide',
    url: '/writing/guides/vstep-writing',
    accessScope: 'public',
    allowedCourseSlugs: [],
    allowedClassIds: [],
    allowedUserIds: [],
    sortOrder: 1,
    isActive: true,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'les-ck1-restricted',
    courseId: 'course-ck1',
    courseSlug: 'ck1',
    slug: 'ck1-restricted-pack',
    type: 'mock-test',
    title: 'CK1 Restricted Pack',
    description: 'Restricted mock pack',
    unit: 'Unit 1',
    url: 'https://resources.example.com/ck1-restricted-pack/',
    accessScope: 'restricted',
    allowedCourseSlugs: ['ch'],
    allowedClassIds: ['class-ck1-vip'],
    allowedUserIds: ['stu-active-1', 'stu-inactive-legacy'],
    sortOrder: 5,
    isActive: true,
    createdAt: '2026-12-02T00:00:00.000Z',
    updatedAt: '2026-12-02T00:00:00.000Z',
  },
];

describe('AdminLessonsPage and AdminLessonsClient UI workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', mockFetch);
    mockGetCourses.mockResolvedValue(SAMPLE_COURSES);
    mockListLessonsForAdmin.mockResolvedValue({
      status: 'ok',
      lessons: SAMPLE_LESSONS,
    });
    mockListLessonAccessOptions.mockResolvedValue({
      status: 'ok',
      classes: SAMPLE_CLASSES,
      students: SAMPLE_STUDENTS,
    });
  });

  it('AdminLessonsPage enforces admin RBAC, handles partial DB/accessOptions errors, and renders client for admin', async () => {
    const { default: AdminLessonsPage } =
      await import('@/app/(portal)/admin/lessons/page');

    mockRequirePageAccess.mockResolvedValueOnce({ ok: false });
    const forbiddenTree = await AdminLessonsPage();
    const { unmount: unmountForbidden } = render(
      <AppProviders>{forbiddenTree}</AppProviders>,
    );
    expect(mockRequirePageAccess).toHaveBeenCalledWith({
      callbackUrl: '/admin/lessons',
      allowedRoles: ['admin'],
    });
    expect(screen.getByTestId('forbidden-view')).toBeInTheDocument();
    unmountForbidden();

    mockRequirePageAccess.mockResolvedValueOnce({
      ok: true,
      session: { user: { id: 'adm-1', role: 'admin' } },
    });
    mockListLessonsForAdmin.mockResolvedValueOnce({ status: 'error' });
    const lessonsErrTree = await AdminLessonsPage();
    const { unmount: unmountErr1 } = render(
      <AppProviders>{lessonsErrTree}</AppProviders>,
    );
    expect(screen.queryByTestId('admin-lessons-page')).not.toBeInTheDocument();
    unmountErr1();

    mockRequirePageAccess.mockResolvedValueOnce({
      ok: true,
      session: { user: { id: 'adm-1', role: 'admin' } },
    });
    mockListLessonAccessOptions.mockResolvedValueOnce({ status: 'error' });
    const accessErrTree = await AdminLessonsPage();
    const { unmount: unmountErr2 } = render(
      <AppProviders>{accessErrTree}</AppProviders>,
    );
    expect(screen.queryByTestId('admin-lessons-page')).not.toBeInTheDocument();
    unmountErr2();

    mockRequirePageAccess.mockResolvedValueOnce({
      ok: true,
      session: { user: { id: 'adm-1', role: 'admin' } },
    });
    const okTree = await AdminLessonsPage();
    render(<AppProviders>{okTree}</AppProviders>);
    expect(screen.getByTestId('admin-lessons-page')).toBeInTheDocument();
    expect(screen.getByTestId('lessons-stat-total')).toHaveTextContent('2');
  });

  it('filters lessons, renders studentById badges, hides allowedCourseSlugs on restricted rows, and syncs initialLessons prop changes', () => {
    const { rerender } = render(
      <AppProviders>
        <AdminLessonsClient
          initialLessons={SAMPLE_LESSONS}
          courses={SAMPLE_COURSES}
          classes={SAMPLE_CLASSES}
          students={SAMPLE_STUDENTS}
        />
      </AppProviders>,
    );

    const restrictedRow = screen.getByTestId(
      'admin-lesson-row-les-ck1-restricted',
    );
    expect(restrictedRow).toHaveTextContent('Nguyen Van A (@demo_student)');
    expect(restrictedRow).toHaveTextContent('CK1-VIP');
    // Restricted lesson must not display stale linked-course badge ('CH')
    expect(restrictedRow).not.toHaveTextContent(/\bCH\b/);

    fireEvent.change(screen.getByTestId('lessons-filter-course'), {
      target: { value: 'writing' },
    });
    expect(
      screen.getByTestId('admin-lesson-row-les-writing-public'),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId('admin-lesson-row-les-ck1-restricted'),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('lessons-clear-filters'));
    expect(
      screen.getByTestId('admin-lesson-row-les-ck1-restricted'),
    ).toBeInTheDocument();

    // Re-rendering with updated initialLessons (e.g. after router.refresh()) syncs lessonList
    rerender(
      <AppProviders>
        <AdminLessonsClient
          initialLessons={[SAMPLE_LESSONS[0]!]}
          courses={SAMPLE_COURSES}
          classes={SAMPLE_CLASSES}
          students={SAMPLE_STUDENTS}
        />
      </AppProviders>,
    );
    expect(screen.getByTestId('lessons-stat-total')).toHaveTextContent('1');
  });

  it('validates form inputs, surfaces API VALIDATION_ERROR issues[0].message, sends clean create/edit/toggle/delete payloads, and sorts created rows', async () => {
    render(
      <AppProviders>
        <AdminLessonsClient
          initialLessons={SAMPLE_LESSONS}
          courses={SAMPLE_COURSES}
          classes={SAMPLE_CLASSES}
          students={SAMPLE_STUDENTS}
        />
      </AppProviders>,
    );

    // Open create form -> client validation catches sortOrder > 10000
    fireEvent.click(screen.getByTestId('lesson-create-open'));
    fireEvent.change(screen.getByTestId('lesson-form-title'), {
      target: { value: 'CK1 New Unit' },
    });
    fireEvent.change(screen.getByTestId('lesson-form-url'), {
      target: { value: 'https://docs.example.org/ck1-new-unit' },
    });
    fireEvent.change(screen.getByTestId('lesson-form-sort-order'), {
      target: { value: '10001' },
    });
    fireEvent.submit(screen.getByTestId('lesson-form-submit').closest('form')!);
    expect(screen.getByTestId('lesson-form-error')).toHaveTextContent(
      '0 đến 10000',
    );
    expect(mockFetch).not.toHaveBeenCalled();

    // Fix sortOrder, test self-referential /courses/open URLs are rejected client-side without fetch
    fireEvent.change(screen.getByTestId('lesson-form-sort-order'), {
      target: { value: '2' },
    });
    for (const loopUrl of [
      '/courses/open/les-loop',
      '/courses/%6fpen/les-loop',
    ]) {
      fireEvent.change(screen.getByTestId('lesson-form-url'), {
        target: { value: loopUrl },
      });
      fireEvent.submit(
        screen.getByTestId('lesson-form-submit').closest('form')!,
      );
      expect(screen.getByTestId('lesson-form-error')).toBeInTheDocument();
      expect(mockFetch).not.toHaveBeenCalled();
    }

    // Restore valid URL, set public scope with pre-checked grants -> API returns 400 VALIDATION_ERROR
    fireEvent.change(screen.getByTestId('lesson-form-url'), {
      target: { value: 'https://docs.example.org/ck1-new-unit' },
    });
    fireEvent.change(screen.getByTestId('lesson-form-access-scope'), {
      target: { value: 'public' },
    });

    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: 'VALIDATION_ERROR',
          issues: [{ path: 'slug', message: 'INVALID_SLUG' }],
        }),
        { status: 400 },
      ),
    );
    fireEvent.submit(screen.getByTestId('lesson-form-submit').closest('form')!);
    await waitFor(() => {
      expect(screen.getByTestId('lesson-form-error')).toHaveTextContent(
        'Slug không hợp lệ',
      );
    });

    // Successful create -> sorts CK1 row before Writing row (course sortOrder 1 < 5)
    const createdLesson: LessonRecord = {
      id: 'les-created',
      courseId: 'course-ck1',
      courseSlug: 'ck1',
      slug: 'ck1-new-unit',
      type: 'lesson',
      title: 'CK1 New Unit',
      description: '',
      unit: null,
      url: 'https://docs.example.org/ck1-new-unit',
      accessScope: 'public',
      allowedCourseSlugs: [],
      allowedClassIds: [],
      allowedUserIds: [],
      sortOrder: 2,
      isActive: true,
      createdAt: '2026-12-03T00:00:00.000Z',
      updatedAt: '2026-12-03T00:00:00.000Z',
    };
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ lesson: createdLesson }), { status: 201 }),
    );
    fireEvent.submit(screen.getByTestId('lesson-form-submit').closest('form')!);
    await waitFor(() => {
      expect(
        screen.getByTestId('admin-lesson-row-les-created'),
      ).toBeInTheDocument();
    });
    expect(mockFetch).toHaveBeenLastCalledWith(
      '/api/admin/lessons',
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('"allowedClassIds":[]'),
      }),
    );

    const rowTestIds = screen
      .getAllByTestId(/^admin-lesson-row-/)
      .map((el) => el.getAttribute('data-testid'));
    expect(rowTestIds).toEqual([
      'admin-lesson-row-les-created',
      'admin-lesson-row-les-ck1-restricted',
      'admin-lesson-row-les-writing-public',
    ]);

    // Edit restricted row: shows hidden/inactive user ID and allows unchecking it
    fireEvent.click(screen.getByTestId('lesson-edit-les-ck1-restricted'));
    const hiddenCheckbox = screen
      .getByTestId('lesson-grant-hidden-student-stu-inactive-legacy')
      .querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(hiddenCheckbox.checked).toBe(true);
    fireEvent.click(hiddenCheckbox);

    // Toggle active while edit form is open -> syncs isActive checkbox in form
    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          lesson: { ...SAMPLE_LESSONS[1]!, isActive: false },
        }),
        { status: 200 },
      ),
    );
    fireEvent.click(screen.getByTestId('lesson-toggle-les-ck1-restricted'));
    await waitFor(() => {
      expect(
        (screen.getByTestId('lesson-form-active') as HTMLInputElement).checked,
      ).toBe(false);
    });

    // Save edit -> sends PATCH and strips allowedCourseSlugs under restricted scope
    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          lesson: {
            ...SAMPLE_LESSONS[1]!,
            isActive: false,
            allowedCourseSlugs: [],
            allowedUserIds: ['stu-active-1'],
          },
        }),
        { status: 200 },
      ),
    );
    fireEvent.submit(screen.getByTestId('lesson-form-submit').closest('form')!);
    await waitFor(() => {
      expect(screen.queryByTestId('lesson-form-panel')).not.toBeInTheDocument();
    });
    const lastPatchCall = mockFetch.mock.calls.at(-1);
    expect(lastPatchCall?.[0]).toBe('/api/admin/lessons/les-ck1-restricted');
    expect(JSON.parse(String(lastPatchCall?.[1]?.body))).toMatchObject({
      allowedCourseSlugs: [],
      allowedUserIds: ['stu-active-1'],
    });

    // Two-step inline delete confirmation + closes edit form if same lesson deleted
    fireEvent.click(screen.getByTestId('lesson-edit-les-created'));
    expect(screen.getByTestId('lesson-form-panel')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('lesson-delete-les-created'));
    expect(
      screen.getByTestId('lesson-delete-confirm-box-les-created'),
    ).toBeInTheDocument();
    expect(mockFetch.mock.calls.some((c) => c[1]?.method === 'DELETE')).toBe(
      false,
    );

    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ deletedId: 'les-created' }), {
        status: 200,
      }),
    );
    fireEvent.click(screen.getByTestId('lesson-delete-confirm-les-created'));
    await waitFor(() => {
      expect(
        screen.queryByTestId('admin-lesson-row-les-created'),
      ).not.toBeInTheDocument();
    });
    expect(screen.queryByTestId('lesson-form-panel')).not.toBeInTheDocument();
  });

  it('LessonBulkImportDialog gates invalid rows, rejects oversized files, keeps grants for per-row restricted overrides, displays API issues, and refreshes parent list', async () => {
    render(
      <AppProviders>
        <AdminLessonsClient
          initialLessons={SAMPLE_LESSONS}
          courses={SAMPLE_COURSES}
          classes={SAMPLE_CLASSES}
          students={SAMPLE_STUDENTS}
        />
      </AppProviders>,
    );

    fireEvent.click(screen.getByTestId('lesson-bulk-import-open'));
    expect(screen.getByTestId('lesson-bulk-confirm')).toBeDisabled();

    // Oversized file rejected before reading contents
    const hugeFile = new File(['x'], 'huge.csv', { type: 'text/csv' });
    Object.defineProperty(hugeFile, 'size', { value: 300_000 });
    fireEvent.change(screen.getByTestId('lesson-bulk-file-input'), {
      target: { files: [hugeFile] },
    });
    await waitFor(() => {
      expect(screen.getByTestId('lesson-bulk-api-error')).toBeInTheDocument();
    });

    // Invalid URL disables confirm button and renders row error
    fireEvent.change(screen.getByTestId('lesson-bulk-textarea'), {
      target: { value: 'Bad Link | javascript:alert(1)' },
    });
    expect(screen.getByTestId('bulk-row-error-1')).toBeInTheDocument();
    expect(screen.getByTestId('lesson-bulk-confirm')).toBeDisabled();

    // Default scope = public, but row overrides scope -> restricted: grant picker appears and sends selected class ID
    fireEvent.change(screen.getByTestId('bulk-default-scope'), {
      target: { value: 'public' },
    });
    fireEvent.change(screen.getByTestId('lesson-bulk-textarea'), {
      target: {
        value:
          'Restricted Bulk | https://docs.example.org/bulk-restricted | Unit 9 | ck1 | lesson | restricted',
      },
    });
    const classCheckbox = screen
      .getByTestId('lesson-bulk-import-dialog')
      .querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(classCheckbox).not.toBeNull();
    fireEvent.click(classCheckbox);

    // API 400 VALIDATION_ERROR surfaces issues[0].message
    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: 'VALIDATION_ERROR',
          issues: [{ path: 'defaultCourseSlug', message: 'INVALID_COURSE' }],
        }),
        { status: 400 },
      ),
    );
    fireEvent.click(screen.getByTestId('lesson-bulk-confirm'));
    await waitFor(() => {
      expect(screen.getByTestId('lesson-bulk-api-error')).toHaveTextContent(
        'Không tìm thấy khóa học',
      );
    });

    // Successful import refreshes parent lesson list via GET /api/admin/lessons
    const refreshedLesson: LessonRecord = {
      ...SAMPLE_LESSONS[0]!,
      id: 'les-bulk-imported',
      slug: 'bulk-restricted',
      title: 'Restricted Bulk',
    };
    mockFetch
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            import: {
              totalParsed: 1,
              createdCount: 1,
              updatedCount: 0,
              skippedCount: 0,
              lessons: [refreshedLesson],
            },
          }),
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            lessons: [...SAMPLE_LESSONS, refreshedLesson],
          }),
          { status: 200 },
        ),
      );

    fireEvent.click(screen.getByTestId('lesson-bulk-confirm'));
    await waitFor(() => {
      expect(screen.getByTestId('lesson-bulk-result')).toBeInTheDocument();
    });
    expect(screen.getByTestId('lesson-bulk-created-count')).toHaveTextContent(
      '1',
    );
    expect(
      JSON.parse(String(mockFetch.mock.calls[1]?.[1]?.body)),
    ).toMatchObject({
      defaultClassIds: ['class-ck1-vip'],
    });
    await waitFor(() => {
      expect(
        screen.getByTestId('admin-lesson-row-les-bulk-imported'),
      ).toBeInTheDocument();
    });
  });
});
