import { NextResponse } from "next/server";
import { isAiConfigured } from "@/lib/ai";
import { requireParticipant } from "@/lib/participant-auth";
import { getAggregate, resolveRoomIdFromCode } from "@/lib/room-service";
import { synthesizeSpeech } from "@/lib/voice-service";

/**
 * POST -> audio/mpeg of a shared (already mediated) message read aloud.
 * Only shared-thread text is ever spoken; private drafts never are.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ roomId: string; messageId: string }> }
) {
  try {
    const { roomId: raw, messageId } = await context.params;
    const id = resolveRoomIdFromCode(raw) ?? raw;
    const agg = getAggregate(id);
    if (!agg) return NextResponse.json({ error: "Room not found." }, { status: 404 });

    const auth = requireParticipant(request, agg);
    if (!auth.ok) return auth.response;

    if (!isAiConfigured()) {
      return NextResponse.json(
        { error: "Read-aloud is not available.", code: "AI_UNAVAILABLE" },
        { status: 501 }
      );
    }

    const msg = agg.sharedMessages.find((m) => m.id === messageId);
    if (!msg) return NextResponse.json({ error: "Message not found." }, { status: 404 });

    const audio = await synthesizeSpeech(
      `${agg.room.id}:${msg.id}:${msg.mediatedContent.length}`,
      msg.mediatedContent
    );
    return new NextResponse(new Uint8Array(audio), {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (e) {
    console.error("[bridge] speech failed", e);
    return NextResponse.json({ error: "Could not read this message aloud." }, { status: 500 });
  }
}
