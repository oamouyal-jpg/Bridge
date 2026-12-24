import { isAuthorizedParticipant } from "@/lib/participant-auth";
import { NextResponse } from "next/server";
import { getRequestLocale } from "@/lib/i18n/server-locale";
import { startParticipantIntake } from "@/lib/intake-service";
import { getAggregate, resolveRoomIdFromCode } from "@/lib/room-service";

export async function POST(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  try {
    const { roomId: raw } = await context.params;
    const id = resolveRoomIdFromCode(raw) ?? raw;
    const agg = getAggregate(id);
    if (!agg) return NextResponse.json({ error: "Room not found." }, { status: 404 });

    const body = (await request.json()) as { participantId?: string };
    const participantId = body.participantId ?? "";
    if (!isAuthorizedParticipant(request, agg, participantId)) {
      return NextResponse.json({ error: "Invalid participant." }, { status: 403 });
    }

    if (agg.room.status === "completed" || agg.participants.get(participantId)?.leftAt) {
      return NextResponse.json({ error: "Intake is not active." }, { status: 400 });
    }

    const locale = await getRequestLocale();
    const turn = await startParticipantIntake(agg, participantId, locale);
    return NextResponse.json({ turn });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Could not start intake.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
