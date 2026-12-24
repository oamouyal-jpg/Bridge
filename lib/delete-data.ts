import { accountRooms, deleteAccountRecord } from "./accounts";
import { deleteLearningEventsForRoom } from "./learning/store";
import { syncRoomStatus } from "./readiness";
import { REVOKED_TOKEN_HASH } from "./participant-auth";
import { deleteRoomAggregate, getOrCreateAggregate, saveRoomAggregate, type RoomAggregate } from "./store";

/** Remove a whole room and everything learned from it. */
export function deleteRoom(roomId: string): void {
  deleteRoomAggregate(roomId);
  deleteLearningEventsForRoom(roomId);
}

/** Remove one person's private side of a room. What they already shared stays for the others. */
function erasePrivateSide(agg: RoomAggregate, participantId: string) {
  agg.intakeMessages.delete(participantId);
  agg.insightsByParticipant.delete(participantId);
  agg.profiles.delete(participantId);
  agg.privateRawMessages = agg.privateRawMessages.filter((m) => m.participantId !== participantId);
  for (const t of agg.facilitatorTurns ?? []) if (t.privateHints) delete t.privateHints[participantId];
  for (const rec of [agg.feedbackByParticipant, agg.safetyByParticipant, agg.remindersSent]) {
    if (rec) delete rec[participantId];
  }
  for (const p of agg.agreementPoints ?? []) delete p.answers[participantId];
  // Revoke rather than remove: a missing hash would mean "no token needed".
  agg.participantTokenHashes = { ...(agg.participantTokenHashes ?? {}), [participantId]: REVOKED_TOKEN_HASH };
  const p = agg.participants.get(participantId);
  if (p) {
    p.accountId = undefined;
    // Gone for good: they no longer count towards starting, sending or finishing.
    p.leftAt ??= new Date().toISOString();
  }
  if (agg.room.endRequest?.by === participantId) agg.room.endRequest = undefined;
  syncRoomStatus(agg);
}

/**
 * Delete an account: the email address, sign-in, and the person's private
 * side of every saved room. Rooms where nobody else ever joined, or where
 * everybody has now deleted their side, are removed completely.
 */
export function deleteAccountAndData(accountId: string): void {
  for (const { roomId, participantId } of accountRooms(accountId)) {
    const agg = getOrCreateAggregate(roomId);
    if (!agg || agg.participants.get(participantId)?.accountId !== accountId) continue;
    erasePrivateSide(agg, participantId);
    deleteLearningEventsForRoom(roomId);
    const someoneLeft = agg.room.participantIds.some((id) => agg.participantTokenHashes?.[id] !== REVOKED_TOKEN_HASH);
    if (!someoneLeft) deleteRoom(roomId);
    else saveRoomAggregate(agg);
  }
  deleteAccountRecord(accountId);
}
