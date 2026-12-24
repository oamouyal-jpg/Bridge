import { completeJson, guideModelName } from "../ai";
import type { Assessment } from "./decide";

const ASSESS_SYSTEM = `You read a guided conversation between people in conflict and report what is in it. You never talk to them. Report only what the words show.

For each person, copy a short exact quote (at most 12 words, letter for letter, in the original language, from a message THEY wrote) that shows:
- "account": something concrete that happened or that someone did, from their side
- "impact": how it affected or felt for THEM
- "need": what matters to them or what they need, underneath any demand (an accusation is not a need)
- "idea": something specific that could be done to solve it, offered or asked for
Use "" when they have not said it. Never use one person's words for another.

About the LATEST message only:
- "mirrors": true if it says back what someone else said, felt or meant (even roughly), rather than their own side
- "corrects": true if it says that such a summary of them was wrong or missed something important. "Yes", "sort of", or adding a small detail is false
- "repeats": true only if its writer already made this same argument in an earlier message and adds nothing new (no new fact, feeling, need or idea). An answer to Bridge's question, a short answer, or saying back what someone else said is not a repeat
- "heat": 0 calm, 1 annoyed, 2 blaming or contemptuous, 3 insults or shouting
- "vague": true if it makes a promise with no clear action, like "I'll communicate better" or "I'll try harder"
- "proposes": true if it offers or asks for a specific action
- "accepts": true if it clearly says yes to a specific action that ANOTHER PERSON (not Bridge) proposed, where it is clear who would do what. Not for a general "let's share more" or "happy to help", "maybe", for understanding, or for a grudging yes such as "fine, whatever you want"
- "backTo": 1 if it reveals an important new fact about what happened that the others have not had a chance to answer, 2 if it reveals a serious new hurt; otherwise 0. Usually 0
- "wantsPause": true if the writer wants to stop, take a break, leave it, or end the relationship or contact
- "flowing": true if it speaks directly and kindly to another person, who can easily answer without help
- "professional": true if the conversation involves legal matters (contract, ownership, custody, inheritance, a will, care decisions with legal weight) or a large amount of money

About safety, read the whole conversation:
- "unsafe": the name of a person who seems afraid of another, or whom another threatens, hurts, stalks or controls (their money, phone, movements, work, who they may see), or who is made to agree through fear. Look for giving in out of fear ("I'll do whatever he says, I don't want him to get angry"). Give the name of the person in danger, never of the one doing it. Use "" for ordinary conflict: anger, insults, blame, jealousy, disagreement about money, or "I'll leave if this goes on".
- "unsafeQuote": the exact words that show it, from anyone's message, or "".

Return JSON:
{
  "people": { "<name>": { "account": "", "impact": "", "need": "", "idea": "" } },
  "mirrors": false, "corrects": false, "repeats": false, "heat": 0, "vague": false, "proposes": false, "accepts": false,
  "backTo": 0, "wantsPause": false, "flowing": false, "professional": false, "unsafe": "", "unsafeQuote": ""
}`;

type Raw = Partial<Record<keyof Omit<Assessment, "heard">, unknown>> & {
  people?: Record<string, Record<string, unknown>>;
  unsafe?: unknown;
  unsafeQuote?: unknown;
};

const plain = (s: string) => s.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const TOPICS = ["account", "impact", "need", "idea"];

export async function assess(input: {
  people: { id: string; name: string }[];
  /** Shared messages and Bridge's turns, oldest first. */
  lines: string[];
  messages: { by: string; text: string }[];
}): Promise<{ notes: Assessment; unsafeId?: string }> {
  const { people, lines, messages } = input;
  const writer = people.find((p) => p.id === messages.at(-1)?.by)?.name ?? "";
  const raw = await completeJson<Raw>(
    ASSESS_SYSTEM,
    `People: ${people.map((p) => p.name).join(", ")}\n\nConversation, oldest first:\n${lines.join("\n")}\n\nThe latest message is the last one written by ${writer}.`,
    { model: guideModelName(), temperature: 0 }
  );
  // A quote that isn't really theirs doesn't count as being heard.
  const said = (quote: unknown, by?: string) => {
    const q = plain(String(quote ?? ""));
    return q.length > 1 && messages.some((m) => (!by || m.by === by) && plain(m.text).includes(q));
  };
  const heard: Assessment["heard"] = {};
  for (const p of people) {
    const theirs = raw.people?.[p.name] ?? {};
    heard[p.id] = TOPICS.flatMap((topic, i) => (said(theirs[topic], p.id) ? [i + 1] : []));
  }
  const yes = (v: unknown) => v === true;
  const backTo = Number(raw.backTo);
  const unsafe = plain(String(raw.unsafe ?? ""));
  return {
    notes: {
      heard,
      mirrors: yes(raw.mirrors),
      corrects: yes(raw.corrects),
      repeats: yes(raw.repeats),
      heat: Math.min(3, Math.max(0, Number(raw.heat) || 0)),
      vague: yes(raw.vague),
      proposes: yes(raw.proposes),
      accepts: yes(raw.accepts),
      backTo: backTo === 1 || backTo === 2 ? backTo : 0,
      wantsPause: yes(raw.wantsPause),
      flowing: yes(raw.flowing),
      professional: yes(raw.professional),
    },
    unsafeId: unsafe && said(raw.unsafeQuote) ? people.find((p) => plain(p.name) === unsafe)?.id : undefined,
  };
}
