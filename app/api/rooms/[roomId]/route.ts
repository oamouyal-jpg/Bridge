import { NextResponse } from "next/server";
import { isAuthorizedParticipant, PARTICIPANT_HEADER } from "@/lib/participant-auth";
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
      room: { ...agg.room, participantIds: [] },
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
  return NextResponse.json(projectRoomForParticipant(agg, pid));
}
