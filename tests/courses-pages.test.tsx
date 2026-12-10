import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/components/providers/app-providers';
import type { AppSession } from '@/lib/auth';
import { CANONICAL_COURSES } from '@/lib/courses/catalog';
import {
  LEGACY_RESOURCES,
  projectResourcesForViewer,
} from '@/lib/courses/legacy-resources';

const mockGetServerSession = vi.fn();
const mockGetCourses = vi.fn();
const mockGetCourseHubData = vi.fn();
const mockListEnrollmentsForUser = vi.fn();
const mockListClassesForUser = vi.fn();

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

vi.mock('@/lib/classes/enrollments', () => ({
  listEnrollmentsForUser: (...args: unknown[]) =>
    mockListEnrollmentsForUser(...args),
}));

vi.mock('@/lib/classes/queries', () => ({
  listClassesForUser: (...args: unknown[]) => mockListClassesForUser(...args),
}));

vi.mock('@/lib/courses/queries', () => ({
  getCourses: () => mockGetCourses(),
  getCourseHubData: (viewer: unknown) => mockGetCourseHubData(viewer),
}));

describe('Home and Courses Server Components', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCourses.mockResolvedValue([...CANONICAL_COURSES]);
    mockListEnrollmentsForUser.mockResolvedValue([]);
    mockListClassesForUser.mockResolvedValue({ status: 'ok', classes: [] });
    mockGetCourseHubData.mockImplementation(async (viewer: unknown) => {
      if (!viewer) {
        return {
          courses: [...CANONICAL_COURSES],
          resources: projectResourcesForViewer(LEGACY_RESOURCES, false),
          viewerRole: 'guest',
        };
      }
      if (typeof viewer === 'boolean') {
        return {
          courses: [...CANONICAL_COURSES],
          resources: projectResourcesForViewer(LEGACY_RESOURCES, viewer),
          viewerRole: viewer ? 'admin' : 'guest',
        };
      }
      const session = viewer as AppSession;
      if (session.user.role === 'admin') {
        return {
          courses: [...CANONICAL_COURSES],
          resources: projectResourcesForViewer(LEGACY_RESOURCES, {
            role: 'admin',
          }),
          viewerRole: 'admin',
        };
      }
      if (session.user.role === 'teacher') {
        const res = await mockListClassesForUser({
          id: session.user.id,
          role: 'teacher',
        });
        const slugs =
          res?.status === 'ok'
            ? (res.classes as Array<{ courseSlug: string }>).map(
                (c) => c.courseSlug,
              )
            : [];
        return {
          courses: [...CANONICAL_COURSES],
          resources: projectResourcesForViewer(LEGACY_RESOURCES, {
            role: 'teacher',
            accessibleCourseSlugs: slugs,
          }),
          viewerRole: 'teacher',
        };
      }
      const enrollments = (await mockListEnrollmentsForUser(
        session.user.id,
      )) as Array<{ courseSlug: string }>;
      return {
        courses: [...CANONICAL_COURSES],
        resources: projectResourcesForViewer(LEGACY_RESOURCES, {
          role: 'student',
          accessibleCourseSlugs: enrollments.map((e) => e.courseSlug),
        }),
        viewerRole: 'student',
      };
    });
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
    expect(
      screen.getByTestId('featured-resource-ck1-handbook'),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId('featured-resource-ch-handbook'),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId('featured-resource-ielts-library'),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId('featured-resource-vstep-writing'),
    ).toBeInTheDocument();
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
    expect(screen.getByTestId('dashboard-stats')).toHaveTextContent(
      String(LEGACY_RESOURCES.length),
    );
    // Class-gated materials never appear in Featured Public Materials even when authenticated
    expect(
      screen.queryByTestId('featured-resource-ck1-u1-lesson'),
    ).not.toBeInTheDocument();
  });

  it('CoursesPage normalizes uppercase/array searchParams, falls back invalid params to all, and gates private URLs by session', async () => {
    const { default: CoursesPage } =
      await import('@/app/(portal)/courses/page');

    mockGetServerSession.mockResolvedValueOnce(null);
    const validGuestTree = await CoursesPage({
      searchParams: Promise.resolve({
        course: ['CK1', 'ielts'],
        type: ' Mock-Test ',
        q: '  Sport  ',
      }),
    });
    const { unmount } = render(<AppProviders>{validGuestTree}</AppProviders>);

    expect(mockGetCourseHubData).toHaveBeenCalledWith(null);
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

    const ck1StudentSession = {
      user: {
        id: 'stu-1',
        name: 'Student CK1',
        username: 'ck1_51_hv01',
        role: 'student',
        mustChangePassword: false,
      },
    };
    mockGetServerSession.mockResolvedValueOnce(ck1StudentSession);
    mockListEnrollmentsForUser.mockResolvedValueOnce([
      { courseSlug: 'ck1', status: 'active' },
    ]);
    const studentScopedTree = await CoursesPage({
      searchParams: Promise.resolve({
        course: 'non-existent',
        type: 'bogus',
        q: '',
      }),
    });
    render(<AppProviders>{studentScopedTree}</AppProviders>);

    expect(mockGetCourseHubData).toHaveBeenCalledWith(ck1StudentSession);
    expect(
      screen.queryByTestId('courses-guest-banner'),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('courses-results-count')).toHaveTextContent(
      String(LEGACY_RESOURCES.length),
    );
    expect(screen.getByTestId('resource-open-ck1-u1-lesson')).toHaveAttribute(
      'target',
      '_blank',
    );
    expect(screen.getByTestId('resource-open-ck1-u1-lesson')).toHaveAttribute(
      'href',
      '/courses/open/ck1-u1-lesson',
    );
    expect(screen.getByTestId('course-card-ch')).toHaveTextContent(
      'Cần tham gia lớp',
    );
    expect(screen.getByTestId('course-join-ch')).toHaveAttribute(
      'href',
      '/profile#join-class',
    );
    expect(screen.getByTestId('resource-join-ch-u1-lesson')).toHaveAttribute(
      'href',
      '/profile#join-class',
    );
  });
});
