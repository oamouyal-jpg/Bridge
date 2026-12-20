"use client";

import { Globe } from "lucide-react";
import type { Locale } from "@/lib/i18n/types";
import { LOCALES } from "@/lib/i18n/types";
import { useBridgeLocale } from "./BridgeLocaleProvider";
import { cn } from "@/lib/utils";

const LABELS: Record<Locale, string> = {
  en: "English",
  fr: "Français",
  es: "Español",
  zh: "中文",
  ja: "日本語",
  he: "עברית",
  ar: "العربية",
};

export function LanguageSwitcher({ className }: { className?: string }) {
  const { locale, setLocale } = useBridgeLocale();

  return (
    <label
      className={cn(
        "relative inline-flex h-9 items-center gap-1.5 rounded-lg border border-bridge-mist bg-white ps-2.5 text-bridge-stone shadow-sm transition-colors hover:bg-bridge-sand/60",
        "focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-bridge-sage",
        className
      )}
    >
      <Globe className="h-4 w-4 shrink-0" aria-hidden />
      <select
        aria-label="Choose language"
        value={locale}
        onChange={(e) => setLocale(e.target.value as Locale)}
        className="h-full max-w-[8.5rem] cursor-pointer appearance-none bg-transparent pe-3 text-sm font-medium text-bridge-ink outline-none"
      >
        {LOCALES.map((code) => (
          <option key={code} value={code}>
            {LABELS[code]}
          </option>
        ))}
      </select>
    </label>
  );
}
