import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ForbiddenError, UnauthorizedError } from '@/lib/rbac';
import {
  buildRuntimeSystemSettings,
  DEFAULT_RUNTIME_SYSTEM_SETTINGS,
  extractSettingsApiErrorCode,
  mapSettingsApiErrorToMessageKey,
  SYSTEM_SETTINGS_DEFINITIONS,
  unwrapStoredSettingValue,
  validateSettingUpdate,
  wrapSettingValueForStorage,
} from '@/lib/settings/schema';

const mockGetDb = vi.fn();
const mockRequireRole = vi.fn();
const mockIsAllowedRequestOrigin = vi.fn(() => true);

vi.mock('@/db', () => ({
  getDb: () => mockGetDb(),
}));

vi.mock('@/lib/rbac', async () => {
  const actual =
    await vi.importActual<typeof import('@/lib/rbac')>('@/lib/rbac');
  return {
    ...actual,
    requireRole: (...args: unknown[]) => mockRequireRole(...args),
  };
});

vi.mock('@/lib/auth-helpers', async () => {
  const actual =
    await vi.importActual<typeof import('@/lib/auth-helpers')>(
      '@/lib/auth-helpers',
    );
  return {
    ...actual,
    isAllowedRequestOrigin: () => mockIsAllowedRequestOrigin(),
  };
});

describe('system_settings schema, validation, queries, and API routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsAllowedRequestOrigin.mockReturnValue(true);
    mockRequireRole.mockResolvedValue({
      user: { id: 'admin-1', role: 'admin', isActive: true },
    });
  });

  it('validates whitelisted keys, value constraints, reset null, and runtime fallback', async () => {
    expect(validateSettingUpdate('unknown.key', 'abc')).toEqual({
      ok: false,
      code: 'UNKNOWN_SETTING_KEY',
    });
    expect(validateSettingUpdate('site.support_email', 'not-an-email')).toEqual(
      {
        ok: false,
        code: 'INVALID_EMAIL',
      },
    );
    expect(
      validateSettingUpdate('site.support_email', 'support@example.com'),
    ).toMatchObject({
      ok: true,
      key: 'site.support_email',
      value: 'support@example.com',
    });
    expect(validateSettingUpdate('maintenance.enabled', 'true')).toEqual({
      ok: false,
      code: 'INVALID_SETTING_VALUE',
    });
    expect(validateSettingUpdate('policy.default_review_sla_hours', 0)).toEqual(
      {
        ok: false,
        code: 'VALUE_OUT_OF_RANGE',
      },
    );
    expect(
      validateSettingUpdate('policy.default_review_sla_hours', 24),
    ).toMatchObject({
      ok: true,
      value: 24,
    });
    expect(validateSettingUpdate('site.display_name', null)).toMatchObject({
      ok: true,
      key: 'site.display_name',
      value: null,
    });

    expect(wrapSettingValueForStorage('2026')).toEqual({ v: '2026' });
    expect(unwrapStoredSettingValue({ v: '2026' })).toBe('2026');
    expect(unwrapStoredSettingValue('legacy-bare')).toBe('legacy-bare');

    const built = buildRuntimeSystemSettings([
      { key: 'site.display_name', value: { v: '2026' } },
      { key: 'site.announcement', value: { v: 'true' } },
      { key: 'maintenance.message', value: { v: '"Notice"' } },
      { key: 'maintenance.enabled', value: true }, // backward-compatible bare value
      { key: 'policy.default_ai_daily_quota', value: { v: 9999 } }, // invalid -> fallback default
    ]);
    expect(built).toEqual({
      ...DEFAULT_RUNTIME_SYSTEM_SETTINGS,
      displayName: '2026',
      announcement: 'true',
      maintenanceMessage: '"Notice"',
      maintenanceEnabled: true,
      defaultAiDailyQuota: 5,
    });

    const { getRuntimeSystemSettings } = await import('@/lib/settings/queries');
    mockGetDb.mockReturnValueOnce(null);
    expect(await getRuntimeSystemSettings()).toEqual(
      DEFAULT_RUNTIME_SYSTEM_SETTINGS,
    );

    mockGetDb.mockReturnValueOnce({
      select: () => ({
        from: async () => [
          { key: 'site.display_name', value: { v: 'Lớp Cô Hương' } },
          { key: 'maintenance.enabled', value: { v: true } },
        ],
      }),
    });
    expect(await getRuntimeSystemSettings()).toEqual({
      ...DEFAULT_RUNTIME_SYSTEM_SETTINGS,
      displayName: 'Lớp Cô Hương',
      maintenanceEnabled: true,
    });

    mockGetDb.mockReturnValueOnce({
      select: () => ({
        from: () => Promise.reject(new Error('DB down')),
      }),
    });
    expect(await getRuntimeSystemSettings()).toEqual(
      DEFAULT_RUNTIME_SYSTEM_SETTINGS,
    );
  });

  it('enforces admin RBAC, origin guard, validation, and no-store on GET/PATCH /api/admin/settings', async () => {
    const { GET, PATCH } = await import('@/app/api/admin/settings/route');

    mockRequireRole.mockRejectedValueOnce(new UnauthorizedError());
    const unauthRes = await GET();
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.headers.get('cache-control')).toBe('no-store');

    mockRequireRole.mockRejectedValueOnce(new ForbiddenError());
    const forbiddenRes = await GET();
    expect(forbiddenRes.status).toBe(403);

    mockRequireRole.mockRejectedValueOnce(new UnauthorizedError());
    const patchUnauthRes = await PATCH(
      new Request('http://localhost/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'maintenance.enabled', value: true }),
      }),
    );
    expect(patchUnauthRes.status).toBe(401);

    mockRequireRole.mockRejectedValueOnce(new ForbiddenError());
    const patchForbiddenRes = await PATCH(
      new Request('http://localhost/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'maintenance.enabled', value: true }),
      }),
    );
    expect(patchForbiddenRes.status).toBe(403);
    expect(mockRequireRole).toHaveBeenCalledWith(['admin']);

    mockIsAllowedRequestOrigin.mockReturnValueOnce(false);
    const badOriginRes = await PATCH(
      new Request('http://localhost/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          origin: 'https://evil.example.com',
        },
        body: JSON.stringify({ key: 'maintenance.enabled', value: true }),
      }),
    );
    expect(badOriginRes.status).toBe(403);

    const malformedJsonRes = await PATCH(
      new Request('http://localhost/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: '{invalid-json',
      }),
    );
    expect(malformedJsonRes.status).toBe(400);
    expect(await malformedJsonRes.json()).toEqual({ error: 'INVALID_JSON' });

    const arrayBodyRes = await PATCH(
      new Request('http://localhost/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(['not-an-object']),
      }),
    );
    expect(arrayBodyRes.status).toBe(400);
    expect(await arrayBodyRes.json()).toEqual({
      error: 'VALIDATION_ERROR',
      issues: [{ path: 'body', message: 'INVALID_SETTING_VALUE' }],
    });

    const invalidKeyRes = await PATCH(
      new Request('http://localhost/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'secret.token', value: 'hack' }),
      }),
    );
    expect(invalidKeyRes.status).toBe(400);
    expect(await invalidKeyRes.json()).toEqual({
      error: 'VALIDATION_ERROR',
      issues: [{ path: 'key', message: 'UNKNOWN_SETTING_KEY' }],
    });

    mockGetDb.mockReturnValueOnce(null);
    const getUnavailableRes = await GET();
    expect(getUnavailableRes.status).toBe(503);
    expect(await getUnavailableRes.json()).toEqual({
      error: 'DATABASE_UNAVAILABLE',
    });

    mockGetDb.mockReturnValueOnce(null);
    const patchUnavailableRes = await PATCH(
      new Request('http://localhost/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'maintenance.enabled', value: true }),
      }),
    );
    expect(patchUnavailableRes.status).toBe(503);
    expect(await patchUnavailableRes.json()).toEqual({
      error: 'DATABASE_UNAVAILABLE',
    });

    const storedRows = new Map<
      string,
      { key: string; value: unknown; updatedAt: Date; updatedByName: string }
    >();

    const fakeDb = {
      select: () => ({
        from: () => ({
          leftJoin: async () => [...storedRows.values()],
        }),
      }),
      insert: () => ({
        values: (vals: { key: string; value: unknown; updatedAt: Date }) => ({
          onConflictDoUpdate: async (opts?: {
            set?: { value?: unknown; updatedAt?: Date };
          }) => {
            const existing = storedRows.get(vals.key);
            storedRows.set(vals.key, {
              key: vals.key,
              value:
                existing && opts?.set && 'value' in opts.set
                  ? opts.set.value
                  : vals.value,
              updatedAt:
                existing && opts?.set?.updatedAt
                  ? opts.set.updatedAt
                  : vals.updatedAt,
              updatedByName: 'Admin One',
            });
          },
        }),
      }),
      delete: () => ({
        where: async () => {
          storedRows.delete('maintenance.enabled');
        },
      }),
    };
    mockGetDb.mockReturnValue(fakeDb);

    const patchEnableRes = await PATCH(
      new Request('http://localhost/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'maintenance.enabled', value: true }),
      }),
    );
    expect(patchEnableRes.status).toBe(200);
    expect(patchEnableRes.headers.get('cache-control')).toBe('no-store');
    expect(storedRows.get('maintenance.enabled')?.value).toEqual({ v: true });
    const enableJson = await patchEnableRes.json();
    expect(enableJson.setting).toMatchObject({
      key: 'maintenance.enabled',
      value: true,
      isOverridden: true,
      updatedByName: 'Admin One',
    });
    expect(enableJson.settings).toHaveLength(
      SYSTEM_SETTINGS_DEFINITIONS.length,
    );

    const getRes = await GET();
    expect(getRes.status).toBe(200);
    expect(getRes.headers.get('cache-control')).toBe('no-store');
    const getJson = await getRes.json();
    expect(
      getJson.settings.find(
        (s: { key: string }) => s.key === 'maintenance.enabled',
      )?.value,
    ).toBe(true);

    const resetRes = await PATCH(
      new Request('http://localhost/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'maintenance.enabled', value: null }),
      }),
    );
    expect(resetRes.status).toBe(200);
    const resetJson = await resetRes.json();
    expect(resetJson.setting).toMatchObject({
      key: 'maintenance.enabled',
      value: false,
      isOverridden: false,
    });

    // Second PATCH on an already-overridden key must invoke onConflictDoUpdate set.value
    const firstNamePatch = await PATCH(
      new Request('http://localhost/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: 'site.display_name',
          value: 'Lớp Cô Lan Hương',
        }),
      }),
    );
    expect(firstNamePatch.status).toBe(200);
    expect(storedRows.get('site.display_name')?.value).toEqual({
      v: 'Lớp Cô Lan Hương',
    });

    const secondNamePatch = await PATCH(
      new Request('http://localhost/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'site.display_name', value: '2026' }),
      }),
    );
    expect(secondNamePatch.status).toBe(200);
    expect(storedRows.get('site.display_name')?.value).toEqual({ v: '2026' });

    // Valid key with out-of-range value returns 400 VALIDATION_ERROR
    const outOfRangePatch = await PATCH(
      new Request('http://localhost/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: 'policy.default_review_sla_hours',
          value: 0,
        }),
      }),
    );
    expect(outOfRangePatch.status).toBe(400);
    expect(await outOfRangePatch.json()).toEqual({
      error: 'VALIDATION_ERROR',
      issues: [{ path: 'value', message: 'VALUE_OUT_OF_RANGE' }],
    });

    expect(
      extractSettingsApiErrorCode({
        error: 'VALIDATION_ERROR',
        issues: [{ path: 'value', message: 'VALUE_OUT_OF_RANGE' }],
      }),
    ).toBe('VALUE_OUT_OF_RANGE');
    expect(mapSettingsApiErrorToMessageKey('VALUE_OUT_OF_RANGE')).toBe(
      'admin.settings.error.outOfRange',
    );
    expect(mapSettingsApiErrorToMessageKey('UNKNOWN_SETTING_KEY')).toBe(
      'admin.settings.error.unknownKey',
    );
    expect(mapSettingsApiErrorToMessageKey(null)).toBe(
      'admin.settings.error.generic',
    );
  });
});
