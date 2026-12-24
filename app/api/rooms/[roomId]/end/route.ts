import { NextResponse } from "next/server";
import { finishIfAgreed } from "@/lib/ending";
import { getRequestLocale } from "@/lib/i18n/server-locale";
import { requireParticipant } from "@/lib/participant-auth";
import { getAggregate, resolveRoomIdFromCode } from "@/lib/room-service";
import { saveRoomAggregate } from "@/lib/store";

/**
 * Finishing a conversation is a joint decision:
 *   agree   - ask everyone to finish, or agree with whoever asked
 *   decline - keep talking (also how the person who asked takes it back)
 * It ends, with a summary, only when everyone still in the room has agreed.
 */
export async function POST(request: Request, context: { params: Promise<{ roomId: string }> }) {
  try {
    const { roomId: raw } = await context.params;
    const agg = getAggregate(resolveRoomIdFromCode(raw) ?? raw);
    if (!agg) return NextResponse.json({ error: "Room not found." }, { status: 404 });
    const auth = requireParticipant(request, agg);
    if (!auth.ok) return auth.response;
    const me = auth.participantId;
    const { room } = agg;

    if (room.status === "completed") return NextResponse.json({ ok: true, ended: true });
    if (room.status !== "active" && room.status !== "paused") {
      return NextResponse.json({ error: "The shared conversation hasn't started yet." }, { status: 400 });
    }
    if (agg.participants.get(me)?.leftAt) {
      return NextResponse.json({ error: "You left this conversation.", code: "LEFT" }, { status: 403 });
    }

    const { action } = (await request.json().catch(() => ({}))) as { action?: string };
    const pending = room.endRequest && !room.endRequest.declinedBy ? room.endRequest : undefined;
    if (action === "decline") {
      // Taking back your own request leaves nothing to show the others.
      if (pending) room.endRequest = pending.by === me ? undefined : { ...pending, declinedBy: me };
    } else if (action === "agree") {
      room.endRequest = pending
        ? { ...pending, agreed: [...new Set([...pending.agreed, me])] }
        : { by: me, at: new Date().toISOString(), agreed: [me] };
    } else {
      return NextResponse.json({ error: "Unknown action." }, { status: 400 });
    }
    saveRoomAggregate(agg);

    await finishIfAgreed(room.id, await getRequestLocale());
    return NextResponse.json({ ok: true, ended: getAggregate(room.id)?.room.status === "completed" });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Could not finish the conversation.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
