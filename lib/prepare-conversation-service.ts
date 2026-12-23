import { completeJson, isAiConfigured } from "./ai";
import { groupPrepareResolutionUserAppend } from "./group-mediation";
import { localeSystemInstruction } from "./i18n/server-locale";
import type { Locale } from "./i18n/types";
import type {
  ParticipantProfile,
  PrepareConversationKind,
  PrepareConversationResult,
} from "./types";

const SYSTEM = `You prepare someone for a real-world conversation after mediation.

Return JSON:
{
  "whatToSay": ["short bullets"],
  "whatToAvoid": ["..."],
  "triggersToWatch": ["..."],
  "toneGuidance": "one paragraph"
}

You are helping one person, named below; only they see this. You know the others only from the shared conversation.
No therapy or legal advice. Practical and respectful.`;

export async function generatePrepareConversation(input: {
  kind: PrepareConversationKind;
  sharedThread: string;
  participantCount: number;
  /** The person asking. Only they see the result. */
  me: { name: string; profile: ParticipantProfile };
  locale?: Locale;
}): Promise<PrepareConversationResult> {
  const groupTail = groupPrepareResolutionUserAppend(input.participantCount);
  const user = `Channel: ${input.kind}

For: ${input.me.name}

Their own private background:\n${JSON.stringify(input.me.profile, null, 2)}

Shared conversation:\n${input.sharedThread}${groupTail}`;

  if (!isAiConfigured()) {
    return {
      kind: input.kind,
      whatToSay: [
        "Open with appreciation for willingness to talk.",
        "Name one concrete topic; avoid a laundry list.",
        "Ask what a workable next step could look like on their side.",
      ],
      whatToAvoid: ["Global character labels", "Dredging unrelated past fights in the same breath"],
      triggersToWatch: ["Rising volume", "Mind-reading language", "Urgency that feels like pressure"],
      toneGuidance:
        "Steady, warm, and curious — like you’re building a bridge, not winning a trial.",
      createdAt: new Date().toISOString(),
    };
  }

  const system = input.locale ? `${SYSTEM}${localeSystemInstruction(input.locale)}` : SYSTEM;
  const raw = await completeJson<{
    whatToSay?: unknown;
    whatToAvoid?: unknown;
    triggersToWatch?: unknown;
    toneGuidance?: string;
  }>(system, user);

  return {
    kind: input.kind,
    whatToSay: arr(raw.whatToSay),
    whatToAvoid: arr(raw.whatToAvoid),
    triggersToWatch: arr(raw.triggersToWatch),
    toneGuidance: String(raw.toneGuidance ?? "").trim(),
    createdAt: new Date().toISOString(),
  };
}

function arr(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map(String).filter(Boolean);
}
