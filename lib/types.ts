/** Bridge — AI-mediated communication. Not therapy or clinical service. */

export type RoomCategory = "relationship" | "family" | "friendship" | "workplace" | "other";

export type RoomStatus =
  | "waiting_for_second_participant"
  | "intake_in_progress"
  | "ready_for_mediation"
  | "active"
  | "paused"
  | "completed";

/** Paid/unlocked capabilities for a room (subscription-style flags). */
export type RoomEntitlements = {
  unlimitedMessages: boolean;
  /** Workplace pack: structured agenda tone, HR summary option, role labels */
  businessMode: boolean;
};

/** One-time generation credits (purchase adds +1). */
export type RoomCredits = {
  resolution: number;
  insightReport: number;
  prepareConversation: number;
};

export type Room = {
  id: string;
  title: string;
  inviteCode: string;
  category: RoomCategory;
  status: RoomStatus;
  participantIds: string[];
  /** Total seats including the host (min 2, max 12). Couple rooms use 2; family/work can be higher. */
  maxParticipants: number;
  createdAt: string;
  updatedAt: string;
  /** True when category is workplace — business pack still requires entitlement */
  isBusiness: boolean;
  entitlements: RoomEntitlements;
  /** Set when the session summary is generated; the follow-up check-in is timed from here. */
  completedAt?: string;
  /** Someone asked to finish. It ends only when everyone still in the room has agreed. */
  endRequest?: { by: string; at: string; agreed: string[]; declinedBy?: string };
};

/**
 * What Bridge does with its turn in the shared conversation.
 * See lib/facilitator-service.ts for what each one means.
 */
export type FacilitatorMove =
  | "open"
  | "reflect"
  | "clarify_facts"
  | "check_understanding"
  | "invite_accountability"
  | "name_pattern"
  | "move_to_request"
  | "agreement"
  | "safety"
  | GuideAction;

/** The road to a resolution: what happened, impact, needs, options, agreement. */
export type GuideStage = 1 | 2 | 3 | 4 | 5;

/** What Bridge does after a message. Chosen by the app (lib/guide/decide.ts), never by the AI. */
export type GuideAction =
  | "account" // ask for their side of what happened
  | "impact" // ask how it affected them
  | "need" // ask what matters underneath
  | "idea" // ask for their own idea
  | "mirror" // ask them to say what they understood
  | "confirm" // ask whether they were understood
  | "options" // offer 2-3 suggestions
  | "react" // ask what would work about the suggestions
  | "specific" // turn a vague promise into an action
  | "loop" // name a repeating argument
  | "slow" // slow down, offer a break
  | "pause" // someone wants to stop: that is a fine outcome
  | "draft" // the points to accept, change or decline
  | "open_point" // look at a point that is still open
  | "wrap" // nothing left to ask
  | "hold" // someone may be unsafe: no steering
  | "quiet";

/** Where a room is on the road to a resolution. Kept on the server; people only see the stage. */
export type GuideState = {
  stage: GuideStage;
  /** Stage number -> who has been heard on it. */
  heard: Record<string, string[]>;
  /** "stage:person" -> answers given that didn't cover it. */
  attempts: Record<string, number>;
  /** Person -> how far they are with saying back what they understood from `about`. */
  mirrors: Record<string, { about: string; tries: number; state: "asked" | "said" | "ok" }>;
  /** Bridge's question nobody has answered yet. */
  asked?: { id: string; action: GuideAction; stage: GuideStage };
  /** After going back: who still has to respond to what is new. */
  owe: string[];
  backs: number;
  /** Heat (0-3) of the latest messages, newest last. */
  heat: number[];
  /** Messages handled since Bridge last slowed things down / named a loop. */
  sinceSlow: number;
  sinceLoop: number;
  /** Person -> times they repeated the same argument since Bridge last named it. */
  repeats: Record<string, number>;
  slowed: number;
  specifics: number;
  /** Turns in a row in which Bridge stayed quiet. */
  quiet: number;
  /** Someone said yes to another person's specific proposal. */
  deal?: boolean;
  optionsOffered?: boolean;
  reacted: string[];
  /** Rounds spent on points that are still open. */
  openRounds: number;
  /** The set of answers Bridge already responded to. */
  pointsSeen?: string;
  professional?: boolean;
  /** The last message Bridge has dealt with, whether or not it spoke. */
  after?: string;
};

/** One point of the agreement. `answers` are private and never leave the server. */
export type AgreementPoint = {
  id: string;
  text: string;
  ifSlips?: string;
  version: number;
  /** Everyone whose yes it needs. */
  voters: string[];
  answers: Record<string, { choice: "accept" | "decline"; at: string }>;
  /** Set when everyone accepted this wording. */
  finalAt?: string;
};

export type ClientPoint = Pick<AgreementPoint, "id" | "text" | "ifSlips" | "version"> & {
  status: "waiting" | "final" | "open";
  myAnswer?: "accept" | "decline";
  /** Everyone has to answer again because the wording changed. */
  changed: boolean;
};

export type PointCheck = "yes" | "partly" | "no";

/** One of Bridge's own turns in the shared conversation. */
export type FacilitatorTurn = {
  id: string;
  roomId: string;
  createdAt: string;
  /** The participant message this turn responds to (absent for the opening). */
  afterMessageId?: string;
  move: FacilitatorMove;
  /** Who Bridge is asking; undefined means everyone. */
  addressedTo?: string;
  /** Shown to everyone in the room. */
  text: string;
  /** Bridge's own ideas, always shown as suggestions. */
  options?: string[];
  /** participantId -> private coaching only that person sees. Stripped per viewer. */
  privateHints?: Record<string, string>;
};

/** What a participant receives: everyone's question, only their own hint. */
export type ClientFacilitatorTurn = Omit<FacilitatorTurn, "privateHints"> & { myHint?: string };

/** A reader's private verdict on a rewritten message. Never shown to the sender. */
export type MessageRating = "helpful" | "missed";
export type FollowUpOutcome = "better" | "same" | "worse";

/** Per-participant feedback in a room. Private to that participant. */
export type ParticipantFeedback = {
  sessionStars?: number;
  sessionComment?: string;
  sessionRatedAt?: string;
  followUp?: { outcome: FollowUpOutcome; note?: string; at: string };
  /** Agreement point -> did it happen? */
  points?: Record<string, PointCheck>;
  /** Abandoned rewrite previews logged so far (capped to keep the learning data honest). */
  discards?: number;
};

export type ResolutionGenerationType =
  | "repair"
  | "boundary"
  | "closure"
  | "prepare_meeting";

export type ResolutionGeneration = {
  /** Who asked for it. Only they see it. */
  participantId?: string;
  type: ResolutionGenerationType;
  title: string;
  steps: string[];
  exampleMessage: string;
  guidance: string[];
  createdAt: string;
};

export type AdvancedInsightReport = {
  emotionalPatterns: string[];
  dynamicBetweenParticipants: string;
  repeatedTriggers: string[];
  riskPatterns: string[];
  communicationStrategy: string[];
  summary: string;
  createdAt: string;
};

export type PrepareConversationKind = "in_person" | "phone" | "final_message";

export type PrepareConversationResult = {
  kind: PrepareConversationKind;
  whatToSay: string[];
  whatToAvoid: string[];
  triggersToWatch: string[];
  toneGuidance: string;
  createdAt: string;
};

export type PaymentProductType =
  | "resolution"
  | "insight"
  | "extend_session"
  | "subscription"
  | "business"
  | "prepare";

export type TranslationMode = "softened" | "direct_respectful" | "emotionally_honest";

export type Participant = {
  id: string;
  roomId: string;
  displayName: string;
  joinedAt: string;
  translationMode: TranslationMode;
  intakeCompleted: boolean;
  /** Set when they chose to leave. They keep their seat and can come back. */
  leftAt?: string;
  /** Email account this participant is linked to (lib/accounts.ts). Never sent to other participants. */
  accountId?: string;
};

export type IntakeMessage = {
  id: string;
  roomId: string;
  participantId: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
};

export type PrivateRawMessage = {
  id: string;
  roomId: string;
  participantId: string;
  content: string;
  createdAt: string;
};

/**
 * Per-message structured signal extracted by the mediator. Optional because
 * mediation pre-dates this field (older rooms will not have it) and the
 * sender may choose to override the mediated version with their own wording,
 * in which case no analysis is computed.
 */
export type MessageAnalysis = {
  feelings: string[];
  needs: string[];
  fears: string[];
  intent: string;
  /** 1–10 subjective emotional intensity the mediator inferred. */
  intensity: number;
};

export type SharedMediatedMessage = {
  id: string;
  roomId: string;
  sourceParticipantId: string;
  mediatedContent: string;
  detectedIntent?: string;
  createdAt: string;
  /** 1–10 inferred escalation risk of this specific mediated line. */
  escalationRisk?: number;
  /** Present when Bridge actually mediated the text. Absent when the sender
   *  chose to deliver their own wording verbatim (still screened for safety). */
  analysis?: MessageAnalysis;
  /**
   * How this message reached the shared thread:
   *  - "mediated": AI rewrite of the raw draft (default).
   *  - "mediated_edited": sender saw the mediation and edited it before sending.
   *  - "sender_original": sender chose to send their own wording.
   */
  deliveryMode?: "mediated" | "mediated_edited" | "sender_original";
  /** participantId -> rating. Stripped before sending to clients (see projectRoomForParticipant). */
  ratings?: Record<string, MessageRating>;
  /** Client projection only: the viewer's own rating. */
  myRating?: MessageRating;
};

export type InsightCardType = "reflection" | "warning" | "goal" | "reframe" | "pattern";

export type InsightCard = {
  id: string;
  roomId: string;
  participantId: string;
  title: string;
  body: string;
  type: InsightCardType;
  createdAt: string;
};

export type EmotionalPrimary =
  | "hurt"
  | "angry"
  | "fearful"
  | "overwhelmed"
  | "shut_down"
  | "confused"
  | "resentful";

export type ParticipantProfile = {
  participantId: string;
  presentingComplaint: string;
  emotionalState: {
    primary: EmotionalPrimary;
    secondary?: string;
    intensity: number;
  };
  coreNeeds: string[];
  dominantFears: string[];
  triggers: string[];
  conflictStyle:
    | "pursuing"
    | "withdrawing"
    | "defensive"
    | "appeasing"
    | "controlling"
    | "mixed";
  communicationRisks: string[];
  desiredOutcome:
    | "repair"
    | "clarity"
    | "apology"
    | "boundary"
    | "space"
    | "closure"
    | "unknown";
  opennessToRepair: number;
  readinessForMediation: number;
  summary: string;
};

export type RealityFlagType =
  | "absolute_language"
  | "mind_reading"
  | "fact_feeling_mix"
  | "accountability_gap"
  | "double_standard"
  | "contradiction"
  | "unsupported_claim"
  | "blame_heavy"
  | "guilt_framing"
  | "selective_framing";

export type RealityCheckResult = {
  hasConcern: boolean;
  severity: number;
  flags: {
    type: RealityFlagType;
    title: string;
    body: string;
  }[];
  suggestedAction: "send" | "revise_before_send" | "add_context";
};

export type SessionDebrief = {
  /** Only what everyone said yes to. Missing on older summaries. */
  agreed?: string[];
  /** What was discussed or drafted but not accepted by everyone. */
  stillOpen?: string[];
  /** Legal or major money matters came up. */
  professional?: boolean;
  whatEachSideNeeds: string[];
  coreStruggle: string;
  misunderstandings: string[];
  bestNextStep: string;
  repairMessage?: string;
  boundaryMessage?: string;
  closureMessage?: string;
  /** Fewer than two people wrote, so there is nothing two-sided to sum up. */
  oneSided?: boolean;
};

/** Observable interaction patterns only — never a diagnosis or person-label. */
export type RoomRiskState = {
  score: number;
  level: "low" | "medium" | "high";
  signals: string[];
  message: string;
  lastUpdated: string;
};

export type IntakeSignals = {
  possible_emotions: string[];
  possible_needs: string[];
  possible_fears: string[];
  possible_desired_outcomes: string[];
};

export type IntakeTurnResult = {
  message: string;
  enough_information: boolean;
  signals: IntakeSignals;
};
