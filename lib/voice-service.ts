import { toFile } from "openai";
import { getOpenAI } from "./ai";
import type { Locale } from "./i18n/types";

/** Largest recording we accept (~3+ minutes of compressed speech). */
export const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

function transcribeModel(): string {
  return process.env.OPENAI_TRANSCRIBE_MODEL?.trim() || "gpt-4o-mini-transcribe";
}

function speechModel(): string {
  return process.env.OPENAI_TTS_MODEL?.trim() || "gpt-4o-mini-tts";
}

/**
 * Speech -> text for the private boxes (intake answers, drafts). The audio is
 * sent to OpenAI and not stored by Bridge; only the resulting text lands in
 * the user's own input box, where they can edit it before sending anything.
 */
export async function transcribeAudio(input: {
  bytes: ArrayBuffer;
  filename: string;
  mimeType: string;
  locale?: Locale;
}): Promise<string> {
  const client = getOpenAI();
  const file = await toFile(Buffer.from(input.bytes), input.filename, { type: input.mimeType });
  const res = await client.audio.transcriptions.create({
    file,
    model: transcribeModel(),
    // A language hint noticeably improves Hebrew/Arabic/Japanese accuracy.
    ...(input.locale ? { language: input.locale } : {}),
  });
  return (res.text ?? "").trim();
}

const SPEECH_INSTRUCTIONS =
  "Read this personal message aloud calmly, warmly and at an unhurried pace, " +
  "like a kind friend passing on someone's words. Neutral and sincere, never " +
  "dramatic, never sarcastic. Read it in the language it is written in.";

/** Small in-process cache: replays of the same message cost nothing. */
const speechCache = new Map<string, Buffer>();
const SPEECH_CACHE_MAX = 60;

export async function synthesizeSpeech(cacheKey: string, text: string): Promise<Buffer> {
  const hit = speechCache.get(cacheKey);
  if (hit) return hit;
  const client = getOpenAI();
  const res = await client.audio.speech.create({
    model: speechModel(),
    voice: "sage",
    input: text.slice(0, 4000),
    instructions: SPEECH_INSTRUCTIONS,
    response_format: "mp3",
  });
  const buf = Buffer.from(await res.arrayBuffer());
  speechCache.set(cacheKey, buf);
  if (speechCache.size > SPEECH_CACHE_MAX) {
    const oldest = speechCache.keys().next().value;
    if (oldest !== undefined) speechCache.delete(oldest);
  }
  return buf;
}
