import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginForm } from '@/components/auth/login-form';
import { RegisterForm } from '@/components/auth/register-form';
import { ProfileClient } from '@/components/profile/profile-client';
import { AppProviders } from '@/components/providers/app-providers';
import { AppShell } from '@/components/shell/app-shell';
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

  it('routes email logins to callbackUrl and redirects mustChangePassword accounts to /profile', async () => {
    mockSignInEmail.mockResolvedValueOnce({
      data: { user: { id: '1', mustChangePassword: false } },
      error: null,
    });

    const { unmount } = render(
      <AppProviders>
        <LoginForm callbackUrl="/courses" googleEnabled={true} />
      </AppProviders>,
    );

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
    expect(mockPush).toHaveBeenCalledWith('/courses');
    unmount();

    mockSignInUsername.mockResolvedValueOnce({
      data: { user: { id: '2', mustChangePassword: true } },
      error: null,
    });

    render(
      <AppProviders>
        <LoginForm callbackUrl="/courses" googleEnabled={true} />
      </AppProviders>,
    );

    fireEvent.change(screen.getByLabelText('Email hoặc Tên đăng nhập'), {
      target: { value: 'ck1_51_hv07' },
    });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), {
      target: { value: 'TempPass123' },
    });
    fireEvent.click(screen.getByTestId('login-submit-button'));

    await waitFor(() => {
      expect(mockSignInUsername).toHaveBeenCalledWith({
        username: 'ck1_51_hv07',
        password: 'TempPass123',
      });
    });
    expect(mockPush).toHaveBeenCalledWith('/profile');
  });

  it('shows bilingual generic errors on wrong username/password, network outage, and Google OAuth', async () => {
    mockSignInUsername.mockResolvedValueOnce({
      data: null,
      error: { code: 'INVALID_USERNAME_OR_PASSWORD', status: 401 },
    });

    const { unmount } = render(
      <AppProviders>
        <LanguageToggle />
        <LoginForm callbackUrl="/profile" googleEnabled={true} />
      </AppProviders>,
    );

    fireEvent.change(screen.getByLabelText('Email hoặc Tên đăng nhập'), {
      target: { value: 'ck1_51_hv07' },
    });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), {
      target: { value: 'wrongpass' },
    });
    fireEvent.click(screen.getByTestId('login-submit-button'));

    await waitFor(() => {
      expect(screen.getByTestId('auth-error')).toHaveTextContent(
        'Thông tin đăng nhập hoặc mật khẩu không chính xác.',
      );
    });

    // Network exception should show generic error, not invalidCredentials
    mockSignInUsername.mockRejectedValueOnce(new Error('Network down'));
    fireEvent.click(screen.getByTestId('login-submit-button'));
    await waitFor(() => {
      expect(screen.getByTestId('auth-error')).toHaveTextContent(
        'Không thể xử lý yêu cầu. Vui lòng thử lại.',
      );
    });

    // Google button triggers social OAuth with errorCallbackURL
    mockSignInSocial.mockResolvedValueOnce({
      data: { url: 'https://accounts.google.com/o/oauth2/v2/auth' },
      error: null,
    });
    fireEvent.click(screen.getByTestId('google-signin-button'));
    await waitFor(() => {
      expect(mockSignInSocial).toHaveBeenCalledWith({
        provider: 'google',
        callbackURL: '/profile',
        errorCallbackURL: '/login?error=oauth_failed&callbackUrl=%2Fprofile',
      });
    });

    unmount();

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

  it('uses window.location.assign for /courses/open/<id> callbackUrl in LoginForm', async () => {
    window.localStorage.clear();
    const assignMock = vi.fn();
    vi.stubGlobal('location', {
      ...window.location,
      assign: assignMock,
    });
    mockPush.mockClear();
    mockSignInUsername.mockResolvedValueOnce({
      data: { user: { id: '1', mustChangePassword: false } },
      error: null,
    });

    render(
      <AppProviders>
        <LoginForm callbackUrl="/courses/open/les-1" googleEnabled={false} />
      </AppProviders>,
    );
    fireEvent.change(screen.getByLabelText('Email hoặc Tên đăng nhập'), {
      target: { value: 'student1' },
    });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), {
      target: { value: 'Password123' },
    });
    fireEvent.click(screen.getByTestId('login-submit-button'));

    await waitFor(() => {
      expect(assignMock).toHaveBeenCalledWith('/courses/open/les-1');
    });
    expect(mockPush).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('validates RegisterForm fields, handles blank username & server errors, and supports Google button', async () => {
    mockSignUpEmail.mockResolvedValueOnce({
      data: { user: { id: '2' } },
      error: null,
    });

    const { unmount } = render(
      <AppProviders>
        <RegisterForm callbackUrl="/" googleEnabled={true} />
      </AppProviders>,
    );

    // Password mismatch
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

    // Valid registration with username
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
    unmount();

    // Google OAuth button on RegisterForm
    const { unmount: unmountGoogle } = render(
      <AppProviders>
        <RegisterForm callbackUrl="/" googleEnabled={true} />
      </AppProviders>,
    );
    mockSignInSocial.mockResolvedValueOnce({
      data: { url: 'https://accounts.google.com/o/oauth2/v2/auth' },
      error: null,
    });
    fireEvent.click(screen.getByTestId('google-signin-button'));
    await waitFor(() => {
      expect(mockSignInSocial).toHaveBeenCalledWith({
        provider: 'google',
        callbackURL: '/',
        errorCallbackURL: '/register?error=oauth_failed',
      });
    });
    unmountGoogle();

    // Blank username omits username property & handles duplicate email error
    mockSignUpEmail.mockResolvedValueOnce({
      data: null,
      error: { code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL' },
    });
    render(
      <AppProviders>
        <RegisterForm callbackUrl="/" googleEnabled={false} />
      </AppProviders>,
    );

    fireEvent.click(screen.getByTestId('google-signin-button'));
    expect(screen.getByTestId('auth-error')).toHaveTextContent(
      'Đăng nhập Google chưa được cấu hình trên môi trường này.',
    );

    fireEvent.change(screen.getByLabelText('Họ và tên'), {
      target: { value: 'Le Binh' },
    });
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'dup@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), {
      target: { value: 'Password123' },
    });
    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu'), {
      target: { value: 'Password123' },
    });
    fireEvent.click(screen.getByTestId('register-submit-button'));

    await waitFor(() => {
      expect(screen.getByTestId('auth-error')).toHaveTextContent(
        'Email này đã được sử dụng cho một tài khoản khác.',
      );
    });
    expect(mockSignUpEmail).toHaveBeenLastCalledWith({
      name: 'Le Binh',
      email: 'dup@example.com',
      password: 'Password123',
    });
    expect(mockPush).toHaveBeenCalledTimes(1);
  });

  it('verifies ProfileClient API payloads, error handling, OAuth-only mode, and clearing mustChangePassword', async () => {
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
        new Response(JSON.stringify({ ok: false, code: 'INVALID_PASSWORD' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, mustChangePassword: false }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    const { unmount } = render(
      <AppProviders>
        <ProfileClient initialProfile={profile} />
      </AppProviders>,
    );

    expect(
      screen.getByTestId('must-change-password-banner'),
    ).toBeInTheDocument();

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
    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Tran Hoang Updated',
        studentCode: 'HV07',
        preferredLang: 'en',
      }),
    });

    // Wrong current password keeps banner visible and shows translated error
    fireEvent.change(screen.getByLabelText('Current password'), {
      target: { value: 'WrongTemp' },
    });
    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'StrongPass123' },
    });
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'StrongPass123' },
    });
    fireEvent.click(screen.getByTestId('password-save-button'));

    await waitFor(() => {
      expect(screen.getByTestId('password-error')).toHaveTextContent(
        'Current password is incorrect.',
      );
    });
    expect(
      screen.getByTestId('must-change-password-banner'),
    ).toBeInTheDocument();

    // Correct current password clears banner
    fireEvent.change(screen.getByLabelText('Current password'), {
      target: { value: 'TempPass123' },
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
    expect(fetchMock).toHaveBeenNthCalledWith(3, '/api/profile/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        currentPassword: 'TempPass123',
        newPassword: 'StrongPass123',
        confirmPassword: 'StrongPass123',
      }),
    });

    unmount();

    // OAuth-only account hides password form and must-change banner
    render(
      <AppProviders>
        <ProfileClient
          initialProfile={{
            ...profile,
            hasCredentialPassword: false,
            mustChangePassword: true,
          }}
        />
      </AppProviders>,
    );
    expect(screen.getByTestId('oauth-only-notice')).toBeInTheDocument();
    expect(
      screen.queryByTestId('password-save-button'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('must-change-password-banner'),
    ).not.toBeInTheDocument();
  });

  it('renders guest vs authenticated AppTopbar state, syncs session preferredLang, and handles signOut errors', async () => {
    const { unmount } = render(
      <AppProviders>
        <AppShell role="guest" user={null}>
          <div>GuestBody</div>
        </AppShell>
      </AppProviders>,
    );

    expect(screen.getByTestId('topbar-login-link')).toHaveAttribute(
      'href',
      '/login',
    );
    expect(screen.queryByTestId('topbar-profile-link')).not.toBeInTheDocument();
    unmount();

    const assignSpy = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, assign: assignSpy },
    });

    render(
      <AppProviders>
        <AppShell
          role="student"
          user={{
            id: 'u-99',
            name: 'Hoang Anh',
            username: 'ck1_51_hv99',
            role: 'student',
            preferredLang: 'en',
            mustChangePassword: true,
          }}
        >
          <div>AuthBody</div>
        </AppShell>
      </AppProviders>,
    );

    await waitFor(() => {
      expect(document.documentElement.lang).toBe('en');
    });
    const profileLink = screen.getByTestId('topbar-profile-link');
    expect(profileLink).toHaveAttribute('href', '/profile');
    expect(profileLink).toHaveTextContent('Hoang Anh');
    expect(profileLink).toHaveTextContent('Change password');

    // Failed signOut keeps user on page and displays error
    mockSignOut.mockResolvedValueOnce({ error: { message: 'Server error' } });
    fireEvent.click(screen.getByTestId('topbar-signout-button'));
    await waitFor(() => {
      expect(screen.getByTestId('topbar-signout-error')).toHaveTextContent(
        'Sign out failed. Please try again.',
      );
    });
    expect(assignSpy).not.toHaveBeenCalled();

    // Successful signOut navigates to /
    mockSignOut.mockResolvedValueOnce({ error: null });
    fireEvent.click(screen.getByTestId('topbar-signout-button'));
    await waitFor(() => {
      expect(assignSpy).toHaveBeenCalledWith('/');
    });
  });
});
