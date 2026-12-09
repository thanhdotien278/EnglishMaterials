import { getDb } from '@/db';
import { systemSettings, type AiProviderName } from '@/db/schema';
import {
  AI_PROVIDER_LIST,
  DEFAULT_AI_PROVIDER,
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_OPENAI_MODEL,
  isValidAiModelName,
  RECOMMENDED_AI_MODELS,
} from '@/lib/ai/models';
import { unwrapStoredSettingValue } from '@/lib/settings/schema';
import { decryptSecret } from '@/lib/settings/secret-crypto';

export type AiKeySource = 'db' | 'env' | 'none';

export interface ResolvedProviderConfig {
  provider: AiProviderName;
  model: string;
  apiKey: string;
  keySource: AiKeySource;
  hasDbModelOverride: boolean;
}

export interface ResolvedAiRuntimeConfig {
  activeProvider: AiProviderName;
  hasDbActiveProviderOverride: boolean;
  invalidEnvProvider: string | null;
  hasDbOverrides: boolean;
  providers: Record<AiProviderName, ResolvedProviderConfig>;
}

export interface PublicAiProviderOption {
  provider: AiProviderName;
  model: string;
  configured: boolean;
  keySource: AiKeySource;
  recommendedModels: readonly string[];
}

export interface PublicAiGradingOptions {
  activeProvider: AiProviderName;
  providers: Record<AiProviderName, PublicAiProviderOption>;
}

function resolveEnvProvider(): {
  provider: AiProviderName;
  invalidEnvProvider: string | null;
} {
  const candidate = process.env.AI_PROVIDER?.trim().toLowerCase() ?? '';
  if (!candidate) {
    return { provider: DEFAULT_AI_PROVIDER, invalidEnvProvider: null };
  }
  if ((AI_PROVIDER_LIST as readonly string[]).includes(candidate)) {
    return {
      provider: candidate as AiProviderName,
      invalidEnvProvider: null,
    };
  }
  return { provider: DEFAULT_AI_PROVIDER, invalidEnvProvider: candidate };
}

function getEnvApiKey(provider: AiProviderName): string {
  switch (provider) {
    case 'gemini':
      return process.env.GEMINI_API_KEY?.trim() ?? '';
    case 'openai':
      return process.env.OPENAI_API_KEY?.trim() ?? '';
    case 'anthropic':
      return process.env.ANTHROPIC_API_KEY?.trim() ?? '';
  }
}

function getEnvModel(provider: AiProviderName): string {
  const raw =
    provider === 'gemini'
      ? process.env.GEMINI_MODEL
      : provider === 'openai'
        ? process.env.OPENAI_MODEL
        : process.env.ANTHROPIC_MODEL;
  const trimmed = raw?.trim() ?? '';
  return trimmed && isValidAiModelName(trimmed) ? trimmed : '';
}

function getDefaultModel(provider: AiProviderName): string {
  switch (provider) {
    case 'gemini':
      return DEFAULT_GEMINI_MODEL;
    case 'openai':
      return DEFAULT_OPENAI_MODEL;
    case 'anthropic':
      return DEFAULT_ANTHROPIC_MODEL;
  }
}

/**
 * Pure resolver computing active AI provider, model, and API keys from system_settings rows + env fallbacks.
 */
export function resolveAiRuntimeConfigFromRows(
  rows: ReadonlyArray<{ key?: unknown; value?: unknown }>,
): ResolvedAiRuntimeConfig {
  const rowMap = new Map<string, unknown>();
  for (const row of rows) {
    if (typeof row?.key === 'string') {
      rowMap.set(row.key, unwrapStoredSettingValue(row.value));
    }
  }

  const rawActive = rowMap.get('ai.active_provider');
  const normalizedActive =
    typeof rawActive === 'string' ? rawActive.trim().toLowerCase() : '';
  const hasDbActiveProviderOverride = (
    AI_PROVIDER_LIST as readonly string[]
  ).includes(normalizedActive);

  const envResolved = resolveEnvProvider();
  const activeProvider: AiProviderName = hasDbActiveProviderOverride
    ? (normalizedActive as AiProviderName)
    : envResolved.provider;
  const invalidEnvProvider = hasDbActiveProviderOverride
    ? null
    : envResolved.invalidEnvProvider;

  let hasDbOverrides = hasDbActiveProviderOverride;

  const resolveProvider = (provider: AiProviderName): ResolvedProviderConfig => {
    const modelKey = `ai.${provider}_model`;
    const secretKey = `ai.${provider}_api_key`;

    const rawDbModel = rowMap.get(modelKey);
    const trimmedDbModel =
      typeof rawDbModel === 'string' ? rawDbModel.trim() : '';
    const hasDbModelOverride =
      trimmedDbModel.length > 0 && isValidAiModelName(trimmedDbModel);

    if (hasDbModelOverride) {
      hasDbOverrides = true;
    }

    const model = hasDbModelOverride
      ? trimmedDbModel
      : getEnvModel(provider) || getDefaultModel(provider);

    const rawDbSecret = rowMap.get(secretKey);
    const decryptedKey =
      typeof rawDbSecret === 'string' ? decryptSecret(rawDbSecret) : null;
    const trimmedDbKey = decryptedKey?.trim() ?? '';

    if (trimmedDbKey.length > 0) {
      hasDbOverrides = true;
      return {
        provider,
        model,
        apiKey: trimmedDbKey,
        keySource: 'db',
        hasDbModelOverride,
      };
    }

    const envKey = getEnvApiKey(provider);
    if (envKey.length > 0) {
      return {
        provider,
        model,
        apiKey: envKey,
        keySource: 'env',
        hasDbModelOverride,
      };
    }

    return {
      provider,
      model,
      apiKey: '',
      keySource: 'none',
      hasDbModelOverride,
    };
  };

  return {
    activeProvider,
    hasDbActiveProviderOverride,
    invalidEnvProvider,
    hasDbOverrides,
    providers: {
      gemini: resolveProvider('gemini'),
      openai: resolveProvider('openai'),
      anthropic: resolveProvider('anthropic'),
    },
  };
}

/**
 * Loads AI runtime configuration from PostgreSQL system_settings with safe env fallback.
 */
export async function getRuntimeAiConfig(): Promise<ResolvedAiRuntimeConfig> {
  const db = getDb();
  if (!db) {
    return resolveAiRuntimeConfigFromRows([]);
  }

  try {
    const rows = await db
      .select({
        key: systemSettings.key,
        value: systemSettings.value,
      })
      .from(systemSettings);

    return resolveAiRuntimeConfigFromRows(
      Array.isArray(rows) ? rows : [],
    );
  } catch (error) {
    console.error(
      '[ai-runtime-config] Failed to load system_settings; falling back to env:',
      error,
    );
    return resolveAiRuntimeConfigFromRows([]);
  }
}

/**
 * Returns non-secret AI provider/model metadata safe for passing to authenticated grading UI.
 */
export async function getPublicAiGradingOptions(): Promise<PublicAiGradingOptions> {
  const config = await getRuntimeAiConfig();
  return {
    activeProvider: config.activeProvider,
    providers: {
      gemini: {
        provider: 'gemini',
        model: config.providers.gemini.model,
        configured: config.providers.gemini.keySource !== 'none',
        keySource: config.providers.gemini.keySource,
        recommendedModels: RECOMMENDED_AI_MODELS.gemini,
      },
      openai: {
        provider: 'openai',
        model: config.providers.openai.model,
        configured: config.providers.openai.keySource !== 'none',
        keySource: config.providers.openai.keySource,
        recommendedModels: RECOMMENDED_AI_MODELS.openai,
      },
      anthropic: {
        provider: 'anthropic',
        model: config.providers.anthropic.model,
        configured: config.providers.anthropic.keySource !== 'none',
        keySource: config.providers.anthropic.keySource,
        recommendedModels: RECOMMENDED_AI_MODELS.anthropic,
      },
    },
  };
}
