/**
 * Runs once when the server starts. Starts the reminder sweep (lib/reminders.ts)
 * every minute. Set BRIDGE_REMINDERS=off to disable it, e.g. when an external
 * scheduler calls POST /api/reminders/run instead.
 */
export async function register() {
  // The import must sit inside this exact check so the edge build drops it.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startReminderTimer } = await import("./lib/reminder-timer");
    startReminderTimer();
  }
}
