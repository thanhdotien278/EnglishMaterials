import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { systemSettings, user } from '@/db/schema';
import {
  CACHE_TAGS,
  invalidateCacheTag,
  runCachedQuery,
} from '@/lib/cache';
import {
  AI_PROVIDER_LIST,
  isValidAiModelName,
  type AiProviderId,
} from '@/lib/ai/models';
import {
  buildRuntimeSystemSettings,
  coerceStoredSettingValue,
  DEFAULT_RUNTIME_SYSTEM_SETTINGS,
  SYSTEM_SETTINGS_DEFINITIONS,
  unwrapStoredSettingValue,
  validateSettingUpdate,
  wrapSettingValueForStorage,
  type RuntimeSystemSettings,
  type SettingValidationErrorCode,
  type SystemSettingDefinition,
  type SystemSettingKey,
  type SystemSettingValue,
  type SystemSettingView,
} from './schema';
import {
  decryptSecret,
  encryptSecret,
  maskApiKeyPreview,
} from './secret-crypto';

function isEnvKeyConfigured(provider?: AiProviderId): boolean {
  switch (provider) {
    case 'gemini':
      return Boolean(process.env.GEMINI_API_KEY?.trim());
    case 'openai':
      return Boolean(process.env.OPENAI_API_KEY?.trim());
    case 'anthropic':
      return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
    default:
      return false;
  }
}

function resolveEffectiveDefaultValue(
  def: SystemSettingDefinition,
): SystemSettingValue {
  if (def.key === 'ai.active_provider') {
    const envProvider = process.env.AI_PROVIDER?.trim().toLowerCase() ?? '';
    if ((AI_PROVIDER_LIST as readonly string[]).includes(envProvider)) {
      return envProvider;
    }
  } else if (def.kind === 'model' && def.provider) {
    const envRaw =
      def.provider === 'gemini'
        ? process.env.GEMINI_MODEL
        : def.provider === 'openai'
          ? process.env.OPENAI_MODEL
          : process.env.ANTHROPIC_MODEL;
    const envModel = envRaw?.trim() ?? '';
    if (envModel && isValidAiModelName(envModel)) {
      return envModel;
    }
  }
  return def.defaultValue;
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

export type ListSystemSettingsResult =
  { status: 'ok'; settings: SystemSettingView[] } | { status: 'error' };

export async function listSystemSettingsForAdmin(): Promise<ListSystemSettingsResult> {
  const db = getDb();
  if (!db) {
    return { status: 'error' };
  }

  try {
    const rows = await db
      .select({
        key: systemSettings.key,
        value: systemSettings.value,
        updatedAt: systemSettings.updatedAt,
        updatedByName: user.name,
      })
      .from(systemSettings)
      .leftJoin(user, eq(systemSettings.updatedBy, user.id));

    const rowMap = new Map(rows.map((row) => [row.key, row]));

    const settings: SystemSettingView[] = SYSTEM_SETTINGS_DEFINITIONS.map(
      (def) => {
        const stored = rowMap.get(def.key);
        const effectiveDefault = resolveEffectiveDefaultValue(def);
        if (def.kind === 'secret') {
          const envFallbackConfigured = isEnvKeyConfigured(def.provider);
          if (!stored) {
            return {
              key: def.key,
              group: def.group,
              kind: def.kind,
              value: '',
              defaultValue: '',
              isOverridden: false,
              updatedAt: null,
              updatedByName: null,
              hasSecret: false,
              secretPreview: null,
              secretCorrupted: false,
              envFallbackConfigured,
            };
          }

          const rawUnwrapped = unwrapStoredSettingValue(stored.value);
          const decrypted =
            typeof rawUnwrapped === 'string'
              ? decryptSecret(rawUnwrapped)
              : null;
          const hasSecret = Boolean(decrypted && decrypted.trim().length > 0);
          return {
            key: def.key,
            group: def.group,
            kind: def.kind,
            value: '',
            defaultValue: '',
            isOverridden: true,
            updatedAt: toIsoString(stored.updatedAt),
            updatedByName: stored.updatedByName ?? null,
            hasSecret,
            secretPreview:
              hasSecret && decrypted ? maskApiKeyPreview(decrypted) : null,
            secretCorrupted: !hasSecret,
            envFallbackConfigured,
          };
        }

        if (!stored) {
          return {
            key: def.key,
            group: def.group,
            kind: def.kind,
            value: effectiveDefault,
            defaultValue: effectiveDefault,
            isOverridden: false,
            updatedAt: null,
            updatedByName: null,
          };
        }

        return {
          key: def.key,
          group: def.group,
          kind: def.kind,
          value: coerceStoredSettingValue(def, stored.value),
          defaultValue: effectiveDefault,
          isOverridden: true,
          updatedAt: toIsoString(stored.updatedAt),
          updatedByName: stored.updatedByName ?? null,
        };
      },
    );

    return { status: 'ok', settings };
  } catch (error) {
    console.error('[settings] Failed to list system settings:', error);
    return { status: 'error' };
  }
}

export type UpsertSystemSettingResult =
  | {
      ok: true;
      setting: SystemSettingView;
      settings: SystemSettingView[];
    }
  | {
      ok: false;
      status: 400 | 503;
      code:
        | SettingValidationErrorCode
        | 'DATABASE_UNAVAILABLE'
        | 'SECRET_ENCRYPTION_UNCONFIGURED';
    };

export async function upsertSystemSetting(
  rawKey: unknown,
  rawValue: unknown,
  actorUserId: string,
): Promise<UpsertSystemSettingResult> {
  const validation = validateSettingUpdate(rawKey, rawValue);
  if (!validation.ok) {
    return { ok: false, status: 400, code: validation.code };
  }

  const db = getDb();
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  try {
    if (validation.value === null) {
      await db
        .delete(systemSettings)
        .where(eq(systemSettings.key, validation.key));
    } else {
      const now = new Date();
      let valueToStore = validation.value;
      if (validation.definition.kind === 'secret') {
        try {
          valueToStore = encryptSecret(String(validation.value));
        } catch (error) {
          console.error('[settings] Secret encryption failed:', error);
          return {
            ok: false,
            status: 503,
            code: 'SECRET_ENCRYPTION_UNCONFIGURED',
          };
        }
      }
      const storedPayload = wrapSettingValueForStorage(valueToStore);
      await db
        .insert(systemSettings)
        .values({
          key: validation.key,
          value: storedPayload,
          updatedBy: actorUserId,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: systemSettings.key,
          set: {
            value: storedPayload,
            updatedBy: actorUserId,
            updatedAt: now,
          },
        });
    }

    const refreshed = await listSystemSettingsForAdmin();
    if (refreshed.status === 'error') {
      return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
    }

    const updatedSetting = refreshed.settings.find(
      (item) => item.key === (validation.key as SystemSettingKey),
    );
    if (!updatedSetting) {
      return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
    }

    invalidateCacheTag(CACHE_TAGS.RUNTIME_SETTINGS);

    return {
      ok: true,
      setting: updatedSetting,
      settings: refreshed.settings,
    };
  } catch (error) {
    console.error('[settings] Failed to update system setting:', error);
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}

export async function getRuntimeSystemSettings(): Promise<RuntimeSystemSettings> {
  const db = getDb();
  if (!db) {
    return { ...DEFAULT_RUNTIME_SYSTEM_SETTINGS };
  }

  try {
    return await runCachedQuery(
      ['runtime-system-settings'],
      { tags: [CACHE_TAGS.RUNTIME_SETTINGS], revalidate: 300 },
      async () => {
        const rows = await db
          .select({
            key: systemSettings.key,
            value: systemSettings.value,
          })
          .from(systemSettings);

        return buildRuntimeSystemSettings(rows);
      },
    );
  } catch (error) {
    console.error(
      '[settings] Failed to load runtime settings; using defaults:',
      error,
    );
    return { ...DEFAULT_RUNTIME_SYSTEM_SETTINGS };
  }
}
