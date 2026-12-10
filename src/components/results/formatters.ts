import type { Locale, MessageKey } from '@/lib/i18n/messages';
import type { DeltaDirection } from '@/lib/results/revisions';

const MODULE_LABEL_KEYS: Record<string, MessageKey> = {
  sentence: 'results.module.sentence',
  paragraph: 'results.module.paragraph',
  paragraph_analytic_5: 'results.module.paragraph_analytic_5',
  vstep_task1: 'results.module.vstep_task1',
  essay: 'results.module.essay',
  life_pre_hp: 'results.module.life_pre_hp',
};

const DISPLAY_TIME_ZONE = 'Asia/Ho_Chi_Minh';

export function getModuleTypeLabel(
  moduleType: string,
  t: (key: MessageKey) => string,
): string {
  const key = Object.hasOwn(MODULE_LABEL_KEYS, moduleType)
    ? MODULE_LABEL_KEYS[moduleType]
    : undefined;
  return key ? t(key) : moduleType;
}

export function formatScoreValue(value: number): string {
  if (!Number.isFinite(value)) {
    return '0';
  }
  const rounded = Math.round(value * 100) / 100;
  const normalized = Object.is(rounded, -0) ? 0 : rounded;
  return String(normalized);
}

export function formatResultDate(
  isoString: string | null | undefined,
  locale: Locale,
): string | null {
  if (!isoString) {
    return null;
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  try {
    return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'vi-VN', {
      timeZone: DISPLAY_TIME_ZONE,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(date);
  } catch {
    return isoString.slice(0, 10);
  }
}

export function getDeltaBadgeClasses(direction: DeltaDirection): string {
  switch (direction) {
    case 'up':
      return 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-200 print:border-emerald-500 print:bg-emerald-50 print:text-emerald-900';
    case 'down':
      return 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950/70 dark:text-rose-200 print:border-rose-500 print:bg-rose-50 print:text-rose-900';
    default:
      return 'border-border bg-surface-subtle text-muted-foreground print:border-gray-400 print:bg-gray-100 print:text-gray-800';
  }
}
