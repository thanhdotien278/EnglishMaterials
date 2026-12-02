import type { Locale, MessageKey } from '@/lib/i18n/messages';

const MODULE_LABEL_KEYS: Record<string, MessageKey> = {
  sentence: 'results.module.sentence',
  paragraph: 'results.module.paragraph',
  vstep_task1: 'results.module.vstep_task1',
  essay: 'results.module.essay',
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
