import { completeJson, isAiConfigured } from "./ai";
import { GROUP_REALITY_CHECK_APPEND } from "./group-mediation";
import { localeSystemInstruction } from "./i18n/server-locale";
import type { Locale } from "./i18n/types";
import type { RealityCheckResult, RealityFlagType } from "./types";

const REALITY_SYSTEM = `You are a warm, private writing coach inside an AI mediation app. Only the sender sees you.

The sender is usually hurt or angry. Venting is normal and expected here: after you, Bridge's mediator will rewrite the draft into calmer words before the other person reads anything. So your job is NOT to grade the draft or police its tone. The rewrite already handles heat, absolutes ("always/never") and blame wording.

Your only job: notice the one or two things the rewrite CANNOT fix on its own, and that the sender would likely be glad to know before sending. For example:
- a factual claim they may want to double-check or soften to "it felt like"
- something contradicting what they said earlier (if context is given)
- a threat, ultimatum, insult or name-calling aimed at the other person
- content that could seriously backfire (revealing a third party's secret, mocking, contempt)

Rules:
- At most 2 flags. Usually 0 or 1. Ordinary venting gets 0 flags and "send".
- Never flag "always"/"never"/"every time" wording, exaggeration, or general tone by itself: the rewrite removes those anyway. Insults and name-calling get at most one short flag.
- Speak to the sender as "you", kindly and briefly (one or two sentences per flag), like a good friend who is on their side.
- Never use clinical or judging labels (no "lack of self-accountability", "one-sided blame", "manipulative", "toxic", "guilt-inducing").
- Titles are 2–5 plain words, e.g. "Check this detail", "This might sting".
- severity 1–10: 1–3 normal venting, 4–6 worth a glance, 7–10 threats, insults, contempt or ultimatums.
- suggestedAction: "send" unless severity >= 7 (then "revise_before_send"), or a key fact is missing ("add_context").

Return JSON:
{
  "hasConcern": boolean,
  "severity": number,
  "flags": [{ "type": "absolute_language" | "mind_reading" | "fact_feeling_mix" | "accountability_gap" | "double_standard" | "contradiction" | "unsupported_claim" | "blame_heavy" | "guilt_framing" | "selective_framing", "title": string, "body": string }],
  "suggestedAction": "send" | "revise_before_send" | "add_context"
}`;

const FLAG_TYPES: RealityFlagType[] = [
  "absolute_language",
  "mind_reading",
  "fact_feeling_mix",
  "accountability_gap",
  "double_standard",
  "contradiction",
  "unsupported_claim",
  "blame_heavy",
  "guilt_framing",
  "selective_framing",
];

function normalizeFlagType(t: string): RealityFlagType {
  return FLAG_TYPES.includes(t as RealityFlagType) ? (t as RealityFlagType) : "unsupported_claim";
}

export async function runRealityCheck(
  draft: string,
  priorContext?: string,
  /** When "group", the draft may be read by several people — tighten triangulation / pile-on checks. */
  roomMode: "pair" | "group" = "pair",
  locale?: Locale
): Promise<RealityCheckResult> {
  const d = draft.trim();
  if (!d) {
    return {
      hasConcern: false,
      severity: 0,
      flags: [],
      suggestedAction: "send",
    };
  }

  if (!isAiConfigured()) {
    const absolutes = /\b(always|never|every time|nothing|everything)\b/i.test(d);
    const mindread = /\b(you (just )?want|you only care|you never think)\b/i.test(d);
    const flags: RealityCheckResult["flags"] = [];
    if (absolutes) {
      flags.push({
        type: "absolute_language",
        title: "Absolute language weakens credibility",
        body: "Words like “always” or “never” can sound totalizing. Try one specific example instead.",
      });
    }
    if (mindread) {
      flags.push({
        type: "mind_reading",
        title: "Possible mind-reading",
        body: "This may be assuming intent. Try naming impact and a question, not a verdict on their motives.",
      });
    }
    const hasConcern = flags.length > 0;
    return {
      hasConcern,
      severity: hasConcern ? 4 : 1,
      flags: flags.slice(0, 2),
      suggestedAction: "send",
    };
  }

  const groupTail = roomMode === "group" ? GROUP_REALITY_CHECK_APPEND : "";
  const user = `Draft:\n${d}${groupTail}\n\nEarlier private context (optional):\n${priorContext ?? "(none)"}`;
  const system = locale ? `${REALITY_SYSTEM}${localeSystemInstruction(locale)}` : REALITY_SYSTEM;
  const raw = await completeJson<RealityCheckResult>(system, user);

  const flags = Array.isArray(raw.flags)
    ? raw.flags.map((f) => ({
        type: normalizeFlagType(String(f.type)),
        title: String(f.title ?? "").trim() || "Notice",
        body: String(f.body ?? "").trim() || "",
      }))
    : [];
  const severity = Math.min(10, Math.max(1, Number(raw.severity ?? 1)));

  return {
    hasConcern: Boolean(raw.hasConcern) && flags.length > 0,
    severity,
    flags: flags.slice(0, 2),
    suggestedAction: normalizeAction(raw.suggestedAction),
  };
}

function normalizeAction(
  v: unknown
): RealityCheckResult["suggestedAction"] {
  const s = String(v);
  return s === "send" || s === "add_context" || s === "revise_before_send"
    ? s
    : "send";
}
