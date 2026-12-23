import type { RoomAggregate } from "./store";

/**
 * THE PRIVACY RULE: when the AI writes something a person will read, its input
 * may contain only (1) what was sent in the shared conversation and (2) that
 * same person's own private side. Never anyone else's private chat, profile,
 * draft or anything derived from them. "Don't reveal this" in a prompt is not
 * enough: the model can't leak what it was never given.
 */

/** The shared conversation with speakers' names: safe to use for anyone in the room. */
export function sharedThreadText(agg: RoomAggregate): string {
  if (agg.sharedMessages.length === 0) return "(nothing has been shared yet)";
  return agg.sharedMessages
    .map((m) => `- ${agg.participants.get(m.sourceParticipantId)?.displayName ?? "Someone"}: ${m.mediatedContent}`)
    .join("\n");
}
