import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveAiRuntimeConfigFromRows } from '@/lib/ai/runtime-config';
import { ForbiddenError, UnauthorizedError } from '@/lib/rbac';
import {
  DEFAULT_RUNTIME_SYSTEM_SETTINGS,
  validateSettingUpdate,
} from '@/lib/settings/schema';
import {
  decryptSecret,
  ENCRYPTED_SECRET_PREFIX,
  encryptSecret,
  isEncryptedSecretValue,
  maskApiKeyPreview,
} from '@/lib/settings/secret-crypto';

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

describe('Epic 7: AI settings secret crypto, validation, runtime resolution, and ai-test API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsAllowedRequestOrigin.mockReturnValue(true);
    mockRequireRole.mockResolvedValue({
      user: { id: 'admin-1', role: 'admin', isActive: true },
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('encrypts secrets with AES-256-GCM random IV, masks preview, and fails closed on tampering', () => {
    const plain = 'sk-proj-test-secret-1234';
    const enc1 = encryptSecret(plain);
    const enc2 = encryptSecret(plain);

    expect(enc1.startsWith(ENCRYPTED_SECRET_PREFIX)).toBe(true);
    expect(isEncryptedSecretValue(enc1)).toBe(true);
    expect(enc1).not.toContain(plain);
    expect(enc1).not.toBe(enc2);
    expect(decryptSecret(enc1)).toBe(plain);
    expect(decryptSecret(enc2)).toBe(plain);

    // Tampered ciphertext returns null
    const tampered = `${enc1.slice(0, -4)}AAAA`;
    expect(decryptSecret(tampered)).toBeNull();
    expect(decryptSecret('plain-unencrypted')).toBeNull();

    expect(maskApiKeyPreview(plain)).toBe('••••1234');
    expect(maskApiKeyPreview('short')).toBe('••••');
    expect(maskApiKeyPreview('')).toBe('');
  });

  it('validates AI provider/model/key settings and excludes secrets from RuntimeSystemSettings', () => {
    expect(validateSettingUpdate('ai.active_provider', 'openai')).toMatchObject(
      {
        ok: true,
        value: 'openai',
      },
    );
    expect(validateSettingUpdate('ai.active_provider', 'grok')).toEqual({
      ok: false,
      code: 'INVALID_SETTING_VALUE',
    });

    expect(
      validateSettingUpdate('ai.openai_model', 'gpt-4o-mini'),
    ).toMatchObject({
      ok: true,
      value: 'gpt-4o-mini',
    });
    expect(validateSettingUpdate('ai.gemini_model', '../evil')).toEqual({
      ok: false,
      code: 'INVALID_AI_MODEL',
    });
    expect(validateSettingUpdate('ai.anthropic_api_key', 'short')).toEqual({
      ok: false,
      code: 'VALUE_TOO_SHORT',
    });
    expect(
      validateSettingUpdate('ai.anthropic_api_key', 'sk-ant-valid-1234'),
    ).toMatchObject({
      ok: true,
      value: 'sk-ant-valid-1234',
    });
    expect(validateSettingUpdate('ai.anthropic_api_key', null)).toMatchObject({
      ok: true,
      value: null,
    });

    const runtimeKeys = Object.keys(DEFAULT_RUNTIME_SYSTEM_SETTINGS);
    expect(runtimeKeys.some((k) => k.toLowerCase().includes('apikey'))).toBe(
      false,
    );
  });

  it('never leaks plaintext or ciphertext API keys in listSystemSettingsForAdmin and encrypts on upsert', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-env-openai-9999');
    const storedRows = new Map<
      string,
      { key: string; value: unknown; updatedAt: Date }
    >();

    const db = {
      select: () => ({
        from: () => ({
          leftJoin: async () =>
            Array.from(storedRows.values()).map((r) => ({
              key: r.key,
              value: r.value,
              updatedAt: r.updatedAt,
              updatedByName: 'Admin',
            })),
        }),
      }),
      insert: () => ({
        values: (vals: { key: string; value: unknown; updatedAt: Date }) => ({
          onConflictDoUpdate: async (opts: {
            set: { value: unknown; updatedAt: Date };
          }) => {
            storedRows.set(vals.key, {
              key: vals.key,
              value: opts.set.value,
              updatedAt: opts.set.updatedAt,
            });
          },
        }),
      }),
    };
    mockGetDb.mockReturnValue(db);

    const { listSystemSettingsForAdmin, upsertSystemSetting } =
      await import('@/lib/settings/queries');

    const secretInput = 'sk-ant-live-secret-5678';
    const upsertRes = await upsertSystemSetting(
      'ai.anthropic_api_key',
      secretInput,
      'admin-1',
    );
    expect(upsertRes.ok).toBe(true);

    const storedPayload = storedRows.get('ai.anthropic_api_key')?.value as {
      v: string;
    };
    expect(storedPayload.v.startsWith(ENCRYPTED_SECRET_PREFIX)).toBe(true);
    expect(storedPayload.v).not.toContain(secretInput);

    const listed = await listSystemSettingsForAdmin();
    expect(listed.status).toBe('ok');
    if (listed.status === 'ok') {
      const anthropicKey = listed.settings.find(
        (s) => s.key === 'ai.anthropic_api_key',
      );
      expect(anthropicKey).toMatchObject({
        value: '',
        isOverridden: true,
        hasSecret: true,
        secretPreview: '••••5678',
        envFallbackConfigured: false,
      });

      const openaiKey = listed.settings.find(
        (s) => s.key === 'ai.openai_api_key',
      );
      expect(openaiKey).toMatchObject({
        value: '',
        isOverridden: false,
        hasSecret: false,
        secretPreview: null,
        envFallbackConfigured: true,
      });
    }
  });

  it('resolves runtime AI config preferring DB overrides over env fallbacks', () => {
    vi.stubEnv('AI_PROVIDER', '');
    expect(resolveAiRuntimeConfigFromRows([]).activeProvider).toBe('openai');

    vi.stubEnv('AI_PROVIDER', 'gemini');
    vi.stubEnv('OPENAI_API_KEY', 'sk-env-openai-1111');
    vi.stubEnv('OPENAI_MODEL', 'gpt-4o');

    const encryptedGemini = encryptSecret('gm-db-secret-2222');
    const resolved = resolveAiRuntimeConfigFromRows([
      { key: 'ai.active_provider', value: { v: 'openai' } },
      { key: 'ai.openai_model', value: { v: 'gpt-4o-mini' } },
      { key: 'ai.gemini_api_key', value: { v: encryptedGemini } },
      { key: 'ai.anthropic_api_key', value: { v: 'enc:v1:broken:tag:data' } },
    ]);

    expect(resolved.activeProvider).toBe('openai');
    expect(resolved.hasDbOverrides).toBe(true);
    expect(resolved.providers.openai).toMatchObject({
      model: 'gpt-4o-mini',
      apiKey: 'sk-env-openai-1111',
      keySource: 'env',
    });
    expect(resolved.providers.gemini).toMatchObject({
      apiKey: 'gm-db-secret-2222',
      keySource: 'db',
    });
    expect(resolved.providers.anthropic).toMatchObject({
      apiKey: '',
      keySource: 'none',
    });
  });

  it('enforces RBAC, origin guard, validation, and live test response on POST /api/admin/settings/ai-test', async () => {
    const { POST } = await import('@/app/api/admin/settings/ai-test/route');

    mockIsAllowedRequestOrigin.mockReturnValueOnce(false);
    const badOrigin = await POST(
      new Request('http://localhost/api/admin/settings/ai-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'openai' }),
      }),
    );
    expect(badOrigin.status).toBe(403);

    mockRequireRole.mockRejectedValueOnce(new UnauthorizedError());
    const unauth = await POST(
      new Request('http://localhost/api/admin/settings/ai-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'openai' }),
      }),
    );
    expect(unauth.status).toBe(401);

    mockRequireRole.mockRejectedValueOnce(new ForbiddenError());
    const forbidden = await POST(
      new Request('http://localhost/api/admin/settings/ai-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'openai' }),
      }),
    );
    expect(forbidden.status).toBe(403);

    const invalidModel = await POST(
      new Request('http://localhost/api/admin/settings/ai-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'openai', model: '../bad' }),
      }),
    );
    expect(invalidModel.status).toBe(400);

    // Missing key -> 503
    vi.stubEnv('OPENAI_API_KEY', '');
    mockGetDb.mockReturnValue(null);
    const missingKey = await POST(
      new Request('http://localhost/api/admin/settings/ai-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'openai' }),
      }),
    );
    expect(missingKey.status).toBe(503);
    await expect(missingKey.json()).resolves.toMatchObject({
      ok: false,
      error: 'AI_PROVIDER_UNCONFIGURED',
    });

    // Live mock success -> 200 without leaking key
    vi.stubEnv('OPENAI_API_KEY', 'sk-test-secret-do-not-leak');
    const mockVendorFetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            choices: [{ message: { content: '{"ok":true}' } }],
            usage: {
              prompt_tokens: 10,
              completion_tokens: 5,
              total_tokens: 15,
            },
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal('fetch', mockVendorFetch);

    const okRes = await POST(
      new Request('http://localhost/api/admin/settings/ai-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'openai', model: 'gpt-4o-mini' }),
      }),
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get('cache-control')).toBe('no-store');
    const bodyText = await okRes.text();
    expect(bodyText).not.toContain('sk-test-secret-do-not-leak');
    expect(JSON.parse(bodyText)).toMatchObject({
      ok: true,
      provider: 'openai',
      model: 'gpt-4o-mini',
      keySource: 'env',
    });
  });

  it('covers getRuntimeAiConfig DB query/error fallback, getPublicAiGradingOptions, env model parity in listSystemSettingsForAdmin, and production fail-closed crypto', async () => {
    const { getRuntimeAiConfig, getPublicAiGradingOptions } =
      await import('@/lib/ai/runtime-config');
    const { listSystemSettingsForAdmin } =
      await import('@/lib/settings/queries');
    const {
      coerceStoredSettingValue,
      getSettingDefinition,
      mapSettingsApiErrorToMessageKey,
    } = await import('@/lib/settings/schema');
    const { PATCH } = await import('@/app/api/admin/settings/route');

    // 1. coerceStoredSettingValue never returns raw enc:v1 ciphertext
    const secretDef = getSettingDefinition('ai.openai_api_key')!;
    expect(
      coerceStoredSettingValue(secretDef, { v: 'enc:v1:abc:def:ghi' }),
    ).toBe('');
    expect(
      validateSettingUpdate('ai.openai_api_key', 'sk-with space-1234'),
    ).toEqual({
      ok: false,
      code: 'INVALID_SETTING_VALUE',
    });

    // 2. Short SETTINGS_ENCRYPTION_KEY throws explicitly; production without secrets fails closed with 503
    vi.stubEnv('SETTINGS_ENCRYPTION_KEY', 'too-short');
    vi.stubEnv('BETTER_AUTH_SECRET', 'valid-long-auth-secret-123456');
    expect(() => encryptSecret('sk-test-12345678')).toThrow(
      'SETTINGS_ENCRYPTION_KEY_TOO_SHORT',
    );

    vi.stubEnv('SETTINGS_ENCRYPTION_KEY', '');
    vi.stubEnv('BETTER_AUTH_SECRET', '');
    vi.stubEnv('NODE_ENV', 'production');
    expect(() => encryptSecret('sk-test-12345678')).toThrow(
      'SETTINGS_ENCRYPTION_KEY_MISSING',
    );

    mockGetDb.mockReturnValue({});
    const prodPatchRes = await PATCH(
      new Request('http://localhost/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: 'ai.openai_api_key',
          value: 'sk-prod-test-12345678',
        }),
      }),
    );
    expect(prodPatchRes.status).toBe(503);
    await expect(prodPatchRes.json()).resolves.toEqual({
      error: 'SECRET_ENCRYPTION_UNCONFIGURED',
    });
    expect(
      mapSettingsApiErrorToMessageKey('SECRET_ENCRYPTION_UNCONFIGURED'),
    ).toBe('admin.settings.error.secretEncryptionUnconfigured');

    // 3. Valid production encryption + getRuntimeAiConfig() + getPublicAiGradingOptions()
    vi.stubEnv('SETTINGS_ENCRYPTION_KEY', 'prod-strong-encryption-key-2026!');
    const encryptedOpenAi = encryptSecret('sk-db-openai-4321');
    mockGetDb.mockReturnValueOnce({
      select: () => ({
        from: async () => [
          { key: 'ai.active_provider', value: { v: 'openai' } },
          { key: 'ai.openai_model', value: { v: 'gpt-4.1-mini' } },
          { key: 'ai.openai_api_key', value: { v: encryptedOpenAi } },
        ],
      }),
    });
    const runtimeCfg = await getRuntimeAiConfig();
    expect(runtimeCfg.activeProvider).toBe('openai');
    expect(runtimeCfg.providers.openai).toMatchObject({
      model: 'gpt-4.1-mini',
      apiKey: 'sk-db-openai-4321',
      keySource: 'db',
    });

    mockGetDb.mockReturnValueOnce({
      select: () => ({
        from: async () => [
          { key: 'ai.active_provider', value: { v: 'openai' } },
          { key: 'ai.openai_model', value: { v: 'gpt-4.1-mini' } },
          { key: 'ai.openai_api_key', value: { v: encryptedOpenAi } },
        ],
      }),
    });
    const publicOpts = await getPublicAiGradingOptions();
    expect(publicOpts.activeProvider).toBe('openai');
    expect(publicOpts.providers.openai).toMatchObject({
      model: 'gpt-4.1-mini',
      configured: true,
      keySource: 'db',
    });
    expect(JSON.stringify(publicOpts)).not.toContain('sk-db-openai-4321');

    // 4. DB failure falls back safely to env in getRuntimeAiConfig()
    vi.stubEnv('AI_PROVIDER', 'gemini');
    vi.stubEnv('GEMINI_MODEL', 'gemini-2.5-pro');
    mockGetDb.mockReturnValueOnce({
      select: () => ({
        from: () => Promise.reject(new Error('DB read error')),
      }),
    });
    const fallbackCfg = await getRuntimeAiConfig();
    expect(fallbackCfg.activeProvider).toBe('gemini');
    expect(fallbackCfg.providers.gemini.model).toBe('gemini-2.5-pro');

    // 5. listSystemSettingsForAdmin reflects .env AI_PROVIDER/model defaults & flags corrupted DB secret
    mockGetDb.mockReturnValueOnce({
      select: () => ({
        from: () => ({
          leftJoin: async () => [
            {
              key: 'ai.anthropic_api_key',
              value: { v: 'enc:v1:corrupted:tag:payload' },
              updatedAt: new Date('2026-12-09T10:00:00.000Z'),
              updatedByName: 'Admin',
            },
          ],
        }),
      }),
    });
    const listed = await listSystemSettingsForAdmin();
    expect(listed.status).toBe('ok');
    if (listed.status === 'ok') {
      expect(
        listed.settings.find((s) => s.key === 'ai.gemini_model')?.value,
      ).toBe('gemini-2.5-pro');
      expect(
        listed.settings.find((s) => s.key === 'ai.anthropic_api_key'),
      ).toMatchObject({
        hasSecret: false,
        secretCorrupted: true,
      });
    }
  });
});
