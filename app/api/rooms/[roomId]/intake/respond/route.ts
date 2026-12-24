import { isAuthorizedParticipant } from "@/lib/participant-auth";
import { NextResponse } from "next/server";
import { getRequestLocale } from "@/lib/i18n/server-locale";
import { respondIntake } from "@/lib/intake-service";
import { extractParticipantProfile } from "@/lib/profile-service";
import { rateLimited } from "@/lib/rate-limit";
import { noteSafety, screenPrivateMessage } from "@/lib/safety-service";
import { saveRoomAggregate } from "@/lib/store";
import { syncAndSave } from "@/lib/readiness";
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

    const body = (await request.json()) as { participantId?: string; message?: string };
    const participantId = body.participantId ?? "";
    const message = (body.message ?? "").trim();
    if (!isAuthorizedParticipant(request, agg, participantId)) {
      return NextResponse.json({ error: "Invalid participant." }, { status: 403 });
    }
    if (!message) {
      return NextResponse.json({ error: "Message is required." }, { status: 400 });
    }
    // The rest of the room may already be talking: a late joiner still gets their private chat.
    const me = agg.participants.get(participantId)!;
    if (agg.room.status === "completed" || me.intakeCompleted || me.leftAt) {
      return NextResponse.json({ error: "Intake is not active." }, { status: 400 });
    }

    const limited = rateLimited(`write:${participantId}`, 60, 10);
    if (limited) return limited;

    const locale = await getRequestLocale();
    // Alongside the reply, look for signs that this person may not be safe.
    // A failed check must never block the conversation.
    const safetyP = screenPrivateMessage(message, locale).catch((err) => {
      console.error("[bridge] private safety check failed", err);
      return undefined;
    });
    const turn = await respondIntake(agg, participantId, message, locale);
    const safety = await safetyP;
    if (safety && noteSafety(agg, participantId, safety)) saveRoomAggregate(agg);

    if (turn.enough_information) {
      await extractParticipantProfile(agg, participantId);
      syncAndSave(agg);
    }

    return NextResponse.json({ turn });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Could not continue intake.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
