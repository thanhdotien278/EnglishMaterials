import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { systemSettings, user } from '@/db/schema';
import {
  buildRuntimeSystemSettings,
  coerceStoredSettingValue,
  DEFAULT_RUNTIME_SYSTEM_SETTINGS,
  SYSTEM_SETTINGS_DEFINITIONS,
  validateSettingUpdate,
  wrapSettingValueForStorage,
  type RuntimeSystemSettings,
  type SettingValidationErrorCode,
  type SystemSettingKey,
  type SystemSettingView,
} from './schema';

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
        if (!stored) {
          return {
            key: def.key,
            group: def.group,
            kind: def.kind,
            value: def.defaultValue,
            defaultValue: def.defaultValue,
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
          defaultValue: def.defaultValue,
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
      code: SettingValidationErrorCode | 'DATABASE_UNAVAILABLE';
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
      const storedPayload = wrapSettingValueForStorage(validation.value);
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
    const rows = await db
      .select({
        key: systemSettings.key,
        value: systemSettings.value,
      })
      .from(systemSettings);

    return buildRuntimeSystemSettings(rows);
  } catch (error) {
    console.error(
      '[settings] Failed to load runtime settings; using defaults:',
      error,
    );
    return { ...DEFAULT_RUNTIME_SYSTEM_SETTINGS };
  }
}
