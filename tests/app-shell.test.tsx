import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/components/providers/app-providers';
import { useLanguage } from '@/components/providers/language-provider';
import { AppShell } from '@/components/shell/app-shell';
import { Button } from '@/components/ui/button';
import { StateFeedback } from '@/components/ui/state-feedback';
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

function ShellTestHarness() {
  const { t } = useLanguage();
  const [bookmarks, setBookmarks] = useState(0);
  const [note, setNote] = useState('');
  const [previewState, setPreviewState] = useState<
    'empty' | 'loading' | 'error'
  >('empty');

  return (
    <div className="space-y-4">
      <h1 lang="en">IELTS Academic Writing Task 2 — Argumentative Essays</h1>
      <p>{t('home.heroTitle')}</p>
      <span data-testid="sandbox-counter">{bookmarks}</span>
      <button
        type="button"
        data-testid="sandbox-increment"
        onClick={() => setBookmarks((count) => count + 1)}
      >
        +1
      </button>
      <input
        type="text"
        value={note}
        onChange={(event) => setNote(event.target.value)}
        data-testid="sandbox-note-input"
      />
      <Button
        type="button"
        data-testid="state-preview-error"
        onClick={() => setPreviewState('error')}
      >
        {t('state.errorTitle')}
      </Button>
      <StateFeedback
        kind={previewState}
        onRetry={
          previewState === 'error'
            ? () => setPreviewState('loading')
            : undefined
        }
      />
    </div>
  );
}

function renderShellWithHarness(role: UserRole = 'guest') {
  return render(
    <AppProviders>
      <AppShell role={role}>
        <ShellTestHarness />
      </AppShell>
    </AppProviders>,
  );
}

describe('AppShell, LanguageToggle, ThemeToggle, and Responsive Drawer', () => {
  beforeEach(() => {
    mockPathname = '/';
  });

  it('defaults to Vietnamese, switches VI <-> EN instantly, syncs html lang, and preserves local state', async () => {
    renderShellWithHarness();

    expect(document.documentElement.lang).toBe('vi');
    expect(screen.getByTestId('topbar-breadcrumb')).toHaveTextContent(
      'Trang chủ',
    );

    // Mutate local component state on the page
    fireEvent.click(screen.getByTestId('sandbox-increment'));
    fireEvent.click(screen.getByTestId('sandbox-increment'));
    const noteInput = screen.getByTestId(
      'sandbox-note-input',
    ) as HTMLInputElement;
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
    expect(
      (screen.getByTestId('sandbox-note-input') as HTMLInputElement).value,
    ).toBe('Band 8 essay draft');
    expect(
      screen.getByText('IELTS Academic Writing Task 2 — Argumentative Essays'),
    ).toBeInTheDocument();

    // Switch EN -> VI
    fireEvent.click(screen.getByTestId('language-toggle'));
    expect(screen.getByTestId('topbar-breadcrumb')).toHaveTextContent(
      'Trang chủ',
    );
    expect(document.documentElement.lang).toBe('vi');
    expect(screen.getByTestId('sandbox-counter')).toHaveTextContent('2');
  });

  it('hydrates persisted en locale on mount and falls back to vi on unknown locale', async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
    const { unmount } = renderShellWithHarness();

    await waitFor(() => {
      expect(document.documentElement.lang).toBe('en');
    });
    expect(screen.getByTestId('topbar-breadcrumb')).toHaveTextContent('Home');
    unmount();

    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'ja');
    renderShellWithHarness();

    await waitFor(() => {
      expect(document.documentElement.lang).toBe('vi');
    });
    expect(screen.getByTestId('topbar-breadcrumb')).toHaveTextContent(
      'Trang chủ',
    );
  });

  it('toggles light -> dark -> light and persists dark theme across remount', async () => {
    const { unmount } = renderShellWithHarness();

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
    renderShellWithHarness();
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
    const { unmount } = renderShellWithHarness('student');

    expect(screen.getByTestId('topbar-role-badge')).toHaveTextContent(
      'Học viên',
    );
    expect(screen.getByTestId('topbar-breadcrumb')).toHaveTextContent(
      'Kho khóa học',
    );

    const desktopSidebar = screen.getByTestId('desktop-sidebar');
    const coursesLink = within(desktopSidebar).getByRole('link', {
      name: 'Kho khóa học',
    });
    expect(coursesLink).toHaveAttribute('aria-current', 'page');
    unmount();

    mockPathname = '/courses-faq';
    const { unmount: unmountTeacher } = renderShellWithHarness('teacher');
    expect(screen.getByTestId('topbar-role-badge')).toHaveTextContent(
      'Giảng viên',
    );
    const sidebarTeacher = screen.getByTestId('desktop-sidebar');
    const coursesLinkOnFaq = within(sidebarTeacher).getByRole('link', {
      name: 'Kho khóa học',
    });
    expect(coursesLinkOnFaq).not.toHaveAttribute('aria-current', 'page');
    unmountTeacher();

    mockPathname = '/admin/lessons';
    renderShellWithHarness('admin');
    const sidebarAdmin = screen.getByTestId('desktop-sidebar');
    const adminLessonsLink = within(sidebarAdmin).getByRole('link', {
      name: 'Quản lý bài giảng',
    });
    const adminOverviewLink = within(sidebarAdmin).getByRole('link', {
      name: 'Quản trị hệ thống',
    });
    expect(adminLessonsLink).toHaveAttribute('aria-current', 'page');
    expect(adminOverviewLink).not.toHaveAttribute('aria-current', 'page');
  });

  it('toggles desktop sidebar collapse and closes mobile drawer via backdrop, Escape, close button, and nav link', () => {
    renderShellWithHarness();

    const desktopSidebar = screen.getByTestId('desktop-sidebar');
    expect(desktopSidebar).toHaveAttribute('data-collapsed', 'false');
    expect(desktopSidebar.className).toContain('lg:sticky');
    expect(desktopSidebar.className).toContain('lg:h-screen');

    const collapseBtn = screen.getByTestId('sidebar-collapse-button');
    expect(collapseBtn).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(collapseBtn);
    expect(desktopSidebar).toHaveAttribute('data-collapsed', 'true');

    const expandBtn = screen.getByTestId('sidebar-collapse-button');
    const nav = within(desktopSidebar).getByRole('navigation', {
      name: 'Primary navigation',
    });
    expect(expandBtn).toHaveAttribute('aria-expanded', 'false');
    expect(
      expandBtn.compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    fireEvent.click(expandBtn);
    expect(desktopSidebar).toHaveAttribute('data-collapsed', 'false');
    expect(screen.getByTestId('sidebar-collapse-button')).toHaveAttribute(
      'aria-expanded',
      'true',
    );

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
    renderShellWithHarness();

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Chưa có dữ liệu');

    fireEvent.click(screen.getByTestId('state-preview-error'));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Không thể tải dữ liệu',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Đang tải dữ liệu');
  });

  it('shows and hides sidebar navigation groups accurately by role (guest, student, teacher, admin)', () => {
    const expectations: Array<{
      role: UserRole;
      visible: string[];
      hidden: string[];
    }> = [
      {
        role: 'guest',
        visible: ['Trang chủ', 'Kho khóa học', 'Lý thuyết viết'],
        hidden: [
          'Kết quả của tôi',
          'Phòng luyện viết',
          'Quản lý lớp học',
          'Chấm bài',
          'Báo cáo lớp',
          'Quản trị hệ thống',
          'Cài đặt hệ thống',
          'Hồ sơ cá nhân',
        ],
      },
      {
        role: 'student',
        visible: [
          'Trang chủ',
          'Kho khóa học',
          'Lý thuyết viết',
          'Kết quả của tôi',
          'Phòng luyện viết',
          'Hồ sơ cá nhân',
        ],
        hidden: [
          'Quản lý lớp học',
          'Chấm bài',
          'Báo cáo lớp',
          'Quản trị hệ thống',
          'Cài đặt hệ thống',
        ],
      },
      {
        role: 'teacher',
        visible: [
          'Trang chủ',
          'Kho khóa học',
          'Lý thuyết viết',
          'Quản lý lớp học',
          'Chấm bài',
          'Báo cáo lớp',
          'Hồ sơ cá nhân',
        ],
        hidden: [
          'Kết quả của tôi',
          'Phòng luyện viết',
          'Quản trị hệ thống',
          'Cài đặt hệ thống',
        ],
      },
      {
        role: 'admin',
        visible: [
          'Trang chủ',
          'Kho khóa học',
          'Lý thuyết viết',
          'Quản lý lớp học',
          'Chấm bài',
          'Báo cáo lớp',
          'Quản trị hệ thống',
          'Cài đặt hệ thống',
          'Hồ sơ cá nhân',
        ],
        hidden: ['Kết quả của tôi', 'Phòng luyện viết'],
      },
    ];

    for (const entry of expectations) {
      const { unmount } = renderShellWithHarness(entry.role);
      const sidebar = screen.getByTestId('desktop-sidebar');

      for (const label of entry.visible) {
        expect(
          within(sidebar).getByRole('link', { name: label }),
        ).toBeInTheDocument();
      }
      for (const label of entry.hidden) {
        expect(
          within(sidebar).queryByRole('link', { name: label }),
        ).not.toBeInTheDocument();
      }
      unmount();
    }
  });
});
