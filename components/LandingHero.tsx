"use client";

import Link from "next/link";
import { ArrowRight, Check, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ResolutionStory } from "@/components/landing/ResolutionStory";
import { useAccount } from "@/components/account/useAccount";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import { isRtlLocale } from "@/lib/i18n/types";
import { cn } from "@/lib/utils";

export function LandingHero() {
  const { t, locale } = useBridgeLocale();
  const isRtl = isRtlLocale(locale);
  const { email } = useAccount();
  const tags = [t.hero.tagCouples, t.hero.tagFamily, t.hero.tagWork, t.hero.free];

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

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center lg:justify-start">
            <Button asChild size="lg">
              <Link href="/create">
                {t.hero.ctaStart}
                <ArrowRight className={cn("h-4 w-4", isRtl && "rotate-180")} aria-hidden />
              </Link>
            </Button>
            <Button asChild size="lg" variant="secondary">
              <Link href="/demo">
                <Play className="h-4 w-4" aria-hidden />
                {t.hero.ctaExample}
              </Link>
            </Button>
          </div>

          <p className="mt-4 flex flex-col items-center gap-2 text-sm lg:items-start">
            <Link href="/join" className="font-medium text-bridge-sage underline underline-offset-4">
              {t.hero.ctaJoin}
            </Link>
            {email === null && (
              <Link href="/signin?next=/rooms" className="font-medium text-bridge-sage underline underline-offset-4">
                {t.account.findByEmail}
              </Link>
            )}
          </p>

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
            <ResolutionStory />
          </div>
          <p className="mt-3 text-center text-xs text-bridge-stone">{t.story.caption}</p>
        </div>
      </div>
    </section>
  );
}
