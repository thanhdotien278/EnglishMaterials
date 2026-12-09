import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CourseHubClient } from '@/components/courses/course-hub-client';
import { HomeClient } from '@/components/home/home-client';
import { AppProviders } from '@/components/providers/app-providers';
import { LanguageToggle } from '@/components/shell/language-toggle';
import { CANONICAL_COURSES } from '@/lib/courses/catalog';
import {
  LEGACY_BASE_URL,
  LEGACY_RESOURCES,
  projectResourcesForViewer,
} from '@/lib/courses/legacy-resources';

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
  it('renders guest overview on HomeClient with public/login-required labels, distinct aria-labels, and English preservation', () => {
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
            publicResourcesCount: guestResources.filter((r) => r.isPublic)
              .length,
            totalResourcesCount: guestResources.length,
          }}
        />
      </AppProviders>,
    );

    expect(screen.getByTestId('guest-hero')).toBeInTheDocument();
    expect(screen.getByTestId('guest-stats')).toBeInTheDocument();
    expect(screen.queryByTestId('role-dashboard')).not.toBeInTheDocument();

    expect(screen.getByTestId('home-course-ck1')).toHaveTextContent(
      'Yêu cầu đăng nhập',
    );
    expect(screen.getByTestId('home-course-ielts')).toHaveTextContent(
      'Mở công khai',
    );
    expect(
      screen.getByText(/Khách chưa đăng nhập có thể mở trực tiếp/),
    ).toBeInTheDocument();

    const featuredCard = screen.getByTestId('featured-resource-ielts-library');
    const externalLink = featuredCard.querySelector('a');
    expect(externalLink).toHaveAttribute('target', '_blank');
    expect(externalLink).toHaveAttribute('rel', 'noopener noreferrer');
    expect(externalLink).toHaveAttribute(
      'aria-label',
      expect.stringContaining('IELTS Resource Library'),
    );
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

  it('renders student dashboard shortcuts, stats strip, authenticated subtitle, and mustChangePassword reminder', () => {
    const authResources = projectResourcesForViewer(LEGACY_RESOURCES, {
      role: 'student',
      accessibleCourseSlugs: ['ck1'],
    });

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
          featuredPublicResources={authResources
            .filter((r) => r.isPublic)
            .slice(0, 6)}
          enrolledClasses={[
            {
              id: 'enr-1',
              classId: 'class-ck1-51',
              classCode: 'CK1-51',
              className: 'CK1 - K51',
              term: 'HK1',
              classIsActive: true,
              courseId: 'course-ck1',
              courseSlug: 'ck1',
              courseTitleVi: 'CK1 · Tiếng Anh B1 (Sau đại học)',
              courseTitleEn: 'CK1 · English B1 (Postgraduate)',
              studentCodeInClass: 'HV07',
              status: 'active',
              joinedAt: '2026-11-30T08:00:00.000Z',
            },
          ]}
          stats={{
            totalCourses: COURSES.length,
            publicResourcesCount: authResources.filter((r) => r.isPublic)
              .length,
            totalResourcesCount: authResources.length,
          }}
        />
      </AppProviders>,
    );

    expect(screen.getByTestId('role-dashboard')).toBeInTheDocument();
    expect(screen.getByTestId('dashboard-stats')).toBeInTheDocument();
    expect(screen.queryByTestId('guest-hero')).not.toBeInTheDocument();
    expect(screen.getByTestId('dashboard-role-badge')).toHaveTextContent(
      'Học viên',
    );
    expect(
      screen.getByTestId('home-must-change-password-banner'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Khách chưa đăng nhập có thể mở trực tiếp/),
    ).not.toBeInTheDocument();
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
    expect(screen.getByTestId('home-course-ck1')).toHaveTextContent(
      'Học liệu lớp',
    );
    expect(screen.getByTestId('home-course-speaking')).toHaveTextContent(
      'Học liệu lớp',
    );
    expect(screen.getByTestId('home-course-ck1')).not.toHaveTextContent(
      'Yêu cầu đăng nhập',
    );
    expect(screen.getByTestId('home-course-ch')).toHaveTextContent(
      'Cần tham gia lớp',
    );
    expect(
      screen.getByTestId('home-course-ch').querySelector('a'),
    ).toHaveAttribute('href', '/profile#join-class');
    expect(screen.getByTestId('home-course-ielts')).toHaveTextContent(
      'Mở công khai',
    );
  });

  it('renders teacher and admin role-specific dashboard shortcuts including /teacher', () => {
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

    expect(screen.getByTestId('quick-action-teacher-hub')).toHaveAttribute(
      'href',
      '/teacher',
    );
    expect(screen.getByTestId('quick-action-teacher-grading')).toHaveAttribute(
      'href',
      '/teacher/grading',
    );
    expect(screen.getByTestId('quick-action-teacher-classes')).toHaveAttribute(
      'href',
      '/teacher/classes',
    );
    expect(screen.getByTestId('quick-action-teacher-reports')).toHaveAttribute(
      'href',
      '/teacher/reports',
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

    expect(screen.getByTestId('quick-action-teacher-hub')).toHaveAttribute(
      'href',
      '/teacher',
    );
    expect(screen.getByTestId('quick-action-admin')).toHaveAttribute(
      'href',
      '/admin',
    );
  });

  it('supports public-only toggle, course deselect/reset, URL prop sync, preserved callbackUrl, and authenticated class-access badge', () => {
    const guestResources = projectResourcesForViewer(LEGACY_RESOURCES, false);
    const { rerender, unmount } = render(
      <AppProviders>
        <CourseHubClient
          courses={COURSES}
          resources={guestResources}
          isAuthenticated={false}
        />
      </AppProviders>,
    );

    expect(screen.getByTestId('courses-guest-banner')).toBeInTheDocument();
    expect(
      screen.queryByTestId('courses-manage-lessons-link'),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('resource-open-ck1-handbook')).toHaveAttribute(
      'target',
      '_blank',
    );
    expect(screen.getByTestId('resource-login-ck1-u1-lesson')).toHaveAttribute(
      'href',
      '/login?callbackUrl=%2Fcourses',
    );
    const ck1Resources = guestResources.filter((r) => r.courseSlug === 'ck1');
    const ck1OpenCount = ck1Resources.filter((r) => !r.locked).length;
    expect(screen.getByTestId('course-count-ck1')).toHaveTextContent(
      `${ck1OpenCount} mở / ${ck1Resources.length} tài nguyên`,
    );

    // Toggle public-only filter: hides private items and updates per-course counts
    fireEvent.click(screen.getByTestId('public-only-toggle'));
    expect(
      screen.queryByTestId('resource-card-ck1-u1-lesson'),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId('resource-card-ck1-handbook'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('course-count-ck1')).toHaveTextContent(
      '1 tài nguyên',
    );
    expect(screen.getByTestId('course-count-speaking')).toHaveTextContent(
      '0 tài nguyên',
    );

    // Toggle public-only off
    fireEvent.click(screen.getByTestId('public-only-toggle'));
    expect(
      screen.getByTestId('resource-card-ck1-u1-lesson'),
    ).toBeInTheDocument();

    // Filter by course ck1 and type mock-test; check preserved callbackUrl on locked card
    fireEvent.click(screen.getByTestId('course-card-ck1'));
    fireEvent.click(screen.getByTestId('resource-type-filter-mock-test'));
    expect(screen.getByTestId('resource-card-ck1-u1-mock')).toBeInTheDocument();
    expect(
      screen.queryByTestId('resource-card-ielts-library'),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('resource-login-ck1-u1-mock')).toHaveAttribute(
      'href',
      '/login?callbackUrl=%2Fcourses%3Fcourse%3Dck1%26type%3Dmock-test',
    );

    // Toggle selected course card off (deselect back to all)
    fireEvent.click(screen.getByTestId('course-card-ck1'));
    expect(screen.getByTestId('resource-card-ch-u1-mock')).toBeInTheDocument();

    // Select ck1 again then reset via course-filter-all
    fireEvent.click(screen.getByTestId('course-card-ck1'));
    expect(
      screen.queryByTestId('resource-card-ch-u1-mock'),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('course-filter-all'));
    expect(screen.getByTestId('resource-card-ch-u1-mock')).toBeInTheDocument();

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

    // Re-rendering with new URL initial props resets stale filter state
    fireEvent.click(screen.getByTestId('course-card-ck1'));
    expect(
      screen.queryByTestId('resource-card-ielts-library'),
    ).not.toBeInTheDocument();
    rerender(
      <AppProviders>
        <CourseHubClient
          courses={COURSES}
          resources={guestResources}
          isAuthenticated={false}
          initialCourse="ielts"
          initialType="library"
          initialQuery=""
        />
      </AppProviders>,
    );
    expect(
      screen.getByTestId('resource-card-ielts-library'),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId('resource-card-ck1-handbook'),
    ).not.toBeInTheDocument();
    unmount();

    // Authenticated CK1 student view unlocks CK1 + shared resources and marks unenrolled courses Class Required
    const authResources = projectResourcesForViewer(LEGACY_RESOURCES, {
      role: 'student',
      accessibleCourseSlugs: ['ck1'],
    });
    render(
      <AppProviders>
        <CourseHubClient
          courses={COURSES}
          resources={authResources}
          isAuthenticated={true}
          viewerRole="student"
        />
      </AppProviders>,
    );

    expect(
      screen.queryByTestId('courses-guest-banner'),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('course-card-ck1')).toHaveTextContent(
      'Học liệu lớp',
    );
    expect(screen.getByTestId('course-card-ck1')).not.toHaveTextContent(
      'Yêu cầu đăng nhập',
    );
    const formatExpectedCount = (slug: string) => {
      const items = authResources.filter((r) => r.courseSlug === slug);
      const openCount = items.filter((r) => !r.locked).length;
      return openCount === items.length
        ? `${items.length} tài nguyên`
        : `${openCount} mở / ${items.length} tài nguyên`;
    };

    expect(screen.getByTestId('course-count-ck1')).toHaveTextContent(
      formatExpectedCount('ck1'),
    );
    expect(screen.getByTestId('course-card-ch')).toHaveTextContent(
      'Cần tham gia lớp',
    );
    expect(screen.getByTestId('course-count-ch')).toHaveTextContent(
      formatExpectedCount('ch'),
    );
    expect(screen.getByTestId('course-join-ch')).toHaveAttribute(
      'href',
      '/profile#join-class',
    );
    expect(screen.getByTestId('course-card-life-pre')).toHaveTextContent(
      'Cần tham gia lớp',
    );
    expect(screen.getByTestId('course-count-life-pre')).toHaveTextContent(
      formatExpectedCount('life-pre'),
    );
    expect(screen.getByTestId('course-card-speaking')).toHaveTextContent(
      'Học liệu lớp',
    );
    expect(screen.getByTestId('course-count-speaking')).toHaveTextContent(
      formatExpectedCount('speaking'),
    );
    expect(
      screen.getByTestId('resource-join-speaking-life-oral'),
    ).toHaveAttribute('href', '/profile#join-class');
    expect(screen.getByTestId('resource-card-ch-u1-lesson')).toHaveTextContent(
      'Cần tham gia lớp',
    );
    expect(screen.getByTestId('resource-join-ch-u1-lesson')).toHaveAttribute(
      'href',
      '/profile#join-class',
    );
    const classCard = screen.getByTestId('resource-card-ck1-u1-lesson');
    expect(classCard).toHaveTextContent('Học liệu lớp');
    expect(classCard).not.toHaveTextContent('Yêu cầu đăng nhập');

    const openLink = screen.getByTestId('resource-open-ck1-u1-lesson');
    expect(openLink).toHaveAttribute('target', '_blank');
    expect(openLink).toHaveAttribute('rel', 'noopener noreferrer');
    expect(openLink).toHaveAttribute('href', '/courses/open/ck1-u1-lesson');
    expect(document.body.innerHTML).not.toContain(LEGACY_BASE_URL);
    expect(
      screen.queryByTestId('courses-manage-lessons-link'),
    ).not.toBeInTheDocument();
  });

  it('shows admin lesson management link only for admin, sets distinct aria-labels, and suppresses unsafe URLs', () => {
    const baseResources = projectResourcesForViewer(LEGACY_RESOURCES, {
      role: 'admin',
      accessibleCourseSlugs: COURSES.map((c) => c.slug),
    });
    const internalResource = {
      ...baseResources[0],
      id: 'internal-guide-test',
      title: 'Internal VSTEP Guide',
      externalUrl: '/writing/guides/vstep-writing',
      isPublic: true,
      locked: false,
    };
    const safeExternalResource = {
      ...baseResources[0],
      id: 'safe-external-test',
      title: 'Safe External Resource',
      externalUrl: '/courses/open/safe-external-test',
      isPublic: true,
      locked: false,
    };
    const protocolRelativeResource = {
      ...baseResources[0],
      id: 'protocol-relative-test',
      title: 'Protocol Relative Resource',
      externalUrl: '//evil.example.com/phish',
      isPublic: true,
      locked: false,
    };
    const backslashResource = {
      ...baseResources[0],
      id: 'backslash-redirect-test',
      title: 'Backslash Redirect Resource',
      externalUrl: '/\\evil.com',
      isPublic: true,
      locked: false,
    };
    const jsSchemeResource = {
      ...baseResources[0],
      id: 'js-scheme-test',
      title: 'Javascript Scheme Resource',
      externalUrl: 'javascript:alert(1)',
      isPublic: true,
      locked: false,
    };

    const { unmount } = render(
      <AppProviders>
        <HomeClient
          user={{
            id: 'adm-1',
            name: 'Admin User',
            username: 'admin_user',
            role: 'admin',
            mustChangePassword: false,
          }}
          courses={COURSES}
          featuredPublicResources={[
            internalResource,
            safeExternalResource,
            protocolRelativeResource,
            backslashResource,
            jsSchemeResource,
          ]}
          stats={{
            totalCourses: COURSES.length,
            publicResourcesCount: 5,
            totalResourcesCount: 5,
          }}
        />
        <CourseHubClient
          courses={COURSES}
          resources={[
            internalResource,
            safeExternalResource,
            protocolRelativeResource,
            backslashResource,
            jsSchemeResource,
          ]}
          isAuthenticated
          viewerRole="admin"
        />
      </AppProviders>,
    );

    const manageLink = screen.getByTestId('courses-manage-lessons-link');
    expect(manageLink).toHaveAttribute('href', '/admin/lessons');

    const homeInternalLink = screen
      .getByTestId('featured-resource-internal-guide-test')
      .querySelector('a');
    expect(homeInternalLink).toHaveAttribute(
      'href',
      '/writing/guides/vstep-writing',
    );
    expect(homeInternalLink).not.toHaveAttribute('target');
    expect(homeInternalLink).toHaveAttribute(
      'aria-label',
      'Internal VSTEP Guide — Mở tài nguyên',
    );

    const homeExternalLink = screen
      .getByTestId('featured-resource-safe-external-test')
      .querySelector('a');
    expect(homeExternalLink).toHaveAttribute('target', '_blank');
    expect(homeExternalLink).toHaveAttribute('rel', 'noopener noreferrer');
    expect(homeExternalLink).toHaveAttribute(
      'aria-label',
      'Safe External Resource — Mở tài nguyên trong tab mới',
    );

    for (const unsafeId of [
      'protocol-relative-test',
      'backslash-redirect-test',
      'js-scheme-test',
    ]) {
      expect(
        screen.getByTestId(`featured-resource-${unsafeId}`).querySelector('a'),
      ).toBeNull();
      expect(
        screen.queryByTestId(`resource-open-${unsafeId}`),
      ).not.toBeInTheDocument();
    }

    const hubInternalLink = screen.getByTestId(
      'resource-open-internal-guide-test',
    );
    expect(hubInternalLink).toHaveAttribute(
      'href',
      '/writing/guides/vstep-writing',
    );
    expect(hubInternalLink).not.toHaveAttribute('target');
    expect(hubInternalLink).toHaveAttribute(
      'aria-label',
      'Internal VSTEP Guide — Mở tài nguyên',
    );

    const hubExternalLink = screen.getByTestId(
      'resource-open-safe-external-test',
    );
    expect(hubExternalLink).toHaveAttribute('target', '_blank');
    expect(hubExternalLink).toHaveAttribute('rel', 'noopener noreferrer');
    expect(hubExternalLink).toHaveAttribute(
      'aria-label',
      'Safe External Resource — Mở tài nguyên trong tab mới',
    );
    unmount();

    // Teacher role must NOT see admin-only manage-lessons link
    render(
      <AppProviders>
        <CourseHubClient
          courses={COURSES}
          resources={[internalResource]}
          isAuthenticated
          viewerRole="teacher"
        />
      </AppProviders>,
    );
    expect(
      screen.queryByTestId('courses-manage-lessons-link'),
    ).not.toBeInTheDocument();
  });
});
