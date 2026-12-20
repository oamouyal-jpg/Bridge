import { after, NextResponse } from "next/server";
import { runFacilitatorTurn } from "@/lib/facilitator-service";
import { getRequestLocale } from "@/lib/i18n/server-locale";
import { requireParticipant } from "@/lib/participant-auth";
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

  if (agg.room.status !== "ready_for_mediation") {
    return NextResponse.json(
      { error: "Room is not ready to begin mediation yet." },
      { status: 400 }
    );
  }

  bumpRoomStatus(agg, "active");
  // Bridge opens the conversation itself rather than leaving a blank thread.
  const locale = await getRequestLocale();
  after(() => runFacilitatorTurn(agg.room.id, { locale }));
  return NextResponse.json({ ok: true, room: agg.room });
}
