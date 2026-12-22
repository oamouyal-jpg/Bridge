"use client";

import { ExternalLink } from "lucide-react";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import { HELPLINE_URL } from "@/lib/site";
import type { RoomRiskState } from "@/lib/types";

/**
 * Everyone in the room sees exactly this, so it stays general: no score, no
 * detected signals, nothing that suggests who is worried or about whom.
 */
export function SafetySignalsBanner({ level }: { level: RoomRiskState["level"] }) {
  const { t } = useBridgeLocale();
  // A low reading is the normal state of a calm conversation.
  if (level === "low") return null;
  return (
    <div className="mx-auto w-full max-w-3xl rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm" role="status">
      <p className="font-semibold text-bridge-ink">{t.support.sharedTitle}</p>
      <p className="mt-1 leading-relaxed text-bridge-ink">{t.support.sharedBody}</p>
      <a
        href={HELPLINE_URL}
        target="_blank"
        rel="noreferrer"
        className="mt-2 inline-flex items-center gap-1.5 font-medium text-bridge-sage underline"
      >
        {t.support.findHelp}
        <ExternalLink className="h-3.5 w-3.5" aria-hidden />
      </a>
    </div>
  );
}
