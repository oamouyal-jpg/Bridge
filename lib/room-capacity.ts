import type { RoomCategory } from "./types";

/** Hard limits for how many people can join one room (including the host). */
export const ROOM_PARTICIPANT_CAP_MIN = 2;
export const ROOM_PARTICIPANT_CAP_MAX = 12;

/** Most conversations are between two people; the creator can choose more. */
export const DEFAULT_PARTICIPANTS = 2;

/**
 * Couples / pair context stays at 2. Family, workplace, friendship, and other allow 2–12.
 */
export function clampMaxParticipants(raw: unknown, category: RoomCategory): number {
  if (category === "relationship") return 2;
  const n = typeof raw === "number" ? raw : typeof raw === "string" ? Number.parseInt(raw, 10) : NaN;
  const base = Number.isFinite(n) ? Math.round(n) : DEFAULT_PARTICIPANTS;
  return Math.min(
    ROOM_PARTICIPANT_CAP_MAX,
    Math.max(ROOM_PARTICIPANT_CAP_MIN, base)
  );
}

export function roomCapacityLabel(max: number): string {
  return max <= 2 ? "2 people" : `up to ${max} people`;
}
