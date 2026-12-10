'use client';

import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  PlugZap,
  RotateCcw,
  Save,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  AI_PROVIDER_LIST,
  DEFAULT_AI_PROVIDER,
  RECOMMENDED_AI_MODELS,
  type AiProviderId,
} from '@/lib/ai/models';
import type { MessageKey } from '@/lib/i18n/messages';
import {
  extractSettingsApiErrorCode,
  getSettingDefinition,
  mapSettingsApiErrorToMessageKey,
  type SystemSettingKey,
  type SystemSettingView,
} from '@/lib/settings/schema';
import { cn } from '@/lib/utils';

interface AiSettingsPanelProps {
  settings: readonly SystemSettingView[];
  drafts: Record<SystemSettingKey, string | boolean>;
  savingKey: SystemSettingKey | null;
  rowErrors: Partial<Record<SystemSettingKey, string>>;
  onUpdateDraft: (key: SystemSettingKey, value: string | boolean) => void;
  onSaveSetting: (setting: SystemSettingView) => void;
  onResetSetting: (key: SystemSettingKey) => void;
}

interface TestConnectionState {
  status: 'idle' | 'testing' | 'ok' | 'error';
  message?: string;
  model?: string;
  latencyMs?: number;
}

const PROVIDER_META: Record<
  AiProviderId,
  {
    labelKey: MessageKey;
    modelKey: SystemSettingKey;
    apiKeyKey: SystemSettingKey;
  }
> = {
  gemini: {
    labelKey: 'admin.settings.ai.provider.gemini',
    modelKey: 'ai.gemini_model',
    apiKeyKey: 'ai.gemini_api_key',
  },
  openai: {
    labelKey: 'admin.settings.ai.provider.openai',
    modelKey: 'ai.openai_model',
    apiKeyKey: 'ai.openai_api_key',
  },
  anthropic: {
    labelKey: 'admin.settings.ai.provider.anthropic',
    modelKey: 'ai.anthropic_model',
    apiKeyKey: 'ai.anthropic_api_key',
  },
};

function getKeyStatusBadge(
  keySetting: SystemSettingView | undefined,
  t: (key: MessageKey) => string,
): { variant: 'destructive' | 'success' | 'gold' | 'secondary'; text: string } {
  if (keySetting?.secretCorrupted) {
    return {
      variant: 'destructive',
      text: t('admin.settings.ai.keyCorrupted'),
    };
  }
  if (keySetting?.hasSecret) {
    const preview = keySetting.secretPreview
      ? ` (${keySetting.secretPreview})`
      : '';
    return {
      variant: 'success',
      text: `${t('admin.settings.ai.sourceDb')}${preview}`,
    };
  }
  if (keySetting?.envFallbackConfigured) {
    return {
      variant: 'gold',
      text: t('admin.settings.ai.sourceEnv'),
    };
  }
  return {
    variant: 'secondary',
    text: t('admin.settings.ai.sourceNone'),
  };
}

export function AiSettingsPanel({
  settings,
  drafts,
  savingKey,
  rowErrors,
  onUpdateDraft,
  onSaveSetting,
  onResetSetting,
}: AiSettingsPanelProps) {
  const { locale, t } = useLanguage();
  const [customModelMode, setCustomModelMode] = useState<
    Partial<Record<AiProviderId, boolean>>
  >({});
  const [revealedKeys, setRevealedKeys] = useState<
    Partial<Record<AiProviderId, boolean>>
  >({});
  const [testStates, setTestStates] = useState<
    Partial<Record<AiProviderId, TestConnectionState>>
  >({});

  const byKey = new Map(settings.map((item) => [item.key, item]));
  const activeProviderSetting = byKey.get('ai.active_provider');
  const activeProviderDraft = String(
    drafts['ai.active_provider'] ??
      activeProviderSetting?.value ??
      DEFAULT_AI_PROVIDER,
  );
  const savedActiveProvider = String(
    activeProviderSetting?.value ?? DEFAULT_AI_PROVIDER,
  );
  const isAnySaving = savingKey !== null;

  async function handleTestConnection(provider: AiProviderId) {
    const meta = PROVIDER_META[provider];
    const modelDraft = String(drafts[meta.modelKey] ?? '').trim();

    setTestStates((prev) => ({
      ...prev,
      [provider]: { status: 'testing' },
    }));

    try {
      const response = await fetch('/api/admin/settings/ai-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          ...(modelDraft ? { model: modelDraft } : {}),
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        model?: string;
        latencyMs?: number;
        detail?: string;
        message?: { vi?: string; en?: string };
        error?: string;
        issues?: Array<{ path?: string; message?: string }>;
      } | null;

      if (!response.ok || !payload?.ok) {
        const issueCode = extractSettingsApiErrorCode(payload);
        const localized =
          payload?.message &&
          (locale === 'en' ? payload.message.en : payload.message.vi);
        const validationMsg =
          payload?.error === 'VALIDATION_ERROR' && issueCode
            ? t(mapSettingsApiErrorToMessageKey(issueCode))
            : null;
        const baseError =
          validationMsg || localized || t('admin.settings.ai.testFailed');
        const fullMessage = payload?.detail
          ? `${baseError} (${payload.detail})`
          : baseError;
        setTestStates((prev) => ({
          ...prev,
          [provider]: {
            status: 'error',
            message: fullMessage,
            model: payload?.model ?? modelDraft,
            latencyMs: payload?.latencyMs,
          },
        }));
        return;
      }

      setTestStates((prev) => ({
        ...prev,
        [provider]: {
          status: 'ok',
          message: t('admin.settings.ai.testSuccess'),
          model: payload.model ?? modelDraft,
          latencyMs: payload.latencyMs,
        },
      }));
    } catch {
      setTestStates((prev) => ({
        ...prev,
        [provider]: {
          status: 'error',
          message: t('admin.settings.ai.testFailed'),
        },
      }));
    }
  }

  return (
    <section
      data-testid="ai-settings-panel"
      className="space-y-5 rounded-2xl border border-border bg-background/70 p-4 sm:p-5"
    >
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 className="text-lg font-bold text-foreground">
            {t('admin.settings.ai.sectionTitle')}
          </h2>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
          {t('admin.settings.ai.sectionDesc')}
        </p>
      </div>

      {/* Default Active AI Provider Card */}
      {activeProviderSetting ? (
        <article
          data-testid="setting-card-ai.active_provider"
          className="space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-semibold text-foreground">
                  {t('admin.settings.key.aiActiveProvider.label')}
                </span>
                <code className="rounded bg-surface-subtle px-1.5 py-0.5 text-xs text-muted-foreground">
                  ai.active_provider
                </code>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                {t('admin.settings.key.aiActiveProvider.desc')}
              </p>
            </div>
            <Badge
              variant={
                activeProviderSetting.isOverridden ? 'gold' : 'secondary'
              }
            >
              {t(
                activeProviderSetting.isOverridden
                  ? 'admin.settings.status.custom'
                  : 'admin.settings.status.default',
              )}
            </Badge>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {AI_PROVIDER_LIST.map((provider) => {
              const meta = PROVIDER_META[provider];
              const keySetting = byKey.get(meta.apiKeyKey);
              const modelSetting = byKey.get(meta.modelKey);
              const keyBadge = getKeyStatusBadge(keySetting, t);
              const isSelected = activeProviderDraft === provider;
              const isSaved = savedActiveProvider === provider;

              return (
                <button
                  key={provider}
                  type="button"
                  disabled={isAnySaving}
                  onClick={() => onUpdateDraft('ai.active_provider', provider)}
                  data-testid={`ai-active-provider-option-${provider}`}
                  aria-pressed={isSelected}
                  className={cn(
                    'flex flex-col items-start gap-2 rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50',
                    isSelected
                      ? 'border-primary bg-primary/8 shadow-xs'
                      : 'border-border bg-background hover:bg-surface-subtle',
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-sm font-bold text-foreground">
                      {t(meta.labelKey)}
                    </span>
                    {isSaved ? (
                      <Badge variant="gold" className="text-[10px]">
                        {t('admin.settings.ai.activeBadge')}
                      </Badge>
                    ) : null}
                  </div>
                  <code className="text-xs text-muted-foreground">
                    {String(modelSetting?.value ?? '')}
                  </code>
                  <Badge variant={keyBadge.variant} className="text-[11px]">
                    {keyBadge.text}
                  </Badge>
                </button>
              );
            })}
          </div>

          {rowErrors['ai.active_provider'] ? (
            <p
              role="alert"
              data-testid="setting-error-ai.active_provider"
              className="text-xs font-medium text-destructive-text"
            >
              {rowErrors['ai.active_provider']}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/70 pt-3">
            {activeProviderSetting.isOverridden ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isAnySaving}
                onClick={() => onResetSetting('ai.active_provider')}
                data-testid="setting-reset-ai.active_provider"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('admin.settings.resetButton')}</span>
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              disabled={
                isAnySaving || activeProviderDraft === savedActiveProvider
              }
              onClick={() => onSaveSetting(activeProviderSetting)}
              data-testid="setting-save-ai.active_provider"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {savingKey === 'ai.active_provider'
                  ? t('admin.settings.savingButton')
                  : t('admin.settings.saveButton')}
              </span>
            </Button>
          </div>
        </article>
      ) : null}

      {/* Per-Provider Cards: Gemini, ChatGPT (OpenAI), Claude (Anthropic) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {AI_PROVIDER_LIST.map((provider) => {
          const meta = PROVIDER_META[provider];
          const modelSetting = byKey.get(meta.modelKey);
          const keySetting = byKey.get(meta.apiKeyKey);
          const modelDef = getSettingDefinition(meta.modelKey);
          const recommended = RECOMMENDED_AI_MODELS[provider];

          const modelDraft = String(
            drafts[meta.modelKey] ?? modelSetting?.value ?? '',
          );
          const isModelInRecommended = (
            recommended as readonly string[]
          ).includes(modelDraft);
          const isCustomMode =
            Boolean(customModelMode[provider]) || !isModelInRecommended;
          const isModelDirty =
            modelSetting !== undefined &&
            modelDraft.trim() !== String(modelSetting.value);

          const keyDraft = String(drafts[meta.apiKeyKey] ?? '');
          const isKeyDirty = keyDraft.trim().length > 0;
          const keyBadge = getKeyStatusBadge(keySetting, t);
          const isRevealed = Boolean(revealedKeys[provider]);
          const testState = testStates[provider] ?? { status: 'idle' };

          return (
            <article
              key={provider}
              data-testid={`ai-provider-card-${provider}`}
              className={cn(
                'flex flex-col justify-between space-y-4 rounded-xl border bg-surface p-4',
                savedActiveProvider === provider
                  ? 'border-primary/60 shadow-xs'
                  : 'border-border',
              )}
            >
              <div className="space-y-4">
                {/* Provider header */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <h3 className="text-base font-bold text-foreground">
                      {t(meta.labelKey)}
                    </h3>
                    <Badge variant={keyBadge.variant} className="text-[11px]">
                      {keyBadge.text}
                    </Badge>
                  </div>
                  {savedActiveProvider === provider ? (
                    <Badge variant="gold" className="text-[11px]">
                      {t('admin.settings.ai.activeBadge')}
                    </Badge>
                  ) : null}
                </div>

                {/* Model Selector */}
                {modelSetting && modelDef ? (
                  <div
                    data-testid={`setting-card-${meta.modelKey}`}
                    className="space-y-2 rounded-lg border border-border/80 bg-background/60 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Label
                        htmlFor={`ai-model-select-${provider}`}
                        className="text-xs font-semibold text-foreground"
                      >
                        {t('admin.settings.ai.modelLabel')}
                      </Label>
                      <Badge
                        variant={
                          modelSetting.isOverridden ? 'gold' : 'secondary'
                        }
                        className="text-[10px]"
                      >
                        {t(
                          modelSetting.isOverridden
                            ? 'admin.settings.status.custom'
                            : 'admin.settings.status.default',
                        )}
                      </Badge>
                    </div>

                    <select
                      id={`ai-model-select-${provider}`}
                      data-testid={`ai-model-select-${provider}`}
                      disabled={isAnySaving}
                      value={isCustomMode ? '__custom__' : modelDraft}
                      onChange={(event) => {
                        const val = event.target.value;
                        if (val === '__custom__') {
                          setCustomModelMode((prev) => ({
                            ...prev,
                            [provider]: true,
                          }));
                        } else {
                          setCustomModelMode((prev) => ({
                            ...prev,
                            [provider]: false,
                          }));
                          onUpdateDraft(meta.modelKey, val);
                        }
                      }}
                      className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                    >
                      <optgroup label={t('admin.settings.ai.recommendedGroup')}>
                        {recommended.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </optgroup>
                      <option value="__custom__">
                        {t('admin.settings.ai.customModelOption')}
                      </option>
                    </select>

                    {isCustomMode ? (
                      <Input
                        id={`setting-input-${meta.modelKey}`}
                        data-testid={`setting-input-${meta.modelKey}`}
                        type="text"
                        maxLength={modelDef.maxLength}
                        value={modelDraft}
                        disabled={isAnySaving}
                        placeholder={t(
                          'admin.settings.ai.customModelPlaceholder',
                        )}
                        onChange={(event) =>
                          onUpdateDraft(meta.modelKey, event.target.value)
                        }
                        className="h-9 text-sm"
                      />
                    ) : null}

                    {rowErrors[meta.modelKey] ? (
                      <p
                        role="alert"
                        data-testid={`setting-error-${meta.modelKey}`}
                        className="text-xs font-medium text-destructive-text"
                      >
                        {rowErrors[meta.modelKey]}
                      </p>
                    ) : null}

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      {modelSetting.isOverridden ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isAnySaving}
                          onClick={() => {
                            setCustomModelMode((prev) => ({
                              ...prev,
                              [provider]: false,
                            }));
                            onResetSetting(meta.modelKey);
                          }}
                          data-testid={`setting-reset-${meta.modelKey}`}
                        >
                          <RotateCcw
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>{t('admin.settings.resetButton')}</span>
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        size="sm"
                        disabled={
                          isAnySaving || !isModelDirty || !modelDraft.trim()
                        }
                        onClick={() => onSaveSetting(modelSetting)}
                        data-testid={`setting-save-${meta.modelKey}`}
                      >
                        <Save className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {savingKey === meta.modelKey
                            ? t('admin.settings.savingButton')
                            : t('admin.settings.saveButton')}
                        </span>
                      </Button>
                    </div>
                  </div>
                ) : null}

                {/* Encrypted API Key Input */}
                {keySetting ? (
                  <div
                    data-testid={`setting-card-${meta.apiKeyKey}`}
                    className="space-y-2 rounded-lg border border-border/80 bg-background/60 p-3"
                  >
                    <Label
                      htmlFor={`setting-input-${meta.apiKeyKey}`}
                      className="flex items-center gap-1.5 text-xs font-semibold text-foreground"
                    >
                      <KeyRound
                        className="h-3.5 w-3.5 text-primary"
                        aria-hidden="true"
                      />
                      <span>{t('admin.settings.ai.apiKeyLabel')}</span>
                    </Label>
                    <div className="flex items-center gap-1.5">
                      <Input
                        id={`setting-input-${meta.apiKeyKey}`}
                        data-testid={`setting-input-${meta.apiKeyKey}`}
                        type={isRevealed ? 'text' : 'password'}
                        autoComplete="off"
                        spellCheck={false}
                        value={keyDraft}
                        disabled={isAnySaving}
                        placeholder={t('admin.settings.ai.apiKeyPlaceholder')}
                        onChange={(event) =>
                          onUpdateDraft(meta.apiKeyKey, event.target.value)
                        }
                        className="h-9 text-sm"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        aria-label={t(
                          isRevealed
                            ? 'admin.settings.ai.hideKey'
                            : 'admin.settings.ai.showKey',
                        )}
                        data-testid={`ai-key-toggle-${provider}`}
                        onClick={() =>
                          setRevealedKeys((prev) => ({
                            ...prev,
                            [provider]: !isRevealed,
                          }))
                        }
                        className="h-9 px-2.5"
                      >
                        {isRevealed ? (
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </Button>
                    </div>

                    {rowErrors[meta.apiKeyKey] ? (
                      <p
                        role="alert"
                        data-testid={`setting-error-${meta.apiKeyKey}`}
                        className="text-xs font-medium text-destructive-text"
                      >
                        {rowErrors[meta.apiKeyKey]}
                      </p>
                    ) : null}

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      {keySetting.isOverridden ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isAnySaving}
                          onClick={() => onResetSetting(meta.apiKeyKey)}
                          data-testid={`setting-reset-${meta.apiKeyKey}`}
                        >
                          <RotateCcw
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>{t('admin.settings.ai.clearDbKey')}</span>
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        size="sm"
                        disabled={isAnySaving || !isKeyDirty}
                        onClick={() => onSaveSetting(keySetting)}
                        data-testid={`setting-save-${meta.apiKeyKey}`}
                      >
                        <Save className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {savingKey === meta.apiKeyKey
                            ? t('admin.settings.savingButton')
                            : t('admin.settings.ai.saveApiKey')}
                        </span>
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Test Connection Button & Inline Result */}
              <div className="space-y-2 border-t border-border/70 pt-3">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isAnySaving || testState.status === 'testing'}
                  onClick={() => void handleTestConnection(provider)}
                  data-testid={`ai-test-btn-${provider}`}
                  className="w-full gap-1.5"
                >
                  <PlugZap
                    className="h-3.5 w-3.5 text-primary"
                    aria-hidden="true"
                  />
                  <span>
                    {testState.status === 'testing'
                      ? t('admin.settings.ai.testingConnection')
                      : t('admin.settings.ai.testConnection')}
                  </span>
                </Button>

                {testState.status === 'ok' ? (
                  <p
                    role="status"
                    data-testid={`ai-test-result-${provider}`}
                    className="flex items-start gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-50/70 px-2.5 py-2 text-xs font-medium text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200"
                  >
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {testState.message} ({testState.model} ·{' '}
                      {testState.latencyMs}ms)
                    </span>
                  </p>
                ) : null}

                {testState.status === 'error' ? (
                  <p
                    role="alert"
                    data-testid={`ai-test-result-${provider}`}
                    className="flex items-start gap-1.5 rounded-lg border border-destructive/40 bg-destructive-bg/60 px-2.5 py-2 text-xs font-medium text-destructive-text"
                  >
                    <XCircle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{testState.message}</span>
                  </p>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
