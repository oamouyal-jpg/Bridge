"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Briefcase } from "lucide-react";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";

/** Step bodies are written as continuations ("— privately, ..."); show them as sentences. */
function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function FeatureCards() {
  const { t } = useBridgeLocale();
  const f = t.features;

  const steps = [
    { title: f.f1a, body: f.f1b },
    { title: f.f2a, body: f.f2b },
    { title: f.f3a, body: f.f3b },
  ];

  return (
    <>
      {/* How it works */}
      <section className="border-y border-bridge-mist bg-white px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <h2 className="bridge-heading-display mx-auto max-w-2xl text-center text-3xl sm:text-4xl">{f.flowTitle}</h2>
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
        </div>
      </section>

      <section className="px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-6xl">
          {/* Families & workplace */}
          <div className="flex flex-col gap-6 rounded-2xl bg-bridge-ink p-8 text-white sm:p-10 md:flex-row md:items-center md:justify-between">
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
