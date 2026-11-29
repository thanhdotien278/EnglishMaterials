import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CourseHubClient } from '@/components/courses/course-hub-client';
import { HomeClient } from '@/components/home/home-client';
import { AppProviders } from '@/components/providers/app-providers';
import { LanguageToggle } from '@/components/shell/language-toggle';
import {
  CANONICAL_COURSES,
  LEGACY_BASE_URL,
  LEGACY_RESOURCES,
  projectResourcesForViewer,
} from '@/lib/courses/catalog';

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

const COURSES = [...CANONICAL_COURSES];

describe('Role-aware HomeClient and CourseHubClient', () => {
  it('renders guest overview on HomeClient with public/login-required labels and keeps English materials in English across VI/EN toggle', () => {
    const guestResources = projectResourcesForViewer(LEGACY_RESOURCES, false);
    const featured = guestResources.filter((r) => r.isPublic).slice(0, 6);

    render(
      <AppProviders>
        <LanguageToggle />
        <HomeClient
          user={null}
          courses={COURSES}
          featuredPublicResources={featured}
          stats={{
            totalCourses: COURSES.length,
            publicResourcesCount: guestResources.filter((r) => r.isPublic).length,
            totalResourcesCount: guestResources.length,
          }}
        />
      </AppProviders>,
    );

    expect(screen.getByTestId('guest-hero')).toBeInTheDocument();
    expect(screen.queryByTestId('role-dashboard')).not.toBeInTheDocument();

    expect(screen.getByTestId('home-course-ck1')).toHaveTextContent(
      'Yêu cầu đăng nhập',
    );
    expect(screen.getByTestId('home-course-ielts')).toHaveTextContent(
      'Mở công khai',
    );

    const featuredCard = screen.getByTestId('featured-resource-ielts-library');
    const externalLink = featuredCard.querySelector('a');
    expect(externalLink).toHaveAttribute('target', '_blank');
    expect(externalLink).toHaveAttribute('rel', 'noopener noreferrer');
    expect(featuredCard).toHaveTextContent('IELTS Resource Library');

    // Switch to English and verify English resource title stays intact
    fireEvent.click(screen.getByTestId('language-toggle'));
    expect(screen.getByTestId('home-course-ck1')).toHaveTextContent(
      'Login Required',
    );
    expect(screen.getByTestId('home-course-ielts')).toHaveTextContent(
      'Public Access',
    );
    expect(featuredCard).toHaveTextContent('IELTS Resource Library');
  });

  it('renders student dashboard shortcuts and mustChangePassword reminder when authenticated as student', () => {
    const authResources = projectResourcesForViewer(LEGACY_RESOURCES, true);

    render(
      <AppProviders>
        <HomeClient
          user={{
            id: 'stu-1',
            name: 'Nguyen Van An',
            username: 'ck1_51_hv07',
            role: 'student',
            mustChangePassword: true,
          }}
          courses={COURSES}
          featuredPublicResources={authResources.filter((r) => r.isPublic).slice(0, 6)}
          stats={{
            totalCourses: COURSES.length,
            publicResourcesCount: authResources.filter((r) => r.isPublic).length,
            totalResourcesCount: authResources.length,
          }}
        />
      </AppProviders>,
    );

    expect(screen.getByTestId('role-dashboard')).toBeInTheDocument();
    expect(screen.queryByTestId('guest-hero')).not.toBeInTheDocument();
    expect(screen.getByTestId('dashboard-role-badge')).toHaveTextContent(
      'Học viên',
    );
    expect(
      screen.getByTestId('home-must-change-password-banner'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('quick-action-my-results')).toHaveAttribute(
      'href',
      '/my-results',
    );
    expect(screen.getByTestId('quick-action-courses')).toHaveAttribute(
      'href',
      '/courses',
    );
    expect(
      screen.queryByTestId('quick-action-teacher-grading'),
    ).not.toBeInTheDocument();
  });

  it('renders teacher and admin role-specific dashboard shortcuts', () => {
    const authResources = projectResourcesForViewer(LEGACY_RESOURCES, true);
    const featured = authResources.filter((r) => r.isPublic).slice(0, 6);
    const stats = {
      totalCourses: COURSES.length,
      publicResourcesCount: authResources.filter((r) => r.isPublic).length,
      totalResourcesCount: authResources.length,
    };

    const { unmount } = render(
      <AppProviders>
        <HomeClient
          user={{
            id: 'tea-1',
            name: 'Teacher Demo',
            username: 'teacher_demo',
            role: 'teacher',
            mustChangePassword: false,
          }}
          courses={COURSES}
          featuredPublicResources={featured}
          stats={stats}
        />
      </AppProviders>,
    );

    expect(screen.getByTestId('quick-action-teacher-grading')).toHaveAttribute(
      'href',
      '/teacher/grading',
    );
    expect(screen.getByTestId('quick-action-teacher-classes')).toHaveAttribute(
      'href',
      '/teacher/classes',
    );
    expect(screen.queryByTestId('quick-action-admin')).not.toBeInTheDocument();
    unmount();

    render(
      <AppProviders>
        <HomeClient
          user={{
            id: 'adm-1',
            name: 'System Admin',
            username: 'admin',
            role: 'admin',
            mustChangePassword: false,
          }}
          courses={COURSES}
          featuredPublicResources={featured}
          stats={stats}
        />
      </AppProviders>,
    );

    expect(screen.getByTestId('quick-action-admin')).toHaveAttribute(
      'href',
      '/admin',
    );
  });

  it('filters CourseHubClient by course, resource type, keyword, and enforces guest lock vs authenticated new-tab link', () => {
    const guestResources = projectResourcesForViewer(LEGACY_RESOURCES, false);
    const { unmount } = render(
      <AppProviders>
        <CourseHubClient
          courses={COURSES}
          resources={guestResources}
          isAuthenticated={false}
        />
      </AppProviders>,
    );

    expect(screen.getByTestId('courses-guest-banner')).toBeInTheDocument();
    expect(screen.getByTestId('resource-open-ck1-handbook')).toHaveAttribute(
      'target',
      '_blank',
    );
    expect(screen.getByTestId('resource-login-ck1-u1-lesson')).toHaveAttribute(
      'href',
      '/login?callbackUrl=/courses',
    );

    // Filter by course ck1 and type mock-test
    fireEvent.click(screen.getByTestId('course-card-ck1'));
    fireEvent.click(screen.getByTestId('resource-type-filter-mock-test'));
    expect(screen.getByTestId('resource-card-ck1-u1-mock')).toBeInTheDocument();
    expect(
      screen.queryByTestId('resource-card-ielts-library'),
    ).not.toBeInTheDocument();

    // Search narrowing to Sport & Fitness
    const searchInput = screen.getByTestId('course-search-input');
    fireEvent.change(searchInput, { target: { value: 'Sport & Fitness' } });
    expect(screen.getByTestId('resource-card-ck1-u1-mock')).toBeInTheDocument();
    expect(
      screen.queryByTestId('resource-card-ck1-u2-mock'),
    ).not.toBeInTheDocument();

    // Empty state + clear filters
    fireEvent.change(searchInput, { target: { value: 'zzzz-no-match' } });
    expect(screen.getByRole('status')).toHaveTextContent(
      'Không tìm thấy tài nguyên phù hợp',
    );
    fireEvent.click(screen.getByTestId('clear-course-filters'));
    expect(
      screen.getByTestId('resource-card-ielts-library'),
    ).toBeInTheDocument();
    unmount();

    // Authenticated view unlocks class-gated resources in new tab
    const authResources = projectResourcesForViewer(LEGACY_RESOURCES, true);
    render(
      <AppProviders>
        <CourseHubClient
          courses={COURSES}
          resources={authResources}
          isAuthenticated={true}
        />
      </AppProviders>,
    );

    expect(screen.queryByTestId('courses-guest-banner')).not.toBeInTheDocument();
    const openLink = screen.getByTestId('resource-open-ck1-u1-lesson');
    expect(openLink).toHaveAttribute('target', '_blank');
    expect(openLink).toHaveAttribute('rel', 'noopener noreferrer');
    expect(openLink).toHaveAttribute(
      'href',
      `${LEGACY_BASE_URL}/B1-Unit-1-sport-fitness-en/`,
    );
  });
});
