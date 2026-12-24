import { completeJson, isAiConfigured } from "../ai";
import { learningStore, type LearningEvent, type LearningEventInput, type LessonsState } from "./store";

/**
 * How Bridge learns from its mistakes.
 *
 * 1. Every signal is logged (`recordLearningEvent`): rewrites sent as-is,
 *    edited, replaced by the sender's own words or abandoned; readers'
 *    helpful/missed ratings; session ratings; the follow-up check-in.
 * 2. Every `BRIDGE_LEARN_EVERY` new events (default 12), `maybeDistill`
 *    asks the model to turn the recent evidence into at most 8 short,
 *    general guidelines — keeping what still holds, dropping what the data
 *    contradicts. Each result is a new numbered version; old versions are
 *    kept so a bad one can be rolled back.
 * 3. The mediator appends the live guidelines to its instructions
 *    (`learnedGuidelinesBlock`), so the next rewrite already benefits.
 * 4. Every event is stamped with the guidelines version that was live, so
 *    `learningStats` can show whether acceptance and helpfulness actually
 *    improved from one version to the next.
 */

const LEARN_EVERY = Math.max(3, Number(process.env.BRIDGE_LEARN_EVERY ?? 12) || 12);
const MAX_LESSONS = 8;

const DISTILL_SYSTEM = `You improve an AI mediator that rewords messages between people in conflict (couples, families, coworkers) so they land without blame.

You receive the mediator's current learned guidelines and recent feedback:
- rewrite outcomes: "accepted" = sender sent the proposal unchanged; "edited" = sender changed it (compare proposed vs final to see what they fixed); "original" = sender rejected the rewrite and sent their own words; "discarded" = sender abandoned the proposal.
- reader ratings of rewritten messages: "helpful" or "missed".
- session ratings (1-5 stars) and follow-up outcomes days later (better / same / worse), with optional comments.

Find what the mediator keeps getting wrong. The strongest evidence is an "edited" pair: what did senders consistently change? Also look at what rejected, discarded or "missed" rewrites have in common, and what the session comments and follow-ups say.

Write at most ${MAX_LESSONS} guidelines that fix those specific mistakes, so future rewrites are more likely to be sent unedited, rated helpful, and lead to things getting better.
- Each guideline must be supported by at least two feedback items; give that count as "evidence". Fewer, sharper guidelines are better than many vague ones. An empty list is a fine answer.
- Keep current guidelines the evidence still supports; drop or fix ones it contradicts.
- The mediator's built-in instructions are given below. Never repeat them, and never contradict them (for example, do not suggest therapy phrases or generic "work together" language that they forbid).

Hard rules:
- General style advice only. Never include names, places, events, or quotes longer than four words from any message.
- Never suggest adding blame, dropping someone's boundary, minimizing safety concerns, or taking sides.
- Each guideline is one sentence, imperative, under 25 words.
- If the evidence is too thin to learn anything new, return the current guidelines unchanged.

Return JSON: { "guidelines": [{ "rule": "...", "evidence": 2 }], "notes": "one sentence on what changed and why" }`;

function currentState(): LessonsState | undefined {
  return learningStore().getState();
}

export function currentLessonsVersion(): number {
  return currentState()?.version ?? 0;
}

/** Text block appended to the mediator's system prompt, or "" before anything is learned. */
export function learnedGuidelinesBlock(): string {
  const lessons = currentState()?.lessons ?? [];
  if (lessons.length === 0) return "";
  return `\n\nLearned from how people edited, rejected and rated past rewrites (follow these unless they conflict with anything above):\n${lessons
    .map((l) => `- ${l}`)
    .join("\n")}`;
}

export function recordLearningEvent(roomId: string, e: LearningEventInput): LearningEvent | undefined {
  try {
    return learningStore().add(roomId, e, currentLessonsVersion());
  } catch (err) {
    console.error("[bridge] could not record learning event", err);
    return undefined;
  }
}

function describe(e: LearningEvent): string {
  switch (e.type) {
    case "rewrite":
      return e.outcome === "edited"
        ? `REWRITE edited (mode ${e.mode ?? "?"})\n  proposed: ${e.proposed}\n  sender changed it to: ${e.final ?? ""}`
        : `REWRITE ${e.outcome} (mode ${e.mode ?? "?"})\n  proposed: ${e.proposed}`;
    case "message_rating":
      return `READER RATED ${e.rating.toUpperCase()}: ${e.text}`;
    case "session_rating":
      return `SESSION ${e.stars}/5${e.comment ? ` — "${e.comment}"` : ""}`;
    case "follow_up":
      return `FOLLOW-UP: things are ${e.outcome}${e.note ? ` — "${e.note}"` : ""}`;
  }
}

/**
 * A guideline must never carry someone's own words into another conversation.
 * The prompt asks for that; this enforces it: no run of four words from the feedback.
 */
export function quotesFeedback(rule: string, evidence: LearningEvent[]): boolean {
  const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}'’]+/gu) ?? [];
  const said = evidence
    .flatMap((e) => {
      if (e.type === "rewrite") return [e.proposed, e.final];
      if (e.type === "message_rating") return [e.text];
      return [e.type === "session_rating" ? e.comment : e.note];
    })
    .map((s) => ` ${words(s ?? "").join(" ")} `);
  const w = words(rule);
  return w.some((_, i) => i + 4 <= w.length && said.some((s) => s.includes(` ${w.slice(i, i + 4).join(" ")} `)));
}

let distilling = false;

/**
 * Distill new guidelines when enough new evidence has arrived (or `force`).
 * Safe to call after every event; it no-ops cheaply most of the time.
 */
export async function maybeDistill(force = false): Promise<LessonsState | undefined> {
  if (distilling || !isAiConfigured()) return undefined;
  const store = learningStore();
  const state = store.getState();
  const last = store.lastId();
  const since = last - (state?.basedOnEventId ?? 0);
  if (!force && since < LEARN_EVERY) return undefined;
  if (last === 0) return undefined;

  distilling = true;
  try {
    const evidence = store.recent(80);
    const { MEDIATOR_SYSTEM_BASE } = await import("../mediation-service");
    const user = [
      "Mediator's built-in instructions (do not repeat or contradict):",
      MEDIATOR_SYSTEM_BASE,
      "",
      "Current guidelines:",
      state?.lessons.length ? state.lessons.map((l) => `- ${l}`).join("\n") : "(none yet)",
      "",
      `Recent feedback (oldest first, ${evidence.length} items):`,
      evidence.map(describe).join("\n\n"),
    ].join("\n");

    const res = await completeJson<{ guidelines?: unknown; notes?: unknown }>(DISTILL_SYSTEM, user);
    const lessons = (Array.isArray(res.guidelines) ? res.guidelines : [])
      .filter((g) => typeof g === "string" || Number((g as { evidence?: unknown })?.evidence) >= 2)
      .map((g) => String(typeof g === "string" ? g : ((g as { rule?: unknown })?.rule ?? "")).trim())
      .filter((g) => g.length > 0 && g.length <= 220 && !quotesFeedback(g, evidence))
      .slice(0, MAX_LESSONS);
    if (lessons.length === 0 && !state?.lessons.length) return state;

    const prevHistory = state?.history ?? [];
    const prev = state ? [{ version: state.version, lessons: state.lessons, notes: state.notes, updatedAt: state.updatedAt, basedOnEventId: state.basedOnEventId }] : [];
    const next: LessonsState = {
      version: (state?.version ?? 0) + 1,
      lessons,
      notes: String(res.notes ?? "").trim() || undefined,
      updatedAt: new Date().toISOString(),
      basedOnEventId: last,
      history: [...prevHistory, ...prev].slice(-20),
    };
    store.setState(next);
    return next;
  } catch (err) {
    console.error("[bridge] learning distill failed", err);
    return undefined;
  } finally {
    distilling = false;
  }
}

/** Restore an earlier guidelines version (as a new version, so history stays linear). */
export function rollbackLessons(version: number): LessonsState | undefined {
  const store = learningStore();
  const state = store.getState();
  if (!state) return undefined;
  const target = version === 0 ? { lessons: [] as string[] } : state.history.find((h) => h.version === version);
  if (!target) return undefined;
  const next: LessonsState = {
    version: state.version + 1,
    lessons: target.lessons,
    notes: `Rolled back to version ${version}.`,
    updatedAt: new Date().toISOString(),
    basedOnEventId: store.lastId(),
    history: [...state.history, { version: state.version, lessons: state.lessons, notes: state.notes, updatedAt: state.updatedAt, basedOnEventId: state.basedOnEventId }].slice(-20),
  };
  store.setState(next);
  return next;
}

type Bucket = {
  rewrites: number;
  accepted: number;
  edited: number;
  original: number;
  discarded: number;
  helpful: number;
  missed: number;
  sessions: number;
  starSum: number;
  followUps: number;
  better: number;
  worse: number;
};

function emptyBucket(): Bucket {
  return { rewrites: 0, accepted: 0, edited: 0, original: 0, discarded: 0, helpful: 0, missed: 0, sessions: 0, starSum: 0, followUps: 0, better: 0, worse: 0 };
}

function summarize(b: Bucket) {
  const pct = (n: number, d: number) => (d === 0 ? null : Math.round((n / d) * 100));
  return {
    rewrites: b.rewrites,
    sentUnchangedPct: pct(b.accepted, b.rewrites),
    editedPct: pct(b.edited, b.rewrites),
    rejectedPct: pct(b.original + b.discarded, b.rewrites),
    readerRatings: b.helpful + b.missed,
    helpfulPct: pct(b.helpful, b.helpful + b.missed),
    sessionRatings: b.sessions,
    avgStars: b.sessions === 0 ? null : Math.round((b.starSum / b.sessions) * 10) / 10,
    followUps: b.followUps,
    betterPct: pct(b.better, b.followUps),
    worsePct: pct(b.worse, b.followUps),
  };
}

/** Overall numbers, plus the same numbers per guidelines version — the "is it improving?" view. */
export function learningStats(limit = 2000) {
  const events = learningStore().recent(limit);
  const all = emptyBucket();
  const byVersion = new Map<number, Bucket>();
  for (const e of events) {
    const v = byVersion.get(e.lessonsVersion) ?? emptyBucket();
    byVersion.set(e.lessonsVersion, v);
    for (const b of [all, v]) {
      if (e.type === "rewrite") {
        b.rewrites += 1;
        b[e.outcome] += 1;
      } else if (e.type === "message_rating") {
        b[e.rating] += 1;
      } else if (e.type === "session_rating") {
        b.sessions += 1;
        b.starSum += e.stars;
      } else {
        b.followUps += 1;
        if (e.outcome === "better") b.better += 1;
        if (e.outcome === "worse") b.worse += 1;
      }
    }
  }
  return {
    eventsConsidered: events.length,
    overall: summarize(all),
    byGuidelinesVersion: [...byVersion.entries()]
      .sort(([a], [b]) => a - b)
      .map(([version, b]) => ({ version, ...summarize(b) })),
  };
}
