import { after, NextResponse } from "next/server";
import { runFacilitatorTurn } from "@/lib/facilitator-service";
import { markSeen } from "@/lib/reminders";
import { getRequestLocale } from "@/lib/i18n/server-locale";
import { isAuthorizedParticipant, PARTICIPANT_HEADER } from "@/lib/participant-auth";
import { hasEnoughPeople } from "@/lib/readiness";
import { getAggregate, resolveRoomIdFromCode } from "@/lib/room-service";
import { projectRoomForParticipant } from "@/lib/serialize";

export async function GET(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  const { roomId: raw } = await context.params;
  const id = resolveRoomIdFromCode(raw) ?? raw;
  const agg = getAggregate(id);
  if (!agg) {
    return NextResponse.json({ error: "Room not found." }, { status: 404 });
  }
  const { searchParams } = new URL(request.url);
  const pid =
    searchParams.get("participantId") ?? request.headers.get(PARTICIPANT_HEADER) ?? "";

  if (!pid) {
    // Public view (e.g. someone holding the invite link): enough to decide
    // whether to join, nothing private. Participant ids are withheld.
    return NextResponse.json({
      room: { ...agg.room, participantIds: [], endRequest: undefined },
      participants: [...agg.participants.values()].map((p) => ({
        displayName: p.displayName,
        intakeCompleted: p.intakeCompleted,
      })),
    });
  }

  if (!isAuthorizedParticipant(request, agg, pid)) {
    return NextResponse.json(
      { error: "You are not a participant in this room on this device.", code: "NOT_PARTICIPANT" },
      { status: 403 }
    );
  }
  // Someone with the room open shouldn't be emailed about it.
  markSeen(agg.room.id, pid, new URL(request.url).origin);

  // Conversations that went live before Bridge started guiding them get
  // their first guiding turn on the next load.
  if (agg.room.status === "active" && hasEnoughPeople(agg) && !(agg.facilitatorTurns ?? []).length && !agg.guide?.after) {
    const locale = await getRequestLocale();
    const last = agg.sharedMessages.at(-1);
    after(() => runFacilitatorTurn(agg.room.id, { afterMessageId: last?.id, locale }));
  }
  return NextResponse.json(projectRoomForParticipant(agg, pid));
}
