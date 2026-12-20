import { runReminderSweep } from "./reminders";

export function startReminderTimer() {
  if (process.env.BRIDGE_REMINDERS === "off") return;
  const g = globalThis as unknown as { __bridgeReminderTimer?: ReturnType<typeof setInterval> };
  if (g.__bridgeReminderTimer) return;
  g.__bridgeReminderTimer = setInterval(() => {
    runReminderSweep().catch((err) => console.error("[bridge] reminder sweep failed", err));
  }, 60_000);
}
