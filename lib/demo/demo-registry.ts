import { DEMO_SCRIPTS } from "./scripts";
import type { BridgeMessages } from "@/lib/i18n/schema";
import { screenplays } from "./screenplay";

export type DemoKind = "legacy" | "screenplay";

export type DemoOption = { id: string; label: string; kind: DemoKind };

export const demoOptions = (t: BridgeMessages): DemoOption[] => [
  ...screenplays(t).map((m) => ({
    id: m.id,
    label: m.title,
    kind: "screenplay" as const,
  })),
  ...DEMO_SCRIPTS.map((s) => ({
    id: s.id,
    label: s.label,
    kind: "legacy" as const,
  })),
];

export function getDemoKind(id: string): DemoKind {
  return DEMO_SCRIPTS.some((s) => s.id === id) ? "legacy" : "screenplay";
}
