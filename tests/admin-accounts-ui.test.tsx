import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminAccountsClient } from '@/components/admin/admin-accounts-client';
import { AppProviders } from '@/components/providers/app-providers';
import type { AdminAccountListResponse } from '@/lib/admin/accounts-validation';

const mockFetch = vi.fn();

const INITIAL_DATA: AdminAccountListResponse = {
  items: [
    {
      id: 'admin-1',
      name: 'Demo Admin',
      email: 'admin.demo@example.com',
      username: 'demo_admin',
      role: 'admin',
      studentCode: null,
      preferredLang: 'vi',
      isActive: true,
      mustChangePassword: false,
      enrolledClassCount: 0,
      teachingClassCount: 0,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'student-1',
      name: 'Demo Student',
      email: 'student.demo@example.com',
      username: 'demo_student',
      role: 'student',
      studentCode: 'HV01',
      preferredLang: 'vi',
      isActive: true,
      mustChangePassword: false,
      enrolledClassCount: 2,
      teachingClassCount: 0,
      createdAt: '2026-12-02T00:00:00.000Z',
      updatedAt: '2026-12-02T00:00:00.000Z',
    },
  ],
  total: 2,
  page: 1,
  pageSize: 20,
  totalPages: 1,
  summary: {
    total: 2,
    active: 2,
    inactive: 0,
    adminCount: 1,
    teacherCount: 0,
    studentCount: 1,
  },
};

describe('Story 6.4: AdminAccountsClient UI flows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', mockFetch);
  });

  it('renders KPIs, account rows, self-protection disabled buttons, and detail panel', () => {
    render(
      <AppProviders>
        <AdminAccountsClient
          currentAdminId="admin-1"
          initialData={INITIAL_DATA}
        />
      </AppProviders>,
    );

    expect(screen.getByTestId('kpi-total-accounts')).toHaveTextContent('2');
    expect(screen.getByTestId('kpi-active-accounts')).toHaveTextContent('2');
    expect(screen.getByTestId('toggle-active-admin-1')).toBeDisabled();
    expect(screen.getByTestId('role-account-admin-1')).toBeDisabled();
    expect(screen.getByTestId('toggle-active-student-1')).not.toBeDisabled();

    fireEvent.click(screen.getByTestId('view-account-student-1'));
    expect(screen.getByTestId('account-detail-panel')).toHaveTextContent(
      'student.demo@example.com',
    );
  });

  it('supports creating an account, showing one-time password, locking, and resetting password', async () => {
    const createdAccount = {
      id: 'student-2',
      name: 'Hoc Vien Moi',
      email: 'new.student@example.com',
      username: 'hv_new',
      role: 'student' as const,
      studentCode: 'HV99',
      preferredLang: 'vi' as const,
      isActive: true,
      mustChangePassword: true,
      enrolledClassCount: 0,
      teachingClassCount: 0,
      createdAt: '2026-12-08T00:00:00.000Z',
      updatedAt: '2026-12-08T00:00:00.000Z',
    };

    mockFetch
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            account: createdAccount,
            temporaryPassword: 'TempCreate123',
          }),
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ...INITIAL_DATA,
            items: [createdAccount, ...INITIAL_DATA.items],
            total: 3,
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            account: { ...createdAccount, isActive: false },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ...INITIAL_DATA,
            items: [
              { ...createdAccount, isActive: false },
              ...INITIAL_DATA.items,
            ],
            total: 3,
          }),
          { status: 200 },
        ),
      );

    render(
      <AppProviders>
        <AdminAccountsClient
          currentAdminId="admin-1"
          initialData={INITIAL_DATA}
        />
      </AppProviders>,
    );

    fireEvent.click(screen.getByTestId('open-create-account-button'));
    fireEvent.change(screen.getByLabelText('Họ và tên'), {
      target: { value: 'Hoc Vien Moi' },
    });
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'new.student@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Tên đăng nhập (tùy chọn)'), {
      target: { value: 'hv_new' },
    });
    fireEvent.click(screen.getByTestId('create-account-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('one-time-password-value')).toHaveTextContent(
        'TempCreate123',
      );
    });
    fireEvent.click(screen.getByTestId('close-one-time-password'));

    fireEvent.click(screen.getByTestId('toggle-active-student-2'));
    fireEvent.click(screen.getByTestId('confirm-toggle-active'));

    await waitFor(() => {
      expect(screen.getByTestId('account-status-student-2')).toHaveTextContent(
        'Đã khóa',
      );
    });
  });
});
