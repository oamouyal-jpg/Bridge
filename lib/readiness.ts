import { saveRoomAggregate, type RoomAggregate } from "./store";

/**
 * Who counts when a conversation starts, continues and ends. Every rule about
 * "enough people" lives here so the routes can't drift apart:
 *   - a shared conversation needs at least two people who joined and finished
 *     their private chat;
 *   - someone who left keeps their seat but no longer counts.
 */
export const MIN_READY = 2;

/** Everyone who joined and hasn't left, in join order. */
export function presentIds(agg: RoomAggregate): string[] {
  return agg.room.participantIds.filter((id) => {
    const p = agg.participants.get(id);
    return Boolean(p && !p.leftAt);
  });
}

export function isReady(agg: RoomAggregate, id: string): boolean {
  const p = agg.participants.get(id);
  return Boolean(p && !p.leftAt && p.intakeCompleted && agg.profiles.has(id));
}

export function readyIds(agg: RoomAggregate): string[] {
  return presentIds(agg).filter((id) => isReady(agg, id));
}

export function hasEnoughPeople(agg: RoomAggregate): boolean {
  return readyIds(agg).length >= MIN_READY;
}

/** The person who starts a bigger room: its creator, or the next person if the creator left. */
export function hostId(agg: RoomAggregate): string | undefined {
  return presentIds(agg)[0];
}

/** In a room for two either person may start; in a bigger one, only the host. */
export function canBegin(agg: RoomAggregate, id: string): boolean {
  if (!hasEnoughPeople(agg) || !isReady(agg, id)) return false;
  return (agg.room.maxParticipants ?? 2) <= 2 || hostId(agg) === id;
}

/** How many different people have actually sent something. */
export function writerIds(agg: RoomAggregate): string[] {
  return [...new Set(agg.sharedMessages.map((m) => m.sourceParticipantId))];
}

/** Keep the room's stage in line with who is ready. Returns true if it changed (the caller saves). */
export function syncRoomStatus(agg: RoomAggregate): boolean {
  const { room } = agg;
  const enough = hasEnoughPeople(agg);
  let next = room.status;
  if (room.status === "active") {
    // Rooms that one person could start alone before this rule existed go back to waiting.
    const someoneLeft = [...agg.participants.values()].some((p) => p.leftAt);
    if (!enough && !someoneLeft) next = "intake_in_progress";
  } else if (room.status !== "paused" && room.status !== "completed") {
    next = enough ? "ready_for_mediation" : "intake_in_progress";
  }
  if (next === room.status) return false;
  // Those early questions were asked to someone who was alone in the room.
  if (room.status === "active") {
    agg.facilitatorTurns = [];
    agg.guide = undefined;
  }
  room.status = next;
  room.updatedAt = new Date().toISOString();
  return true;
}

export function syncAndSave(agg: RoomAggregate): void {
  if (syncRoomStatus(agg)) saveRoomAggregate(agg);
}
