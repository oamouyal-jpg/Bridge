"use client";

import { cn } from "@/lib/utils";
import type { TranslationMode } from "@/lib/types";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";

/** Segmented control for how strongly the mediator softens a message. */
export function TranslationModeSelector({
  value,
  onChange,
  disabled,
}: {
  value: TranslationMode;
  onChange: (m: TranslationMode) => void;
  disabled?: boolean;
}) {
  const { t } = useBridgeLocale();
  const tone = t.composer.tone;
  const modes: { id: TranslationMode; label: string; hint: string }[] = [
    { id: "softened", label: tone.softened, hint: tone.softenedHint },
    { id: "direct_respectful", label: tone.direct, hint: tone.directHint },
    { id: "emotionally_honest", label: tone.honest, hint: tone.honestHint },
  ];
  const current = modes.find((m) => m.id === value) ?? modes[0];

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <span id="tone-label" className="text-xs font-medium text-bridge-stone">
        {tone.label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby="tone-label"
        className="inline-flex rounded-lg border border-bridge-mist bg-bridge-sand/60 p-0.5"
      >
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={value === m.id}
            disabled={disabled}
            title={m.hint}
            onClick={() => onChange(m.id)}
            className={cn(
              "rounded-md px-3 py-1 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-bridge-sage disabled:opacity-50",
              value === m.id
                ? "bg-white text-bridge-ink shadow-sm"
                : "text-bridge-stone hover:text-bridge-ink"
            )}
          >
            {m.label}
          </button>
        ))}
      </div>
      <span className="text-xs text-bridge-stone max-sm:w-full">{current.hint}</span>
    </div>
  );
}
