import type { Locale, MessageKey } from '@/lib/i18n/messages';

const MODULE_LABEL_KEYS: Record<string, MessageKey> = {
  sentence: 'results.module.sentence',
  paragraph: 'results.module.paragraph',
  vstep_task1: 'results.module.vstep_task1',
  essay: 'results.module.essay',
};

export function getModuleTypeLabel(
  moduleType: string,
  t: (key: MessageKey) => string,
): string {
  const key = MODULE_LABEL_KEYS[moduleType];
  return key ? t(key) : moduleType;
}

export function formatScoreValue(value: number): string {
  if (!Number.isFinite(value)) {
    return '0';
  }
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0$/, '');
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
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(date);
  } catch {
    return isoString.slice(0, 10);
  }
}
