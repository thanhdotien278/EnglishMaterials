import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminSettingsClient } from '@/components/admin/admin-settings-client';
import { AppProviders } from '@/components/providers/app-providers';
import { AppShell } from '@/components/shell/app-shell';
import {
  DEFAULT_RUNTIME_SYSTEM_SETTINGS,
  SYSTEM_SETTINGS_DEFINITIONS,
  type SystemSettingView,
} from '@/lib/settings/schema';

const mockRouterRefresh = vi.fn();
const mockFetch = vi.fn();
const mockRequirePageAccess = vi.fn();
const mockListSystemSettingsForAdmin = vi.fn();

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

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: mockRouterRefresh,
  }),
  usePathname: () => '/admin/settings',
}));

vi.mock('@/lib/rbac', () => ({
  requirePageAccess: (opts: unknown) => mockRequirePageAccess(opts),
}));

vi.mock('@/lib/settings/queries', () => ({
  listSystemSettingsForAdmin: () => mockListSystemSettingsForAdmin(),
}));

function makeInitialSettings(): SystemSettingView[] {
  return SYSTEM_SETTINGS_DEFINITIONS.map((def) => ({
    key: def.key,
    group: def.group,
    kind: def.kind,
    value: def.defaultValue,
    defaultValue: def.defaultValue,
    isOverridden: false,
    updatedAt: null,
    updatedByName: null,
  }));
}

describe('AdminSettingsPage, AdminSettingsClient, and AppShell runtime settings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    globalThis.fetch = mockFetch as unknown as typeof fetch;
  });

  it('guards /admin/settings for non-admin roles and renders for admins', async () => {
    const { default: AdminSettingsPage } =
      await import('@/app/(portal)/admin/settings/page');

    mockRequirePageAccess.mockResolvedValueOnce({ ok: false });
    const forbiddenTree = await AdminSettingsPage();
    const { unmount } = render(<AppProviders>{forbiddenTree}</AppProviders>);
    expect(screen.getByTestId('forbidden-view')).toBeInTheDocument();
    expect(screen.queryByTestId('admin-settings-page')).not.toBeInTheDocument();
    unmount();

    mockRequirePageAccess.mockResolvedValueOnce({
      ok: true,
      session: { user: { id: 'admin-1', role: 'admin' } },
    });
    mockListSystemSettingsForAdmin.mockResolvedValueOnce({ status: 'error' });
    const errTree = await AdminSettingsPage();
    const { unmount: unmountErr } = render(
      <AppProviders>{errTree}</AppProviders>,
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByTestId('admin-settings-page')).not.toBeInTheDocument();
    unmountErr();

    mockRequirePageAccess.mockResolvedValueOnce({
      ok: true,
      session: { user: { id: 'admin-1', role: 'admin' } },
    });
    mockListSystemSettingsForAdmin.mockResolvedValueOnce({
      status: 'ok',
      settings: makeInitialSettings(),
    });
    const adminTree = await AdminSettingsPage();
    render(<AppProviders>{adminTree}</AppProviders>);
    expect(screen.getByTestId('admin-settings-page')).toBeInTheDocument();
    expect(
      screen.getByTestId('setting-card-site.display_name'),
    ).toBeInTheDocument();
  });

  it('saves and resets settings via /api/admin/settings and refreshes router', async () => {
    const initial = makeInitialSettings();
    const updatedList = initial.map((item) =>
      item.key === 'site.display_name'
        ? {
            ...item,
            value: 'Lớp Cô Lan Hương',
            isOverridden: true,
            updatedAt: '2026-12-09T10:00:00.000Z',
            updatedByName: 'Admin',
          }
        : item,
    );

    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          setting: updatedList[0],
          settings: updatedList,
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          setting: initial[0],
          settings: initial,
        }),
      });

    render(
      <AppProviders>
        <AdminSettingsClient initialSettings={initial} />
      </AppProviders>,
    );

    const input = screen.getByTestId('setting-input-site.display_name');
    fireEvent.change(input, { target: { value: 'Lớp Cô Lan Hương' } });
    fireEvent.click(screen.getByTestId('setting-save-site.display_name'));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: 'site.display_name',
          value: 'Lớp Cô Lan Hương',
        }),
      });
    });

    await waitFor(() => {
      expect(
        screen.getByTestId('setting-reset-site.display_name'),
      ).toBeInTheDocument();
    });
    expect(mockRouterRefresh).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('setting-reset-site.display_name'));
    await waitFor(() => {
      expect(mockFetch).toHaveBeenLastCalledWith('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: 'site.display_name',
          value: null,
        }),
      });
    });
  });

  it('renders runtime display name, announcement, and role-aware maintenance banner in AppShell', () => {
    const { unmount } = render(
      <AppProviders>
        <AppShell
          role="student"
          runtimeSettings={{
            ...DEFAULT_RUNTIME_SYSTEM_SETTINGS,
            displayName: 'Lan Hương Writing',
            supportEmail: 'support@example.com',
            maintenanceEnabled: true,
            maintenanceMessage: 'Hệ thống đang nâng cấp định kỳ.',
          }}
        >
          <div>Content</div>
        </AppShell>
      </AppProviders>,
    );

    expect(screen.getByText('Lan Hương Writing')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Lan Hương Writing' }),
    ).toHaveAttribute('href', '/');
    const maintenanceBanner = screen.getByTestId('system-maintenance-banner');
    expect(maintenanceBanner).toHaveTextContent(
      'Hệ thống đang nâng cấp định kỳ.',
    );
    expect(maintenanceBanner).toHaveTextContent('support@example.com');
    expect(
      screen.queryByTestId('maintenance-manage-link'),
    ).not.toBeInTheDocument();
    unmount();

    const { unmount: unmountAdmin } = render(
      <AppProviders>
        <AppShell
          role="admin"
          runtimeSettings={{
            ...DEFAULT_RUNTIME_SYSTEM_SETTINGS,
            maintenanceEnabled: true,
          }}
        >
          <div>Admin Content</div>
        </AppShell>
      </AppProviders>,
    );
    expect(screen.getByTestId('maintenance-manage-link')).toHaveAttribute(
      'href',
      '/admin/settings',
    );
    unmountAdmin();

    render(
      <AppProviders>
        <AppShell
          role="student"
          runtimeSettings={{
            ...DEFAULT_RUNTIME_SYSTEM_SETTINGS,
            announcement: 'Hạn nộp bài Writing tuần 5 là Chủ nhật.',
          }}
        >
          <div>Announcement Content</div>
        </AppShell>
      </AppProviders>,
    );
    expect(screen.getByTestId('system-announcement-banner')).toHaveTextContent(
      'Hạn nộp bài Writing tuần 5 là Chủ nhật.',
    );
  });

  it('handles integer overflow guard, boolean switch, tab filtering, and API error messages in AdminSettingsClient', async () => {
    const initial = makeInitialSettings();
    const updatedSla = initial.map((item) =>
      item.key === 'policy.default_review_sla_hours'
        ? { ...item, value: 24, isOverridden: true }
        : item,
    );
    const updatedMaintenance = updatedSla.map((item) =>
      item.key === 'maintenance.enabled'
        ? { ...item, value: true, isOverridden: true }
        : item,
    );

    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          setting: updatedSla[6],
          settings: updatedSla,
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        json: async () => ({
          error: 'VALIDATION_ERROR',
          issues: [{ path: 'value', message: 'VALUE_OUT_OF_RANGE' }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          setting: updatedMaintenance[3],
          settings: updatedMaintenance,
        }),
      });

    render(
      <AppProviders>
        <AdminSettingsClient initialSettings={initial} />
      </AppProviders>,
    );

    // 310-digit integer must fail client-side without triggering fetch(null)
    fireEvent.change(
      screen.getByTestId('setting-input-policy.default_ai_daily_quota'),
      { target: { value: '9'.repeat(310) } },
    );
    fireEvent.click(
      screen.getByTestId('setting-save-policy.default_ai_daily_quota'),
    );
    expect(
      screen.getByTestId('setting-error-policy.default_ai_daily_quota'),
    ).toBeInTheDocument();
    expect(mockFetch).not.toHaveBeenCalled();

    // Tab filtering shows only policy cards
    fireEvent.click(screen.getByTestId('settings-tab-policy'));
    expect(
      screen.getByTestId('setting-card-policy.default_review_sla_hours'),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId('setting-card-site.display_name'),
    ).not.toBeInTheDocument();

    // Valid integer save sends numeric payload
    fireEvent.change(
      screen.getByTestId('setting-input-policy.default_review_sla_hours'),
      { target: { value: '24' } },
    );
    fireEvent.click(
      screen.getByTestId('setting-save-policy.default_review_sla_hours'),
    );
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: 'policy.default_review_sla_hours',
          value: 24,
        }),
      });
    });

    // Server validation error renders per-row error message
    fireEvent.change(
      screen.getByTestId('setting-input-policy.default_review_sla_hours'),
      { target: { value: '9999' } },
    );
    fireEvent.click(
      screen.getByTestId('setting-save-policy.default_review_sla_hours'),
    );
    await waitFor(() => {
      expect(
        screen.getByTestId('setting-error-policy.default_review_sla_hours'),
      ).toHaveTextContent('Giá trị số nằm ngoài phạm vi cho phép.');
    });

    // Switch back to all and toggle boolean switch
    fireEvent.click(screen.getByTestId('settings-tab-all'));
    fireEvent.click(screen.getByTestId('setting-input-maintenance.enabled'));
    fireEvent.click(screen.getByTestId('setting-save-maintenance.enabled'));
    await waitFor(() => {
      expect(mockFetch).toHaveBeenLastCalledWith('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: 'maintenance.enabled',
          value: true,
        }),
      });
    });
  });

  it('preserves dirty drafts across initialSettings rerenders and keeps whitespace-only edits disabled', () => {
    const initial = makeInitialSettings();
    const { rerender } = render(
      <AppProviders>
        <AdminSettingsClient initialSettings={initial} />
      </AppProviders>,
    );

    const displayNameInput = screen.getByTestId(
      'setting-input-site.display_name',
    ) as HTMLInputElement;
    const announcementInput = screen.getByTestId(
      'setting-input-site.announcement',
    ) as HTMLInputElement;

    // Whitespace padding around current value keeps save button disabled
    fireEvent.change(displayNameInput, {
      target: { value: '  EnglishMaterials  ' },
    });
    expect(screen.getByTestId('setting-save-site.display_name')).toBeDisabled();

    // Dirty draft on announcement must survive initialSettings reference update
    fireEvent.change(announcementInput, {
      target: { value: 'Thông báo chưa lưu' },
    });

    const refreshedSettings = initial.map((item) =>
      item.key === 'site.display_name'
        ? { ...item, value: 'Updated Server Name', isOverridden: true }
        : item,
    );
    rerender(
      <AppProviders>
        <AdminSettingsClient initialSettings={refreshedSettings} />
      </AppProviders>,
    );

    expect(announcementInput.value).toBe('Thông báo chưa lưu');
    expect(displayNameInput.value).toBe('  EnglishMaterials  ');
  });

  it('renders AI & Grading tab with Claude/ChatGPT/Gemini settings, masked secret save, model picker, and test connection', async () => {
    const initial = makeInitialSettings().map((item) =>
      item.key === 'ai.openai_api_key'
        ? { ...item, envFallbackConfigured: true }
        : item,
    );

    const afterSaveKey = initial.map((item) =>
      item.key === 'ai.anthropic_api_key'
        ? {
            ...item,
            value: '',
            isOverridden: true,
            hasSecret: true,
            secretPreview: '••••7890',
          }
        : item,
    );

    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          setting: afterSaveKey.find((s) => s.key === 'ai.anthropic_api_key'),
          settings: afterSaveKey,
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ok: true,
          provider: 'openai',
          model: 'gpt-4o',
          keySource: 'env',
          latencyMs: 245,
        }),
      });

    render(
      <AppProviders>
        <AdminSettingsClient initialSettings={initial} />
      </AppProviders>,
    );

    fireEvent.click(screen.getByTestId('settings-tab-ai'));
    expect(screen.getByTestId('ai-settings-panel')).toBeInTheDocument();
    expect(screen.getByTestId('ai-provider-card-gemini')).toBeInTheDocument();
    expect(screen.getByTestId('ai-provider-card-openai')).toBeInTheDocument();
    expect(
      screen.getByTestId('ai-provider-card-anthropic'),
    ).toBeInTheDocument();

    // OpenAI shows .env source badge and default active badge
    expect(screen.getByTestId('ai-provider-card-openai')).toHaveTextContent(
      'Đang dùng .env',
    );
    expect(screen.getByTestId('ai-provider-card-openai')).toHaveTextContent(
      'Đang chọn mặc định',
    );

    // Save Anthropic API key -> sends PATCH and updates preview mask without keeping raw key in input
    const claudeKeyInput = screen.getByTestId(
      'setting-input-ai.anthropic_api_key',
    ) as HTMLInputElement;
    expect(claudeKeyInput.type).toBe('password');
    fireEvent.change(claudeKeyInput, {
      target: { value: 'sk-ant-test-key-7890' },
    });
    fireEvent.click(screen.getByTestId('setting-save-ai.anthropic_api_key'));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: 'ai.anthropic_api_key',
          value: 'sk-ant-test-key-7890',
        }),
      });
    });

    await waitFor(() => {
      expect(
        screen.getByTestId('ai-provider-card-anthropic'),
      ).toHaveTextContent('••••7890');
    });
    expect(claudeKeyInput.value).toBe('');

    // Test connection on OpenAI (verifies URL, payload, and latency rendering)
    fireEvent.click(screen.getByTestId('ai-test-btn-openai'));
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/admin/settings/ai-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'openai', model: 'gpt-4o' }),
      });
      expect(screen.getByTestId('ai-test-result-openai')).toHaveTextContent(
        'Kết nối thành công (gpt-4o · 245ms)',
      );
    });

    // Test failed connection renders error alert with upstream detail
    mockFetch.mockResolvedValueOnce({
      ok: false,
      json: async () => ({
        ok: false,
        error: 'AI_PROVIDER_ERROR',
        detail: 'anthropic returned HTTP 401.',
        message: {
          vi: 'Không thể kết nối hoặc nhận phản hồi hợp lệ từ nhà cung cấp AI.',
          en: 'Unable to get a valid response.',
        },
      }),
    });
    fireEvent.click(screen.getByTestId('ai-test-btn-anthropic'));
    await waitFor(() => {
      const alertEl = screen.getByTestId('ai-test-result-anthropic');
      expect(alertEl).toHaveAttribute('role', 'alert');
      expect(alertEl).toHaveTextContent('anthropic returned HTTP 401.');
    });

    // Switch Gemini model select to custom, verify custom input appears, save active provider, and clear DB key
    fireEvent.change(screen.getByTestId('ai-model-select-gemini'), {
      target: { value: '__custom__' },
    });
    const customModelInput = screen.getByTestId(
      'setting-input-ai.gemini_model',
    ) as HTMLInputElement;
    expect(customModelInput).toBeInTheDocument();
    fireEvent.change(customModelInput, {
      target: { value: 'gemini-custom-x' },
    });
    expect(
      screen.getByTestId('setting-save-ai.gemini_model'),
    ).not.toBeDisabled();

    fireEvent.click(screen.getByTestId('ai-active-provider-option-anthropic'));
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        setting: {
          ...afterSaveKey.find((s) => s.key === 'ai.active_provider'),
          value: 'anthropic',
          isOverridden: true,
        },
        settings: afterSaveKey.map((s) =>
          s.key === 'ai.active_provider'
            ? { ...s, value: 'anthropic', isOverridden: true }
            : s,
        ),
      }),
    });
    fireEvent.click(screen.getByTestId('setting-save-ai.active_provider'));
    await waitFor(() => {
      expect(mockFetch).toHaveBeenLastCalledWith('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: 'ai.active_provider',
          value: 'anthropic',
        }),
      });
    });

    // Clear DB key for Anthropic
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        setting: initial.find((s) => s.key === 'ai.anthropic_api_key'),
        settings: initial,
      }),
    });
    fireEvent.click(screen.getByTestId('setting-reset-ai.anthropic_api_key'));
    await waitFor(() => {
      expect(mockFetch).toHaveBeenLastCalledWith('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'ai.anthropic_api_key', value: null }),
      });
    });
  });
});
