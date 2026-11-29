import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginForm } from '@/components/auth/login-form';
import { RegisterForm } from '@/components/auth/register-form';
import { ProfileClient } from '@/components/profile/profile-client';
import { AppProviders } from '@/components/providers/app-providers';
import { LanguageToggle } from '@/components/shell/language-toggle';
import type { AppUserProfile } from '@/lib/auth';

const mockPush = vi.fn();
const mockRefresh = vi.fn();

const mockSignInEmail = vi.fn();
const mockSignInUsername = vi.fn();
const mockSignInSocial = vi.fn();
const mockSignUpEmail = vi.fn();
const mockSignOut = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
  usePathname: () => '/login',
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

vi.mock('@/lib/auth-client', () => ({
  authClient: {
    signIn: {
      email: (...args: unknown[]) => mockSignInEmail(...args),
      username: (...args: unknown[]) => mockSignInUsername(...args),
      social: (...args: unknown[]) => mockSignInSocial(...args),
    },
    signUp: {
      email: (...args: unknown[]) => mockSignUpEmail(...args),
    },
    signOut: (...args: unknown[]) => mockSignOut(...args),
  },
}));

describe('Auth and Profile UI flows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('routes email vs username logins appropriately without client-side email lookup and shows bilingual generic error', async () => {
    mockSignInEmail.mockResolvedValueOnce({ data: { user: { id: '1' } }, error: null });

    const { unmount } = render(
      <AppProviders>
        <LanguageToggle />
        <LoginForm callbackUrl="/profile" googleEnabled={true} />
      </AppProviders>,
    );

    // Email login
    fireEvent.change(screen.getByLabelText('Email hoặc Tên đăng nhập'), {
      target: { value: 'Student@Example.com' },
    });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), {
      target: { value: 'Password123' },
    });
    fireEvent.click(screen.getByTestId('login-submit-button'));

    await waitFor(() => {
      expect(mockSignInEmail).toHaveBeenCalledWith({
        email: 'student@example.com',
        password: 'Password123',
      });
    });
    expect(mockSignInUsername).not.toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith('/profile');

    // Username login failure -> generic VI error
    mockSignInUsername.mockResolvedValueOnce({
      data: null,
      error: { code: 'INVALID_USERNAME_OR_PASSWORD' },
    });

    fireEvent.change(screen.getByLabelText('Email hoặc Tên đăng nhập'), {
      target: { value: 'ck1_51_hv07' },
    });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), {
      target: { value: 'wrongpass' },
    });
    fireEvent.click(screen.getByTestId('login-submit-button'));

    await waitFor(() => {
      expect(mockSignInUsername).toHaveBeenCalledWith({
        username: 'ck1_51_hv07',
        password: 'wrongpass',
      });
    });
    expect(screen.getByTestId('auth-error')).toHaveTextContent(
      'Thông tin đăng nhập hoặc mật khẩu không chính xác.',
    );

    // Google button triggers social OAuth
    mockSignInSocial.mockResolvedValueOnce({ data: {}, error: null });
    fireEvent.click(screen.getByTestId('google-signin-button'));
    await waitFor(() => {
      expect(mockSignInSocial).toHaveBeenCalledWith({
        provider: 'google',
        callbackURL: '/profile',
      });
    });

    unmount();

    // When Google is not configured, shows clear bilingual error
    render(
      <AppProviders>
        <LanguageToggle />
        <LoginForm callbackUrl="/" googleEnabled={false} />
      </AppProviders>,
    );
    fireEvent.click(screen.getByTestId('language-toggle'));
    fireEvent.click(screen.getByTestId('google-signin-button'));
    expect(screen.getByTestId('auth-error')).toHaveTextContent(
      'Google sign-in is not configured in this environment.',
    );
  });

  it('validates password confirmation and submits RegisterForm with optional username', async () => {
    mockSignUpEmail.mockResolvedValueOnce({ data: { user: { id: '2' } }, error: null });

    render(
      <AppProviders>
        <RegisterForm callbackUrl="/" googleEnabled={false} />
      </AppProviders>,
    );

    fireEvent.change(screen.getByLabelText('Họ và tên'), {
      target: { value: 'Nguyen Van An' },
    });
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'an@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Tên đăng nhập (tùy chọn)'), {
      target: { value: 'ck1_51_hv09' },
    });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), {
      target: { value: 'Password123' },
    });
    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu'), {
      target: { value: 'Different123' },
    });
    fireEvent.click(screen.getByTestId('register-submit-button'));

    expect(screen.getByTestId('auth-error')).toHaveTextContent(
      'Mật khẩu xác nhận không khớp.',
    );
    expect(mockSignUpEmail).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu'), {
      target: { value: 'Password123' },
    });
    fireEvent.click(screen.getByTestId('register-submit-button'));

    await waitFor(() => {
      expect(mockSignUpEmail).toHaveBeenCalledWith({
        name: 'Nguyen Van An',
        email: 'an@example.com',
        username: 'ck1_51_hv09',
        password: 'Password123',
      });
    });
    expect(mockPush).toHaveBeenCalledWith('/');
  });

  it('updates profile language immediately and clears must_change_password banner after password change', async () => {
    const profile: AppUserProfile = {
      id: 'user-7',
      name: 'Tran Hoang',
      email: 'hoang@example.com',
      username: 'ck1_51_hv07',
      displayUsername: 'ck1_51_hv07',
      role: 'student',
      studentCode: 'HV07',
      preferredLang: 'vi',
      mustChangePassword: true,
      hasCredentialPassword: true,
    };

    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: {
              ...profile,
              name: 'Tran Hoang Updated',
              preferredLang: 'en',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ ok: true, mustChangePassword: false }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    render(
      <AppProviders>
        <ProfileClient initialProfile={profile} />
      </AppProviders>,
    );

    expect(screen.getByTestId('must-change-password-banner')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Họ và tên'), {
      target: { value: 'Tran Hoang Updated' },
    });
    fireEvent.change(screen.getByLabelText('Ngôn ngữ giao diện ưa thích'), {
      target: { value: 'en' },
    });
    fireEvent.click(screen.getByTestId('profile-save-button'));

    await waitFor(() => {
      expect(document.documentElement.lang).toBe('en');
    });
    expect(screen.getByTestId('profile-success')).toHaveTextContent(
      'Profile updated successfully.',
    );

    fireEvent.change(screen.getByLabelText('Current password'), {
      target: { value: 'TempPass123' },
    });
    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'StrongPass123' },
    });
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'StrongPass123' },
    });
    fireEvent.click(screen.getByTestId('password-save-button'));

    await waitFor(() => {
      expect(
        screen.queryByTestId('must-change-password-banner'),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByTestId('password-success')).toHaveTextContent(
      'Password updated successfully.',
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
