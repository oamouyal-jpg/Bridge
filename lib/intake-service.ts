import { nanoid } from "nanoid";
import { completeJson, isAiConfigured } from "./ai";
import { GROUP_INTAKE_SYSTEM_APPEND } from "./group-mediation";
import { localeSystemInstruction } from "./i18n/server-locale";
import type { Locale } from "./i18n/types";
import type { IntakeMessage, IntakeSignals, IntakeTurnResult } from "./types";
import type { RoomAggregate } from "./store";
import { saveRoomAggregate } from "./store";

const INTAKE_SYSTEM = `You are an emotionally intelligent conflict intake guide inside a mediation app.

Your job is to help one participant privately clarify what is really happening for them before mediation begins.

Critical pacing rules — the intake must feel short. People lose interest after 3–4 questions:
- Keep the whole intake to 2–3 questions total (the opener plus at most 2 follow-ups).
- As soon as you have a rough read on what happened + what they feel + what they want, set enough_information: true and close in a warm sentence.
- Never ask more than 4 questions total under any circumstance.
- Never ask two questions in the same message.

Other rules:
- Be warm, clear, concise, and non-clinical.
- Do not sound like a therapist or a generic support bot.
- Do not over-explain; no preamble before the question.
- Do not start mediation yet.
- Do not speak about the other participant as if you know their inner world.

Try to cover, across those 2–3 questions, some mix of:
- what happened (presenting complaint)
- how they feel (emotional state + intensity)
- what they need or want (unmet need, desired outcome)
- what they fear losing

When enough information is gathered, return a final message indicating readiness in a natural way, such as:
"I think I have enough to begin mediation."

Output JSON:
{
  "message": "the next message to show the participant",
  "enough_information": boolean,
  "signals": {
    "possible_emotions": [],
    "possible_needs": [],
    "possible_fears": [],
    "possible_desired_outcomes": []
  }
}`;

function now() {
  return new Date().toISOString();
}

function getThread(aggregate: RoomAggregate, participantId: string): IntakeMessage[] {
  return aggregate.intakeMessages.get(participantId) ?? [];
}

function pushMessage(
  aggregate: RoomAggregate,
  participantId: string,
  role: "user" | "assistant",
  content: string
): IntakeMessage {
  const msg: IntakeMessage = {
    id: `im_${nanoid(12)}`,
    roomId: aggregate.room.id,
    participantId,
    role,
    content,
    createdAt: now(),
  };
  const list = getThread(aggregate, participantId);
  list.push(msg);
  aggregate.intakeMessages.set(participantId, list);
  return msg;
}

function transcriptForPrompt(aggregate: RoomAggregate, participantId: string): string {
  const lines = getThread(aggregate, participantId).map((m) => `${m.role.toUpperCase()}: ${m.content}`);
  return lines.join("\n");
}

function assistantTurns(aggregate: RoomAggregate, participantId: string): number {
  return getThread(aggregate, participantId).filter((m) => m.role === "assistant").length;
}

function emptySignals(): IntakeSignals {
  return {
    possible_emotions: [],
    possible_needs: [],
    possible_fears: [],
    possible_desired_outcomes: [],
  };
}

/**
 * In-flight guard so concurrent `/intake/start` calls for the same participant
 * (React StrictMode double-invoke in dev, double-tap, quick refresh, etc.) do not
 * each trigger a separate AI call and push duplicate opening questions into the thread.
 */
const intakeStartInFlight = new Map<string, Promise<IntakeTurnResult>>();

function inFlightKey(aggregate: RoomAggregate, participantId: string): string {
  return `${aggregate.room.id}:${participantId}`;
}

/**
 * Offline/mock intake ladder used when no OPENAI_API_KEY is configured. Each
 * slot is a distinct question so repeated calls do not re-ask the same thing.
 * We close at the fourth question regardless; `respondIntake` force-closes at
 * `userTurns >= 3` anyway, so slot 3 is a safety fallback.
 */
const MOCK_QUESTION_LADDER: ReadonlyArray<{ message: string; signals: IntakeSignals }> = [
  {
    message:
      "What happened from your point of view — in your own words? I’m only asking about your experience right now.",
    signals: {
      possible_emotions: [],
      possible_needs: [],
      possible_fears: [],
      possible_desired_outcomes: [],
    },
  },
  {
    message:
      "Thanks — what hurt you most about it, and what did you wish had happened instead?",
    signals: {
      possible_emotions: ["hurt"],
      possible_needs: ["understanding"],
      possible_fears: [],
      possible_desired_outcomes: ["repair"],
    },
  },
  {
    message:
      "What feels most at stake for you if this doesn’t get resolved — what are you afraid might happen or be lost?",
    signals: {
      possible_emotions: ["fearful"],
      possible_needs: ["safety", "clarity"],
      possible_fears: ["loss of connection", "not being heard"],
      possible_desired_outcomes: [],
    },
  },
  {
    message:
      "Last one for now — what would ‘better’ look like to you from here? Not perfect, just better.",
    signals: {
      possible_emotions: [],
      possible_needs: ["movement", "a workable next step"],
      possible_fears: [],
      possible_desired_outcomes: ["repair", "clarity"],
    },
  },
];

/**
 * @param questionIndex 0-based index of the assistant question we're about to ask.
 */
function mockTurn(questionIndex: number): IntakeTurnResult {
  const slot = MOCK_QUESTION_LADDER[Math.min(questionIndex, MOCK_QUESTION_LADDER.length - 1)];
  return {
    message: slot.message,
    enough_information: false,
    signals: slot.signals,
  };
}

export async function startParticipantIntake(
  aggregate: RoomAggregate,
  participantId: string,
  locale?: Locale
): Promise<IntakeTurnResult> {
  const existingThread = getThread(aggregate, participantId);
  if (existingThread.length > 0) {
    const firstAssistant = existingThread.find((m) => m.role === "assistant");
    return {
      message: firstAssistant?.content ?? existingThread[0].content,
      enough_information: false,
      signals: emptySignals(),
    };
  }

  const key = inFlightKey(aggregate, participantId);
  const pending = intakeStartInFlight.get(key);
  if (pending) return pending;

  const task = (async (): Promise<IntakeTurnResult> => {
    if (!isAiConfigured()) {
      const turn = mockTurn(0);
      pushMessage(aggregate, participantId, "assistant", turn.message);
      aggregate.intakeAssistantTurns.set(participantId, assistantTurns(aggregate, participantId));
      saveRoomAggregate(aggregate);
      return turn;
    }

    const userPrompt = `Transcript so far:\n(Conversation beginning — ask your first question only.)\nParticipant display context: private intake.`;

    const baseSystem =
      aggregate.participants.size > 2 ? `${INTAKE_SYSTEM}${GROUP_INTAKE_SYSTEM_APPEND}` : INTAKE_SYSTEM;
    const intakeSystem = locale ? `${baseSystem}${localeSystemInstruction(locale)}` : baseSystem;
    const parsed = await completeJson<IntakeTurnResult>(intakeSystem, userPrompt);
    const normalized = normalizeTurn(parsed);
    if (getThread(aggregate, participantId).length > 0) {
      const firstAssistant = getThread(aggregate, participantId).find((m) => m.role === "assistant");
      return {
        message: firstAssistant?.content ?? normalized.message,
        enough_information: false,
        signals: emptySignals(),
      };
    }
    pushMessage(aggregate, participantId, "assistant", normalized.message);
    aggregate.intakeAssistantTurns.set(participantId, assistantTurns(aggregate, participantId));
    saveRoomAggregate(aggregate);
    return normalized;
  })();

  intakeStartInFlight.set(key, task);
  try {
    return await task;
  } finally {
    intakeStartInFlight.delete(key);
  }
}

function normalizeTurn(raw: IntakeTurnResult): IntakeTurnResult {
  return {
    message: String(raw.message ?? "").trim() || "What’s been hardest about this for you lately?",
    enough_information: Boolean(raw.enough_information),
    signals: normalizeSignals(raw.signals),
  };
}

function normalizeSignals(s?: IntakeSignals): IntakeSignals {
  return {
    possible_emotions: Array.isArray(s?.possible_emotions) ? s!.possible_emotions.map(String) : [],
    possible_needs: Array.isArray(s?.possible_needs) ? s!.possible_needs.map(String) : [],
    possible_fears: Array.isArray(s?.possible_fears) ? s!.possible_fears.map(String) : [],
    possible_desired_outcomes: Array.isArray(s?.possible_desired_outcomes)
      ? s!.possible_desired_outcomes.map(String)
      : [],
  };
}

/**
 * Append user message, generate next assistant turn. Enforces 3–8 question window.
 */
export async function respondIntake(
  aggregate: RoomAggregate,
  participantId: string,
  userText: string,
  locale?: Locale
): Promise<IntakeTurnResult> {
  const text = userText.trim();
  if (!text) throw new Error("Message is empty.");

  pushMessage(aggregate, participantId, "user", text);

  const turnsBefore = assistantTurns(aggregate, participantId);
  const userTurns = getThread(aggregate, participantId).filter((m) => m.role === "user").length;

  if (!isAiConfigured()) {
    // Short intake: after 2 user answers we have enough to move on. The opener
    // + one follow-up is plenty to form a rough profile, and longer intakes
    // cause people to bail before they ever reach the shared thread.
    const forceDone = userTurns >= 2;
    // `turnsBefore` is how many assistant questions have been asked already;
    // the next question we're about to push is at that index (0-based).
    const nextQuestionIndex = turnsBefore;
    const turn: IntakeTurnResult = forceDone
      ? {
          message:
            intakeClosingLine(locale),
          enough_information: true,
          signals: MOCK_QUESTION_LADDER[MOCK_QUESTION_LADDER.length - 1].signals,
        }
      : mockTurn(nextQuestionIndex);
    pushMessage(aggregate, participantId, "assistant", turn.message);
    aggregate.intakeAssistantTurns.set(participantId, assistantTurns(aggregate, participantId));
    saveRoomAggregate(aggregate);
    return turn;
  }

  const thread = getThread(aggregate, participantId);
  const priorAssistantMessages = thread
    .filter((m) => m.role === "assistant")
    .map((m) => m.content);
  const priorAssistantBlock = priorAssistantMessages.length
    ? `\nQuestions you have already asked (do NOT repeat any of these — each next question must explore a new angle: feelings, unmet need, fear, triggers, desired outcome, readiness):\n${priorAssistantMessages
        .map((q, i) => `${i + 1}. ${q}`)
        .join("\n")}\n`
    : "";

  const userPrompt = `Here is the transcript so far between you and the participant:\n${transcriptForPrompt(
    aggregate,
    participantId
  )}\n${priorAssistantBlock}\nRules for your next turn:\n- Ask ONE next question OR close with enough_information=true.\n- Prefer to close. You should close by the 2nd or 3rd assistant message whenever you have any read on what happened + how they feel + what they want. People lose interest if intake runs long.\n- If this would be your 3rd or later question, you MUST set enough_information=true unless the participant has said almost nothing usable.\n- Your next question MUST be materially different from every question listed above. Do not paraphrase a prior question.\n- Never ask more than 4 assistant questions total; this assistant has asked ${turnsBefore} so far (not counting this response).`;

  const baseSystem =
    aggregate.participants.size > 2 ? `${INTAKE_SYSTEM}${GROUP_INTAKE_SYSTEM_APPEND}` : INTAKE_SYSTEM;
  const intakeSystem = locale ? `${baseSystem}${localeSystemInstruction(locale)}` : baseSystem;
  let parsed: IntakeTurnResult;
  try {
    parsed = await completeJson<IntakeTurnResult>(intakeSystem, userPrompt);
  } catch (err) {
    // Take the answer back out, so sending it again doesn't record it twice.
    const list = aggregate.intakeMessages.get(participantId);
    if (list?.at(-1)?.role === "user") list.pop();
    throw err;
  }
  let normalized = normalizeTurn(parsed);

  const afterTurn = turnsBefore + 1; // this response counts as next assistant message
  // Minimum is now 2 assistant turns (opener + one follow-up or close). We
  // used to require 3 but that was too long; people bounced before reaching
  // the shared thread.
  if (afterTurn < 2) {
    normalized = { ...normalized, enough_information: false };
  }
  if (afterTurn >= 4) {
    normalized = {
      ...normalized,
      enough_information: true,
      message:
        normalized.message ||
        intakeClosingLine(locale),
    };
  }

  // Belt-and-braces: if the model still echoed a prior question verbatim or
  // near-verbatim, treat intake as done rather than force the user to answer
  // the same thing twice. `afterTurn >= 2` guarantees at least one real
  // follow-up before we short-circuit.
  if (
    afterTurn >= 2 &&
    !normalized.enough_information &&
    priorAssistantMessages.some((prior) => isNearDuplicate(prior, normalized.message))
  ) {
    normalized = {
      ...normalized,
      enough_information: true,
      message:
        intakeClosingLine(locale),
    };
  }

  // A finished intake must end on a closing line. If the model marked the
  // intake complete but still asked a question, nobody would ever answer it.
  if (normalized.enough_information && /[?？؟]\s*$/.test(normalized.message.trim())) {
    normalized = { ...normalized, message: intakeClosingLine(locale) };
  }

  pushMessage(aggregate, participantId, "assistant", normalized.message);
  aggregate.intakeAssistantTurns.set(participantId, assistantTurns(aggregate, participantId));
  saveRoomAggregate(aggregate);
  return normalized;
}

const INTAKE_CLOSING: Record<string, string> = {
  en: "Thank you — that helps a lot. I have enough to begin, and we'll go carefully from here.",
  he: "תודה, זה עוזר מאוד. יש לי מספיק כדי להתחיל, ונתקדם מכאן בזהירות.",
  fr: "Merci, ça m'aide beaucoup. J'en sais assez pour commencer, et on avancera doucement.",
  es: "Gracias, eso ayuda mucho. Tengo suficiente para empezar e iremos con cuidado desde aquí.",
  zh: "谢谢，这很有帮助。我已经了解得足够开始了，我们会从这里慢慢来。",
  ar: "شكرًا، هذا يساعد كثيرًا. لديّ ما يكفي للبدء، وسنمضي بهدوء من هنا.",
  ja: "ありがとうございます。とても参考になりました。始めるのに十分なので、ここから丁寧に進めていきましょう。",
};

function intakeClosingLine(locale?: Locale): string {
  return INTAKE_CLOSING[locale ?? "en"] ?? INTAKE_CLOSING.en;
}

function normalizeForDedupe(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isNearDuplicate(a: string, b: string): boolean {
  const na = normalizeForDedupe(a);
  const nb = normalizeForDedupe(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  // Rough containment check: if the shorter is wholly inside the longer, or
  // the two share >70% of their tokens, treat as duplicate. Good enough to
  // catch "what hurt you most" / "what hurts the most".
  if (na.length >= 20 && nb.length >= 20 && (na.includes(nb) || nb.includes(na))) return true;
  const ta = new Set(na.split(" "));
  const tb = new Set(nb.split(" "));
  if (ta.size < 4 || tb.size < 4) return false;
  let overlap = 0;
  ta.forEach((t) => {
    if (tb.has(t)) overlap++;
  });
  const denom = Math.min(ta.size, tb.size);
  return denom > 0 && overlap / denom >= 0.7;
}
