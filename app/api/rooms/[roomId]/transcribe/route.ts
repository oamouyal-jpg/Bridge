import { NextResponse } from "next/server";
import { isAiConfigured } from "@/lib/ai";
import { getRequestLocale } from "@/lib/i18n/server-locale";
import { requireParticipant } from "@/lib/participant-auth";
import { getAggregate, resolveRoomIdFromCode } from "@/lib/room-service";
import { rateLimited } from "@/lib/rate-limit";
import { MAX_AUDIO_BYTES, transcribeAudio } from "@/lib/voice-service";

/**
 * POST multipart/form-data with an `audio` file. Returns `{ text }`.
 * Only participants of the room may use it (it spends the AI budget).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  try {
    const { roomId: raw } = await context.params;
    const id = resolveRoomIdFromCode(raw) ?? raw;
    const agg = getAggregate(id);
    if (!agg) return NextResponse.json({ error: "Room not found." }, { status: 404 });

    const auth = requireParticipant(request, agg);
    if (!auth.ok) return auth.response;
    const limited = rateLimited(`voice:${auth.participantId}`, 60, 10);
    if (limited) return limited;

    if (!isAiConfigured()) {
      // The client falls back to the browser's own speech recognition.
      return NextResponse.json(
        { error: "Voice transcription is not available.", code: "AI_UNAVAILABLE" },
        { status: 501 }
      );
    }

    const form = await request.formData();
    const audio = form.get("audio");
    if (!(audio instanceof Blob) || audio.size === 0) {
      return NextResponse.json({ error: "No audio received." }, { status: 400 });
    }
    if (audio.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { error: "That recording is too long. Try a shorter one.", code: "TOO_LONG" },
        { status: 413 }
      );
    }

    const mimeType = audio.type || "audio/webm";
    const ext = audioExtension(mimeType);
    const locale = await getRequestLocale();
    const text = await transcribeAudio({
      bytes: await audio.arrayBuffer(),
      filename: `speech.${ext}`,
      mimeType,
      locale,
    });
    return NextResponse.json({ text });
  } catch (e) {
    console.error("[bridge] transcription failed", e);
    return NextResponse.json({ error: "Could not transcribe that recording." }, { status: 500 });
  }
}

/** OpenAI infers the codec from the file name, so it must match the bytes. */
function audioExtension(mimeType: string): string {
  const t = mimeType.toLowerCase();
  // Container first: Chrome sends "audio/webm;codecs=opus", which is webm, not ogg.
  if (t.includes("webm")) return "webm";
  if (t.includes("mpeg") || t.includes("mp3")) return "mp3";
  if (t.includes("m4a") || t.includes("aac")) return "m4a";
  if (t.includes("mp4")) return "mp4";
  if (t.includes("ogg") || t.includes("opus")) return "ogg";
  if (t.includes("wav")) return "wav";
  if (t.includes("flac")) return "flac";
  return "webm";
}
