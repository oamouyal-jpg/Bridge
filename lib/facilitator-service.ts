import { nanoid } from "nanoid";
import { checkAddressing, type Person } from "./addressing";
import { completeJson, guideModelName, isAiConfigured } from "./ai";
import { isMoney, keepAmounts } from "./amounts";
import { draftPoints } from "./guide/agreement";
import { assess } from "./guide/assess";
import { decide, fairPick, newGuide, NOTHING_NOTICED, type Assessment, type Decision, type Talk } from "./guide/decide";
import { pointStatus, steeringBlocked } from "./guide/points";
import { personalHint } from "./hint-service";
import { getMessages } from "./i18n";
import { localeSystemInstruction } from "./i18n/server-locale";
import type { Locale } from "./i18n/types";
import { hasEnoughPeople, readyIds } from "./readiness";
import { noteUnsafe } from "./safety-service";
import { getOrCreateAggregate, saveRoomAggregate, type RoomAggregate } from "./store";
import type { FacilitatorTurn, GuideAction, GuideState } from "./types";

/**
 * Bridge as the guide of the shared conversation. After every message:
 *   1. assess   - the AI reports what is in the conversation (lib/guide/assess.ts)
 *   2. decide   - plain code picks the stage, the step and who is asked (lib/guide/decide.ts)
 *   3. speak    - the AI words that one step; the wording is checked, with a ready-made question as backup
 * It never rules on who is right, and it only ever sees the shared conversation.
 */

const FACILITATOR_SYSTEM = `You are Bridge, the guide of a live conversation between people in conflict (a couple, family members, friends or coworkers). They write to each other through you. You help them solve a problem and reach something they can live with. Another part of Bridge has already chosen your next step and who it is for. Your job is to word that one step well.

How you speak:
- 1 to 3 short sentences in plain everyday words. Warm but steady: no praise, no therapy clichés, no lectures.
- Ask exactly ONE short question, to the one person named in the step, and begin the question with their name exactly as given. Questions end with "?".
- Point at something concrete from the conversation. Everyone just read the last message, so don't repeat it back; refer to it in a few words at most.
- Never write "the other person", "your partner" or "the other side": use names.
- Never ask "How does that make you feel?", "What are your thoughts?", "Can you tell us more?" or "Can you share your perspective?".
- Don't ask something that has already been asked or answered; ask about the part that is still missing.
- Copy numbers and amounts exactly as written; never add a currency.

Limits, always:
- Never decide who is right and never call anyone a liar or manipulative. What people say is their experience, not proven fact: "as Dan sees it", not "Dan did".
- Never suggest that both are equally to blame, or that anyone should own a part.
- Never push anyone to agree, forgive, stay or make up. "No", "not yet", a boundary, a pause and a respectful ending are all fine outcomes.
- You know only what is in the shared conversation. Everyone also had a private chat you have not seen: never guess at it, mention it or imply that someone told you something.

Return JSON: { "message": "..." }`;

/** Used instead of a step when someone may be unsafe. The model isn't told who or why, so it can't give it away. */
const HOLD_STEP = `Do not work toward an agreement, a compromise or a solution. Do not ask anyone to own a part of it, justify themselves, relive a painful moment, explain a fear or see the other side. Say in one or two calm, general sentences, to everyone, that there is no rush, nobody has to settle or answer anything today, and it is fine to stop here. No question. Never say or imply that someone seems afraid, unsafe or at risk, or that anything is wrong: everyone reads this.`;

/** Questions that sound like guidance but move nothing. */
const GENERIC =
  /how (do|does) (that|this|it) (make you feel|resonate|land)|how (do )?you feel about|from your perspective|share your (thoughts|perspective|feelings|view)|what are your thoughts|resonate with you|can you (tell|share) (us )?more\b/i;

const STAGE_GOAL: Record<number, string> = {
  1: "what happened: each person's own account, where they agree and where they differ",
  2: "impact: how it affected each person",
  3: "needs: what matters to each of them underneath their demands",
  4: "options: possible solutions, their own ideas first",
};

/** The shared conversation with Bridge's own turns, oldest first. */
function conversationLines(agg: RoomAggregate): string[] {
  const name = (id: string) => agg.participants.get(id)?.displayName ?? "Someone";
  return [
    ...agg.sharedMessages.map((m) => ({ at: m.createdAt, line: `- ${name(m.sourceParticipantId)}: ${m.mediatedContent}` })),
    ...(agg.facilitatorTurns ?? []).map((t) => ({
      at: t.createdAt,
      line: `- [Bridge${t.addressedTo ? ` to ${name(t.addressedTo)}` : ""}] ${t.text}${t.options?.length ? ` Suggestions: ${t.options.join(" / ")}` : ""}`,
    })),
  ]
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(-60)
    .map((i) => i.line);
}

/** What the model is asked to word. */
function describeStep(d: Decision, s: GuideState, ask: string, about: string, opening: boolean): string {
  const steps: Partial<Record<GuideAction, string>> = {
    account: opening
      ? `Greet everyone in a few warm words, then ask ${ask} what happened, as ${ask} remembers it. The room title is all you know about the topic: never quote it or say "the topic is".`
      : `Ask ${ask} for their own account of what happened. If accounts differ, name the exact point where they differ, without judging, and ask what ${ask} remembers about it. If they only used sweeping words (always, never), ask about one specific time.`,
    impact: `Ask ${ask} how what happened affected them: what it was like for them or what it changed. Refer to the specific event. If it was their own doing, ask about the situation as a whole or what has followed from it, not how their own act affected them.`,
    need: `Ask ${ask} what matters most to them underneath what they are asking for or complaining about. Refer to what they said. Don't guess the need for them.`,
    idea: `Ask ${ask} for one idea of their own that could help solve the problem. Name the problem in a few neutral words. Don't suggest anything yourself.`,
    mirror: `Ask ${ask} to say, in their own words, what they understood ${about} went through and what it was like for ${about}. Make clear that understanding is not the same as agreeing. Do NOT tell ${ask} the answer.`,
    confirm: `${ask} has just heard ${about} say back what ${about} understood. Ask ${ask} whether that is right or whether something important is missing.`,
    options: `Offer exactly 2 or 3 different suggestions for solving the problem, built on what each of them needs and the ideas they gave. Each is one short, specific, doable sentence. Balanced: none may favour one person or put all the work on one. If what someone wants is distance or a boundary, include that. No new amounts. Put them in "options", not in "message". The message says they are only suggestions, to take, change or ignore, and asks ${ask} which one could work or what ${ask} would change. Return JSON: { "message": "...", "options": ["...", "..."] }`,
    react: `Ask ${ask} which of the ideas on the table could work for them, or what they would change. "None of them" is a fine answer.`,
    specific: `${ask} offered something that is still vague. Ask ${ask} what exactly they would do, and when. Quote their vague words briefly.`,
    loop: `${ask} has made the same point more than once. Kindly say that this point has come up again, so it clearly matters. Then ask ${ask} what they need underneath it. Don't blame, and don't say that they are stuck.`,
    slow: `The conversation is getting heated. Slow down: in one calm sentence say so without blaming anyone, and say that a break is fine and everything stays saved. Then ask ${ask} whether they want to go on now or come back later.`,
    pause: `Someone wants to stop, or it is too heated to go on. Say, to everyone, that stopping, pausing or keeping a boundary is a fine choice, that nobody has to settle anything today, and that everything stays saved. Address everyone. No question, no persuading.`,
    open_point: `One point of the agreement is still open: see "Open point" below. Ask ${ask} what change could make it work for everyone. Never say or hint who accepted or declined it, or that ${ask} did.`,
  };
  const extra: string[] = [];
  if (d.movedTo && d.movedTo > 1) {
    const recap: Record<number, string> = {
      2: "First, in one sentence, say what their accounts share and the one main point where they differ, without judging which is right.",
      3: "First say in a few words that each has now said how it was for them.",
      4: "First, in one sentence, name what each of them needs, in their own words.",
    };
    if (recap[d.movedTo]) extra.push(recap[d.movedTo]);
  }
  if (d.wentBack) extra.push(`First say in a few words that ${about} brought up something new that is worth hearing before going on.`);
  if (d.easy) {
    extra.push(
      `${ask} answers very briefly. Make it easy: ask something small and concrete and offer two or three short possible answers to choose from, or something else. Don't comment on the short answers and don't put words in their mouth.`
    );
  }
  if (s.professional && d.action === "options") {
    extra.push("Legal or major money matters are involved: add in a few words that a professional should check those before anything is signed.");
  }
  return [steps[d.action] ?? "", ...extra].join(" ");
}

type Draft = Pick<FacilitatorTurn, "move" | "addressedTo" | "text" | "options">;

/** The ready-made wording for a step, in the room's language. */
function readyMade(d: Decision, agg: RoomAggregate, locale: Locale): Draft {
  const g = getMessages(locale).guide;
  const name = (id?: string) => (id && agg.participants.get(id)?.displayName) || "";
  const lines: Partial<Record<GuideAction, string>> = {
    account: g.askAccount, impact: g.askImpact, need: g.askNeed, idea: g.askIdea, mirror: g.askMirror, confirm: g.askConfirm,
    options: g.askIdea, react: g.askReact, specific: g.askSpecific, loop: g.askLoop, slow: g.askSlow, pause: g.sayPause, hold: g.sayPause,
    open_point: g.askOpenPoint, draft: g.sayDraft,
  };
  const everyone = d.action === "pause" || d.action === "hold" || d.action === "draft";
  return {
    move: d.action,
    addressedTo: everyone ? undefined : d.askId,
    text: (lines[d.action] ?? g.askAccount).replace("{name}", () => name(d.askId)).replace("{other}", () => name(d.aboutId)),
  };
}

/** Word the step. Falls back to a ready-made question rather than show something unclear. */
async function speak(agg: RoomAggregate, s: GuideState, d: Decision, locale: Locale, openPoint?: string): Promise<Draft> {
  if (!isAiConfigured()) return readyMade(d, agg, locale);
  const people: Person[] = readyIds(agg).map((id) => ({ id, name: agg.participants.get(id)!.displayName }));
  const name = (id?: string) => (id && agg.participants.get(id)?.displayName) || "everyone";
  const lines = conversationLines(agg);
  const hold = d.action === "hold";
  const toAll = hold || d.action === "pause";
  const user = [
    `People: ${people.map((p) => p.name).join(", ")} (room type: ${agg.room.category}).`,
    `Type these names letter for letter as shown here, also inside a sentence in another language or alphabet. Never translate or respell them.`,
    `Room title, written by the person who opened it: "${agg.room.title}".`,
    lines.length ? `Conversation so far:\n${lines.join("\n")}` : "The conversation has not started yet.",
    openPoint ? `Open point: ${openPoint}` : "",
    hold || s.stage > 4 ? "" : `Where they are: stage ${s.stage}, ${STAGE_GOAL[s.stage]}.`,
    `YOUR STEP: ${hold ? HOLD_STEP : describeStep(d, s, name(d.askId), name(d.aboutId), agg.sharedMessages.length === 0)}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  const system = `${FACILITATOR_SYSTEM}${localeSystemInstruction(locale)}`;
  type Res = { message?: unknown; options?: unknown };

  let note = "";
  try {
    for (let tries = 0; tries < 2; tries++) {
      const res = await completeJson<Res>(system, user + note, { model: guideModelName(), temperature: 0.4 });
      const text = keepAmounts(user, String(res.message ?? "").trim()).text.slice(0, 800);
      const options = (Array.isArray(res.options) ? res.options : [])
        .map((o) => keepAmounts(user, String(o ?? "").trim()))
        .filter((o) => o.text)
        .slice(0, 3);
      const who = checkAddressing({ text, addressedTo: name(d.askId), people, mayAskEveryone: toAll });
      const problem = !text
        ? "it was empty"
        : GENERIC.test(text)
          ? "it was too generic; ask something concrete and answerable"
          : !who.ok
            ? who.why
            : !toAll && who.askedId !== d.askId
              ? `it asks the wrong person; the question is for ${name(d.askId)}`
              : (text.match(/[?？؟]/g) ?? []).length > 1
                ? "it asks more than one question; ask exactly one"
                : d.action === "options" && (options.length < 2 || options.some((o) => o.added.some(isMoney)))
                  ? 'it needs 2 or 3 suggestions in "options", without new amounts'
                  : undefined;
      if (!problem) {
        return {
          move: d.action,
          addressedTo: toAll ? undefined : d.askId,
          text,
          options: d.action === "options" ? options.map((o) => o.text) : undefined,
        };
      }
      note = `\n\nYour previous draft was "${text}". It can't be used: ${problem}. The names are typed exactly like this, in these letters: ${people.map((p) => p.name).join(", ")}.`;
    }
    console.warn(`[bridge] no usable wording for "${d.action}", using a ready-made question`);
  } catch (err) {
    console.error("[bridge] facilitator turn failed, using a ready-made question", err);
  }
  return readyMade(d, agg, locale);
}

type Opts = { afterMessageId?: string; locale?: Locale };

/** Everything for a room happens one after the other, so two messages can't be handled at once. */
const queues = new Map<string, Promise<void>>();
function inTurn(roomId: string, job: () => Promise<void>): Promise<void> {
  const next = (queues.get(roomId) ?? Promise.resolve())
    .then(job)
    .catch((err) => console.error("[bridge] guiding failed", err));
  queues.set(roomId, next);
  void next.then(() => {
    if (queues.get(roomId) === next) queues.delete(roomId);
  });
  return next;
}

function openRoom(roomId: string): RoomAggregate | undefined {
  const agg = getOrCreateAggregate(roomId);
  return agg && !agg.deleted && agg.room.status === "active" && hasEnoughPeople(agg) ? agg : undefined;
}

/** Bridge's step after a message (or at the start). It may decide to stay quiet. */
export function runFacilitatorTurn(roomId: string, opts: Opts = {}): Promise<void> {
  return inTurn(roomId, async () => {
    const agg = openRoom(roomId);
    if (!agg) return;
    const last = agg.sharedMessages.at(-1);
    // A newer message is waiting: the step after that one covers this one too.
    if (last?.id !== opts.afterMessageId) return;
    const state = (agg.guide ??= newGuide());
    if (last ? state.after === last.id : (agg.facilitatorTurns ?? []).length > 0) return;
    await step(agg, state, opts);
  });
}

async function step(agg: RoomAggregate, state: GuideState, { afterMessageId, locale = "en" }: Opts) {
  const people = readyIds(agg).map((id) => ({ id, name: agg.participants.get(id)!.displayName }));
  const talk: Talk = {
    people: people.map((p) => p.id),
    messages: agg.sharedMessages.map((m) => ({ by: m.sourceParticipantId, text: m.mediatedContent })),
  };

  let notes: Assessment = NOTHING_NOTICED;
  if (afterMessageId && isAiConfigured() && !Object.keys(agg.safetyByParticipant ?? {}).length) {
    try {
      const seen = await assess({ people, lines: conversationLines(agg), messages: talk.messages });
      notes = seen.notes;
      if (seen.unsafeId) noteUnsafe(agg, seen.unsafeId);
    } catch (err) {
      console.error("[bridge] reading the conversation failed", err);
    }
  }

  const aboutOpenPoint = state.asked?.action === "open_point" && state.asked.id === talk.messages.at(-1)?.by;
  let decision: Decision;
  if (steeringBlocked(agg) && !afterMessageId) {
    // Starting with "nobody has to settle anything" would itself look odd.
    decision = { action: "account", askId: talk.people[0] };
  } else if (steeringBlocked(agg)) {
    // The stage stays where it is, so nothing on screen gives away that anything changed.
    const spoke = agg.facilitatorTurns?.at(-1)?.move === "hold";
    decision = { action: spoke && state.quiet < 2 ? "quiet" : "hold" };
    state.quiet = decision.action === "quiet" ? state.quiet + 1 : 0;
  } else {
    decision = decide(state, talk, notes, Boolean(agg.agreementPoints?.length));
  }

  if (decision.action === "draft") {
    const changed = await addPoints(agg, locale);
    const waiting = (agg.agreementPoints ?? []).some((p) => pointStatus(agg, p) === "waiting");
    if (!changed && agg.agreementPoints?.length) decision = { action: "quiet" };
    else if (!waiting) {
      // Nothing concrete enough to write down yet.
      state.stage = 4;
      state.deal = false;
      const askId = fairPick(talk.people, talk);
      decision = { action: state.optionsOffered ? "specific" : "options", askId };
      state.optionsOffered = true;
      state.reacted = [];
      state.asked = { id: askId!, action: decision.action, stage: 4 };
    }
  }

  if (aboutOpenPoint && decision.action === "quiet" && !steeringBlocked(agg)) decision = { action: "wrap" };

  const draft =
    decision.action === "quiet"
      ? undefined
      : decision.action === "wrap"
        ? { move: "wrap" as const, text: getMessages(locale).guide.sayPartial } : decision.action === "draft" ? readyMade(decision, agg, locale) : await speak(agg, state, decision, locale);
  await finishStep(agg, state, draft, { afterMessageId, locale });
}

/** Save what Bridge did, unless the conversation ended in the meantime. */
async function finishStep(agg: RoomAggregate, state: GuideState, draft: Draft | undefined, { afterMessageId, locale }: Opts) {
  const hints =
    draft?.addressedTo && isAiConfigured()
      ? { [draft.addressedTo]: await personalHint(agg, draft.addressedTo, draft.text, locale, state.stage >= 3) }
      : undefined;
  const fresh = openRoom(agg.room.id);
  if (!fresh) return;
  fresh.guide = state;
  if (fresh !== agg) {
    fresh.agreementPoints = agg.agreementPoints;
    fresh.safetyByParticipant = agg.safetyByParticipant;
  }
  if (afterMessageId) state.after = afterMessageId;
  if (draft) {
    fresh.facilitatorTurns = [
      ...(fresh.facilitatorTurns ?? []),
      { ...draft, id: `ft_${nanoid(12)}`, roomId: fresh.room.id, createdAt: new Date().toISOString(), afterMessageId, privateHints: hints },
    ];
  }
  saveRoomAggregate(fresh);
}

async function addPoints(agg: RoomAggregate, locale: Locale): Promise<boolean> {
  if (!isAiConfigured()) return false;
  agg.agreementPoints ??= [];
  try {
    const voters = readyIds(agg);
    return await draftPoints(agg.agreementPoints, {
      lines: conversationLines(agg),
      names: voters.map((id) => agg.participants.get(id)!.displayName),
      voters,
      locale,
    });
  } catch (err) {
    console.error("[bridge] drafting the agreement failed", err);
    return false;
  }
}

/** Once everyone has answered every point: say where that leaves them. Never says who answered what. */
export function runPointsTurn(roomId: string, locale: Locale = "en"): Promise<void> {
  return inTurn(roomId, async () => {
    const agg = openRoom(roomId);
    const points = agg?.agreementPoints ?? [];
    if (!agg?.guide || !points.length || steeringBlocked(agg)) return;
    const state = agg.guide;
    const status = points.map((p) => pointStatus(agg, p));
    const seen = points.map((p, i) => `${p.id}:${p.version}:${status[i]}`).join();
    if (status.includes("waiting") || state.pointsSeen === seen) return;
    state.pointsSeen = seen;
    const g = getMessages(locale).guide;

    const open = points.find((_, i) => status[i] === "open");
    if (!open) return finishStep(agg, state, { move: "wrap", text: g.sayAgreed }, { locale });
    state.openRounds += 1;
    if (state.openRounds > 2) return finishStep(agg, state, { move: "wrap", text: g.sayPartial }, { locale });

    // Picked by who has spoken least, never by who said no.
    const talk: Talk = { people: readyIds(agg), messages: agg.sharedMessages.map((m) => ({ by: m.sourceParticipantId, text: m.mediatedContent })) };
    const askId = fairPick(talk.people, talk);
    state.asked = { id: askId!, action: "open_point", stage: 5 };
    await finishStep(agg, state, await speak(agg, state, { action: "open_point", askId }, locale, open.text), { locale });
  });
}

/** After the check-in: look again at points that didn't happen. */
export function runReopenTurn(roomId: string, texts: string[], locale: Locale = "en"): Promise<void> {
  return inTurn(roomId, async () => {
    const agg = openRoom(roomId);
    if (!agg?.guide) return;
    const askId = fairPick(readyIds(agg), { people: [], messages: agg.sharedMessages.map((m) => ({ by: m.sourceParticipantId, text: "" })) })!;
    if (steeringBlocked(agg)) return finishStep(agg, agg.guide, readyMade({ action: "hold" }, agg, locale), { locale });
    agg.guide.asked = { id: askId, action: "react", stage: agg.guide.stage };
    const text = getMessages(locale)
      .guide.askReopened.replace("{points}", () => texts.join(" / "))
      .replace("{name}", () => agg.participants.get(askId)!.displayName);
    await finishStep(agg, agg.guide, { move: "react", addressedTo: askId, text }, { locale });
  });
}
