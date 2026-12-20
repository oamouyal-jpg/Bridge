"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import type { InsightCard } from "@/lib/types";

export function InsightPanel({ cards }: { cards: InsightCard[] }) {
  const { t } = useBridgeLocale();
  if (!cards.length) {
    return (
      <aside className="rounded-xl border border-dashed border-bridge-mist bg-white p-4 text-sm text-bridge-stone">
        {t.panels.guidanceEmpty}
      </aside>
    );
  }

  return (
    <aside className="space-y-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-bridge-sageMuted">
        {t.panels.guidanceTitle}
      </p>
      {cards.map((c) => (
        <Card key={c.id} className="border-bridge-mist bg-white">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-bridge-ink">{c.title}</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-relaxed text-bridge-stone">{c.body}</CardContent>
        </Card>
      ))}
    </aside>
  );
}
