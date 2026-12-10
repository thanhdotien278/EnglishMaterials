import { z } from 'zod';
import {
  AI_PROVIDER_LIST,
  DEFAULT_AI_PROVIDER,
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_OPENAI_MODEL,
  isValidAiModelName,
  type AiProviderId,
} from '@/lib/ai/models';
import type { MessageKey } from '@/lib/i18n/messages';

export type SettingGroup = 'site' | 'maintenance' | 'policy' | 'ai';
export type SettingKind =
  | 'text'
  | 'email'
  | 'textarea'
  | 'boolean'
  | 'integer'
  | 'select'
  | 'model'
  | 'secret';

export const SYSTEM_SETTING_KEYS = [
  'site.display_name',
  'site.support_email',
  'site.announcement',
  'maintenance.enabled',
  'maintenance.message',
  'policy.default_ai_daily_quota',
  'policy.default_review_sla_hours',
  'ai.active_provider',
  'ai.gemini_model',
  'ai.openai_model',
  'ai.anthropic_model',
  'ai.gemini_api_key',
  'ai.openai_api_key',
  'ai.anthropic_api_key',
] as const;

export type SystemSettingKey = (typeof SYSTEM_SETTING_KEYS)[number];
export type SystemSettingValue = string | boolean | number;

export interface SystemSettingDefinition {
  key: SystemSettingKey;
  group: SettingGroup;
  kind: SettingKind;
  defaultValue: SystemSettingValue;
  labelKey: MessageKey;
  descriptionKey: MessageKey;
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  options?: readonly string[];
  provider?: AiProviderId;
}

export interface SystemSettingView {
  key: SystemSettingKey;
  group: SettingGroup;
  kind: SettingKind;
  value: SystemSettingValue;
  defaultValue: SystemSettingValue;
  isOverridden: boolean;
  updatedAt: string | null;
  updatedByName: string | null;
  hasSecret?: boolean;
  secretPreview?: string | null;
  secretCorrupted?: boolean;
  envFallbackConfigured?: boolean;
}

export interface RuntimeSystemSettings {
  displayName: string;
  supportEmail: string;
  announcement: string;
  maintenanceEnabled: boolean;
  maintenanceMessage: string;
  defaultAiDailyQuota: number;
  defaultReviewSlaHours: number;
}

export const MAX_SETTING_JSON_BYTES = 8192;
const SINGLE_LINE_CONTROL_RE = /[\x00-\x1f\x7f]/;
const MULTILINE_CONTROL_RE = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/;
const EMAIL_SCHEMA = z.string().email();

export const SYSTEM_SETTINGS_DEFINITIONS: readonly SystemSettingDefinition[] = [
  {
    key: 'site.display_name',
    group: 'site',
    kind: 'text',
    defaultValue: 'EnglishMaterials',
    labelKey: 'admin.settings.key.siteDisplayName.label',
    descriptionKey: 'admin.settings.key.siteDisplayName.desc',
    minLength: 1,
    maxLength: 120,
  },
  {
    key: 'site.support_email',
    group: 'site',
    kind: 'email',
    defaultValue: '',
    labelKey: 'admin.settings.key.siteSupportEmail.label',
    descriptionKey: 'admin.settings.key.siteSupportEmail.desc',
    minLength: 0,
    maxLength: 120,
  },
  {
    key: 'site.announcement',
    group: 'site',
    kind: 'textarea',
    defaultValue: '',
    labelKey: 'admin.settings.key.siteAnnouncement.label',
    descriptionKey: 'admin.settings.key.siteAnnouncement.desc',
    minLength: 0,
    maxLength: 300,
  },
  {
    key: 'maintenance.enabled',
    group: 'maintenance',
    kind: 'boolean',
    defaultValue: false,
    labelKey: 'admin.settings.key.maintenanceEnabled.label',
    descriptionKey: 'admin.settings.key.maintenanceEnabled.desc',
  },
  {
    key: 'maintenance.message',
    group: 'maintenance',
    kind: 'textarea',
    defaultValue: 'Hệ thống đang bảo trì. Vui lòng quay lại sau ít phút.',
    labelKey: 'admin.settings.key.maintenanceMessage.label',
    descriptionKey: 'admin.settings.key.maintenanceMessage.desc',
    minLength: 1,
    maxLength: 500,
  },
  {
    key: 'policy.default_ai_daily_quota',
    group: 'policy',
    kind: 'integer',
    defaultValue: 5,
    labelKey: 'admin.settings.key.defaultAiDailyQuota.label',
    descriptionKey: 'admin.settings.key.defaultAiDailyQuota.desc',
    min: 0,
    max: 100,
  },
  {
    key: 'policy.default_review_sla_hours',
    group: 'policy',
    kind: 'integer',
    defaultValue: 48,
    labelKey: 'admin.settings.key.defaultReviewSlaHours.label',
    descriptionKey: 'admin.settings.key.defaultReviewSlaHours.desc',
    min: 1,
    max: 720,
  },
  {
    key: 'ai.active_provider',
    group: 'ai',
    kind: 'select',
    defaultValue: DEFAULT_AI_PROVIDER,
    labelKey: 'admin.settings.key.aiActiveProvider.label',
    descriptionKey: 'admin.settings.key.aiActiveProvider.desc',
    options: AI_PROVIDER_LIST,
  },
  {
    key: 'ai.gemini_model',
    group: 'ai',
    kind: 'model',
    provider: 'gemini',
    defaultValue: DEFAULT_GEMINI_MODEL,
    labelKey: 'admin.settings.key.aiGeminiModel.label',
    descriptionKey: 'admin.settings.key.aiGeminiModel.desc',
    minLength: 1,
    maxLength: 100,
  },
  {
    key: 'ai.openai_model',
    group: 'ai',
    kind: 'model',
    provider: 'openai',
    defaultValue: DEFAULT_OPENAI_MODEL,
    labelKey: 'admin.settings.key.aiOpenaiModel.label',
    descriptionKey: 'admin.settings.key.aiOpenaiModel.desc',
    minLength: 1,
    maxLength: 100,
  },
  {
    key: 'ai.anthropic_model',
    group: 'ai',
    kind: 'model',
    provider: 'anthropic',
    defaultValue: DEFAULT_ANTHROPIC_MODEL,
    labelKey: 'admin.settings.key.aiAnthropicModel.label',
    descriptionKey: 'admin.settings.key.aiAnthropicModel.desc',
    minLength: 1,
    maxLength: 100,
  },
  {
    key: 'ai.gemini_api_key',
    group: 'ai',
    kind: 'secret',
    provider: 'gemini',
    defaultValue: '',
    labelKey: 'admin.settings.key.aiGeminiApiKey.label',
    descriptionKey: 'admin.settings.key.aiGeminiApiKey.desc',
    minLength: 8,
    maxLength: 512,
  },
  {
    key: 'ai.openai_api_key',
    group: 'ai',
    kind: 'secret',
    provider: 'openai',
    defaultValue: '',
    labelKey: 'admin.settings.key.aiOpenaiApiKey.label',
    descriptionKey: 'admin.settings.key.aiOpenaiApiKey.desc',
    minLength: 8,
    maxLength: 512,
  },
  {
    key: 'ai.anthropic_api_key',
    group: 'ai',
    kind: 'secret',
    provider: 'anthropic',
    defaultValue: '',
    labelKey: 'admin.settings.key.aiAnthropicApiKey.label',
    descriptionKey: 'admin.settings.key.aiAnthropicApiKey.desc',
    minLength: 8,
    maxLength: 512,
  },
];

const DEFINITION_MAP = new Map<SystemSettingKey, SystemSettingDefinition>(
  SYSTEM_SETTINGS_DEFINITIONS.map((def) => [def.key, def]),
);

export const DEFAULT_RUNTIME_SYSTEM_SETTINGS: RuntimeSystemSettings = {
  displayName: 'EnglishMaterials',
  supportEmail: '',
  announcement: '',
  maintenanceEnabled: false,
  maintenanceMessage: 'Hệ thống đang bảo trì. Vui lòng quay lại sau ít phút.',
  defaultAiDailyQuota: 5,
  defaultReviewSlaHours: 48,
};

export function getSettingDefinition(
  key: unknown,
): SystemSettingDefinition | null {
  if (typeof key !== 'string') {
    return null;
  }
  return DEFINITION_MAP.get(key as SystemSettingKey) ?? null;
}

export type SettingValidationErrorCode =
  | 'UNKNOWN_SETTING_KEY'
  | 'INVALID_SETTING_VALUE'
  | 'INVALID_EMAIL'
  | 'INVALID_AI_MODEL'
  | 'VALUE_TOO_SHORT'
  | 'VALUE_TOO_LONG'
  | 'VALUE_OUT_OF_RANGE'
  | 'VALUE_TOO_LARGE';

export type SettingValidationResult =
  | {
      ok: true;
      key: SystemSettingKey;
      definition: SystemSettingDefinition;
      value: SystemSettingValue | null;
    }
  | {
      ok: false;
      code: SettingValidationErrorCode;
    };

export function wrapSettingValueForStorage(value: SystemSettingValue): {
  v: SystemSettingValue;
} {
  return { v: value };
}

export function unwrapStoredSettingValue(stored: unknown): unknown {
  if (
    stored &&
    typeof stored === 'object' &&
    !Array.isArray(stored) &&
    Object.prototype.hasOwnProperty.call(stored, 'v') &&
    Object.keys(stored).length === 1
  ) {
    return (stored as { v: unknown }).v;
  }
  return stored;
}

export function validateSettingUpdate(
  key: unknown,
  rawValue: unknown,
): SettingValidationResult {
  const def = getSettingDefinition(key);
  if (!def) {
    return { ok: false, code: 'UNKNOWN_SETTING_KEY' };
  }

  if (rawValue === null) {
    return { ok: true, key: def.key, definition: def, value: null };
  }

  let normalized: SystemSettingValue;

  if (def.kind === 'boolean') {
    if (typeof rawValue !== 'boolean') {
      return { ok: false, code: 'INVALID_SETTING_VALUE' };
    }
    normalized = rawValue;
  } else if (def.kind === 'integer') {
    if (typeof rawValue !== 'number' || !Number.isInteger(rawValue)) {
      return { ok: false, code: 'INVALID_SETTING_VALUE' };
    }
    if (
      (def.min !== undefined && rawValue < def.min) ||
      (def.max !== undefined && rawValue > def.max)
    ) {
      return { ok: false, code: 'VALUE_OUT_OF_RANGE' };
    }
    normalized = rawValue;
  } else {
    if (typeof rawValue !== 'string') {
      return { ok: false, code: 'INVALID_SETTING_VALUE' };
    }

    const trimmed = rawValue.trim();
    const controlRe =
      def.kind === 'textarea' ? MULTILINE_CONTROL_RE : SINGLE_LINE_CONTROL_RE;
    if (controlRe.test(trimmed)) {
      return { ok: false, code: 'INVALID_SETTING_VALUE' };
    }
    if (def.kind === 'select') {
      if (!def.options?.includes(trimmed)) {
        return { ok: false, code: 'INVALID_SETTING_VALUE' };
      }
    } else if (def.kind === 'model') {
      if (!isValidAiModelName(trimmed)) {
        return { ok: false, code: 'INVALID_AI_MODEL' };
      }
    } else if (def.kind === 'secret') {
      if (/\s/.test(trimmed)) {
        return { ok: false, code: 'INVALID_SETTING_VALUE' };
      }
      if (def.minLength !== undefined && trimmed.length < def.minLength) {
        return { ok: false, code: 'VALUE_TOO_SHORT' };
      }
      if (def.maxLength !== undefined && trimmed.length > def.maxLength) {
        return { ok: false, code: 'VALUE_TOO_LONG' };
      }
    } else {
      if (def.minLength !== undefined && trimmed.length < def.minLength) {
        return { ok: false, code: 'VALUE_TOO_SHORT' };
      }
      if (def.maxLength !== undefined && trimmed.length > def.maxLength) {
        return { ok: false, code: 'VALUE_TOO_LONG' };
      }
      if (def.kind === 'email' && trimmed.length > 0) {
        const emailCheck = EMAIL_SCHEMA.safeParse(trimmed);
        if (!emailCheck.success) {
          return { ok: false, code: 'INVALID_EMAIL' };
        }
      }
    }
    normalized = trimmed;
  }

  const serializedBytes = new TextEncoder().encode(
    JSON.stringify(wrapSettingValueForStorage(normalized)),
  ).byteLength;
  if (serializedBytes > MAX_SETTING_JSON_BYTES) {
    return { ok: false, code: 'VALUE_TOO_LARGE' };
  }

  return { ok: true, key: def.key, definition: def, value: normalized };
}

export function coerceStoredSettingValue(
  def: SystemSettingDefinition,
  storedValue: unknown,
): SystemSettingValue {
  if (def.kind === 'secret') {
    return def.defaultValue;
  }
  const checked = validateSettingUpdate(
    def.key,
    unwrapStoredSettingValue(storedValue),
  );
  if (checked.ok && checked.value !== null) {
    return checked.value;
  }
  return def.defaultValue;
}

export function buildRuntimeSystemSettings(
  rows: ReadonlyArray<{ key: string; value: unknown }>,
): RuntimeSystemSettings {
  const byKey = new Map<string, unknown>();
  for (const row of rows) {
    byKey.set(row.key, row.value);
  }

  const getValue = (key: SystemSettingKey): SystemSettingValue => {
    const def = DEFINITION_MAP.get(key)!;
    if (!byKey.has(key)) {
      return def.defaultValue;
    }
    return coerceStoredSettingValue(def, byKey.get(key));
  };

  return {
    displayName: String(getValue('site.display_name')),
    supportEmail: String(getValue('site.support_email')),
    announcement: String(getValue('site.announcement')),
    maintenanceEnabled: Boolean(getValue('maintenance.enabled')),
    maintenanceMessage: String(getValue('maintenance.message')),
    defaultAiDailyQuota: Number(getValue('policy.default_ai_daily_quota')),
    defaultReviewSlaHours: Number(getValue('policy.default_review_sla_hours')),
  };
}

export function extractSettingsApiErrorCode(
  payload:
    | {
        error?: string;
        issues?: Array<{ path?: string; message?: string }>;
      }
    | null
    | undefined,
): string | null {
  if (!payload) {
    return null;
  }
  if (payload.error === 'VALIDATION_ERROR' && payload.issues?.[0]?.message) {
    return payload.issues[0].message;
  }
  return payload.error ?? null;
}

export function mapSettingsApiErrorToMessageKey(
  code?: string | null,
): MessageKey {
  switch (code) {
    case 'UNAUTHORIZED':
      return 'admin.settings.error.unauthorized';
    case 'FORBIDDEN':
    case 'FORBIDDEN_ORIGIN':
      return 'admin.settings.error.forbidden';
    case 'UNKNOWN_SETTING_KEY':
      return 'admin.settings.error.unknownKey';
    case 'INVALID_EMAIL':
      return 'admin.settings.error.invalidEmail';
    case 'INVALID_AI_MODEL':
      return 'admin.settings.error.invalidModel';
    case 'SECRET_ENCRYPTION_UNCONFIGURED':
      return 'admin.settings.error.secretEncryptionUnconfigured';
    case 'VALUE_TOO_SHORT':
      return 'admin.settings.error.tooShort';
    case 'VALUE_TOO_LONG':
    case 'VALUE_TOO_LARGE':
      return 'admin.settings.error.tooLong';
    case 'VALUE_OUT_OF_RANGE':
      return 'admin.settings.error.outOfRange';
    case 'INVALID_SETTING_VALUE':
      return 'admin.settings.error.invalidValue';
    case 'DATABASE_UNAVAILABLE':
      return 'admin.settings.error.databaseUnavailable';
    default:
      return 'admin.settings.error.generic';
  }
}
