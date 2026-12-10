import { render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/components/providers/app-providers';
import type { AppSession } from '@/lib/auth';
import { LOCALE_STORAGE_KEY } from '@/lib/i18n/messages';
import type { UserRole } from '@/lib/navigation';

const mockGetServerSession = vi.fn<() => Promise<AppSession | null>>();
const mockHeadersGet = vi.fn<(name: string) => string | null>();
const mockRedirect = vi.fn((url: string): never => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});

vi.mock('@/lib/auth', () => ({
  getServerSession: () => mockGetServerSession(),
}));

vi.mock('next/headers', () => ({
  headers: async () => ({
    get: (name: string) => mockHeadersGet(name),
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

function makeSession(role: Exclude<UserRole, 'guest'>): AppSession {
  return {
    user: {
      id: `${role}-1`,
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

describe('AdminOverviewPage (/admin)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    mockHeadersGet.mockReturnValue(null);
  });

  it('redirects unauthenticated guests to /login?callbackUrl=%2Fadmin', async () => {
    const { default: AdminOverviewPage } =
      await import('@/app/(portal)/admin/page');
    mockGetServerSession.mockResolvedValueOnce(null);

    await expect(AdminOverviewPage()).rejects.toThrow(
      'NEXT_REDIRECT:/login?callbackUrl=%2Fadmin',
    );
  });

  it('renders 403 ForbiddenView for student and teacher users', async () => {
    const { default: AdminOverviewPage } =
      await import('@/app/(portal)/admin/page');

    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    const studentView = await AdminOverviewPage();
    const { unmount: unmountStudent } = render(
      <AppProviders>{studentView}</AppProviders>,
    );
    expect(screen.getByTestId('forbidden-view')).toBeInTheDocument();
    expect(screen.queryByTestId('admin-overview')).not.toBeInTheDocument();
    unmountStudent();

    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    const teacherView = await AdminOverviewPage();
    render(<AppProviders>{teacherView}</AppProviders>);
    expect(screen.getByTestId('forbidden-view')).toBeInTheDocument();
    expect(screen.queryByTestId('admin-overview')).not.toBeInTheDocument();
  });

  it('renders bilingual navigation cards for admin users', async () => {
    const { default: AdminOverviewPage } =
      await import('@/app/(portal)/admin/page');

    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const viView = await AdminOverviewPage();
    const { unmount } = render(<AppProviders>{viView}</AppProviders>);

    expect(screen.getByTestId('admin-overview')).toBeInTheDocument();
    expect(screen.getByTestId('admin-card-lessons')).toHaveAttribute(
      'href',
      '/admin/lessons',
    );
    expect(screen.getByTestId('admin-card-settings')).toHaveAttribute(
      'href',
      '/admin/settings',
    );
    expect(screen.getByTestId('admin-card-classes')).toHaveAttribute(
      'href',
      '/teacher/classes',
    );
    expect(screen.getByTestId('admin-card-grading')).toHaveAttribute(
      'href',
      '/teacher/grading',
    );
    expect(screen.getByTestId('admin-card-reports')).toHaveAttribute(
      'href',
      '/teacher/reports',
    );
    expect(screen.getByTestId('admin-card-courses')).toHaveAttribute(
      'href',
      '/courses',
    );
    expect(screen.getByTestId('admin-card-profile')).toHaveAttribute(
      'href',
      '/profile',
    );

    expect(
      screen.getByRole('heading', { name: 'Quản trị hệ thống' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Quản lý lớp học')).toBeInTheDocument();
    expect(screen.getByText('Cài đặt hệ thống')).toBeInTheDocument();
    expect(screen.getByText('Hàng đợi chấm bài')).toBeInTheDocument();
    expect(screen.getByText('Báo cáo & Lỗi phổ biến')).toBeInTheDocument();
    expect(screen.getByText('Kho khóa học (Course Hub)')).toBeInTheDocument();
    expect(screen.getByText('Hồ sơ & Tham gia lớp')).toBeInTheDocument();
    unmount();

    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const enView = await AdminOverviewPage();
    render(<AppProviders>{enView}</AppProviders>);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'System Administration' }),
      ).toBeInTheDocument();
    });
    expect(screen.getByText('Class Management')).toBeInTheDocument();
    expect(screen.getByText('System Settings')).toBeInTheDocument();
    expect(screen.getByText('Grading Queue')).toBeInTheDocument();
    expect(
      screen.getByText('Class Reports & Common Mistakes'),
    ).toBeInTheDocument();
    expect(screen.getByText('Course Hub')).toBeInTheDocument();
    expect(screen.getByText('Profile & Class Settings')).toBeInTheDocument();
  });
});
