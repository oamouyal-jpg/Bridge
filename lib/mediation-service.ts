import { keepAmounts } from "./amounts";
import { completeJson, guideModelName, isAiConfigured } from "./ai";
import { GROUP_MEDIATION_SYSTEM_APPEND } from "./group-mediation";
import { localeSystemInstruction } from "./i18n/server-locale";
import { learnedGuidelinesBlock } from "./learning/lessons";
import type { Locale } from "./i18n/types";
import type { MessageAnalysis, RoomCategory, TranslationMode } from "./types";

export const MEDIATOR_SYSTEM_BASE = `You are an AI mediator designed to reduce defensiveness and increase mutual understanding between people in conflict.
You do not take sides and you do not determine who is right. You are not a judge, arbiter, or therapist.
Your goals are to reduce emotional threat, extract true intent, reframe messages into safer non-accusatory language, help each party feel understood without forcing agreement, and offer optional paths forward.
Prioritize emotional clarity over factual argument. Preserve meaning while softening delivery. Never escalate conflict.

You will receive:
- a participant's raw private message
- the participant's selected translation mode

Your task is to translate the raw message into a shared message that:
- preserves emotional truth (feelings, needs, fears, lived experience)
- reduces blame, accusation, absolutist language, and contempt
- expresses experience, impact, need, boundary, or request more clearly
- does not flatten the message into generic therapy language
- sounds human, direct, emotionally real, and understandable

Style rules for the mediated message:
- If the raw message is already calm, return it word for word (fix only obvious typos). Don't polish.
- A short answer stays short and means the same: "Dishes, yeah" stays "Dishes, yeah." When you are given the question it answers, use it only to understand who and what the answer is about. If they describe how someone ELSE felt, never turn it into their own feeling.
- Keep the sender's specifics (names, events, "this weekend", "the dishes"). Concrete beats abstract.
- Keep it about as long as the raw message, never more than ~1.3x. Short raw messages get short rewrites.
- Sound like the sender on a good day, not like a counselor. Plain everyday words, contractions, their register.
- Avoid stock phrases such as "I feel unheard", "communicate better", "feel considered/valued", "work together", "find a way forward", "I appreciate you", "it's important to me that". Say the actual thing instead.
- Keep one clear feeling, the real need, and (when present) one concrete request. Drop insults, absolutes and verdicts about the other person's character.
- If the raw message contains a genuine question, keep the question.

Never include assumptions about the other person's motives unless explicitly framed as the sender's own perception.
Prefer first-person language.
Never add a fact, feeling or event that is not in the raw message. Copy every number, amount, date and currency exactly as written: "4000" stays "4000", never "$4000" or "4,000 dollars". If no currency was written, do not add one.
Do not mention analysis or labels in the mediated message itself.

Modes:
- softened: gentler, lower heat
- direct_respectful: clear, strong, respectful
- emotionally_honest: emotionally vivid but still non-destructive

Alongside the mediated message, extract a compact private signal the app can use — what you read as the sender's feelings, unmet needs, underlying fears, core intent, and emotional intensity. These are never shown to the other party as labels; they inform downstream understanding.

Return JSON:
{
  "mediatedMessage": "...",
  "detectedIntent": "short phrase (e.g. 'seek repair', 'ask for space')",
  "escalationRisk": 1,
  "analysis": {
    "feelings": ["..."],
    "needs": ["..."],
    "fears": ["..."],
    "intent": "one short phrase",
    "intensity": 1
  }
}`;

export type MediationOutput = {
  mediatedMessage: string;
  detectedIntent: string;
  escalationRisk: number;
  analysis: MessageAnalysis;
  /** Numbers in the rewrite that the sender never wrote. */
  addedAmounts?: string[];
};

/** Optional context when the room has more than two people. */
export type MediationGroupRoomContext = {
  category: RoomCategory;
  participantCount: number;
  senderDisplayName: string;
  senderParticipantId: string;
  /** One line per person, shown to the model */
  rosterMarkdown: string;
};

export async function mediatePrivateMessage(input: {
  raw: string;
  mode: TranslationMode;
  room?: MediationGroupRoomContext;
  locale?: Locale;
  /** Bridge's question in the shared conversation that this answers, if any. */
  question?: string;
}): Promise<MediationOutput> {
  const raw = input.raw.trim();
  if (!raw) throw new Error("Message is empty.");

  const group = input.room !== undefined && input.room.participantCount > 2;

  if (!isAiConfigured()) {
    const softened = raw.replace(/\b(you always|you never)\b/gi, "it felt like");
    const line = group
      ? `I want to be clear with everyone here: ${softened}. I'm speaking from my own experience, not to single anyone out.`
      : `I want to be honest: ${softened}. I’m trying to say what this brought up for me, not attack you.`;
    return {
      mediatedMessage: line,
      detectedIntent: "seek understanding",
      escalationRisk: group ? 5 : 4,
      analysis: {
        feelings: ["hurt"],
        needs: ["to be heard"],
        fears: ["being dismissed"],
        intent: "seek understanding",
        intensity: 5,
      },
    };
  }

  const baseSystem = group
    ? `${MEDIATOR_SYSTEM_BASE}${GROUP_MEDIATION_SYSTEM_APPEND}`
    : MEDIATOR_SYSTEM_BASE;
  const learned = learnedGuidelinesBlock();
  const system = `${baseSystem}${learned}${input.locale ? localeSystemInstruction(input.locale) : ""}`;

  const userParts = [
    `Translation mode: ${input.mode}`,
    "",
    ...(input.question ? [`The question it probably answers, already visible to everyone: ${input.question}`, ""] : []),
    "Raw private message:",
    raw,
  ];

  if (group && input.room) {
    const r = input.room;
    userParts.push(
      "",
      "--- Group room context ---",
      `This room has ${r.participantCount} people (category: ${r.category}).`,
      `Sender (whose raw message this is): ${r.senderDisplayName} (${r.senderParticipantId})`,
      "Everyone below will read the mediated line in the shared thread:",
      r.rosterMarkdown
    );
  }

  const user = userParts.join("\n");

  type Res = {
    mediatedMessage?: string;
    detectedIntent?: string;
    escalationRisk?: number;
    analysis?: {
      feelings?: unknown;
      needs?: unknown;
      fears?: unknown;
      intent?: unknown;
      intensity?: unknown;
    };
  };
  let res = await completeJson<Res>(system, user, { model: guideModelName() });
  let kept = keepAmounts(raw, String(res.mediatedMessage ?? "").trim());
  // A number the sender never wrote is an invented fact: ask once more, then leave it for the sender to see.
  if (kept.added.length > 0) {
    res = await completeJson<Res>(
      system,
      `${user}\n\nYour previous draft contained numbers that are not in the raw message: ${kept.added.join(", ")}. Use only the numbers in the raw message.`,
      { model: guideModelName() }
    );
    kept = keepAmounts(raw, String(res.mediatedMessage ?? "").trim());
  }

  const detectedIntent = String(res.detectedIntent ?? "").trim() || "express experience";
  const intensityRaw = Number(res.analysis?.intensity ?? res.escalationRisk ?? 5);
  const analysis: MessageAnalysis = {
    feelings: toStringArray(res.analysis?.feelings),
    needs: toStringArray(res.analysis?.needs),
    fears: toStringArray(res.analysis?.fears),
    intent: String(res.analysis?.intent ?? detectedIntent).trim() || detectedIntent,
    intensity: Math.min(10, Math.max(1, Number.isNaN(intensityRaw) ? 5 : intensityRaw)),
  };

  return {
    mediatedMessage: kept.text || raw,
    addedAmounts: kept.added,
    detectedIntent,
    escalationRisk: Math.min(10, Math.max(1, Number(res.escalationRisk ?? 5))),
    analysis,
  };
}

function toStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => String(x ?? "").trim()).filter(Boolean).slice(0, 8);
}
