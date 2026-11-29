'use client';

import { Layers } from 'lucide-react';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import type { MessageKey } from '@/lib/i18n/messages';

interface WorkspacePlaceholderProps {
  titleKey: MessageKey;
  descKey: MessageKey;
}

export function WorkspacePlaceholder({
  titleKey,
  descKey,
}: WorkspacePlaceholderProps) {
  const { t } = useLanguage();

  return (
    <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="gold">
          <Layers className="h-3 w-3" aria-hidden="true" />
          <span>{t('workspace.comingSoonBadge')}</span>
        </Badge>
      </div>

      <h1 className="mt-4 text-2xl font-bold tracking-tight text-foreground">
        {t(titleKey)}
      </h1>

      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        {t(descKey)}
      </p>
    </section>
  );
}
