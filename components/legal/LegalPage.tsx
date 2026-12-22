import type { ReactNode } from "react";
import { AppTopBar } from "@/components/AppTopBar";
import { WarmPageFrame } from "@/components/WarmPageFrame";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <WarmPageFrame>
      <AppTopBar />
      <main className="px-4 py-10 sm:py-14" lang="en" dir="ltr">
        <article className="mx-auto max-w-2xl space-y-4 rounded-xl border border-bridge-mist bg-white p-6 text-sm leading-relaxed text-bridge-ink sm:p-10 [&_a]:text-bridge-sage [&_a]:underline [&_h2]:pt-4 [&_h2]:text-base [&_h2]:font-semibold [&_li]:ms-5 [&_li]:list-disc [&_ul]:space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-bridge-stone">Last updated: {updated}</p>
          {children}
        </article>
      </main>
    </WarmPageFrame>
  );
}
