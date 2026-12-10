import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_RUNTIME_SYSTEM_SETTINGS } from '@/lib/settings/schema';

const mockRedirect = vi.fn((url: string): never => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});

const mockGetAuth = vi.fn();
const mockGetServerSession = vi.fn();
const mockGetCurrentUserProfileResult = vi.fn();
const mockIsGoogleOAuthConfigured = vi.fn();
const mockRequirePageAccess = vi.fn();
const mockNextJsGet = vi.fn();
const mockNextJsPost = vi.fn();
const mockGetRuntimeSystemSettings = vi.fn();

vi.mock('next/navigation', () => ({
  redirect: (url: string) => mockRedirect(url),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/',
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

vi.mock('better-auth/next-js', () => ({
  toNextJsHandler: () => ({
    GET: mockNextJsGet,
    POST: mockNextJsPost,
  }),
}));

vi.mock('@/lib/auth', () => ({
  getAuth: () => mockGetAuth(),
  getServerSession: () => mockGetServerSession(),
  getCurrentUserProfileResult: (session?: unknown) =>
    mockGetCurrentUserProfileResult(session),
  isGoogleOAuthConfigured: () => mockIsGoogleOAuthConfigured(),
}));

vi.mock('@/lib/rbac', () => ({
  requirePageAccess: (opts: unknown) => mockRequirePageAccess(opts),
}));

vi.mock('@/lib/settings/queries', () => ({
  getRuntimeSystemSettings: () => mockGetRuntimeSystemSettings(),
}));

describe('Auth catch-all route and Server Component page guards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetRuntimeSystemSettings.mockResolvedValue({
      ...DEFAULT_RUNTIME_SYSTEM_SETTINGS,
    });
  });

  it('/api/auth/[...all] returns 503 no-store when getAuth() is null or throws, and delegates when available', async () => {
    const { GET, POST } = await import('@/app/api/auth/[...all]/route');

    mockGetAuth.mockReturnValueOnce(null);
    const get503 = await GET(
      new Request('http://localhost:3500/api/auth/session'),
    );
    expect(get503.status).toBe(503);
    expect(get503.headers.get('cache-control')).toBe('no-store');

    mockGetAuth.mockImplementationOnce(() => {
      throw new Error('Missing BETTER_AUTH_SECRET');
    });
    const post503 = await POST(
      new Request('http://localhost:3500/api/auth/sign-in/email', {
        method: 'POST',
      }),
    );
    expect(post503.status).toBe(503);
    expect(post503.headers.get('cache-control')).toBe('no-store');

    mockGetAuth.mockReturnValue({ handler: vi.fn() });
    mockNextJsGet.mockResolvedValueOnce(
      new Response('ok-get', { status: 200 }),
    );
    mockNextJsPost.mockResolvedValueOnce(
      new Response('ok-post', { status: 200 }),
    );

    const reqGet = new Request('http://localhost:3500/api/auth/get-session');
    const reqPost = new Request(
      'http://localhost:3500/api/auth/sign-in/email',
      {
        method: 'POST',
      },
    );

    expect((await GET(reqGet)).status).toBe(200);
    expect((await POST(reqPost)).status).toBe(200);
    expect(mockNextJsGet).toHaveBeenCalledWith(reqGet);
    expect(mockNextJsPost).toHaveBeenCalledWith(reqPost);
  });

  it('ProfilePage redirects when unauthenticated, shows error state on DB error, and renders ProfileClient when ok', async () => {
    const { AppProviders } =
      await import('@/components/providers/app-providers');
    const { default: ProfilePage } =
      await import('@/app/(portal)/profile/page');

    const sessionObj = {
      user: {
        id: 'u1',
        name: 'User 1',
        email: 'u1@example.com',
        username: null,
        displayUsername: null,
        role: 'student',
        studentCode: null,
        preferredLang: 'vi',
        mustChangePassword: false,
      },
    };
    mockRequirePageAccess.mockResolvedValue({ ok: true, session: sessionObj });

    mockGetCurrentUserProfileResult.mockResolvedValueOnce({
      status: 'unauthenticated',
    });
    await expect(ProfilePage()).rejects.toThrow(
      'NEXT_REDIRECT:/login?callbackUrl=%2Fprofile',
    );
    expect(mockGetCurrentUserProfileResult).toHaveBeenCalledWith(sessionObj);

    mockGetCurrentUserProfileResult.mockResolvedValueOnce({ status: 'error' });
    const errElement = await ProfilePage();
    const { unmount } = render(<AppProviders>{errElement}</AppProviders>);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Không thể tải dữ liệu',
    );
    unmount();

    mockGetCurrentUserProfileResult.mockResolvedValueOnce({
      status: 'ok',
      profile: {
        ...sessionObj.user,
        hasCredentialPassword: true,
      },
    });
    const okElement = await ProfilePage();
    render(<AppProviders>{okElement}</AppProviders>);
    expect(screen.getByText('Hồ sơ cá nhân')).toBeInTheDocument();
  });

  it('LoginPage and RegisterPage sanitize callbackUrl, redirect authenticated users, and pass OAuth error/flag props', async () => {
    const { AppProviders } =
      await import('@/components/providers/app-providers');
    const { default: LoginPage } = await import('@/app/(auth)/login/page');
    const { default: RegisterPage } =
      await import('@/app/(auth)/register/page');

    mockGetServerSession.mockResolvedValue({ user: { id: 'u1' } });
    mockIsGoogleOAuthConfigured.mockReturnValue(true);

    await expect(
      LoginPage({
        searchParams: Promise.resolve({
          callbackUrl: ['//evil.com', '/courses'],
        }),
      }),
    ).rejects.toThrow('NEXT_REDIRECT:/');

    await expect(
      RegisterPage({
        searchParams: Promise.resolve({
          callbackUrl: '/login?callbackUrl=%2Flogin',
        }),
      }),
    ).rejects.toThrow('NEXT_REDIRECT:/');

    await expect(
      LoginPage({
        searchParams: Promise.resolve({ callbackUrl: '/courses' }),
      }),
    ).rejects.toThrow('NEXT_REDIRECT:/courses');

    mockGetServerSession.mockResolvedValue(null);
    const loginElement = await LoginPage({
      searchParams: Promise.resolve({
        callbackUrl: '/courses',
        error: 'oauth_failed',
      }),
    });
    const { unmount } = render(<AppProviders>{loginElement}</AppProviders>);
    expect(screen.getByTestId('auth-error')).toHaveTextContent(
      'Đăng nhập Google không thành công hoặc đã bị hủy.',
    );
    unmount();

    const registerElement = await RegisterPage({
      searchParams: Promise.resolve({ error: 'access_denied' }),
    });
    render(<AppProviders>{registerElement}</AppProviders>);
    expect(screen.getByTestId('auth-error')).toHaveTextContent(
      'Đăng nhập Google không thành công hoặc đã bị hủy.',
    );
  });

  it('PortalLayout passes session user and preferredLang into AppShell', async () => {
    const { AppProviders } =
      await import('@/components/providers/app-providers');
    const { default: PortalLayout } = await import('@/app/(portal)/layout');

    mockGetServerSession.mockResolvedValueOnce({
      user: {
        id: 'u-en',
        name: 'English User',
        username: 'ck1_51_hv08',
        role: 'teacher',
        preferredLang: 'en',
        mustChangePassword: true,
      },
    });

    const el = await PortalLayout({ children: <div>ChildContent</div> });
    const { unmount } = render(<AppProviders>{el}</AppProviders>);

    expect(screen.getByTestId('topbar-profile-link')).toHaveTextContent(
      'English User',
    );
    expect(screen.getByTestId('topbar-role-badge')).toHaveTextContent(
      'Teacher',
    );
    expect(document.documentElement.lang).toBe('en');
    unmount();

    mockGetServerSession.mockResolvedValueOnce({
      user: {
        id: 'u-stu',
        name: 'Student One',
        username: 'stu1',
        role: 'student',
        preferredLang: 'vi',
        mustChangePassword: false,
      },
    });
    mockGetRuntimeSystemSettings.mockResolvedValueOnce({
      ...DEFAULT_RUNTIME_SYSTEM_SETTINGS,
      displayName: 'Cổng Lớp Cô Hương',
      supportEmail: 'help@example.com',
      maintenanceEnabled: true,
      maintenanceMessage: 'Đang bảo trì máy chủ.',
    });
    const customEl = await PortalLayout({ children: <div>ChildContent</div> });
    render(<AppProviders>{customEl}</AppProviders>);
    expect(screen.getByText('Cổng Lớp Cô Hương')).toBeInTheDocument();
    expect(screen.getByTestId('system-maintenance-banner')).toHaveTextContent(
      'Đang bảo trì máy chủ.',
    );
    expect(screen.getByTestId('system-maintenance-banner')).toHaveTextContent(
      'help@example.com',
    );
  });
});
