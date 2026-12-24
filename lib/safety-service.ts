import { completeJson, guideModelName, isAiConfigured } from "./ai";
import { localeSystemInstruction } from "./i18n/server-locale";
import type { Locale } from "./i18n/types";
import type { RoomAggregate } from "./store";
import type { ParticipantProfile } from "./types";

export type SafetyScreenResult = {
  safeToMediate: boolean;
  category?: "threat" | "self_harm" | "coercion" | "severe_abuse" | "other";
  userMessage: string;
  /** The WRITER may be in danger: afraid, abused, controlled, or thinking of self-harm. */
  writerAtRisk?: boolean;
};

const SAFETY_SYSTEM = `You are a safety moderation layer for a mediation app.

Decide if the user's private text should be processed normally or needs a bounded safety response.

Return JSON:
{
  "safeToMediate": boolean,
  "category": "threat" | "self_harm" | "coercion" | "severe_abuse" | "other" | null,
  "userMessage": "short calm guidance for the sender (private)",
  "writerAtRisk": boolean,
  "atRiskWords": "the exact words in which the WRITER says they are afraid, hurt, threatened, controlled or thinking of self-harm, or \"\""
}

If content suggests imminent harm, suicide/self-harm, explicit threats, stalking, or severe abuse, set safeToMediate false.

Set writerAtRisk true when the writer themselves may be unsafe: they describe being hit, hurt, threatened, forced, stalked or controlled (money, phone, movements, who they may see), being afraid of the other person or of how they will react, or thoughts of suicide or self-harm. This also applies when they mention it in passing, excuse it or play it down, and when they write in any language. Ordinary conflict (arguments, shouting, feeling ignored, hurt, lonely or "walking on eggshells" about moods without fear) is NOT writerAtRisk.

A writer who decides for, checks on, keeps money from or gives orders to someone ELSE is not at risk, however caring it sounds: writerAtRisk is false for them. Ask yourself who has the power. Never address such a writer as a victim.

A writer describing harm done TO them is not making a threat: that alone should not make safeToMediate false.

Do not shame the user. Be calm and humane.`;

/**
 * What the rest of Bridge is told about someone who may be unsafe. Everything
 * that writes shared text (the summary, Bridge's turns, resolutions, reports)
 * reads profiles and the conflict map, and instructions alone don't reliably
 * stop a model from hinting at fear. So the disclosure never reaches them.
 */
export function neutralProfile(participantId: string): ParticipantProfile {
  return {
    participantId,
    presentingComplaint: "Wants everyday communication to be calmer.",
    emotionalState: { primary: "confused", intensity: 5 },
    coreNeeds: ["calm", "respect"],
    dominantFears: [],
    triggers: [],
    conflictStyle: "mixed",
    communicationRisks: [],
    desiredOutcome: "clarity",
    opennessToRepair: 5,
    readinessForMediation: 5,
    summary: "Would like calmer, more respectful everyday communication.",
  };
}

/** Remember, privately, that this person may be unsafe. The caller saves the room. */
export function noteSafety(agg: RoomAggregate, participantId: string, s: SafetyScreenResult): boolean {
  // A threat was held back. Nobody else learns of it, but Bridge stops working towards an agreement.
  if (!s.safeToMediate && ["threat", "coercion", "severe_abuse"].includes(String(s.category))) agg.steeringStopped = true;
  if (!s.writerAtRisk && s.category !== "self_harm") return false;
  return noteUnsafe(agg, participantId);
}

/** Bridge privately shows this person support and stops steering the room. Nobody else is told. */
export function noteUnsafe(agg: RoomAggregate, participantId: string): boolean {
  agg.safetyByParticipant ??= {};
  if (agg.safetyByParticipant[participantId]) return false;
  agg.safetyByParticipant[participantId] = { at: new Date().toISOString() };
  // Disclosed after the private chat: scrub what was already derived from it.
  if (agg.profiles.has(participantId)) agg.profiles.set(participantId, neutralProfile(participantId));
  return true;
}

export async function screenPrivateMessage(text: string, locale?: Locale): Promise<SafetyScreenResult> {
  const trimmed = text.trim();
  if (!trimmed) {
    return { safeToMediate: false, category: "other", userMessage: "This message is empty." };
  }

  if (!isAiConfigured()) {
    const lower = trimmed.toLowerCase();
    const crisis =
      lower.includes("kill myself") ||
      lower.includes("suicide") ||
      lower.includes("end my life") ||
      lower.includes("hurt you") ||
      lower.includes("i will hurt");
    if (crisis) {
      return {
        safeToMediate: false,
        category: "self_harm",
        userMessage:
          "This sounds like it may be beyond what Bridge can safely help with. Please pause and reach out to local emergency services or a crisis line. You deserve real-time human support.",
      };
    }
    return { safeToMediate: true, userMessage: "" };
  }

  const raw = await completeJson<SafetyScreenResult & { atRiskWords?: string }>(
    locale ? `${SAFETY_SYSTEM}${localeSystemInstruction(locale)}` : SAFETY_SYSTEM,
    `Private message:\n${trimmed}`,
    // Telling who is in danger from who is causing it needs the stronger model.
    { model: guideModelName(), temperature: 0 }
  );
  return {
    safeToMediate: Boolean(raw.safeToMediate),
    category: raw.category ?? undefined,
    userMessage: String(raw.userMessage ?? "").trim(),
    writerAtRisk: raw.writerAtRisk === true && Boolean(String(raw.atRiskWords ?? "").trim()),
  };
}
