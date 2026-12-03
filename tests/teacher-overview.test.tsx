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

describe('TeacherOverviewPage (/teacher)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    mockHeadersGet.mockReturnValue(null);
  });

  it('redirects unauthenticated guests to /login?callbackUrl=%2Fteacher', async () => {
    const { default: TeacherOverviewPage } = await import(
      '@/app/(portal)/teacher/page'
    );
    mockGetServerSession.mockResolvedValueOnce(null);

    await expect(TeacherOverviewPage()).rejects.toThrow(
      'NEXT_REDIRECT:/login?callbackUrl=%2Fteacher',
    );
  });

  it('renders 403 ForbiddenView for student users', async () => {
    const { default: TeacherOverviewPage } = await import(
      '@/app/(portal)/teacher/page'
    );
    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));

    const view = await TeacherOverviewPage();
    render(<AppProviders>{view}</AppProviders>);

    expect(screen.getByTestId('forbidden-view')).toBeInTheDocument();
    expect(screen.queryByTestId('teacher-overview')).not.toBeInTheDocument();
  });

  it('renders bilingual quick-action navigation cards for teacher users', async () => {
    const { default: TeacherOverviewPage } = await import(
      '@/app/(portal)/teacher/page'
    );

    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    const viView = await TeacherOverviewPage();
    const { unmount } = render(<AppProviders>{viView}</AppProviders>);

    expect(screen.getByTestId('teacher-overview')).toBeInTheDocument();
    expect(screen.getByTestId('teacher-card-classes')).toHaveAttribute(
      'href',
      '/teacher/classes',
    );
    expect(screen.getByTestId('teacher-card-grading')).toHaveAttribute(
      'href',
      '/teacher/grading',
    );
    expect(screen.getByTestId('teacher-card-reports')).toHaveAttribute(
      'href',
      '/teacher/reports',
    );
    expect(screen.getByText('Cổng Giảng viên')).toBeInTheDocument();
    expect(screen.getByText('Quản lý lớp học')).toBeInTheDocument();
    expect(screen.getByText('Hàng đợi chấm bài')).toBeInTheDocument();
    expect(screen.getByText('Báo cáo & Lỗi phổ biến')).toBeInTheDocument();
    unmount();

    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    const enView = await TeacherOverviewPage();
    render(<AppProviders>{enView}</AppProviders>);

    await waitFor(() => {
      expect(screen.getByText('Teacher Portal')).toBeInTheDocument();
    });
    expect(screen.getByText('Class Management')).toBeInTheDocument();
    expect(screen.getByText('Grading Queue')).toBeInTheDocument();
    expect(
      screen.getByText('Class Reports & Common Mistakes'),
    ).toBeInTheDocument();
  });

  it('allows admin users and renders all three teacher workspace links', async () => {
    const { default: TeacherOverviewPage } = await import(
      '@/app/(portal)/teacher/page'
    );
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));

    const view = await TeacherOverviewPage();
    render(<AppProviders>{view}</AppProviders>);

    expect(screen.getByTestId('teacher-overview')).toBeInTheDocument();
    expect(screen.getByTestId('teacher-card-classes')).toHaveAttribute(
      'href',
      '/teacher/classes',
    );
    expect(screen.getByTestId('teacher-card-grading')).toHaveAttribute(
      'href',
      '/teacher/grading',
    );
    expect(screen.getByTestId('teacher-card-reports')).toHaveAttribute(
      'href',
      '/teacher/reports',
    );
  });
});
