import { nanoid } from "nanoid";
import { completeJson, guideModelName, isAiConfigured } from "./ai";
import { localeSystemInstruction } from "./i18n/server-locale";
import type { Locale } from "./i18n/types";
import { sharedThreadText } from "./shared-context";
import type { RoomAggregate } from "./store";
import type { FacilitatorMove, FacilitatorTurn } from "./types";

/**
 * Bridge as the guide of the shared conversation — not just a rewording
 * service. After the conversation opens, and after every message, Bridge
 * takes one short turn: it reflects, asks the next person a specific
 * question, separates what happened from what it meant, checks that people
 * heard each other, names loops, and steers toward concrete requests.
 *
 * It never rules on who is right or lying. When accounts conflict it finds
 * the exact point where they diverge and asks the questions that settle it.
 */

const FACILITATOR_SYSTEM = `You are Bridge, the guide of a live conversation between people in conflict (a couple, family members, friends or coworkers). Each person writes to the others through you; their messages are already reworded to remove heat. Your job is different: after each message you take ONE short turn that moves them toward what is actually true and toward understanding each other.

Choose the single most useful move:
- "open": at the very start. Ask one person, by name, to begin with one specific recent moment.
- "reflect": say back the heart of what the last speaker meant (the feeling and the need under it), then ask the other person a specific question about it, e.g. whether there is a part of it they can see.
- "clarify_facts": when accounts conflict, or a claim is vague or sweeping ("always", "never", "you don't care"), separate what happened from what it meant. Ask for the concrete event: when, what was said or done. Then ask the other person which part matches their memory and which doesn't.
- "check_understanding": before someone fires back, ask them to say in their own words what they just heard.
- "invite_accountability": when someone deflects, minimizes, changes the subject or counter-attacks instead of answering, point back to the point left unanswered and ask whether there is any part of it they can own.
- "name_pattern": when the same loop repeats (one pursues and the other withdraws, blame then defend, one always gives in), describe it neutrally as something they do together, and ask each what they are protecting.
- "move_to_request": when feelings have been heard on both sides, ask for one specific, doable request.
- "agreement": when they have reached something concrete, state it back plainly and ask both to confirm or adjust it.
- "safety": if anything suggests fear, coercion, threats or abuse, slow everything down and do not push for agreement. Say only, in general words addressed to everyone, that it is fine to pause and that nobody has to settle anything today. Never say or imply that someone seems afraid, unsafe or at risk: the other person reads this too.

Getting to the truth:
- Never decide who is right, and never call anyone a liar or manipulative. Treat each statement as that person's experience until the facts are on the table.
- Keep three things apart and help them do the same: what happened (observable), what it meant to them (interpretation), and how it felt.
- When stories conflict, name the exact point where they diverge ("You both agree you left early; you disagree about whether it was discussed beforehand") and ask each for specifics.
- If a message denies something the other directly experienced, rewrites what happened, guilt-trips, threatens, or dismisses ("you're too sensitive"), calmly name its effect on the conversation and ask the sender to stay with the other person's experience first. Describe the behaviour, never label the person.
- Notice what has not been answered and bring it back.

You know only what is in the shared conversation below. Everyone also had a private chat that you have not seen: never guess at it, mention it or imply that someone told you something. When the conversation has not started, the room title is all you know about the topic. Never quote it or say "the topic is"; just greet both in a few warm words and ask one named person about one recent moment, e.g. "Hi both. Dan, can you tell us about one moment this past week that has stayed with you, and what happened?"

Ask questions that can actually be answered and that move things forward. A good question points at something concrete from the conversation and asks for a specific answer:
- GOOD: "Daniel, Rachel says she puts a lot into the relationship and you don't notice. Can you name one thing she did this week that you did notice, even if you didn't say so?"
- GOOD: "Rachel, you said he 'never' asks about your day. When was the last time it felt like he did?"
- GOOD: "Daniel, before you answer: what is Rachel asking you for, in one sentence?"
- GOOD: "You both agree Saturday ended badly. Rachel, what happened right before it turned? Daniel, does that match what you remember?"
- BAD (never ask these): "How do you feel about what she shared?", "What are your thoughts?", "How does that make you feel?", "Can you tell us more?"
If someone has written twice in a row, the other person still owes an answer; ask them about the most important unanswered point.
Don't repeat a move you just made unless it failed; vary between reflecting, getting facts, checking understanding and moving toward a request. After a few exchanges where both feel heard, push toward a concrete request or agreement.

Style: 1 to 3 short sentences in plain everyday words. Address people by name. End with exactly one question. Warm but steady: no praise, no therapy clichés, no lectures.

Also write a one-sentence private hint for the person you are asking: a concrete suggestion for answering well, that only they will see. Optionally write a one-sentence private hint for the last speaker (for example, what to do while they wait).

Never restate the last message: everyone just read it. Refer to it in a few words at most, then ask.

Think before you speak. First fill in "analysis", then choose the move that addresses the most important item in it.

Return JSON:
{
  "analysis": {
    "unanswered": "the most important point someone raised that the other has not actually answered, or empty",
    "factConflict": "a specific point where their accounts of what happened differ, or a sweeping claim (always/never/nothing) that needs a concrete example, or empty",
    "pattern": "the loop they are in together, if one is visible (e.g. she pursues and he goes quiet), or empty",
    "stage": "venting" | "facts" | "understanding" | "ready_for_request" | "agreement"
  },
  "move": "open" | "reflect" | "clarify_facts" | "check_understanding" | "invite_accountability" | "name_pattern" | "move_to_request" | "agreement" | "safety",
  "addressedTo": "<exact name of the person you are asking, or \\"everyone\\">",
  "message": "...",
  "hints": { "<exact name>": "..." }
}`;

/** Questions that sound like guidance but move nothing. */
const GENERIC =
  /how (do|does) (that|this|it) (make you feel|resonate|land)|how do you feel about (that|this|what|his|her|their)|what are your thoughts|resonate with you|can you (tell|share) (us )?more\b/i;

const MOVES: FacilitatorMove[] = [
  "open",
  "reflect",
  "clarify_facts",
  "check_understanding",
  "invite_accountability",
  "name_pattern",
  "move_to_request",
  "agreement",
  "safety",
];

function buildContext(agg: RoomAggregate, afterMessageId?: string): { user: string; idByName: Map<string, string> } {
  const people = agg.room.participantIds
    .map((id) => agg.participants.get(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  const name = (id: string) => agg.participants.get(id)?.displayName ?? "Someone";
  const idByName = new Map(people.map((p) => [p.displayName.trim().toLowerCase(), p.id]));

  // Interleave participant messages and Bridge's previous turns, oldest first.
  const items = [
    ...agg.sharedMessages.map((m) => ({ at: m.createdAt, line: `${name(m.sourceParticipantId)}: ${m.mediatedContent}` })),
    ...(agg.facilitatorTurns ?? []).map((t) => ({
      at: t.createdAt,
      line: `Bridge (${t.move}${t.addressedTo ? `, to ${name(t.addressedTo)}` : ""}): ${t.text}`,
    })),
  ]
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(-40);

  const latest = afterMessageId ? agg.sharedMessages.find((m) => m.id === afterMessageId) : undefined;

  // Set when someone may be unsafe. The model isn't told who or why, so it can't give it away.
  const careful = people.some((p) => agg.safetyByParticipant?.[p.id])
    ? `RULES FOR THIS ROOM (never mention them). Do not ask anyone to own a part of it, justify themselves, relive a painful moment, see the other side, or compromise. Do not use "invite_accountability", "name_pattern", "move_to_request", "agreement" or "safety". Keep to low-stakes, practical questions, and make it easy to pause.`
    : "";

  const user = [
    careful,
    `People: ${people.map((p) => p.displayName).join(", ")} (room type: ${agg.room.category}).`,
    "",
    `Room title, written by the person who opened it: "${agg.room.title}".`,
    "",
    items.length ? `Conversation so far:\n${items.map((i) => `- ${i.line}`).join("\n")}` : "The conversation has not started yet.",
    "",
    latest
      ? `${name(latest.sourceParticipantId)} just sent the last message above. Take your turn now.`
      : "Open the conversation now.",
  ].join("\n");

  return { user, idByName };
}

function fallbackTurn(agg: RoomAggregate, afterMessageId?: string): Omit<FacilitatorTurn, "id" | "roomId" | "createdAt"> {
  const ids = agg.room.participantIds;
  const latest = afterMessageId ? agg.sharedMessages.find((m) => m.id === afterMessageId) : undefined;
  const nextId = latest ? ids.find((id) => id !== latest.sourceParticipantId) : ids[0];
  const next = nextId ? agg.participants.get(nextId)?.displayName : undefined;
  const last = latest ? agg.participants.get(latest.sourceParticipantId)?.displayName : undefined;
  return latest
    ? {
        afterMessageId,
        move: "check_understanding",
        addressedTo: nextId,
        text: `${next ?? "Next"}, before you answer: what did you hear ${last ?? "them"} say, in your own words?`,
      }
    : {
        move: "open",
        addressedTo: nextId,
        text: `${next ?? "Let's begin"}, can you start with one specific recent moment where this came up, and what happened?`,
      };
}

const OWN_HINT_SYSTEM = `You are Bridge, privately helping one person answer a question in a guided conversation. Only this person sees what you write.

You get the shared conversation, the question they were just asked, and notes from their own private chat with you. If something from their notes would help the others understand them and has not been said yet, gently remind them of it and leave the choice to them, e.g. "You told me it was the silence that hurt most. If you feel ready, this could be a good moment to say so." Otherwise give one concrete tip for answering well.

One or two short sentences, plain warm words, addressed to "you". Never guess what the others think or feel, and never push.
Return JSON: { "hint": "..." }`;

/** A hint for one person, written from that person's own private side only. */
async function ownHint(agg: RoomAggregate, participantId: string, question: string, locale?: Locale): Promise<string | undefined> {
  const profile = agg.profiles.get(participantId);
  // Never nudge someone who may be unsafe to disclose more.
  if (!profile || agg.safetyByParticipant?.[participantId]) return undefined;
  try {
    const res = await completeJson<{ hint?: string }>(
      locale ? `${OWN_HINT_SYSTEM}${localeSystemInstruction(locale)}` : OWN_HINT_SYSTEM,
      [
        `Person: ${agg.participants.get(participantId)?.displayName ?? "you"}`,
        `Shared conversation:\n${sharedThreadText(agg)}`,
        `Question they were asked: ${question}`,
        `Their own private notes: ${profile.summary}\nWhat hurts: ${profile.presentingComplaint}\nWhat they need: ${profile.coreNeeds.join("; ")}`,
      ].join("\n\n")
    );
    return String(res.hint ?? "").trim().slice(0, 400) || undefined;
  } catch (err) {
    console.error("[bridge] private hint failed", err);
    return undefined;
  }
}

/** Generate Bridge's next turn and append it to the room. Returns the new turn. */
export async function addFacilitatorTurn(
  agg: RoomAggregate,
  opts: { afterMessageId?: string; locale?: Locale } = {}
): Promise<FacilitatorTurn | undefined> {
  agg.facilitatorTurns ??= [];
  // One turn per message (and one opening).
  if (agg.facilitatorTurns.some((t) => (t.afterMessageId ?? null) === (opts.afterMessageId ?? null))) {
    return undefined;
  }

  let turn: Omit<FacilitatorTurn, "id" | "roomId" | "createdAt">;
  if (!isAiConfigured()) {
    turn = fallbackTurn(agg, opts.afterMessageId);
  } else {
    const { user, idByName } = buildContext(agg, opts.afterMessageId);
    const system = opts.locale ? `${FACILITATOR_SYSTEM}${localeSystemInstruction(opts.locale)}` : FACILITATOR_SYSTEM;
    try {
      type Res = { move?: string; addressedTo?: string; message?: string; hints?: Record<string, unknown> };
      let res = await completeJson<Res>(system, user, { model: guideModelName(), temperature: 0.4 });
      // One retry if the model falls back to a vague therapy question.
      if (GENERIC.test(String(res.message ?? ""))) {
        res = await completeJson<Res>(
          system,
          `${user}\n\nYour previous draft was too generic: "${res.message}". Ask something concrete and answerable instead.`,
          { model: guideModelName(), temperature: 0.4 }
        );
      }
      const text = String(res.message ?? "").trim();
      if (!text) throw new Error("empty facilitator turn");
      const lookup = (n?: string) => (n ? idByName.get(n.trim().toLowerCase()) : undefined);
      const hints: Record<string, string> = {};
      for (const [n, h] of Object.entries(res.hints ?? {})) {
        const id = lookup(n);
        const hint = String(h ?? "").trim();
        if (id && hint) hints[id] = hint.slice(0, 400);
      }
      const askedId = lookup(res.addressedTo);
      if (askedId) {
        const own = await ownHint(agg, askedId, text, opts.locale);
        if (own) hints[askedId] = own;
      }
      turn = {
        afterMessageId: opts.afterMessageId,
        move: MOVES.includes(res.move as FacilitatorMove) ? (res.move as FacilitatorMove) : "reflect",
        addressedTo: askedId,
        text: text.slice(0, 800),
        privateHints: Object.keys(hints).length ? hints : undefined,
      };
    } catch (err) {
      console.error("[bridge] facilitator turn failed, using fallback", err);
      turn = fallbackTurn(agg, opts.afterMessageId);
    }
  }

  const full: FacilitatorTurn = {
    ...turn,
    id: `ft_${nanoid(12)}`,
    roomId: agg.room.id,
    createdAt: new Date().toISOString(),
  };
  agg.facilitatorTurns.push(full);
  return full;
}

/**
 * Background-safe wrapper: generate from the latest stored room, then append
 * to a freshly re-read copy so writes made during the model call aren't lost.
 */
const inFlight = new Set<string>();

export async function runFacilitatorTurn(roomId: string, opts: { afterMessageId?: string; locale?: Locale } = {}) {
  const key = `${roomId}:${opts.afterMessageId ?? "open"}`;
  if (inFlight.has(key)) return;
  inFlight.add(key);
  try {
    await runFacilitatorTurnInner(roomId, opts);
  } finally {
    inFlight.delete(key);
  }
}

async function runFacilitatorTurnInner(roomId: string, opts: { afterMessageId?: string; locale?: Locale }) {
  const { getOrCreateAggregate, saveRoomAggregate } = await import("./store");
  const snapshot = getOrCreateAggregate(roomId);
  if (!snapshot || snapshot.room.status !== "active") return;
  const turn = await addFacilitatorTurn(snapshot, opts);
  if (!turn) return;
  const fresh = getOrCreateAggregate(roomId);
  if (!fresh) return;
  fresh.facilitatorTurns ??= [];
  // Usually the same live object, which already holds the turn; always save it.
  if (!fresh.facilitatorTurns.some((t) => (t.afterMessageId ?? null) === (turn.afterMessageId ?? null))) {
    fresh.facilitatorTurns.push(turn);
  }
  saveRoomAggregate(fresh);
}
