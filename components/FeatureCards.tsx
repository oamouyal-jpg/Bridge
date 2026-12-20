"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowRight, Briefcase, Lock, MessageSquareText, Shield, Sparkles } from "lucide-react";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import { isRtlLocale } from "@/lib/i18n/types";
import { cn } from "@/lib/utils";

/** Step bodies are written as continuations ("— privately, ..."); show them as sentences. */
function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function SectionHeading({ eyebrow, title, intro }: { eyebrow?: string; title: string; intro?: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      {eyebrow && (
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-bridge-sage">{eyebrow}</p>
      )}
      <h2 className="bridge-heading-display mt-3 text-3xl sm:text-4xl">{title}</h2>
      {intro && <p className="mt-4 text-pretty text-lg leading-relaxed text-bridge-stone">{intro}</p>}
    </div>
  );
}

export function FeatureCards() {
  const { t, locale } = useBridgeLocale();
  const isRtl = isRtlLocale(locale);
  const f = t.features;

  const steps = [
    { title: f.f1a, body: f.f1b },
    { title: f.f2a, body: f.f2b },
    { title: f.f3a, body: f.f3b },
  ];

  const pillars = useMemo(
    () => [
      {
        icon: Lock,
        title: f.pillars.p1.title,
        body: f.pillars.p1.body,
        mock: (
          <div className="space-y-2 rounded-lg border border-bridge-mist bg-bridge-cream p-3 text-xs">
            <div className="rounded-lg border border-bridge-mist bg-white px-3 py-2 text-bridge-stone">
              <span className="font-semibold text-bridge-sage">Bridge</span>
              <span className="mt-0.5 block text-bridge-ink">{f.pillars.p1.ask}</span>
            </div>
            <div className="ms-6 rounded-lg bg-bridge-ink px-3 py-2 text-white">{f.pillars.p1.reply}</div>
          </div>
        ),
      },
      {
        icon: MessageSquareText,
        title: f.pillars.p2.title,
        body: f.pillars.p2.body,
        mock: (
          <div className="space-y-2 rounded-lg border border-bridge-mist bg-bridge-cream p-3 text-xs">
            <div className="rounded-lg border border-bridge-mist bg-white px-3 py-2">
              <span className="text-bridge-stone">{f.pillars.p2.medLabel}</span>
              <p className="mt-1 leading-snug text-bridge-ink">{f.pillars.p2.medLine}</p>
            </div>
            <div className="rounded-md bg-bridge-honey px-2 py-1.5 text-center font-medium text-bridge-sage">
              {f.pillars.p2.tags}
            </div>
          </div>
        ),
      },
      {
        icon: Sparkles,
        title: f.pillars.p3.title,
        body: f.pillars.p3.body,
        mock: (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
            <div className="flex items-center gap-1.5 font-semibold">
              <Shield className="h-3.5 w-3.5" aria-hidden />
              {f.pillars.p3.checkTitle}
            </div>
            <p className="mt-1.5 leading-snug">{f.pillars.p3.checkBody}</p>
          </div>
        ),
      },
    ],
    [f]
  );

  return (
    <>
      {/* How it works */}
      <section className="border-y border-bridge-mist bg-white px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <SectionHeading title={f.flowTitle} />
          <ol className="mt-12 grid gap-6 md:grid-cols-3">
            {steps.map((step, i) => (
              <li key={step.title} className="relative rounded-xl border border-bridge-mist bg-bridge-cream p-6">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-bridge-sage text-sm font-semibold text-white">
                  {i + 1}
                </span>
                <h3 className="mt-5 text-base font-semibold text-bridge-ink">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-bridge-stone">
                  {capitalize(step.body.replace(/^—\s*/, ""))}
                </p>
              </li>
            ))}
          </ol>
          <div className="mt-10 text-center">
            <Button asChild size="lg">
              <Link href="/create">
                {f.ctaFlow}
                <ArrowRight className={cn("h-4 w-4", isRtl && "rotate-180")} aria-hidden />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Why Bridge */}
      <section className="px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <SectionHeading eyebrow={f.why} title={f.headline} intro={f.intro} />
          <div className="mt-12 grid gap-6 lg:grid-cols-3">
            {pillars.map((it) => (
              <article key={it.title} className="bridge-card flex flex-col p-6">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-bridge-honey text-bridge-sage">
                  <it.icon className="h-5 w-5" aria-hidden />
                </div>
                <h3 className="mt-5 text-lg font-semibold leading-snug text-bridge-ink">{it.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-bridge-stone">{it.body}</p>
                <div className="mt-6">{it.mock}</div>
              </article>
            ))}
          </div>

          {/* Families & workplace */}
          <div className="mt-16 flex flex-col gap-6 rounded-2xl bg-bridge-ink p-8 text-white sm:p-10 md:flex-row md:items-center md:justify-between">
            <div className="flex gap-4">
              <div className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white/10 sm:flex">
                <Briefcase className="h-5 w-5" aria-hidden />
              </div>
              <div className="max-w-2xl">
                <p className="text-xl font-semibold tracking-tight">{f.workplaceTitle}</p>
                <p className="mt-2 text-sm leading-relaxed text-white/75">
                  {f.wp2a}
                  <strong className="font-semibold text-white">{f.wp2bResolution}</strong>
                  {f.wp2c}
                  <strong className="font-semibold text-white">{f.wp2dWorkplace}</strong>
                  {f.wp2e}
                </p>
              </div>
            </div>
            <Button asChild size="lg" variant="secondary" className="shrink-0 border-transparent">
              <Link href="/create">{t.nav.startRoom}</Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
