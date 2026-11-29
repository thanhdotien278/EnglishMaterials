import { render, screen } from '@testing-library/react';
import { NextRequest } from 'next/server';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/components/providers/app-providers';
import type { AppSession } from '@/lib/auth';
import {
  buildLoginRedirectUrl,
  canAccessClass,
  canRoleAccessPath,
  ForbiddenError,
  getRoutePolicy,
  hasRequiredRole,
  requireClassAccess,
  requirePageAccess,
  requireRole,
  requireSession,
  requireTeacherForClass,
  toAuthErrorResponse,
  UnauthorizedError,
} from '@/lib/rbac';
import type { UserRole } from '@/lib/navigation';
import { proxy } from '@/proxy';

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

function makeSession(
  role: Exclude<UserRole, 'guest'>,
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
      studentCode: role === 'student' ? 'HV07' : null,
      preferredLang: 'vi',
      mustChangePassword: false,
    },
  };
}

describe('RBAC route access matrix and policy helpers', () => {
  it('enforces the complete permission matrix across guest, student, teacher, and admin', () => {
    const matrix: Array<{
      path: string;
      guest: 'allow' | 'unauthenticated' | 'forbidden';
      student: 'allow' | 'unauthenticated' | 'forbidden';
      teacher: 'allow' | 'unauthenticated' | 'forbidden';
      admin: 'allow' | 'unauthenticated' | 'forbidden';
    }> = [
      {
        path: '/',
        guest: 'allow',
        student: 'allow',
        teacher: 'allow',
        admin: 'allow',
      },
      {
        path: '/courses',
        guest: 'allow',
        student: 'allow',
        teacher: 'allow',
        admin: 'allow',
      },
      {
        path: '/courses/ielts',
        guest: 'allow',
        student: 'allow',
        teacher: 'allow',
        admin: 'allow',
      },
      {
        path: '/login',
        guest: 'allow',
        student: 'allow',
        teacher: 'allow',
        admin: 'allow',
      },
      {
        path: '/register',
        guest: 'allow',
        student: 'allow',
        teacher: 'allow',
        admin: 'allow',
      },
      {
        path: '/writing/guides',
        guest: 'allow',
        student: 'allow',
        teacher: 'allow',
        admin: 'allow',
      },
      {
        path: '/profile',
        guest: 'unauthenticated',
        student: 'allow',
        teacher: 'allow',
        admin: 'allow',
      },
      {
        path: '/my-results',
        guest: 'unauthenticated',
        student: 'allow',
        teacher: 'allow',
        admin: 'allow',
      },
      {
        path: '/my-results/sub-1',
        guest: 'unauthenticated',
        student: 'allow',
        teacher: 'allow',
        admin: 'allow',
      },
      {
        path: '/writing/practice',
        guest: 'unauthenticated',
        student: 'allow',
        teacher: 'allow',
        admin: 'allow',
      },
      {
        path: '/teacher',
        guest: 'unauthenticated',
        student: 'forbidden',
        teacher: 'allow',
        admin: 'allow',
      },
      {
        path: '/teacher/classes',
        guest: 'unauthenticated',
        student: 'forbidden',
        teacher: 'allow',
        admin: 'allow',
      },
      {
        path: '/teacher/grading/sub-1',
        guest: 'unauthenticated',
        student: 'forbidden',
        teacher: 'allow',
        admin: 'allow',
      },
      {
        path: '/teacher/reports',
        guest: 'unauthenticated',
        student: 'forbidden',
        teacher: 'allow',
        admin: 'allow',
      },
      {
        path: '/admin',
        guest: 'unauthenticated',
        student: 'forbidden',
        teacher: 'forbidden',
        admin: 'allow',
      },
      {
        path: '/api/health',
        guest: 'allow',
        student: 'allow',
        teacher: 'allow',
        admin: 'allow',
      },
      {
        path: '/api/auth/get-session',
        guest: 'allow',
        student: 'allow',
        teacher: 'allow',
        admin: 'allow',
      },
      {
        path: '/api/profile',
        guest: 'unauthenticated',
        student: 'allow',
        teacher: 'allow',
        admin: 'allow',
      },
      {
        path: '/api/classes/join',
        guest: 'unauthenticated',
        student: 'allow',
        teacher: 'allow',
        admin: 'allow',
      },
      {
        path: '/api/teacher/overview',
        guest: 'unauthenticated',
        student: 'forbidden',
        teacher: 'allow',
        admin: 'allow',
      },
      {
        path: '/api/grading/sub-1',
        guest: 'unauthenticated',
        student: 'forbidden',
        teacher: 'allow',
        admin: 'allow',
      },
      {
        path: '/api/reports/export',
        guest: 'unauthenticated',
        student: 'forbidden',
        teacher: 'allow',
        admin: 'allow',
      },
      {
        path: '/api/admin/users',
        guest: 'unauthenticated',
        student: 'forbidden',
        teacher: 'forbidden',
        admin: 'allow',
      },
    ];

    for (const row of matrix) {
      expect(canRoleAccessPath('guest', row.path)).toBe(row.guest);
      expect(canRoleAccessPath('student', row.path)).toBe(row.student);
      expect(canRoleAccessPath('teacher', row.path)).toBe(row.teacher);
      expect(canRoleAccessPath('admin', row.path)).toBe(row.admin);
    }
  });

  it('respects segment boundaries and builds safe login callback URLs', () => {
    expect(getRoutePolicy('/teacher-faq')).toEqual({
      kind: 'page',
      access: 'public',
      allowedRoles: null,
    });
    expect(getRoutePolicy('/my-results-help')).toEqual({
      kind: 'page',
      access: 'public',
      allowedRoles: null,
    });
    expect(hasRequiredRole('guest', ['student', 'teacher', 'admin'])).toBe(
      false,
    );
    expect(hasRequiredRole('student', ['teacher', 'admin'])).toBe(false);
    expect(hasRequiredRole('teacher', ['teacher', 'admin'])).toBe(true);
    expect(hasRequiredRole('admin', ['admin'])).toBe(true);

    expect(buildLoginRedirectUrl('/')).toBe('/login');
    expect(buildLoginRedirectUrl('https://evil.example')).toBe('/login');
    expect(buildLoginRedirectUrl('/teacher/grading?classId=ck1-51')).toBe(
      '/login?callbackUrl=%2Fteacher%2Fgrading%3FclassId%3Dck1-51',
    );
  });
});

describe('Server RBAC guards (requireSession, requireRole, canAccessClass)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHeadersGet.mockReturnValue(null);
  });

  it('requireSession throws UnauthorizedError when unauthenticated and returns session when authenticated', async () => {
    mockGetServerSession.mockResolvedValueOnce(null);
    await expect(requireSession()).rejects.toBeInstanceOf(UnauthorizedError);

    const studentSession = makeSession('student');
    mockGetServerSession.mockResolvedValueOnce(studentSession);
    await expect(requireSession()).resolves.toEqual(studentSession);
  });

  it('requireRole enforces role restrictions and converts AuthError to no-store HTTP responses', async () => {
    mockGetServerSession.mockResolvedValueOnce(null);
    await expect(requireRole(['teacher', 'admin'])).rejects.toBeInstanceOf(
      UnauthorizedError,
    );

    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    await expect(requireRole(['teacher', 'admin'])).rejects.toBeInstanceOf(
      ForbiddenError,
    );

    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    await expect(requireRole(['teacher', 'admin'])).resolves.toMatchObject({
      user: { role: 'teacher' },
    });

    const unauthRes = toAuthErrorResponse(new UnauthorizedError());
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.headers.get('cache-control')).toBe('no-store');
    expect(await unauthRes.json()).toEqual({ error: 'UNAUTHORIZED' });

    const forbidRes = toAuthErrorResponse(new ForbiddenError());
    expect(forbidRes.status).toBe(403);
    expect(forbidRes.headers.get('cache-control')).toBe('no-store');
    expect(await forbidRes.json()).toEqual({ error: 'FORBIDDEN' });
  });

  it('canAccessClass / requireClassAccess / requireTeacherForClass enforce fail-closed class scoping', async () => {
    const adminUser = makeSession('admin').user;
    const teacherUser = makeSession('teacher', 'teacher-1').user;
    const studentUser = makeSession('student', 'student-1').user;

    // Empty classId or null user always fails closed
    await expect(canAccessClass(null, 'class-1')).resolves.toBe(false);
    await expect(canAccessClass(adminUser, '   ')).resolves.toBe(false);

    // Admin bypasses class scoping
    await expect(canAccessClass(adminUser, 'class-any')).resolves.toBe(true);

    // Teacher fails closed when unassigned, passes when assigned via list or async callback
    await expect(canAccessClass(teacherUser, 'class-1')).resolves.toBe(false);
    await expect(
      canAccessClass(teacherUser, 'class-2', {
        assignedClassIds: ['class-1'],
      }),
    ).resolves.toBe(false);
    await expect(
      canAccessClass(teacherUser, 'class-1', {
        assignedClassIds: ['class-1'],
      }),
    ).resolves.toBe(true);
    await expect(
      canAccessClass(teacherUser, 'class-9', {
        isTeacherAssigned: async (userId, classId) =>
          userId === 'teacher-1' && classId === 'class-9',
      }),
    ).resolves.toBe(true);

    // Student can read enrolled classes only, never manage
    await expect(canAccessClass(studentUser, 'class-1')).resolves.toBe(false);
    await expect(
      canAccessClass(studentUser, 'class-1', {
        enrolledClassIds: ['class-1'],
        mode: 'read',
      }),
    ).resolves.toBe(true);
    await expect(
      canAccessClass(studentUser, 'class-1', {
        enrolledClassIds: ['class-1'],
        mode: 'manage',
      }),
    ).resolves.toBe(false);

    // requireClassAccess & requireTeacherForClass throw 403 on out-of-scope access
    mockGetServerSession.mockResolvedValue(makeSession('teacher', 'teacher-1'));
    await expect(
      requireClassAccess('class-other', { assignedClassIds: ['class-1'] }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      requireTeacherForClass('class-1', { assignedClassIds: ['class-1'] }),
    ).resolves.toMatchObject({ user: { id: 'teacher-1' } });
    await expect(
      requireTeacherForClass('class-other', { assignedClassIds: ['class-1'] }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('requirePageAccess redirects unauthenticated requests with safe callbackUrl and checks roles', async () => {
    mockGetServerSession.mockResolvedValueOnce(null);
    mockHeadersGet.mockReturnValue('/teacher/grading?status=submitted');

    await expect(
      requirePageAccess({
        callbackUrl: '/teacher',
        allowedRoles: ['teacher', 'admin'],
      }),
    ).rejects.toThrow(
      'NEXT_REDIRECT:/login?callbackUrl=%2Fteacher%2Fgrading%3Fstatus%3Dsubmitted',
    );

    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    await expect(
      requirePageAccess({
        callbackUrl: '/teacher',
        allowedRoles: ['teacher', 'admin'],
      }),
    ).resolves.toMatchObject({ ok: false, reason: 'forbidden' });

    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    await expect(
      requirePageAccess({
        callbackUrl: '/teacher',
        allowedRoles: ['teacher', 'admin'],
      }),
    ).resolves.toMatchObject({ ok: true, session: { user: { role: 'teacher' } } });
  });
});

describe('Next.js 16 proxy (src/proxy.ts)', () => {
  it('allows public routes and rejects/redirects unauthenticated private routes', async () => {
    // Public pages & public APIs pass through without a session cookie
    const homeRes = proxy(new NextRequest('http://localhost:3500/'));
    expect(homeRes.status).toBe(200);
    expect(homeRes.headers.get('x-middleware-request-x-pathname')).toBe('/');

    const coursesRes = proxy(new NextRequest('http://localhost:3500/courses'));
    expect(coursesRes.status).toBe(200);

    const healthRes = proxy(new NextRequest('http://localhost:3500/api/health'));
    expect(healthRes.status).toBe(200);

    const authApiRes = proxy(
      new NextRequest('http://localhost:3500/api/auth/get-session'),
    );
    expect(authApiRes.status).toBe(200);

    // Unauthenticated protected pages redirect to /login with encoded callbackUrl
    const resultsRedirect = proxy(
      new NextRequest('http://localhost:3500/my-results?classId=ck1-51'),
    );
    expect(resultsRedirect.status).toBe(307);
    expect(resultsRedirect.headers.get('location')).toBe(
      'http://localhost:3500/login?callbackUrl=%2Fmy-results%3FclassId%3Dck1-51',
    );

    const teacherRedirect = proxy(
      new NextRequest('http://localhost:3500/teacher/grading'),
    );
    expect(teacherRedirect.status).toBe(307);
    expect(teacherRedirect.headers.get('location')).toBe(
      'http://localhost:3500/login?callbackUrl=%2Fteacher%2Fgrading',
    );

    // Unauthenticated private APIs return 401 JSON with Cache-Control: no-store
    const teacherApiRes = proxy(
      new NextRequest('http://localhost:3500/api/teacher/overview'),
    );
    expect(teacherApiRes.status).toBe(401);
    expect(teacherApiRes.headers.get('cache-control')).toBe('no-store');
    expect(await teacherApiRes.json()).toEqual({ error: 'UNAUTHORIZED' });

    const profileApiRes = proxy(
      new NextRequest('http://localhost:3500/api/profile'),
    );
    expect(profileApiRes.status).toBe(401);
    expect(profileApiRes.headers.get('cache-control')).toBe('no-store');
  });

  it('passes requests with Better Auth session cookie and overwrites spoofed x-pathname', () => {
    const req = new NextRequest('http://localhost:3500/teacher/classes?tab=active', {
      headers: {
        cookie: 'better-auth.session_token=mock-token-value',
        'x-pathname': 'https://evil.example/phish',
      },
    });

    const res = proxy(req);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-middleware-request-x-pathname')).toBe(
      '/teacher/classes?tab=active',
    );
  });
});

describe('Protected API & Server Layout enforcement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHeadersGet.mockReturnValue(null);
  });

  it('GET /api/teacher/overview returns 401 for guest, 403 for student, and 200 for teacher/admin', async () => {
    const { GET } = await import('@/app/api/teacher/overview/route');

    mockGetServerSession.mockResolvedValueOnce(null);
    const guestRes = await GET();
    expect(guestRes.status).toBe(401);
    expect(guestRes.headers.get('cache-control')).toBe('no-store');

    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    const studentRes = await GET();
    expect(studentRes.status).toBe(403);
    expect(studentRes.headers.get('cache-control')).toBe('no-store');

    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    const teacherRes = await GET();
    expect(teacherRes.status).toBe(200);
    expect(teacherRes.headers.get('cache-control')).toBe('no-store');
    expect(await teacherRes.json()).toEqual({
      ok: true,
      role: 'teacher',
      scope: 'assigned_classes',
    });

    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const adminRes = await GET();
    expect(adminRes.status).toBe(200);
    expect(await adminRes.json()).toEqual({
      ok: true,
      role: 'admin',
      scope: 'all_classes',
    });
  });

  it('Protected Server Component layouts redirect guests and render 403 ForbiddenView on insufficient role', async () => {
    const { default: MyResultsLayout } = await import(
      '@/app/(portal)/my-results/layout'
    );
    const { default: TeacherLayout } = await import(
      '@/app/(portal)/teacher/layout'
    );
    const { default: AdminLayout } = await import(
      '@/app/(portal)/admin/layout'
    );

    // Guest redirected on /my-results and /teacher
    mockGetServerSession.mockResolvedValueOnce(null);
    await expect(
      MyResultsLayout({ children: <div>Results Content</div> }),
    ).rejects.toThrow('NEXT_REDIRECT:/login?callbackUrl=%2Fmy-results');

    mockGetServerSession.mockResolvedValueOnce(null);
    await expect(
      TeacherLayout({ children: <div>Teacher Content</div> }),
    ).rejects.toThrow('NEXT_REDIRECT:/login?callbackUrl=%2Fteacher');

    // Student blocked on TeacherLayout with ForbiddenView
    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    const studentTeacherView = await TeacherLayout({
      children: <div>Secret Teacher Workspace</div>,
    });
    const { unmount: unmountStudentTeacher } = render(
      <AppProviders>{studentTeacherView}</AppProviders>,
    );
    expect(screen.getByTestId('forbidden-view')).toBeInTheDocument();
    expect(screen.getByText('403 Forbidden')).toBeInTheDocument();
    expect(
      screen.queryByText('Secret Teacher Workspace'),
    ).not.toBeInTheDocument();
    unmountStudentTeacher();

    // Teacher allowed on TeacherLayout
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    const teacherView = await TeacherLayout({
      children: <div>Teacher Workspace</div>,
    });
    const { unmount: unmountTeacher } = render(
      <AppProviders>{teacherView}</AppProviders>,
    );
    expect(screen.getByText('Teacher Workspace')).toBeInTheDocument();
    expect(screen.queryByTestId('forbidden-view')).not.toBeInTheDocument();
    unmountTeacher();

    // Teacher blocked on AdminLayout
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    const teacherAdminView = await AdminLayout({
      children: <div>Admin Workspace</div>,
    });
    const { unmount: unmountTeacherAdmin } = render(
      <AppProviders>{teacherAdminView}</AppProviders>,
    );
    expect(screen.getByTestId('forbidden-view')).toBeInTheDocument();
    expect(screen.queryByText('Admin Workspace')).not.toBeInTheDocument();
    unmountTeacherAdmin();

    // Admin allowed on AdminLayout
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const adminView = await AdminLayout({
      children: <div>Admin Workspace</div>,
    });
    const { unmount: unmountAdmin } = render(
      <AppProviders>{adminView}</AppProviders>,
    );
    expect(screen.getByText('Admin Workspace')).toBeInTheDocument();
    unmountAdmin();
  });

  it('guards private leaf pages directly and enforces WritingPracticeLayout access', async () => {
    const { default: WritingPracticeLayout } = await import(
      '@/app/(portal)/writing/practice/layout'
    );
    const { default: MyResultsPage } = await import(
      '@/app/(portal)/my-results/page'
    );
    const { default: WritingPracticePage } = await import(
      '@/app/(portal)/writing/practice/page'
    );
    const { default: TeacherGradingPage } = await import(
      '@/app/(portal)/teacher/grading/page'
    );
    const { default: AdminOverviewPage } = await import(
      '@/app/(portal)/admin/page'
    );

    mockGetServerSession.mockResolvedValueOnce(null);
    await expect(
      WritingPracticeLayout({ children: <div>Practice</div> }),
    ).rejects.toThrow('NEXT_REDIRECT:/login?callbackUrl=%2Fwriting%2Fpractice');

    mockGetServerSession.mockResolvedValueOnce(null);
    await expect(MyResultsPage()).rejects.toThrow(
      'NEXT_REDIRECT:/login?callbackUrl=%2Fmy-results',
    );

    mockGetServerSession.mockResolvedValueOnce(null);
    await expect(WritingPracticePage()).rejects.toThrow(
      'NEXT_REDIRECT:/login?callbackUrl=%2Fwriting%2Fpractice',
    );

    // Student blocked directly at TeacherGradingPage even without layout wrapper
    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    const studentGrading = await TeacherGradingPage();
    const { unmount: unmountStudentGrading } = render(
      <AppProviders>{studentGrading}</AppProviders>,
    );
    expect(screen.getByTestId('forbidden-view')).toBeInTheDocument();
    unmountStudentGrading();

    // Teacher blocked directly at AdminOverviewPage
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    const teacherAdmin = await AdminOverviewPage();
    const { unmount: unmountTeacherAdmin } = render(
      <AppProviders>{teacherAdmin}</AppProviders>,
    );
    expect(screen.getByTestId('forbidden-view')).toBeInTheDocument();
    unmountTeacherAdmin();

    // Teacher allowed at TeacherGradingPage
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    const teacherGrading = await TeacherGradingPage();
    render(<AppProviders>{teacherGrading}</AppProviders>);
    expect(screen.queryByTestId('forbidden-view')).not.toBeInTheDocument();
    expect(screen.getByText('Chấm bài')).toBeInTheDocument();
  });

  it('blocks path-normalization bypasses, enforces no-store cache headers, and validates class/page edge cases', async () => {
    const bypassPaths = [
      '//teacher/classes',
      '/%74eacher/classes',
      '/%2574eacher/classes',
      '/TEACHER/grading',
      '/api/auth/../teacher/overview',
      '/api/health/..%2Fprofile',
      '//api/teacher/overview',
      '/teacher/foo.png',
      '/api/reports/chart.svg',
      '/api/%E0%A4%A',
    ];

    for (const path of bypassPaths) {
      expect(canRoleAccessPath('guest', path)).toBe('unauthenticated');
      expect(getRoutePolicy(path).access).not.toBe('public');
    }

    // Student still forbidden on normalized teacher/admin paths
    expect(canRoleAccessPath('student', '//teacher/classes')).toBe('forbidden');
    expect(canRoleAccessPath('student', '/%74eacher/classes')).toBe('forbidden');
    expect(canRoleAccessPath('student', '/api/auth/../teacher/overview')).toBe(
      'forbidden',
    );
    expect(canRoleAccessPath('teacher', '/%61dmin')).toBe('forbidden');

    // Proxy enforces Cache-Control: no-store on 307 redirects and private pass-throughs,
    // and rejects spoofed/encoded/image-suffixed private routes
    const redirectRes = proxy(
      new NextRequest('http://localhost:3500//teacher/classes'),
    );
    expect(redirectRes.status).toBe(307);
    expect(redirectRes.headers.get('cache-control')).toBe('no-store');

    const encodedRedirectRes = proxy(
      new NextRequest('http://localhost:3500/%74eacher/foo.png'),
    );
    expect(encodedRedirectRes.status).toBe(307);
    expect(encodedRedirectRes.headers.get('cache-control')).toBe('no-store');

    const dotSegmentApiRes = proxy(
      new NextRequest('http://localhost:3500/api/health/..%2Fprofile'),
    );
    expect(dotSegmentApiRes.status).toBe(401);
    expect(dotSegmentApiRes.headers.get('cache-control')).toBe('no-store');

    const privatePassRes = proxy(
      new NextRequest('http://localhost:3500/my-results', {
        headers: { cookie: 'better-auth.session_token=mock-token-value' },
      }),
    );
    expect(privatePassRes.status).toBe(200);
    expect(privatePassRes.headers.get('cache-control')).toBe('no-store');

    // canAccessClass fails closed on blank user.id or unknown role, and awaits async student enrollment
    await expect(
      canAccessClass({ id: '   ', role: 'admin' }, 'class-1'),
    ).resolves.toBe(false);
    await expect(
      canAccessClass({ id: 'u-1', role: 'unknown' as UserRole }, 'class-1'),
    ).resolves.toBe(false);
    await expect(
      canAccessClass(makeSession('student', 'stu-1').user, 'class-2', {
        isStudentEnrolled: async (userId, classId) =>
          userId === 'stu-1' && classId === 'class-2',
      }),
    ).resolves.toBe(true);

    // requirePageAccess falls back to options.callbackUrl when x-pathname header is disallowed or unsafe
    mockGetServerSession.mockResolvedValueOnce(null);
    mockHeadersGet.mockReturnValueOnce('/foo/..//evil.com');
    await expect(
      requirePageAccess({ callbackUrl: '/teacher/reports' }),
    ).rejects.toThrow('NEXT_REDIRECT:/login?callbackUrl=%2Fteacher%2Freports');

    mockGetServerSession.mockResolvedValueOnce(null);
    mockHeadersGet.mockReturnValueOnce('/login');
    await expect(
      requirePageAccess({ callbackUrl: '/my-results' }),
    ).rejects.toThrow('NEXT_REDIRECT:/login?callbackUrl=%2Fmy-results');
  });
});
