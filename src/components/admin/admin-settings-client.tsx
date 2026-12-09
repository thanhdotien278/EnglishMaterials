'use client';

import { RotateCcw, Save, Settings } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { AiSettingsPanel } from '@/components/admin/ai-settings-panel';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { MessageKey } from '@/lib/i18n/messages';
import {
  extractSettingsApiErrorCode,
  getSettingDefinition,
  mapSettingsApiErrorToMessageKey,
  type SettingGroup,
  type SystemSettingKey,
  type SystemSettingValue,
  type SystemSettingView,
} from '@/lib/settings/schema';
import { cn } from '@/lib/utils';

interface AdminSettingsClientProps {
  initialSettings: SystemSettingView[];
}

type GroupFilter = 'all' | SettingGroup;

const GROUP_TABS: ReadonlyArray<{ id: GroupFilter; labelKey: MessageKey }> = [
  { id: 'all', labelKey: 'admin.settings.tabs.all' },
  { id: 'ai', labelKey: 'admin.settings.tabs.ai' },
  { id: 'site', labelKey: 'admin.settings.tabs.site' },
  { id: 'maintenance', labelKey: 'admin.settings.tabs.maintenance' },
  { id: 'policy', labelKey: 'admin.settings.tabs.policy' },
];

function buildDraftMap(
  settings: readonly SystemSettingView[],
): Record<SystemSettingKey, string | boolean> {
  const drafts = {} as Record<SystemSettingKey, string | boolean>;
  for (const item of settings) {
    drafts[item.key] =
      item.kind === 'boolean' ? Boolean(item.value) : String(item.value);
  }
  return drafts;
}

function parseDraftValue(
  setting: SystemSettingView,
  draft: string | boolean,
): SystemSettingValue | null {
  if (setting.kind === 'boolean') {
    return Boolean(draft);
  }
  if (setting.kind === 'integer') {
    const raw = String(draft).trim();
    if (!/^-?\d+$/.test(raw)) {
      return null;
    }
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isSafeInteger(parsed)) {
      return null;
    }
    return parsed;
  }
  return String(draft);
}

export function AdminSettingsClient({
  initialSettings,
}: AdminSettingsClientProps) {
  const router = useRouter();
  const { locale, t } = useLanguage();
  const [prevInitialSettings, setPrevInitialSettings] =
    useState<SystemSettingView[]>(initialSettings);
  const [settings, setSettings] =
    useState<SystemSettingView[]>(initialSettings);
  const [drafts, setDrafts] = useState<
    Record<SystemSettingKey, string | boolean>
  >(() => buildDraftMap(initialSettings));

  if (initialSettings !== prevInitialSettings) {
    const previousByKey = new Map(
      settings.map((item) => [
        item.key,
        item.kind === 'boolean' ? Boolean(item.value) : String(item.value),
      ]),
    );
    setPrevInitialSettings(initialSettings);
    setSettings(initialSettings);
    setDrafts((prev) => {
      const next = { ...prev };
      for (const item of initialSettings) {
        const currentDraft = prev[item.key];
        const prevSaved = previousByKey.get(item.key);
        if (currentDraft === undefined || currentDraft === prevSaved) {
          next[item.key] =
            item.kind === 'boolean'
              ? Boolean(item.value)
              : String(item.value);
        }
      }
      return next;
    });
  }
  const [activeGroup, setActiveGroup] = useState<GroupFilter>('all');
  const [savingKey, setSavingKey] = useState<SystemSettingKey | null>(null);
  const [rowErrors, setRowErrors] = useState<
    Partial<Record<SystemSettingKey, string>>
  >({});

  const visibleSettings = useMemo(() => {
    if (activeGroup === 'ai') {
      return [];
    }
    if (activeGroup === 'all') {
      return settings.filter((item) => item.group !== 'ai');
    }
    return settings.filter((item) => item.group === activeGroup);
  }, [settings, activeGroup]);

  const showAiPanel = activeGroup === 'all' || activeGroup === 'ai';

  function updateDraft(key: SystemSettingKey, value: string | boolean) {
    setDrafts((prev) => ({ ...prev, [key]: value }));
    setRowErrors((prev) => {
      if (!prev[key]) {
        return prev;
      }
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  async function submitSettingUpdate(
    key: SystemSettingKey,
    value: SystemSettingValue | null,
    isReset: boolean,
  ) {
    if (savingKey !== null) {
      return;
    }

    setSavingKey(key);
    setRowErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });

    try {
      const response = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, value }),
      });

      const payload = (await response.json().catch(() => null)) as {
        settings?: SystemSettingView[];
        error?: string;
        issues?: Array<{ path?: string; message?: string }>;
      } | null;

      if (!response.ok || !payload?.settings) {
        const code = extractSettingsApiErrorCode(payload);
        const errorMessage = t(mapSettingsApiErrorToMessageKey(code));
        setRowErrors((prev) => ({ ...prev, [key]: errorMessage }));
        toast.error(errorMessage);
        return;
      }

      setSettings(payload.settings);
      const updated = payload.settings.find((item) => item.key === key);
      if (updated) {
        setDrafts((prev) => ({
          ...prev,
          [key]:
            updated.kind === 'boolean'
              ? Boolean(updated.value)
              : String(updated.value),
        }));
      }
      toast.success(
        t(
          isReset
            ? 'admin.settings.resetSuccess'
            : 'admin.settings.savedSuccess',
        ),
      );
      router.refresh();
    } catch {
      const errorMessage = t('admin.settings.error.generic');
      setRowErrors((prev) => ({ ...prev, [key]: errorMessage }));
      toast.error(errorMessage);
    } finally {
      setSavingKey(null);
    }
  }

  function handleSave(setting: SystemSettingView) {
    const parsed = parseDraftValue(setting, drafts[setting.key]);
    if (parsed === null) {
      const msg = t('admin.settings.error.invalidValue');
      setRowErrors((prev) => ({ ...prev, [setting.key]: msg }));
      return;
    }
    void submitSettingUpdate(setting.key, parsed, false);
  }

  return (
    <section
      data-testid="admin-settings-page"
      className="space-y-6 rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8"
    >
      <div className="space-y-2">
        <Badge variant="gold" className="gap-1">
          <Settings className="h-3 w-3" aria-hidden="true" />
          <span>{t('admin.settings.badge')}</span>
        </Badge>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {t('admin.settings.title')}
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {t('admin.settings.subtitle')}
        </p>
      </div>

      <div
        role="tablist"
        aria-label={t('admin.settings.title')}
        className="flex flex-wrap gap-2 border-b border-border pb-4"
      >
        {GROUP_TABS.map((tab) => {
          const isSelected = activeGroup === tab.id;
          return (
            <Button
              key={tab.id}
              id={`settings-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls="settings-tabpanel"
              size="sm"
              variant={isSelected ? 'default' : 'outline'}
              onClick={() => setActiveGroup(tab.id)}
              data-testid={`settings-tab-${tab.id}`}
            >
              {t(tab.labelKey)}
            </Button>
          );
        })}
      </div>

      <div
        id="settings-tabpanel"
        role="tabpanel"
        aria-labelledby={`settings-tab-${activeGroup}`}
        className="space-y-4"
      >
        {showAiPanel ? (
          <AiSettingsPanel
            settings={settings}
            drafts={drafts}
            savingKey={savingKey}
            rowErrors={rowErrors}
            onUpdateDraft={updateDraft}
            onSaveSetting={handleSave}
            onResetSetting={(key) => void submitSettingUpdate(key, null, true)}
          />
        ) : null}

        {visibleSettings.map((setting) => {
          const def = getSettingDefinition(setting.key);
          if (!def) {
            return null;
          }
          const draft = drafts[setting.key];
          const isBusy = savingKey === setting.key;
          const isAnySaving = savingKey !== null;
          const isDirty =
            setting.kind === 'boolean'
              ? Boolean(draft) !== Boolean(setting.value)
              : String(draft).trim() !== String(setting.value);
          const inputId = `setting-input-${setting.key}`;
          const rowError = rowErrors[setting.key];
          const defaultDisplay =
            typeof setting.defaultValue === 'boolean'
              ? setting.defaultValue
                ? t('admin.settings.booleanOn')
                : t('admin.settings.booleanOff')
              : String(setting.defaultValue) || '—';

          return (
            <article
              key={setting.key}
              data-testid={`setting-card-${setting.key}`}
              className="space-y-3 rounded-xl border border-border bg-background p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Label
                      htmlFor={inputId}
                      className="text-base font-semibold text-foreground"
                    >
                      {t(def.labelKey)}
                    </Label>
                    <code className="rounded bg-surface-subtle px-1.5 py-0.5 text-xs text-muted-foreground">
                      {setting.key}
                    </code>
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                    {t(def.descriptionKey)}
                  </p>
                </div>

                <Badge variant={setting.isOverridden ? 'gold' : 'secondary'}>
                  {t(
                    setting.isOverridden
                      ? 'admin.settings.status.custom'
                      : 'admin.settings.status.default',
                  )}
                </Badge>
              </div>

              <div className="space-y-2">
                {setting.kind === 'boolean' ? (
                  <div className="flex items-center gap-3">
                    <button
                      id={inputId}
                      type="button"
                      role="switch"
                      aria-checked={Boolean(draft)}
                      disabled={isAnySaving}
                      data-testid={`setting-input-${setting.key}`}
                      onClick={() => updateDraft(setting.key, !Boolean(draft))}
                      className={cn(
                        'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
                        Boolean(draft)
                          ? 'border-primary bg-primary'
                          : 'border-border bg-surface-subtle',
                      )}
                    >
                      <span
                        className={cn(
                          'inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform',
                          Boolean(draft) ? 'translate-x-5' : 'translate-x-1',
                        )}
                      />
                    </button>
                    <span className="text-sm font-medium text-foreground">
                      {t(
                        Boolean(draft)
                          ? 'admin.settings.booleanOn'
                          : 'admin.settings.booleanOff',
                      )}
                    </span>
                  </div>
                ) : setting.kind === 'textarea' ? (
                  <textarea
                    id={inputId}
                    rows={3}
                    maxLength={def.maxLength}
                    value={String(draft)}
                    disabled={isAnySaving}
                    data-testid={`setting-input-${setting.key}`}
                    onChange={(event) =>
                      updateDraft(setting.key, event.target.value)
                    }
                    className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                  />
                ) : setting.kind === 'integer' ? (
                  <Input
                    id={inputId}
                    type="number"
                    min={def.min}
                    max={def.max}
                    step={1}
                    value={String(draft)}
                    disabled={isAnySaving}
                    data-testid={`setting-input-${setting.key}`}
                    onChange={(event) =>
                      updateDraft(setting.key, event.target.value)
                    }
                    className="max-w-xs"
                  />
                ) : (
                  <Input
                    id={inputId}
                    type={setting.kind === 'email' ? 'email' : 'text'}
                    maxLength={def.maxLength}
                    value={String(draft)}
                    disabled={isAnySaving}
                    data-testid={`setting-input-${setting.key}`}
                    onChange={(event) =>
                      updateDraft(setting.key, event.target.value)
                    }
                    className="max-w-lg"
                  />
                )}

                {rowError && (
                  <p
                    role="alert"
                    data-testid={`setting-error-${setting.key}`}
                    className="text-xs font-medium text-destructive-text"
                  >
                    {rowError}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3">
                <div className="space-y-0.5 text-xs text-muted-foreground">
                  <p>
                    {t('admin.settings.defaultLabel')}:{' '}
                    <span className="font-medium text-foreground">
                      {defaultDisplay}
                    </span>
                  </p>
                  {setting.updatedAt && (
                    <p suppressHydrationWarning>
                      {t('admin.settings.updatedAt')}{' '}
                      {new Date(setting.updatedAt).toLocaleString(
                        locale === 'en' ? 'en-US' : 'vi-VN',
                      )}
                      {setting.updatedByName
                        ? ` ${t('admin.settings.updatedBy')} ${setting.updatedByName}`
                        : ''}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {setting.isOverridden && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isAnySaving}
                      onClick={() =>
                        void submitSettingUpdate(setting.key, null, true)
                      }
                      data-testid={`setting-reset-${setting.key}`}
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('admin.settings.resetButton')}</span>
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    disabled={isAnySaving || !isDirty}
                    onClick={() => handleSave(setting)}
                    data-testid={`setting-save-${setting.key}`}
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {t(
                        isBusy
                          ? 'admin.settings.savingButton'
                          : 'admin.settings.saveButton',
                      )}
                    </span>
                  </Button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
