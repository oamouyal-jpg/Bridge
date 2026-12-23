import { completeJson, isAiConfigured } from "./ai";
import { groupSummaryUserPrefix } from "./group-mediation";
import { localeSystemInstruction } from "./i18n/server-locale";
import type { Locale } from "./i18n/types";
import type { SessionDebrief, SharedMediatedMessage } from "./types";

const SUMMARY_SYSTEM = `You are generating a session debrief for an AI-mediated communication room.

Given the shared conversation, return JSON:
{
  "whatEachSideNeeds": string[],
  "coreStruggle": string,
  "misunderstandings": string[],
  "bestNextStep": string,
  "repairMessage": string optional,
  "boundaryMessage": string optional,
  "closureMessage": string optional
}

Neutral, non-clinical, non-legal. No therapy.
Use only what was said in the shared conversation. Both people read this debrief, so never guess at hidden fears or feelings nobody expressed. If little was said, keep it short and say what is still open.
Write in plain everyday words and refer to specific things they said. No generic advice such as "communicate better".
Refer to people by their names (given below), never as "Participant A/B", "the user", or by an id.`;

export async function generateSessionDebrief(input: {
  shared: SharedMediatedMessage[];
  participantCount?: number;
  /** Participant id → display name, in join order. */
  names?: Record<string, string>;
  locale?: Locale;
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

  const n = input.participantCount ?? 2;
  const prefix = groupSummaryUserPrefix(n);
  const names = input.names ?? {};
  const nameList = Object.values(names);
  const roster = nameList.length
    ? `People in this room: ${nameList.join(", ")}.\n\n`
    : "";
  const user = `${prefix}${roster}Shared conversation:\n${input.shared
    .map((m) => `- ${names[m.sourceParticipantId] ?? m.sourceParticipantId}: ${m.mediatedContent}`)
    .join("\n")}`;

  const system = input.locale ? `${SUMMARY_SYSTEM}${localeSystemInstruction(input.locale)}` : SUMMARY_SYSTEM;
  const raw = await completeJson<Record<string, unknown>>(system, user);

  return {
    whatEachSideNeeds: arr(raw.whatEachSideNeeds),
    coreStruggle: String(raw.coreStruggle ?? "").trim(),
    misunderstandings: arr(raw.misunderstandings),
    bestNextStep: String(raw.bestNextStep ?? "").trim(),
    repairMessage: opt(raw.repairMessage),
    boundaryMessage: opt(raw.boundaryMessage),
    closureMessage: opt(raw.closureMessage),
  };
}

function arr(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map(String).filter(Boolean);
}

function opt(v: unknown): string | undefined {
  const s = String(v ?? "").trim();
  return s || undefined;
}
