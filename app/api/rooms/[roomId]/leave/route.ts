import { after, NextResponse } from "next/server";
import { finishIfAgreed } from "@/lib/ending";
import { getRequestLocale } from "@/lib/i18n/server-locale";
import { requireParticipant } from "@/lib/participant-auth";
import { syncRoomStatus } from "@/lib/readiness";
import { getAggregate, resolveRoomIdFromCode } from "@/lib/room-service";
import { saveRoomAggregate } from "@/lib/store";

/** Leave at once, without anyone's agreement. The seat is kept, so `{ back: true }` undoes it. */
export async function POST(request: Request, context: { params: Promise<{ roomId: string }> }) {
  const { roomId: raw } = await context.params;
  const agg = getAggregate(resolveRoomIdFromCode(raw) ?? raw);
  if (!agg) return NextResponse.json({ error: "Room not found." }, { status: 404 });
  const auth = requireParticipant(request, agg);
  if (!auth.ok) return auth.response;
  const me = agg.participants.get(auth.participantId)!;

  const { back } = (await request.json().catch(() => ({}))) as { back?: boolean };
  me.leftAt = back ? undefined : (me.leftAt ?? new Date().toISOString());
  const req = agg.room.endRequest;
  if (!back && req) {
    // Leaving withdraws your own request; it never blocks or decides for the others.
    if (req.by === me.id || req.declinedBy === me.id) agg.room.endRequest = undefined;
    else req.agreed = req.agreed.filter((id) => id !== me.id);
  }
  syncRoomStatus(agg);
  saveRoomAggregate(agg);

  if (!back && agg.room.endRequest) {
    const locale = await getRequestLocale();
    after(() => finishIfAgreed(agg.room.id, locale).catch((err) => console.error("[bridge] finishing failed", err)));
  }
  return NextResponse.json({ ok: true });
}
