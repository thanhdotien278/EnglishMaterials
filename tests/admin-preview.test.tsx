import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextRequest } from 'next/server';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminOverviewClient } from '@/components/admin/admin-overview-client';
import { AppProviders } from '@/components/providers/app-providers';
import { AppShell } from '@/components/shell/app-shell';
import {
  ADMIN_PREVIEW_COOKIE_NAME,
  getPreviewSession,
  parseAdminPreviewRole,
  resolveEffectiveRole,
} from '@/lib/admin-preview';
import type { AppSession } from '@/lib/auth';
import { LOCALE_STORAGE_KEY } from '@/lib/i18n/messages';
import type { UserRole } from '@/lib/navigation';

const mockGetServerSession = vi.fn<() => Promise<AppSession | null>>();
const mockCookiesGet =
  vi.fn<(name: string) => { name: string; value: string } | undefined>();

vi.mock('@/lib/auth', () => ({
  getServerSession: () => mockGetServerSession(),
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => mockCookiesGet(name),
  }),
  headers: async () => new Headers(),
}));

vi.mock('next/navigation', () => ({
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

function makeSession(role: Exclude<UserRole, 'guest'>): AppSession {
  return {
    user: {
      id: `${role}-1`,
      name: `${role} User`,
      email: `${role}@example.com`,
      username: `${role}_user`,
      displayUsername: `${role}_user`,
      role,
      studentCode: role === 'student' ? 'HV01' : null,
      preferredLang: 'vi',
      mustChangePassword: false,
    },
  };
}

describe('Admin Preview Mode helpers', () => {
  it('validates preview role values and restricts previewing strictly to admins', () => {
    expect(parseAdminPreviewRole('guest')).toBe('guest');
    expect(parseAdminPreviewRole('student')).toBe('student');
    expect(parseAdminPreviewRole('teacher')).toBe('teacher');
    expect(parseAdminPreviewRole('admin')).toBeNull();
    expect(parseAdminPreviewRole('unknown')).toBeNull();
    expect(parseAdminPreviewRole(null)).toBeNull();

    expect(resolveEffectiveRole('admin', 'student')).toBe('student');
    expect(resolveEffectiveRole('admin', 'guest')).toBe('guest');
    expect(resolveEffectiveRole('admin', null)).toBe('admin');
    expect(resolveEffectiveRole('student', 'teacher')).toBe('student');
    expect(resolveEffectiveRole('teacher', 'guest')).toBe('teacher');
    expect(resolveEffectiveRole('guest', 'student')).toBe('guest');

    const adminSession = makeSession('admin');
    expect(getPreviewSession(adminSession, 'guest')).toBeNull();
    expect(getPreviewSession(adminSession, 'student')?.user.role).toBe(
      'student',
    );
    expect(getPreviewSession(adminSession, 'teacher')?.user.role).toBe(
      'teacher',
    );

    const studentSession = makeSession('student');
    expect(getPreviewSession(studentSession, 'teacher')).toBe(studentSession);
  });
});

describe('Admin Preview API (/api/admin/preview)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCookiesGet.mockReturnValue(undefined);
  });

  it('rejects unauthenticated requests with 401 and non-admin users with 403', async () => {
    const { GET, POST, DELETE } = await import('@/app/api/admin/preview/route');

    mockGetServerSession.mockResolvedValueOnce(null);
    const getGuestRes = await GET();
    expect(getGuestRes.status).toBe(401);
    expect(getGuestRes.headers.get('cache-control')).toBe('no-store');

    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    const postStudentRes = await POST(
      new NextRequest('http://localhost:3500/api/admin/preview', {
        method: 'POST',
        headers: {
          origin: 'http://localhost:3500',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ role: 'teacher' }),
      }),
    );
    expect(postStudentRes.status).toBe(403);

    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    const deleteTeacherRes = await DELETE(
      new NextRequest('http://localhost:3500/api/admin/preview', {
        method: 'DELETE',
        headers: { origin: 'http://localhost:3500' },
      }),
    );
    expect(deleteTeacherRes.status).toBe(403);
  });

  it('blocks cross-origin POST and invalid payloads for admin users', async () => {
    const { POST } = await import('@/app/api/admin/preview/route');

    const crossOriginRes = await POST(
      new NextRequest('http://localhost:3500/api/admin/preview', {
        method: 'POST',
        headers: {
          origin: 'https://evil.example',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ role: 'student' }),
      }),
    );
    expect(crossOriginRes.status).toBe(403);

    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const invalidPayloadRes = await POST(
      new NextRequest('http://localhost:3500/api/admin/preview', {
        method: 'POST',
        headers: {
          origin: 'http://localhost:3500',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ role: 'superadmin' }),
      }),
    );
    expect(invalidPayloadRes.status).toBe(400);
  });

  it('lets admins read, set, and clear the HttpOnly preview cookie', async () => {
    const { GET, POST, DELETE } = await import('@/app/api/admin/preview/route');

    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    mockCookiesGet.mockReturnValueOnce({
      name: ADMIN_PREVIEW_COOKIE_NAME,
      value: 'student',
    });
    const getRes = await GET();
    expect(getRes.status).toBe(200);
    await expect(getRes.json()).resolves.toEqual({ previewRole: 'student' });

    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const postRes = await POST(
      new NextRequest('http://localhost:3500/api/admin/preview', {
        method: 'POST',
        headers: {
          origin: 'http://localhost:3500',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ role: 'teacher' }),
      }),
    );
    expect(postRes.status).toBe(200);
    expect(postRes.headers.get('cache-control')).toBe('no-store');
    await expect(postRes.json()).resolves.toEqual({ previewRole: 'teacher' });
    const setCookie = postRes.cookies.get(ADMIN_PREVIEW_COOKIE_NAME);
    expect(setCookie?.value).toBe('teacher');
    expect(setCookie?.httpOnly).toBe(true);

    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const deleteRes = await DELETE(
      new NextRequest('http://localhost:3500/api/admin/preview', {
        method: 'DELETE',
        headers: { origin: 'http://localhost:3500' },
      }),
    );
    expect(deleteRes.status).toBe(200);
    await expect(deleteRes.json()).resolves.toEqual({ previewRole: null });
    expect(deleteRes.cookies.get(ADMIN_PREVIEW_COOKIE_NAME)?.value).toBe('');
  });
});

describe('Admin Preview UI (Banner & Admin Overview Panel)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it('renders AdminPreviewBanner inside AppShell when previewRole is active', () => {
    render(
      <AppProviders>
        <AppShell role="student" previewRole="student">
          <div>Preview Content</div>
        </AppShell>
      </AppProviders>,
    );

    expect(screen.getByTestId('admin-preview-banner')).toBeInTheDocument();
    expect(screen.getByTestId('admin-preview-active-role')).toHaveTextContent(
      'Học viên (Student)',
    );
    expect(screen.getByTestId('admin-preview-admin-link')).toHaveAttribute(
      'href',
      '/admin',
    );
    expect(screen.getByTestId('admin-preview-switch-student')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('allows switching and exiting preview mode from AdminOverviewClient', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ previewRole: 'guest' }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const onPreviewChanged = vi.fn();

    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'en');

    render(
      <AppProviders>
        <AdminOverviewClient
          initialPreviewRole="student"
          onPreviewChanged={onPreviewChanged}
        />
      </AppProviders>,
    );

    await waitFor(() => {
      expect(screen.getByText('Admin Role Preview Mode')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('admin-preview-role-guest'));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith('/api/admin/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'guest' }),
      });
      expect(onPreviewChanged).toHaveBeenCalledWith('guest');
    });

    fireEvent.click(screen.getByTestId('admin-preview-panel-exit'));

    await waitFor(() => {
      expect(onPreviewChanged).toHaveBeenLastCalledWith(null);
    });

    vi.unstubAllGlobals();
  });
});
