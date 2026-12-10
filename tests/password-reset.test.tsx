import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ForgotPasswordForm } from '@/components/auth/forgot-password-form';
import { ResetPasswordForm } from '@/components/auth/reset-password-form';
import { AppProviders } from '@/components/providers/app-providers';
import { deliverPasswordResetEmail } from '@/lib/auth/password-reset-delivery';
import {
  forgotPasswordSchema,
  mapAuthErrorToMessageKey,
  resetPasswordSchema,
} from '@/lib/auth-helpers';

const mockPush = vi.fn();
const mockRefresh = vi.fn();
const mockRequestPasswordReset = vi.fn();
const mockResetPassword = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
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
    requestPasswordReset: (payload: unknown) =>
      mockRequestPasswordReset(payload),
    resetPassword: (payload: unknown) => mockResetPassword(payload),
  },
}));

describe('Story 6.3: forgot & reset password flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it('validates schemas and maps reset error codes', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'bad' }).success).toBe(
      false,
    );
    expect(
      forgotPasswordSchema.safeParse({ email: 'USER@Example.com' }).success,
    ).toBe(true);

    expect(
      resetPasswordSchema.safeParse({
        token: 'tok-1',
        newPassword: 'Password123',
        confirmPassword: 'Password124',
      }).success,
    ).toBe(false);
    expect(
      resetPasswordSchema.safeParse({
        token: 'tok-1',
        newPassword: 'Password123',
        confirmPassword: 'Password123',
      }).success,
    ).toBe(true);

    expect(mapAuthErrorToMessageKey({ code: 'INVALID_TOKEN' }, 'reset')).toBe(
      'auth.reset.invalidToken',
    );
  });

  it('deliverPasswordResetEmail supports Resend, webhook, and dev console fallback', async () => {
    const fetchWebhook = vi
      .fn()
      .mockResolvedValue(new Response('ok', { status: 200 }));
    vi.stubEnv('PASSWORD_RESET_WEBHOOK_URL', 'https://hooks.example.com/reset');
    vi.stubEnv('PASSWORD_RESET_WEBHOOK_TOKEN', 'secret-hook');

    const webhookResult = await deliverPasswordResetEmail(
      {
        email: 'hv01@example.com',
        name: 'HV 01',
        url: 'http://localhost:3500/reset-password?token=abc',
        token: 'abc',
        expiresInSec: 3600,
      },
      { fetchImpl: fetchWebhook as unknown as typeof fetch },
    );
    expect(webhookResult.channel).toBe('webhook');
    expect(fetchWebhook).toHaveBeenCalledTimes(1);

    vi.stubEnv('RESEND_API_KEY', 're_123');
    vi.stubEnv('PASSWORD_RESET_FROM_EMAIL', 'noreply@example.com');
    const fetchResend = vi
      .fn()
      .mockResolvedValue(new Response('{"id":"1"}', { status: 200 }));
    const resendResult = await deliverPasswordResetEmail(
      {
        email: 'hv01@example.com',
        name: 'HV 01',
        url: 'http://localhost:3500/reset-password?token=abc',
        token: 'abc',
        expiresInSec: 3600,
      },
      { fetchImpl: fetchResend as unknown as typeof fetch },
    );
    expect(resendResult.channel).toBe('resend');
    expect(fetchResend).toHaveBeenCalledTimes(1);

    const htmlPayload = JSON.parse(
      (fetchResend.mock.calls[0]?.[1] as { body: string }).body,
    ) as { html: string };
    expect(htmlPayload.html).toContain('HV 01');

    const fetchEscaped = vi
      .fn()
      .mockResolvedValue(new Response('{"id":"2"}', { status: 200 }));
    await deliverPasswordResetEmail(
      {
        email: 'hv02@example.com',
        name: '<script>alert(1)</script>',
        url: 'https://levienlanhuong.com/reset-password?token=a&b=c',
        token: 'abc',
        expiresInSec: 3600,
      },
      { fetchImpl: fetchEscaped as unknown as typeof fetch },
    );
    const escapedBody = JSON.parse(
      (fetchEscaped.mock.calls[0]?.[1] as { body: string }).body,
    ) as { html: string };
    expect(escapedBody.html).not.toContain('<script>');
    expect(escapedBody.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('ForgotPasswordForm validates email and renders anti-enumeration success state', async () => {
    mockRequestPasswordReset.mockResolvedValueOnce({ data: { status: true } });

    render(
      <AppProviders>
        <ForgotPasswordForm />
      </AppProviders>,
    );

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'invalid-email' },
    });
    fireEvent.click(screen.getByTestId('forgot-submit-button'));
    expect(screen.getByTestId('auth-error')).toBeInTheDocument();
    expect(mockRequestPasswordReset).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'student@example.com' },
    });
    fireEvent.click(screen.getByTestId('forgot-submit-button'));

    await waitFor(() => {
      expect(mockRequestPasswordReset).toHaveBeenCalledWith({
        email: 'student@example.com',
        redirectTo: '/reset-password',
      });
    });
    expect(screen.getByTestId('forgot-password-success')).toBeInTheDocument();
  });

  it('ResetPasswordForm handles missing token, mismatch, and successful reset', async () => {
    const { unmount } = render(
      <AppProviders>
        <ResetPasswordForm token={null} />
      </AppProviders>,
    );
    expect(screen.getByTestId('reset-invalid-token')).toBeInTheDocument();
    unmount();

    mockResetPassword.mockResolvedValueOnce({ data: { status: true } });
    render(
      <AppProviders>
        <ResetPasswordForm token="valid-token-123" />
      </AppProviders>,
    );

    fireEvent.change(screen.getByLabelText('Mật khẩu mới'), {
      target: { value: 'NewPass123!' },
    });
    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu'), {
      target: { value: 'Mismatch123!' },
    });
    fireEvent.click(screen.getByTestId('reset-submit-button'));
    expect(screen.getByTestId('auth-error')).toBeInTheDocument();
    expect(mockResetPassword).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu'), {
      target: { value: 'NewPass123!' },
    });
    fireEvent.click(screen.getByTestId('reset-submit-button'));

    await waitFor(() => {
      expect(mockResetPassword).toHaveBeenCalledWith({
        newPassword: 'NewPass123!',
        token: 'valid-token-123',
      });
      expect(mockPush).toHaveBeenCalledWith('/login?reset=success');
    });
  });
});
