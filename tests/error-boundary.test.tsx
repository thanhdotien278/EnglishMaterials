import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AppErrorBoundary from '@/app/error';
import { AppProviders } from '@/components/providers/app-providers';
import { LOCALE_STORAGE_KEY } from '@/lib/i18n/messages';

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

describe('Runtime Error Boundary (src/app/error.tsx)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders Vietnamese error UI, invokes reset() on retry, and hides raw error details', () => {
    const reset = vi.fn();
    const sensitiveError = Object.assign(
      new Error('DATABASE_URL=postgres://secret:password@host/db'),
      { digest: 'secret-digest-123' },
    );

    render(
      <AppProviders>
        <AppErrorBoundary error={sensitiveError} reset={reset} />
      </AppProviders>,
    );

    const view = screen.getByTestId('error-boundary-view');
    expect(view).toHaveAttribute('role', 'alert');
    expect(screen.getByText('Lỗi hệ thống')).toBeInTheDocument();
    expect(
      screen.getByText('Đã xảy ra sự cố ngoài ý muốn'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Hệ thống gặp lỗi tạm thời khi xử lý trang này. Bạn có thể thử tải lại hoặc quay về trang chủ.',
      ),
    ).toBeInTheDocument();

    const retryButton = screen.getByTestId('error-boundary-retry');
    expect(retryButton).toHaveTextContent('Thử lại');
    fireEvent.click(retryButton);
    expect(reset).toHaveBeenCalledTimes(1);

    const homeLink = screen.getByTestId('error-boundary-home');
    expect(homeLink).toHaveAttribute('href', '/');
    expect(homeLink).toHaveTextContent('Về trang chủ');

    expect(document.body.textContent).not.toContain('DATABASE_URL');
    expect(document.body.textContent).not.toContain('secret-digest-123');
  });

  it('switches to English error copy via localStorage or language toggle', async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
    const reset = vi.fn();
    const error = new Error('Unexpected failure');

    const { unmount } = render(
      <AppProviders>
        <AppErrorBoundary error={error} reset={reset} />
      </AppProviders>,
    );

    await waitFor(() => {
      expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    });
    expect(screen.getByText('Runtime Error')).toBeInTheDocument();
    expect(screen.getByTestId('error-boundary-retry')).toHaveTextContent(
      'Try again',
    );
    expect(screen.getByTestId('error-boundary-home')).toHaveTextContent(
      'Back to Home',
    );
    unmount();

    window.localStorage.clear();
    render(
      <AppProviders>
        <AppErrorBoundary error={error} reset={reset} />
      </AppProviders>,
    );

    fireEvent.click(screen.getByTestId('language-toggle'));

    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    expect(screen.getByTestId('error-boundary-retry')).toHaveTextContent(
      'Try again',
    );
    expect(screen.getByTestId('error-boundary-home')).toHaveTextContent(
      'Back to Home',
    );
  });
});
