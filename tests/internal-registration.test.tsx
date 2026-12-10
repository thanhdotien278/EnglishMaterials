import { render, screen } from '@testing-library/react';
import { NextRequest } from 'next/server';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/components/providers/app-providers';
import { LoginForm } from '@/components/auth/login-form';
import { isPublicRegistrationEnabled } from '@/lib/auth-helpers';
import { proxy } from '@/proxy';

const mockGetServerSession = vi.fn();
const mockIsGoogleOAuthConfigured = vi.fn(() => false);
const mockRedirect = vi.fn((url: string): never => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});

vi.mock('@/lib/auth', () => ({
  getServerSession: () => mockGetServerSession(),
  isGoogleOAuthConfigured: () => mockIsGoogleOAuthConfigured(),
}));

vi.mock('next/navigation', () => ({
  redirect: (url: string) => mockRedirect(url),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/register',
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

describe('Story 6.2: internal registration toggle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it('parses ALLOW_PUBLIC_REGISTRATION accurately', () => {
    expect(isPublicRegistrationEnabled()).toBe(true);

    vi.stubEnv('ALLOW_PUBLIC_REGISTRATION', 'false');
    expect(isPublicRegistrationEnabled()).toBe(false);

    vi.stubEnv('ALLOW_PUBLIC_REGISTRATION', '0');
    expect(isPublicRegistrationEnabled()).toBe(false);

    vi.stubEnv('ALLOW_PUBLIC_REGISTRATION', 'off');
    expect(isPublicRegistrationEnabled()).toBe(false);

    vi.stubEnv('ALLOW_PUBLIC_REGISTRATION', 'true');
    expect(isPublicRegistrationEnabled()).toBe(true);

    vi.stubEnv('ALLOW_PUBLIC_REGISTRATION', '');
    vi.stubEnv('NODE_ENV', 'production');
    expect(isPublicRegistrationEnabled()).toBe(false);

    vi.stubEnv('ALLOW_PUBLIC_REGISTRATION', 'true');
    expect(isPublicRegistrationEnabled()).toBe(true);
  });

  it('blocks /api/auth/sign-up/* in proxy when registration is disabled', async () => {
    vi.stubEnv('ALLOW_PUBLIC_REGISTRATION', 'false');

    const signUpRes = proxy(
      new NextRequest('http://localhost:3500/api/auth/sign-up/email', {
        method: 'POST',
      }),
    );
    expect(signUpRes.status).toBe(403);
    expect(signUpRes.headers.get('cache-control')).toBe('no-store');
    expect(await signUpRes.json()).toEqual({ error: 'REGISTRATION_DISABLED' });

    const signInRes = proxy(
      new NextRequest('http://localhost:3500/api/auth/sign-in/email', {
        method: 'POST',
      }),
    );
    expect(signInRes.status).toBe(200);
  });

  it('renders RegistrationClosedView on /register and hides register link on LoginForm when disabled', async () => {
    vi.stubEnv('ALLOW_PUBLIC_REGISTRATION', 'false');
    mockGetServerSession.mockResolvedValue(null);

    const { default: RegisterPage } =
      await import('@/app/(auth)/register/page');
    const closedEl = await RegisterPage({
      searchParams: Promise.resolve({}),
    });

    const { unmount } = render(<AppProviders>{closedEl}</AppProviders>);
    expect(screen.getByTestId('registration-closed-card')).toBeInTheDocument();
    expect(
      screen.queryByTestId('register-submit-button'),
    ).not.toBeInTheDocument();
    unmount();

    render(
      <AppProviders>
        <LoginForm
          callbackUrl="/"
          googleEnabled={false}
          registrationEnabled={false}
        />
      </AppProviders>,
    );
    expect(
      screen.queryByRole('link', { name: /Đăng ký/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('login-internal-notice')).toBeInTheDocument();
  });
});
