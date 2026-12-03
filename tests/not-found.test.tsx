import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import NotFound from '@/app/not-found';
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

describe('Custom 404 Not Found page (src/app/not-found.tsx)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders Vietnamese 404 copy and Home / Course Hub links by default', () => {
    render(
      <AppProviders>
        <NotFound />
      </AppProviders>,
    );

    expect(screen.getByTestId('not-found-view')).toBeInTheDocument();
    expect(screen.getByText('404 Not Found')).toBeInTheDocument();
    expect(
      screen.getByText('Không tìm thấy trang bạn yêu cầu'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Đường dẫn có thể đã thay đổi, bị gỡ bỏ hoặc không tồn tại trên hệ thống EnglishMaterials.',
      ),
    ).toBeInTheDocument();

    const homeLink = screen.getByTestId('not-found-home');
    expect(homeLink).toHaveAttribute('href', '/');
    expect(homeLink).toHaveTextContent('Về trang chủ');

    const coursesLink = screen.getByTestId('not-found-courses');
    expect(coursesLink).toHaveAttribute('href', '/courses');
    expect(coursesLink).toHaveTextContent('Mở Kho khóa học');
  });

  it('switches to English 404 copy via localStorage or language toggle', async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'en');

    const { unmount } = render(
      <AppProviders>
        <NotFound />
      </AppProviders>,
    );

    await waitFor(() => {
      expect(screen.getByText('Page not found')).toBeInTheDocument();
    });
    expect(screen.getByTestId('not-found-home')).toHaveTextContent(
      'Back to Home',
    );
    expect(screen.getByTestId('not-found-courses')).toHaveTextContent(
      'Open Course Hub',
    );
    unmount();

    window.localStorage.clear();
    render(
      <AppProviders>
        <NotFound />
      </AppProviders>,
    );

    const langToggle = screen.getByTestId('language-toggle');
    fireEvent.click(langToggle);

    expect(screen.getByText('Page not found')).toBeInTheDocument();
    expect(screen.getByTestId('not-found-home')).toHaveTextContent(
      'Back to Home',
    );
    expect(screen.getByTestId('not-found-courses')).toHaveTextContent(
      'Open Course Hub',
    );
  });
});
