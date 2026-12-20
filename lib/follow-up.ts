import type { Room } from "./types";

/** Hours after the session summary before Bridge asks "how are things now?". */
export const FOLLOW_UP_HOURS = Math.max(0, Number(process.env.BRIDGE_FOLLOWUP_HOURS ?? 72) || 0);

export function followUpDueAt(room: Room): string | undefined {
  if (!room.completedAt) return undefined;
  return new Date(new Date(room.completedAt).getTime() + FOLLOW_UP_HOURS * 3_600_000).toISOString();
}

export function isFollowUpDue(room: Room, now = Date.now()): boolean {
  const due = followUpDueAt(room);
  return Boolean(due && now >= new Date(due).getTime());
}
