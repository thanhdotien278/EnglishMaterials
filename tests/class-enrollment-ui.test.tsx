import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HomeClient } from '@/components/home/home-client';
import { ProfileClient } from '@/components/profile/profile-client';
import { AppProviders } from '@/components/providers/app-providers';
import { LanguageToggle } from '@/components/shell/language-toggle';
import type { AppUserProfile } from '@/lib/auth';
import type { StudentEnrollmentItem } from '@/lib/classes/enrollments';
import { CANONICAL_COURSES } from '@/lib/courses/catalog';
import {
  LEGACY_RESOURCES,
  projectResourcesForViewer,
} from '@/lib/courses/legacy-resources';

const mockPush = vi.fn();
const mockRefresh = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
  usePathname: () => '/profile',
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

const SAMPLE_PROFILE: AppUserProfile = {
  id: 'stu-7',
  name: 'Nguyen Van An',
  email: 'an@example.com',
  username: 'ck1_51_hv07',
  displayUsername: 'ck1_51_hv07',
  role: 'student',
  studentCode: 'HV07',
  preferredLang: 'vi',
  mustChangePassword: false,
  hasCredentialPassword: true,
};

const SAMPLE_ENROLLMENT: StudentEnrollmentItem = {
  id: 'enr-1',
  classId: 'class-ck1-51',
  classCode: 'CK1-51',
  className: 'Tiếng Anh Cơ bản 1 - K51',
  term: 'HK1 2026-2027',
  classIsActive: true,
  courseId: 'course-ck1',
  courseSlug: 'ck1',
  courseTitleVi: 'Tiếng Anh Cơ bản 1 (CK1)',
  courseTitleEn: 'General English 1 (CK1)',
  studentCodeInClass: 'HV07',
  status: 'active',
  joinedAt: '2026-11-30T08:00:00.000Z',
};

describe('Student Self-Enrollment UI (/profile and /)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('enrolls student via Join Code + student code, updates My Classes list immediately, and renders bilingual errors', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'JOIN_CODE_NOT_FOUND' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'CLASS_INACTIVE' }), {
          status: 409,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'ALREADY_ENROLLED' }), {
          status: 409,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ enrollment: SAMPLE_ENROLLMENT }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    render(
      <AppProviders>
        <LanguageToggle />
        <ProfileClient initialProfile={SAMPLE_PROFILE} initialEnrollments={[]} />
      </AppProviders>,
    );

    expect(
      screen.getByTestId('profile-enrolled-classes-empty'),
    ).toBeInTheDocument();

    const joinCodeInput = screen.getByLabelText('Mã tham gia lớp (Join Code)');
    const studentCodeInput = screen.getByLabelText('Mã học viên trong lớp');
    expect(studentCodeInput).toHaveValue('HV07');

    // 1. Not found error (VI)
    fireEvent.change(joinCodeInput, { target: { value: 'XXXX-9999' } });
    fireEvent.click(screen.getByTestId('join-class-submit'));
    await waitFor(() => {
      expect(screen.getByTestId('join-class-error')).toHaveTextContent(
        'Không tìm thấy lớp học khớp với Join Code này.',
      );
    });

    // Switch to English and verify inactive + duplicate errors in EN
    fireEvent.click(screen.getByTestId('language-toggle'));
    const joinCodeInputEn = screen.getByLabelText('Class Join Code');

    fireEvent.change(joinCodeInputEn, { target: { value: 'CLOSED-1' } });
    fireEvent.click(screen.getByTestId('join-class-submit'));
    await waitFor(() => {
      expect(screen.getByTestId('join-class-error')).toHaveTextContent(
        'This class is currently closed for enrollment.',
      );
    });

    fireEvent.change(joinCodeInputEn, { target: { value: 'ABCD-2345' } });
    fireEvent.click(screen.getByTestId('join-class-submit'));
    await waitFor(() => {
      expect(screen.getByTestId('join-class-error')).toHaveTextContent(
        'You are already enrolled in this class.',
      );
    });

    // 4. Successful enrollment updates list immediately and calls router.refresh()
    fireEvent.change(joinCodeInputEn, { target: { value: ' abcd-2345 ' } });
    fireEvent.change(screen.getByLabelText('In-class student code'), {
      target: { value: ' hv07 ' },
    });
    fireEvent.click(screen.getByTestId('join-class-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('join-class-success')).toHaveTextContent(
        'You have successfully joined the class.',
      );
    });
    expect(fetchMock).toHaveBeenLastCalledWith('/api/classes/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        joinCode: 'ABCD-2345',
        studentCodeInClass: 'HV07',
      }),
    });
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByTestId('profile-enrolled-classes-empty'),
    ).not.toBeInTheDocument();

    const enrolledCard = screen.getByTestId('profile-enrolled-class-CK1-51');
    expect(enrolledCard).toHaveTextContent('Tiếng Anh Cơ bản 1 - K51');
    expect(enrolledCard).toHaveTextContent('General English 1 (CK1)');
    expect(enrolledCard).toHaveTextContent('Student code: HV07');
  });

  it('displays empty state CTA and enrolled class cards on student HomeClient dashboard', () => {
    const courses = [...CANONICAL_COURSES];
    const authResources = projectResourcesForViewer(LEGACY_RESOURCES, true);
    const featured = authResources.filter((r) => r.isPublic).slice(0, 6);
    const stats = {
      totalCourses: courses.length,
      publicResourcesCount: authResources.filter((r) => r.isPublic).length,
      totalResourcesCount: authResources.length,
    };

    const { unmount } = render(
      <AppProviders>
        <HomeClient
          user={{
            id: 'stu-7',
            name: 'Nguyen Van An',
            username: 'ck1_51_hv07',
            role: 'student',
            mustChangePassword: false,
          }}
          courses={courses}
          featuredPublicResources={featured}
          enrolledClasses={[]}
          stats={stats}
        />
      </AppProviders>,
    );

    expect(screen.getByTestId('dashboard-enrolled-classes')).toBeInTheDocument();
    const emptyBox = screen.getByTestId('dashboard-enrolled-classes-empty');
    expect(emptyBox).toHaveTextContent('Bạn chưa tham gia lớp học nào');
    expect(emptyBox.querySelector('a')).toHaveAttribute(
      'href',
      '/profile#join-class',
    );
    unmount();

    render(
      <AppProviders>
        <LanguageToggle />
        <HomeClient
          user={{
            id: 'stu-7',
            name: 'Nguyen Van An',
            username: 'ck1_51_hv07',
            role: 'student',
            mustChangePassword: false,
          }}
          courses={courses}
          featuredPublicResources={featured}
          enrolledClasses={[SAMPLE_ENROLLMENT]}
          stats={stats}
        />
      </AppProviders>,
    );

    const card = screen.getByTestId('dashboard-enrolled-class-CK1-51');
    expect(card).toHaveTextContent('CK1-51');
    expect(card).toHaveTextContent('Mã HV: HV07');
    expect(card).toHaveTextContent('Tiếng Anh Cơ bản 1 (CK1)');
    expect(card.querySelector('a')).toHaveAttribute('href', '/courses?course=ck1');

    fireEvent.click(screen.getByTestId('language-toggle'));
    expect(card).toHaveTextContent('Student code: HV07');
    expect(card).toHaveTextContent('General English 1 (CK1)');
  });
});
