import type { Metadata } from "next";
import { Suspense } from "react";
import { DemoExperience } from "@/components/demo/DemoExperience";

export const metadata: Metadata = {
  title: "Watch an example",
  description:
    "See how Bridge guides two people from hurt to an agreement: a private chat for each, then one guided conversation.",
};

export default function DemoPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-bridge-cream p-8 text-center text-sm text-bridge-stone">…</div>}>
      <DemoExperience />
    </Suspense>
  );
}
