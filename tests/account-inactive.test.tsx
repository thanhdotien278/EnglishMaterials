import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/components/providers/app-providers';
import type { AppSession } from '@/lib/auth';
import { mapAuthErrorToMessageKey } from '@/lib/auth-helpers';

const mockGetServerSession = vi.fn<() => Promise<AppSession | null>>();
const mockHeadersGet = vi.fn<(name: string) => string | null>();
const mockRedirect = vi.fn((url: string): never => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
const mockSignOut = vi.fn();

vi.mock('@/lib/auth', () => ({
  getServerSession: () => mockGetServerSession(),
}));

vi.mock('@/lib/auth-client', () => ({
  authClient: {
    signOut: () => mockSignOut(),
  },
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

function makeInactiveSession(): AppSession {
  return {
    user: {
      id: 'u-locked',
      name: 'Locked User',
      email: 'locked@example.com',
      username: 'locked_user',
      displayUsername: 'locked_user',
      role: 'student',
      studentCode: null,
      preferredLang: 'vi',
      mustChangePassword: false,
      isActive: false,
    },
  };
}

describe('Story 6.1: user.isActive guards and /account-inactive', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHeadersGet.mockReturnValue(null);
  });

  it('maps ACCOUNT_INACTIVE and 403 login errors to auth.error.accountInactive', () => {
    expect(
      mapAuthErrorToMessageKey({ code: 'ACCOUNT_INACTIVE' }, 'login'),
    ).toBe('auth.error.accountInactive');
    expect(mapAuthErrorToMessageKey({ status: 403 }, 'login')).toBe(
      'auth.error.accountInactive',
    );
  });

  it('requireSession rejects inactive user with ForbiddenError', async () => {
    const { ForbiddenError, requireSession } = await import('@/lib/rbac');
    mockGetServerSession.mockResolvedValueOnce(makeInactiveSession());

    await expect(requireSession()).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('requirePageAccess and PortalLayout redirect inactive users to /account-inactive', async () => {
    const { requirePageAccess } = await import('@/lib/rbac');
    const { default: PortalLayout } = await import('@/app/(portal)/layout');

    mockGetServerSession.mockResolvedValueOnce(makeInactiveSession());
    await expect(
      requirePageAccess({ callbackUrl: '/profile' }),
    ).rejects.toThrow('NEXT_REDIRECT:/account-inactive');

    mockGetServerSession.mockResolvedValueOnce(makeInactiveSession());
    await expect(PortalLayout({ children: <div>Portal</div> })).rejects.toThrow(
      'NEXT_REDIRECT:/account-inactive',
    );
  });

  it('renders AccountInactiveView and triggers signOut on click', async () => {
    const { AccountInactiveView } =
      await import('@/components/auth/account-inactive-view');
    mockSignOut.mockResolvedValueOnce({});

    render(
      <AppProviders>
        <AccountInactiveView signedIn={true} />
      </AppProviders>,
    );

    expect(screen.getByTestId('account-inactive-card')).toBeInTheDocument();
    expect(screen.getByText('Tài khoản đang bị khóa')).toBeInTheDocument();
    expect(screen.getByTestId('account-inactive-login-link')).toHaveAttribute(
      'href',
      '/login',
    );

    fireEvent.click(screen.getByTestId('account-inactive-signout'));
    await waitFor(() => {
      expect(mockSignOut).toHaveBeenCalledTimes(1);
    });
  });
});
