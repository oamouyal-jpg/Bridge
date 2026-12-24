import { keepAmounts } from "./amounts";
import { completeJson, guideModelName, isAiConfigured } from "./ai";
import { groupSummaryUserPrefix } from "./group-mediation";
import { localeDisplayName, localeSystemInstruction } from "./i18n/server-locale";
import type { Locale } from "./i18n/types";
import type { SessionDebrief, SharedMediatedMessage } from "./types";

const SUMMARY_SYSTEM = `You are generating a session debrief for an AI-mediated communication room.

Given the shared conversation, return JSON:
{
  "talkPoints": number[],
  "matters": [{ "quote": string, "matter": string, "settledBy": number | null }],
  "whatEachSideNeeds": string[],
  "coreStruggle": string,
  "misunderstandings": string[],
  "bestNextStep": string,
  "repairMessage": string optional,
  "boundaryMessage": string optional,
  "closureMessage": string optional
}

People accept each point of an agreement themselves, outside this conversation. Those points are listed for you; never call anything else agreed.
"talkPoints" lists the numbers of the points that only set a time to talk, meet or check in.
"matters" lists each concrete event or decision people raised: a visit, money, a chore, a purchase, who does what. At most 5, most important first.
- "quote": a few words copied exactly from the conversation where it was raised.
- "matter": one short neutral sentence naming what has to be decided about it. No side taken, no suggested answer. Never a feeling, someone's character or an apology.
- "settledBy": the number of the AGREED point that says what will happen about this very thing, or null. The thing that started the disagreement always belongs in the list, unless it is completely over. If someone said yes to something that is in no point, use null.
- Leave out anything a point marked OPEN already covers.
"whatEachSideNeeds" has one line for each person who wrote, starting with their name.
"coreStruggle" is one sentence naming the problem they came to solve.
"bestNextStep" is the one step that would bring them closest to solving the problem. If they reached an agreement, it is about trying it and checking how it went. If there are AGREED points, the next step is the first action from one of them. Never make a next step out of something only one person wants or that is still open, or out of what happens if a point slips. It names one person or everyone, one concrete action and a time. Never just "talk about it", "have an open conversation" or "communicate more": say what exactly to settle, how and when. If they want distance or an ending, respect that; never push them to make up.

Neutral, non-clinical, non-legal. No therapy.
Use only what was said in the shared conversation. Both people read this debrief, so never guess at hidden fears or feelings nobody expressed. If little was said, keep it short and say what is still open.
Copy numbers and amounts exactly as written; never add a currency.
Write in plain everyday words and refer to specific things they said. No generic advice such as "communicate better".
Refer to people by their names (given below), never as "Participant A/B", "the user", or by an id.`;

/** "Have a direct conversation" is not a next step. */
const VAGUE_STEP = /\b(open|direct|honest|calm|deeper|further) (and \w+ )?(conversation|communication|discussion|dialogue)|communicate (better|more|openly)|keep (talking|communicating)/i;

export async function generateSessionDebrief(input: {
  shared: SharedMediatedMessage[];
  /** Participant id → display name, only for the people who wrote something. */
  names?: Record<string, string>;
  locale?: Locale;
  points?: { text: string; agreed: boolean }[];
}): Promise<SessionDebrief> {
  if (!isAiConfigured()) {
    return {
      whatEachSideNeeds: ["emotional safety", "understanding", "a workable next step"],
      coreStruggle:
        "The same events are being read through different fears — closeness versus pressure.",
      misunderstandings: ["What intent means", "What each person is protecting"],
      bestNextStep: "Agree on one small rule for the next week and revisit tone.",
      repairMessage: "I want to repair this. Can we slow down and try one small change together?",
      boundaryMessage: "I need a boundary: I can’t stay in this conversation if it becomes personal attacks.",
      closureMessage: "I care about you, and I need to pause this chapter for my own stability.",
    };
  }

  const names = input.names ?? {};
  const nameList = Object.values(names);
  const prefix = groupSummaryUserPrefix(nameList.length);
  const roster = nameList.length
    ? `People who wrote: ${nameList.join(", ")}. Cover each of them and nobody else.\n\n`
    : "";
  const pointList = input.points?.length
    ? `Points of the agreement:\n${input.points.map((p, i) => `${i + 1}. ${p.agreed ? "AGREED" : "OPEN"}: ${p.text}`).join("\n")}\n\n`
    : "";
  const user = `${prefix}${roster}Shared conversation:\n${input.shared
    .map((m) => `- ${names[m.sourceParticipantId] ?? m.sourceParticipantId}: ${m.mediatedContent}`)
    .join("\n")}\n\n${pointList}Write every value in ${localeDisplayName(input.locale ?? "en")}, whatever language the messages are in.`;

  const system = input.locale ? `${SUMMARY_SYSTEM}${localeSystemInstruction(input.locale)}` : SUMMARY_SYSTEM;
  let raw = await completeJson<Record<string, unknown>>(system, user, { model: guideModelName(), temperature: 0 });
  if (VAGUE_STEP.test(String(raw.bestNextStep ?? ""))) {
    raw = await completeJson<Record<string, unknown>>(
      system,
      `${user}\n\nYour previous "bestNextStep" was "${raw.bestNextStep}". That is too vague: name one concrete action, who does it and when.`,
      { model: guideModelName(), temperature: 0 }
    );
  }

  // Amounts and currency as people wrote them.
  const said = input.shared.map((m) => m.mediatedContent).join("\n");
  const arr = (v: unknown) => list(v).map((s) => keepAmounts(said, s).text);
  const text = (v: unknown) => keepAmounts(said, String(v ?? "").trim()).text;
  const opt = (v: unknown) => text(v) || undefined;

  return {
    stillOpen: arr(openMatters(raw, said, input.points ?? [])).slice(0, 3),
    whatEachSideNeeds: arr(raw.whatEachSideNeeds),
    coreStruggle: text(raw.coreStruggle),
    misunderstandings: arr(raw.misunderstandings),
    bestNextStep: text(raw.bestNextStep),
    repairMessage: opt(raw.repairMessage),
    boundaryMessage: opt(raw.boundaryMessage),
    closureMessage: opt(raw.closureMessage),
  };
}

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * What was really raised (the quote is in the conversation) and no agreed point settles.
 * Agreeing to meet settles how they will talk, not the matter itself.
 */
export function openMatters(raw: Record<string, unknown>, said: string, points: { agreed: boolean }[]): string[] {
  if (!Array.isArray(raw.matters)) return [];
  const talk = Array.isArray(raw.talkPoints) ? raw.talkPoints.map(Number) : [];
  const settles = (n: number) => Boolean(points[n - 1]?.agreed) && !talk.includes(n);
  const all = plain(said);
  return raw.matters
    .filter((m) => {
      const quote = plain(String(m?.quote ?? ""));
      return quote.length >= 3 && all.includes(quote) && !settles(Number(m.settledBy));
    })
    .map((m) => String(m.matter ?? "").trim())
    .filter(Boolean);
}

function list(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map(String).filter(Boolean);
}
