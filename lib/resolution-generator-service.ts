import { completeJson, isAiConfigured } from "./ai";
import { groupPrepareResolutionUserAppend } from "./group-mediation";
import { localeSystemInstruction } from "./i18n/server-locale";
import type { Locale } from "./i18n/types";
import type {
  ParticipantProfile,
  ResolutionGeneration,
  ResolutionGenerationType,
} from "./types";

const SYSTEM = `You help people turn mediated conversations into practical next steps.

Return JSON only:
{
  "title": "short title",
  "steps": ["concrete step strings"],
  "exampleMessage": "example wording they might use",
  "guidance": ["brief bullet guidance"]
}

You are helping one person, named below; only they see this. You know the others only from the shared conversation.
No therapy diagnosis. No legal advice. Neutral, humane tone.`;

export async function generateResolution(input: {
  type: ResolutionGenerationType;
  sharedThread: string;
  participantCount: number;
  /** The person asking. Only they see the result. */
  me: { name: string; profile: ParticipantProfile };
  locale?: Locale;
}): Promise<ResolutionGeneration> {
  const groupTail = groupPrepareResolutionUserAppend(input.participantCount);
  const user = `Type: ${input.type}

For: ${input.me.name}

Their own private background:
${JSON.stringify(input.me.profile, null, 2)}

Shared conversation:
${input.sharedThread}${groupTail}`;

  if (!isAiConfigured()) {
    return {
      type: input.type,
      title:
        input.type === "repair"
          ? "Repair conversation"
          : input.type === "boundary"
            ? "Boundary message"
            : input.type === "closure"
              ? "Closure conversation"
              : "Prepare for discussion",
      steps: [
        "Name one feeling and one impact without proving intent.",
        "Ask one clarifying question before proposing a next step.",
        "Agree on one small follow-up that feels safe for both.",
      ],
      exampleMessage:
        "I want to find a way forward that works for both of us. Can we talk about what would feel fair for the next step?",
      guidance: [
        "Keep turns short; pause if the tone spikes.",
        "Separate facts from the story you’re afraid of.",
      ],
      createdAt: new Date().toISOString(),
    };
  }

  const system = input.locale ? `${SYSTEM}${localeSystemInstruction(input.locale)}` : SYSTEM;
  const raw = await completeJson<{
    title?: string;
    steps?: unknown;
    exampleMessage?: string;
    guidance?: unknown;
  }>(system, user);

  return {
    type: input.type,
    title: String(raw.title ?? "Resolution plan").trim(),
    steps: Array.isArray(raw.steps) ? raw.steps.map(String).filter(Boolean).slice(0, 12) : [],
    exampleMessage: String(raw.exampleMessage ?? "").trim(),
    guidance: Array.isArray(raw.guidance)
      ? raw.guidance.map(String).filter(Boolean).slice(0, 12)
      : [],
    createdAt: new Date().toISOString(),
  };
}
