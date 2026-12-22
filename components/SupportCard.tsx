"use client";

import { useEffect, useState } from "react";
import { ExternalLink, HeartHandshake } from "lucide-react";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import { HELPLINE_URL } from "@/lib/site";

/**
 * Shown only to a person whose private words suggest they may be unsafe.
 * Nobody else is told. It can be hidden, and "leave quickly" replaces the page
 * so the back button doesn't return here.
 */
export function PrivateSupportCard({ roomId }: { roomId: string }) {
  const { t } = useBridgeLocale();
  const key = `bridge_card_${roomId}`;
  const [hidden, setHidden] = useState(true);
  useEffect(() => setHidden(localStorage.getItem(key) === "1"), [key]);
  if (hidden) return null;

  return (
    <section className="mx-auto max-w-3xl px-4 pt-4 sm:px-6" aria-label={t.support.privateTitle}>
      <div className="rounded-xl border border-bridge-sage/40 bg-white p-4 text-sm shadow-bridge sm:p-5">
        <p className="flex items-center gap-2 font-semibold text-bridge-ink">
          <HeartHandshake className="h-5 w-5 shrink-0 text-bridge-sage" aria-hidden />
          {t.support.privateTitle}
        </p>
        <p className="mt-2 leading-relaxed text-bridge-ink">{t.support.privateBody}</p>
        <p className="mt-2 font-medium text-bridge-ink">{t.support.emergency}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
          <a
            href={HELPLINE_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-bridge-sage underline"
          >
            {t.support.findHelp}
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
          <button
            type="button"
            className="text-bridge-stone underline hover:text-bridge-ink"
            onClick={() => window.location.replace("https://www.google.com")}
          >
            {t.support.leaveNow}
          </button>
          <button
            type="button"
            className="text-bridge-stone underline hover:text-bridge-ink"
            onClick={() => {
              localStorage.setItem(key, "1");
              setHidden(true);
            }}
          >
            {t.support.hide}
          </button>
        </div>
      </div>
    </section>
  );
}
