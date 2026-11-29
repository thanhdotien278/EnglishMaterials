import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PortalHomePage from '@/app/(portal)/page';
import { AppProviders } from '@/components/providers/app-providers';
import { AppShell } from '@/components/shell/app-shell';
import { LOCALE_STORAGE_KEY } from '@/lib/i18n/messages';
import type { UserRole } from '@/lib/navigation';

let mockPathname = '/';

vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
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

function renderShellWithHome(role: UserRole = 'guest') {
  return render(
    <AppProviders>
      <AppShell role={role}>
        <PortalHomePage />
      </AppShell>
    </AppProviders>,
  );
}

describe('AppShell, LanguageToggle, ThemeToggle, and Responsive Drawer', () => {
  beforeEach(() => {
    mockPathname = '/';
  });

  it('defaults to Vietnamese, switches VI <-> EN instantly, syncs html lang, and preserves local state', async () => {
    renderShellWithHome();

    expect(document.documentElement.lang).toBe('vi');
    expect(screen.getByTestId('topbar-breadcrumb')).toHaveTextContent('Trang chủ');

    // Mutate local component state on the page
    fireEvent.click(screen.getByTestId('sandbox-increment'));
    fireEvent.click(screen.getByTestId('sandbox-increment'));
    const noteInput = screen.getByTestId('sandbox-note-input') as HTMLInputElement;
    fireEvent.change(noteInput, { target: { value: 'Band 8 essay draft' } });

    expect(screen.getByTestId('sandbox-counter')).toHaveTextContent('2');
    expect(noteInput.value).toBe('Band 8 essay draft');

    // Switch VI -> EN
    fireEvent.click(screen.getByTestId('language-toggle'));
    expect(screen.getByTestId('topbar-breadcrumb')).toHaveTextContent('Home');
    expect(document.documentElement.lang).toBe('en');
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en');

    // Local state must remain intact and English learning content stays English
    expect(screen.getByTestId('sandbox-counter')).toHaveTextContent('2');
    expect((screen.getByTestId('sandbox-note-input') as HTMLInputElement).value).toBe(
      'Band 8 essay draft',
    );
    expect(
      screen.getByText('IELTS Academic Writing Task 2 — Argumentative Essays'),
    ).toBeInTheDocument();

    // Switch EN -> VI
    fireEvent.click(screen.getByTestId('language-toggle'));
    expect(screen.getByTestId('topbar-breadcrumb')).toHaveTextContent('Trang chủ');
    expect(document.documentElement.lang).toBe('vi');
    expect(screen.getByTestId('sandbox-counter')).toHaveTextContent('2');
  });

  it('hydrates persisted en locale on mount and falls back to vi on unknown locale', async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
    const { unmount } = renderShellWithHome();

    await waitFor(() => {
      expect(document.documentElement.lang).toBe('en');
    });
    expect(screen.getByTestId('topbar-breadcrumb')).toHaveTextContent('Home');
    unmount();

    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'ja');
    renderShellWithHome();

    await waitFor(() => {
      expect(document.documentElement.lang).toBe('vi');
    });
    expect(screen.getByTestId('topbar-breadcrumb')).toHaveTextContent('Trang chủ');
  });

  it('toggles light -> dark -> light and persists dark theme across remount', async () => {
    const { unmount } = renderShellWithHome();

    const toggle = screen.getByTestId('theme-toggle');
    await waitFor(() => {
      expect(toggle).toHaveTextContent('Sáng');
    });
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    // light -> dark
    fireEvent.click(toggle);
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(true);
    });
    expect(window.localStorage.getItem('theme')).toBe('dark');
    expect(toggle).toHaveTextContent('Tối');

    // Remount with persisted dark theme
    unmount();
    renderShellWithHome();
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(true);
      expect(screen.getByTestId('theme-toggle')).toHaveTextContent('Tối');
    });

    // dark -> light
    fireEvent.click(screen.getByTestId('theme-toggle'));
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(false);
    });
    expect(window.localStorage.getItem('theme')).toBe('light');
    expect(screen.getByTestId('theme-toggle')).toHaveTextContent('Sáng');
  });

  it('displays role-specific badge in topbar and highlights active nav link with segment boundaries', () => {
    mockPathname = '/courses/ielts';
    const { unmount } = renderShellWithHome('student');

    expect(screen.getByTestId('topbar-role-badge')).toHaveTextContent('Học viên');
    expect(screen.getByTestId('topbar-breadcrumb')).toHaveTextContent('Kho khóa học');

    const desktopSidebar = screen.getByTestId('desktop-sidebar');
    const coursesLink = within(desktopSidebar).getByRole('link', {
      name: 'Kho khóa học',
    });
    expect(coursesLink).toHaveAttribute('aria-current', 'page');
    unmount();

    mockPathname = '/courses-faq';
    renderShellWithHome('teacher');
    expect(screen.getByTestId('topbar-role-badge')).toHaveTextContent('Giảng viên');
    const sidebarTeacher = screen.getByTestId('desktop-sidebar');
    const coursesLinkOnFaq = within(sidebarTeacher).getByRole('link', {
      name: 'Kho khóa học',
    });
    expect(coursesLinkOnFaq).not.toHaveAttribute('aria-current', 'page');
  });

  it('toggles desktop sidebar collapse and closes mobile drawer via backdrop, Escape, close button, and nav link', () => {
    renderShellWithHome();

    const desktopSidebar = screen.getByTestId('desktop-sidebar');
    expect(desktopSidebar).toHaveAttribute('data-collapsed', 'false');

    fireEvent.click(screen.getByTestId('sidebar-collapse-button'));
    expect(desktopSidebar).toHaveAttribute('data-collapsed', 'true');

    fireEvent.click(screen.getByTestId('sidebar-collapse-button'));
    expect(desktopSidebar).toHaveAttribute('data-collapsed', 'false');

    expect(screen.queryByTestId('mobile-drawer')).not.toBeInTheDocument();

    // Open and close via backdrop
    fireEvent.click(screen.getByTestId('mobile-menu-button'));
    expect(screen.getByTestId('mobile-drawer')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('mobile-drawer-backdrop'));
    expect(screen.queryByTestId('mobile-drawer')).not.toBeInTheDocument();

    // Open and close via Escape
    fireEvent.click(screen.getByTestId('mobile-menu-button'));
    expect(screen.getByTestId('mobile-drawer')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('mobile-drawer')).not.toBeInTheDocument();

    // Open and close via X button
    fireEvent.click(screen.getByTestId('mobile-menu-button'));
    expect(screen.getByTestId('mobile-drawer')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('mobile-drawer-close'));
    expect(screen.queryByTestId('mobile-drawer')).not.toBeInTheDocument();

    // Open and close via clicking a nav link inside drawer
    fireEvent.click(screen.getByTestId('mobile-menu-button'));
    const drawer = screen.getByTestId('mobile-drawer');
    fireEvent.click(within(drawer).getByRole('link', { name: 'Kho khóa học' }));
    expect(screen.queryByTestId('mobile-drawer')).not.toBeInTheDocument();
  });

  it('defaults interactive state preview to empty without firing role="alert", and switches error retry to loading', () => {
    renderShellWithHome();

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Chưa có dữ liệu');

    fireEvent.click(screen.getByTestId('state-preview-error'));
    expect(screen.getByRole('alert')).toHaveTextContent('Không thể tải dữ liệu');

    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Đang tải dữ liệu');
  });
});
