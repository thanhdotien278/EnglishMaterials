import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/components/providers/app-providers';
import { CANONICAL_COURSES } from '@/lib/courses/catalog';
import {
  LEGACY_RESOURCES,
  projectResourcesForViewer,
} from '@/lib/courses/legacy-resources';

const mockGetServerSession = vi.fn();
const mockGetCourses = vi.fn();
const mockGetCourseHubData = vi.fn();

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

vi.mock('@/lib/auth', () => ({
  getServerSession: () => mockGetServerSession(),
}));

vi.mock('@/lib/courses/queries', () => ({
  getCourses: () => mockGetCourses(),
  getCourseHubData: (isAuthenticated: boolean) =>
    mockGetCourseHubData(isAuthenticated),
}));

describe('Home and Courses Server Components', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCourses.mockResolvedValue([...CANONICAL_COURSES]);
    mockGetCourseHubData.mockImplementation(async (isAuthenticated: boolean) => ({
      courses: [...CANONICAL_COURSES],
      resources: projectResourcesForViewer(LEGACY_RESOURCES, isAuthenticated),
    }));
  });

  it('PortalHomePage wires guest vs authenticated sessions, caps diverse featured public resources to 6, and passes stats', async () => {
    const { default: PortalHomePage } = await import('@/app/(portal)/page');

    mockGetServerSession.mockResolvedValueOnce(null);
    const guestTree = await PortalHomePage();
    const { unmount } = render(<AppProviders>{guestTree}</AppProviders>);

    expect(screen.getByTestId('guest-hero')).toBeInTheDocument();
    expect(screen.getByTestId('guest-stats')).toHaveTextContent('6');
    const featuredArticles = screen.getAllByTestId(/^featured-resource-/);
    expect(featuredArticles).toHaveLength(6);
    // Ensures featured selection covers all 4 courses with public items rather than skewing to one course
    expect(screen.getByTestId('featured-resource-ck1-handbook')).toBeInTheDocument();
    expect(screen.getByTestId('featured-resource-ch-handbook')).toBeInTheDocument();
    expect(screen.getByTestId('featured-resource-ielts-library')).toBeInTheDocument();
    expect(screen.getByTestId('featured-resource-vstep-writing')).toBeInTheDocument();
    expect(
      screen.queryByTestId('featured-resource-ck1-u1-lesson'),
    ).not.toBeInTheDocument();
    unmount();

    mockGetServerSession.mockResolvedValueOnce({
      user: {
        id: 'stu-1',
        name: 'Student A',
        username: 'ck1_51_hv01',
        role: 'student',
        mustChangePassword: true,
      },
    });
    const authTree = await PortalHomePage();
    render(<AppProviders>{authTree}</AppProviders>);

    expect(screen.getByTestId('role-dashboard')).toBeInTheDocument();
    expect(
      screen.getByTestId('home-must-change-password-banner'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('dashboard-stats')).toHaveTextContent('37');
    // Class-gated materials never appear in Featured Public Materials even when authenticated
    expect(
      screen.queryByTestId('featured-resource-ck1-u1-lesson'),
    ).not.toBeInTheDocument();
  });

  it('CoursesPage normalizes uppercase/array searchParams, falls back invalid params to all, and gates private URLs by session', async () => {
    const { default: CoursesPage } = await import(
      '@/app/(portal)/courses/page'
    );

    mockGetServerSession.mockResolvedValueOnce(null);
    const validGuestTree = await CoursesPage({
      searchParams: Promise.resolve({
        course: ['CK1', 'ielts'],
        type: ' Mock-Test ',
        q: '  Sport  ',
      }),
    });
    const { unmount } = render(<AppProviders>{validGuestTree}</AppProviders>);

    expect(mockGetCourseHubData).toHaveBeenCalledWith(false);
    expect(screen.getByTestId('courses-guest-banner')).toBeInTheDocument();
    expect(screen.getByTestId('resource-card-ck1-u1-mock')).toBeInTheDocument();
    expect(
      screen.queryByTestId('resource-card-ck1-u2-mock'),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('resource-login-ck1-u1-mock')).toHaveAttribute(
      'href',
      '/login?callbackUrl=%2Fcourses%3Fcourse%3Dck1%26type%3Dmock-test%26q%3DSport',
    );
    unmount();

    mockGetServerSession.mockResolvedValueOnce({
      user: {
        id: 'tea-1',
        name: 'Teacher Demo',
        username: 'teacher_demo',
        role: 'teacher',
        mustChangePassword: false,
      },
    });
    const invalidParamsAuthTree = await CoursesPage({
      searchParams: Promise.resolve({
        course: 'non-existent',
        type: 'bogus',
        q: '',
      }),
    });
    render(<AppProviders>{invalidParamsAuthTree}</AppProviders>);

    expect(mockGetCourseHubData).toHaveBeenCalledWith(true);
    expect(screen.queryByTestId('courses-guest-banner')).not.toBeInTheDocument();
    expect(screen.getByTestId('courses-results-count')).toHaveTextContent('37');
    expect(screen.getByTestId('resource-open-ck1-u1-lesson')).toHaveAttribute(
      'target',
      '_blank',
    );
  });
});
