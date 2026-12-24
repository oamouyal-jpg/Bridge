import { completeJson, guideModelName } from "./ai";
import { getMessages } from "./i18n";
import type { Locale } from "./i18n/types";
import { sharedThreadText } from "./shared-context";
import type { RoomAggregate } from "./store";

/**
 * The "Just for you" hint. The model never writes the words: it only points at
 * a sentence this person typed in their own private chat, and we show it back
 * exactly as they wrote it, or a fixed tip. So a hint can't claim a feeling or
 * reason the person never gave.
 */
const PICK_SYSTEM = `Someone in a guided conversation was just asked a question. From their own private notes, pick the one sentence that would most help the others understand them and that directly fits the question.

- Copy it exactly, character for character, in its original language. Never change, join, translate or invent words.
- Return "" if nothing clearly fits the question, if they already said it in the shared conversation, or if it is an insult, contains one, or accuses or describes someone else. It must be about the writer's own experience, feeling or wish.
- Return "" for anything they are hiding or may not want known: secrets, money, affairs, health, low mood, a breakup, what a third person said, plans to leave, fear.

"matters" is a second sentence, for later in the conversation: something in their notes that the others don't know yet and that could change what a workable solution looks like (a concrete plan, limit, cost or deadline of their own; never general advice or a wish everybody could guess). Copy it exactly too. Return "" if there is none, if it was already said in the shared conversation, or if it is about fear, danger, health, an affair or what a third person said.

Return JSON: { "quote": "...", "matters": "..." }`;

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

/** Mostly the same words as a hint they already got. */
function overlaps(hint: string, quote: string): boolean {
  const words = quote.toLowerCase().split(/\s+/);
  const had = new Set(hint.toLowerCase().split(/\s+/));
  return words.length > 3 && words.filter((w) => had.has(w)).length / words.length > 0.6;
}

/** The person's own sentence as they typed it, or undefined unless it really is in their answers. */
function exactQuote(quote: string, answers: string[]): string | undefined {
  const q = squash(quote);
  if (q.length < 4 || q.length > 220) return undefined;
  // "I guess talking" is not worth repeating back.
  if (/^[^\u3040-\u30ff\u4e00-\u9fff]*$/.test(q) && q.split(" ").length < 4) return undefined;
  for (const a of answers.map(squash)) {
    const at = a.toLowerCase().indexOf(q.toLowerCase());
    if (at >= 0) return a.slice(at, at + q.length);
  }
  return undefined;
}

export async function personalHint(
  agg: RoomAggregate,
  participantId: string,
  question: string,
  locale: Locale = "en",
  /** Solutions are being worked out: ask whether they want to raise something that matters for it. */
  late = false
): Promise<string> {
  const g = getMessages(locale).guide;
  // Never nudge someone who may be unsafe to disclose more.
  if (agg.safetyByParticipant?.[participantId]) return g.tipPause;

  const earlier = (agg.facilitatorTurns ?? []).map((t) => t.privateHints?.[participantId]).filter((h): h is string => Boolean(h));
  const tip = earlier.length % 2 ? g.tipListen : g.tipSpecific;
  const answers = (agg.intakeMessages.get(participantId) ?? []).filter((m) => m.role === "user").map((m) => m.content);
  if (answers.length === 0) return tip;
  try {
    const res = await completeJson<{ quote?: string; matters?: string }>(
      PICK_SYSTEM,
      [
        `Person: ${agg.participants.get(participantId)?.displayName ?? "you"}`,
        `Question they were asked: ${question}`,
        `Shared conversation:\n${sharedThreadText(agg)}`,
        `Their own private notes:\n${answers.map((a) => `- ${a}`).join("\n")}`,
      ].join("\n\n"),
      { temperature: 0, model: guideModelName() }
    );
    const used = (q?: string) => !q || earlier.some((h) => h.includes(q) || overlaps(h, q));
    const matters = late ? exactQuote(String(res.matters ?? ""), answers) : undefined;
    if (!used(matters)) return g.tipRaise.replace("{quote}", () => matters!);
    const quote = exactQuote(String(res.quote ?? ""), answers);
    if (used(quote)) return tip;
    return g.tipQuote.replace("{quote}", () => quote!);
  } catch (err) {
    console.error("[bridge] private hint failed", err);
    return tip;
  }
}
