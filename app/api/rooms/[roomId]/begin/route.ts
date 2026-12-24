import { after, NextResponse } from "next/server";
import { runFacilitatorTurn } from "@/lib/facilitator-service";
import { getRequestLocale } from "@/lib/i18n/server-locale";
import { requireParticipant } from "@/lib/participant-auth";
import { canBegin, hasEnoughPeople } from "@/lib/readiness";
import { bumpRoomStatus, getAggregate, resolveRoomIdFromCode } from "@/lib/room-service";

export async function POST(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  const { roomId: raw } = await context.params;
  const id = resolveRoomIdFromCode(raw) ?? raw;
  const agg = getAggregate(id);
  if (!agg) return NextResponse.json({ error: "Room not found." }, { status: 404 });
  const auth = requireParticipant(request, agg);
  if (!auth.ok) return auth.response;

  // Idempotent: if the other party already started mediation, return OK
  // so the UI just advances to the shared thread instead of erroring out.
  if (agg.room.status === "active" || agg.room.status === "paused") {
    return NextResponse.json({ ok: true, room: agg.room, alreadyActive: true });
  }

  if (agg.room.status !== "ready_for_mediation" || !hasEnoughPeople(agg)) {
    return NextResponse.json(
      { error: "At least two people need to join and finish their private chat first.", code: "NOT_ENOUGH_PEOPLE" },
      { status: 400 }
    );
  }
  if (!canBegin(agg, auth.participantId)) {
    return NextResponse.json({ error: "Only the person who opened the room can start.", code: "NOT_HOST" }, { status: 403 });
  }

  bumpRoomStatus(agg, "active");
  // Bridge opens the conversation itself rather than leaving a blank thread.
  const locale = await getRequestLocale();
  const last = agg.sharedMessages.at(-1);
  after(() => runFacilitatorTurn(agg.room.id, { afterMessageId: last?.id, locale }));
  return NextResponse.json({ ok: true, room: agg.room });
}
