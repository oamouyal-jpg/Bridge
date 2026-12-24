import { keepAmounts } from "./amounts";
import { completeJson, isAiConfigured } from "./ai";
import { GROUP_REWRITE_USER_APPEND } from "./group-mediation";
import { localeSystemInstruction } from "./i18n/server-locale";
import type { Locale } from "./i18n/types";
import type { ParticipantProfile } from "./types";

export type RewriteKind = "clearer" | "gentler" | "deeper";

const BASE = `You help a participant revise a PRIVATE draft before mediation.
Return JSON: { "draft": "..." }
Keep emotional truth. Do not add new accusations. First person.
Copy numbers, amounts and currency exactly as written; never add a currency.
The profile is background from their own private chat. Never add a fact, feeling or event from it that the draft does not already mention.`;

export async function rewriteDraft(input: {
  text: string;
  kind: RewriteKind;
  profile: ParticipantProfile;
  groupRoom?: boolean;
  locale?: Locale;
}): Promise<string> {
  const t = input.text.trim();
  if (!t) return "";

  const instruction =
    input.kind === "clearer"
      ? "Make it clearer, with less heat. Use only the details already in the draft."
      : input.kind === "gentler"
        ? "Make it gentler while staying honest."
        : "Say what they really mean — emotionally honest but non-destructive.";

  if (!isAiConfigured()) {
    if (input.kind === "gentler") return `I want to talk about this gently: ${t}`;
    if (input.kind === "clearer")
      return `Here’s what I’m trying to say more clearly: ${t.slice(0, 800)}`;
    return `What I mean underneath the noise is: ${t}`;
  }

  const groupTail = input.groupRoom ? GROUP_REWRITE_USER_APPEND : "";
  const user = `${instruction}\n\nDraft:\n${t}${groupTail}\n\nProfile:\n${JSON.stringify(
    input.profile,
    null,
    2
  )}`;

  const system = input.locale ? `${BASE}${localeSystemInstruction(input.locale)}` : BASE;
  const res = await completeJson<{ draft?: string }>(system, user);
  return keepAmounts(t, String(res.draft ?? t).trim()).text;
}
