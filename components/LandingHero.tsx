"use client";

import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppPreviewMock } from "@/components/landing/AppPreviewMock";
import { useAccount } from "@/components/account/useAccount";
import { useHasDeviceRooms } from "@/components/account/useHasRooms";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import { isRtlLocale } from "@/lib/i18n/types";
import { cn } from "@/lib/utils";

export function LandingHero() {
  const { t, locale } = useBridgeLocale();
  const isRtl = isRtlLocale(locale);
  const { email } = useAccount();
  const canContinue = useHasDeviceRooms() || Boolean(email);
  const tags = [t.hero.tagCouples, t.hero.tagFamily, t.hero.tagWork, t.hero.tagRes];

  return (
    <section className="relative overflow-hidden px-4 pb-16 pt-12 sm:px-6 lg:pb-24 lg:pt-20">
      <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-center lg:gap-16">
        <div className="text-center lg:text-start">
          <p className="inline-flex items-center gap-2 rounded-full border border-bridge-sage/20 bg-white px-3 py-1 text-xs font-semibold text-bridge-sage shadow-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-bridge-sage" aria-hidden />
            {t.hero.badge}
          </p>
          <h1 className="bridge-heading-display mt-6 text-4xl sm:text-5xl lg:text-[3.5rem]">
            {t.hero.h1a} <span className="text-bridge-sage">{t.hero.h1b}</span>
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-pretty text-lg leading-relaxed text-bridge-stone lg:mx-0">
            {t.hero.lead}
          </p>

          {canContinue && (
            <div className="mt-8">
              <Button asChild size="lg" variant="brand" className="w-full sm:w-auto">
                <Link href="/rooms">
                  {t.account.continueCta}
                  <ArrowRight className={cn("h-4 w-4", isRtl && "rotate-180")} aria-hidden />
                </Link>
              </Button>
            </div>
          )}

          <div className={cn("flex flex-col gap-3 sm:flex-row sm:justify-center lg:justify-start", canContinue ? "mt-3" : "mt-8")}>
            <Button key={String(canContinue)} asChild size="lg" variant={canContinue ? "secondary" : undefined}>
              <Link href="/create">
                {t.hero.ctaStart}
                <ArrowRight className={cn("h-4 w-4", isRtl && "rotate-180")} aria-hidden />
              </Link>
            </Button>
            <Button asChild size="lg" variant="secondary">
              <Link href="/join">{t.hero.ctaJoin}</Link>
            </Button>
          </div>

          <ul className="mt-8 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-bridge-stone lg:justify-start">
            {tags.map((tag) => (
              <li key={tag} className="inline-flex items-center gap-1.5">
                <Check className="h-4 w-4 text-bridge-sage" aria-hidden />
                {tag}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative mx-auto w-full max-w-xl lg:max-w-none">
          <div
            className="absolute -inset-6 -z-10 rounded-[2rem] bg-gradient-to-br from-bridge-peach/60 via-white to-bridge-honey blur-2xl"
            aria-hidden
          />
          <div className="rounded-2xl border border-bridge-mist bg-white p-2 shadow-bridge-lift">
            <AppPreviewMock compact />
          </div>
          <p className="mt-3 text-center text-xs text-bridge-stone">{t.hero.demoCaption}</p>
        </div>
      </div>
    </section>
  );
}
