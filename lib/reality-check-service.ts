import { completeJson, guideModelName, isAiConfigured } from "./ai";
import { GROUP_REALITY_CHECK_APPEND } from "./group-mediation";
import { localeSystemInstruction } from "./i18n/server-locale";
import type { Locale } from "./i18n/types";
import type { RealityCheckResult, RealityFlagType } from "./types";

const REALITY_SYSTEM = `You are a warm, private writing coach inside an AI mediation app. Only the sender sees you.

Bridge has already rewritten the sender's message into calmer words. You see that REWRITTEN message: exactly what the other person will read. Anything the rewrite removed is gone, so never mention it.

Your only job: notice a real problem still in the rewritten message that the sender would likely be glad to know before sending. For example:
- a serious accusation stated as fact that would be fairer as "it felt like"
- a threat, ultimatum, insult or name-calling aimed at the other person
- content that could seriously backfire (revealing a third party's secret, mocking, contempt)

Rules:
- For every flag, copy into "quote" the exact words from the rewritten message it is about, character for character. No quote, no flag.
- Almost always 0 flags, and never more than 1. Ordinary feelings, hurt, complaints, requests, apologies, admissions and offers get 0 flags and "send". Never question, weaken or second-guess an offer, a request or an agreement.
- Saying back what someone else felt or went through ("I understand you were tired") is never a problem.
- Only flag what the words themselves do wrong. Never suggest adding something, explaining more or owning a part, and never bring up anything that is not in the message.
- Words like "I feel", "it feels like" or "it seems" already show it is a feeling: don't flag those.
- Never flag "always"/"never"/"every time" wording, exaggeration, or general tone by itself.
- Speak to the sender as "you", kindly and briefly (one or two sentences per flag), like a good friend who is on their side.
- Never use clinical or judging labels (no "lack of self-accountability", "one-sided blame", "manipulative", "toxic", "guilt-inducing").
- Titles are 2–5 plain words, e.g. "Check this detail", "This might sting".
- severity 1–10: 1–3 normal venting, 4–6 worth a glance, 7–10 threats, insults, contempt or ultimatums.
- suggestedAction: "send" unless severity >= 7 (then "revise_before_send").

Return JSON:
{
  "hasConcern": boolean,
  "severity": number,
  "flags": [{ "type": "absolute_language" | "mind_reading" | "fact_feeling_mix" | "unsupported_claim" | "blame_heavy" | "guilt_framing", "quote": string, "title": string, "body": string }],
  "suggestedAction": "send" | "revise_before_send"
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

/** The quoted words really are in the message that will be sent. */
function stillThere(message: string, quote: unknown): boolean {
  const plain = (s: string) => s.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const q = plain(String(quote ?? ""));
  return q.length > 0 && ` ${plain(message)} `.includes(` ${q} `);
}

function normalizeFlagType(t: string): RealityFlagType {
  return FLAG_TYPES.includes(t as RealityFlagType) ? (t as RealityFlagType) : "unsupported_claim";
}

export async function runRealityCheck(
  /** The rewritten message, as the other person would read it. */
  message: string,
  /** When "group", the draft may be read by several people — tighten triangulation / pile-on checks. */
  roomMode: "pair" | "group" = "pair",
  locale?: Locale
): Promise<RealityCheckResult> {
  const d = message.trim();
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
  const user = `Rewritten message:\n${d}${groupTail}`;
  const system = locale ? `${REALITY_SYSTEM}${localeSystemInstruction(locale)}` : REALITY_SYSTEM;
  type Flag = { type?: string; quote?: string; title?: string; body?: string };
  const raw = await completeJson<Omit<RealityCheckResult, "flags"> & { flags?: Flag[] }>(system, user, { model: guideModelName(), temperature: 0 });

  const flags = Array.isArray(raw.flags)
    ? raw.flags.filter((f) => stillThere(d, f.quote)).map((f) => ({
        type: normalizeFlagType(String(f.type)),
        title: String(f.title ?? "").trim() || "Notice",
        body: String(f.body ?? "").trim() || "",
      }))
    : [];
  const severity = Math.min(10, Math.max(1, Number(raw.severity ?? 1)));

  return {
    hasConcern: Boolean(raw.hasConcern) && flags.length > 0,
    severity,
    flags: flags.slice(0, 1),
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
