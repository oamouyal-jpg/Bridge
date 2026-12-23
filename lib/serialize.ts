import { isFreeMode } from "./free-mode";
import { FREE_SHARED_MESSAGE_LIMIT } from "./pricing";
import type { Participant } from "./types";
import type { RoomAggregate } from "./store";
import { effectiveMessageCap, messagesRemaining } from "./limits";
import { followUpDueAt } from "./follow-up";

/** Client-safe projection — never includes other participant private intake/raw messages. */
export function projectRoomForParticipant(aggregate: RoomAggregate, participantId: string) {
  const me = aggregate.participants.get(participantId);
  const ordered: Participant[] = aggregate.room.participantIds
    .map((id) => aggregate.participants.get(id))
    .filter((p): p is Participant => Boolean(p));
  const cap = effectiveMessageCap(aggregate);
  // Account ids are private; each person only learns whether their own seat is saved.
  const strip = ({ accountId: _a, ...p }: Participant) => (void _a, p);
  return {
    room: aggregate.room,
    me: me ? strip(me) : undefined,
    mySeatSaved: Boolean(me?.accountId),
    participants: ordered.map(strip),
    others: [...aggregate.participants.values()]
      .filter((p) => p.id !== participantId)
      .map((p) => ({
        id: p.id,
        displayName: p.displayName,
        intakeCompleted: p.intakeCompleted,
      })),
    myIntake: aggregate.intakeMessages.get(participantId) ?? [],
    myInsights: aggregate.insightsByParticipant.get(participantId) ?? [],
    myProfile: aggregate.profiles.get(participantId),
    // Ratings are private: each reader only gets their own back.
    // What Bridge read into the raw draft (feelings, fears, intent) goes back
    // to the sender only; everyone else gets just the message they were sent.
    sharedMessages: aggregate.sharedMessages.map(({ ratings, analysis, detectedIntent, escalationRisk, ...m }) => ({
      ...m,
      ...(m.sourceParticipantId === participantId ? { analysis, detectedIntent, escalationRisk } : {}),
      myRating: ratings?.[participantId],
    })),
    // Bridge's turns: everyone sees the question, each person only their own hint.
    facilitatorTurns: (aggregate.facilitatorTurns ?? []).map(({ privateHints, ...turn }) => ({
      ...turn,
      myHint: privateHints?.[participantId],
    })),
    myFeedback: aggregate.feedbackByParticipant?.[participantId] ?? {},
    followUpDueAt: followUpDueAt(aggregate.room),
    debrief: aggregate.debrief,
    // Everyone sees the same general level, never the detected signals: a list
    // like "possible coercion" on a controlling person's screen could put the
    // other one at risk.
    riskLevel: aggregate.riskState?.level,
    // Private: only this person learns that Bridge is concerned for them.
    mySafetySupport: Boolean(aggregate.safetyByParticipant?.[participantId]),
    credits: aggregate.credits,
    entitlements: aggregate.room.entitlements,
    isBusiness: aggregate.room.isBusiness,
    freeMessageLimit: FREE_SHARED_MESSAGE_LIMIT,
    messageCap: cap,
    messagesRemaining: messagesRemaining(aggregate),
    // Asking for, say, a "closure conversation" is itself private.
    resolutionOutputs: aggregate.resolutionOutputs.filter((r) => r.participantId === participantId),
    latestInsightReport: aggregate.latestInsightReport,
    /**
     * Exposed so the `MonetizationPanel` can hide credit counters, upsell CTAs,
     * and the "messages remaining" warning. Driven by the `BRIDGE_FREE_MODE`
     * env var — see `lib/free-mode.ts`.
     */
    freeMode: isFreeMode(),
  };
}
