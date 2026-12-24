import { nanoid } from "nanoid";
import { completeJson, guideModelName } from "../ai";
import { isMoney, keepAmounts } from "../amounts";
import { localeSystemInstruction } from "../i18n/server-locale";
import type { Locale } from "../i18n/types";
import type { AgreementPoint } from "../types";

const DRAFT_SYSTEM = `You write down what people in a conversation could agree on, as a draft. Each of them will then privately accept, change or decline every point.

- 1 to 4 points, each about one thing. Use what they proposed and what they reacted well to. Never add a topic nobody raised.
- "text": one plain sentence that says who does what, and by when or how often. Use their names. Turn vague words into something you could see happen: not "communicate better" but "Dan texts Maya by 5 pm if he will be late".
- Every point needs a person, something you could watch happen, and a day, time or how often. Never "regular meetings", "set up a schedule", "explore options", "share the work": write the actual thing. Not "Ben and Kim will set up a schedule" but "Ben does the dishes on Mondays, Wednesdays and Fridays, and Kim on the other days". Not "regular family meetings" but "Ruth, Eli and Miri talk by phone every Sunday at 6 pm, starting this Sunday". Not "look into hiring help" but "Eli calls two care services by Friday and tells the others what they cost".
- Where they didn't say when or who, suggest something simple: it is a draft, and they can change it. If they didn't say what happens when it slips, suggest something mild and practical, such as talking about it that same evening or picking a new day. Never a punishment.
- Respect every limit they mentioned (distance, work hours, a baby, money).
- Cover what each person said they need, not only the last thing discussed.
- Be balanced: don't leave all the work to one person unless that is what they proposed themselves.
- Only what people really do. No promises about feelings, forgiveness or staying together. If what they want is distance, a boundary or an end, write that down respectfully.
- Leave out anything someone clearly said no to.
- Copy numbers and amounts exactly as written; never add a currency or a new amount. If they want a limit but nobody named the sum, write who suggests a sum and by when, such as "Lena suggests a limit by Friday and Omar answers by Sunday".

Points marked AGREED are settled: don't repeat or change them. For a point marked OPEN, return it with its id and better wording if the conversation shows how to fix it; otherwise leave it out. If there is nothing new to write down, return an empty list.

Return JSON: { "points": [ { "id": "<only when rewording an OPEN point>", "text": "...", "ifSlips": "..." } ] }`;

/** Draft new points, or reword open ones, from the shared conversation. Returns true if anything changed. */
export async function draftPoints(
  points: AgreementPoint[],
  input: { lines: string[]; names: string[]; voters: string[]; locale?: Locale }
): Promise<boolean> {
  const system = input.locale ? `${DRAFT_SYSTEM}${localeSystemInstruction(input.locale)}` : DRAFT_SYSTEM;
  const user = [
    `People: ${input.names.join(", ")}. Type these names letter for letter, also inside another language or alphabet.`,
    points.length
      ? `Points so far:\n${points.map((p) => `- ${p.finalAt ? "AGREED" : "OPEN"} [${p.id}] ${p.text}`).join("\n")}`
      : "No points yet.",
    `Conversation:\n${input.lines.join("\n")}`,
  ].join("\n\n");
  const draft = (extra = "") =>
    completeJson<{ points?: { id?: unknown; text?: unknown; ifSlips?: unknown }[] }>(system, user + extra, { model: guideModelName(), temperature: 0.2 });
  let res = await draft();
  const texts = (Array.isArray(res.points) ? res.points : []).map((p) => String(p.text ?? "").trim()).filter(Boolean);
  const vague = (await Promise.all(texts.map(async (t) => ((await checkPointWording(t)).vague ? t : "")))).filter(Boolean);
  const invented = (t: string) => keepAmounts(user, t).added.some(isMoney);
  if (vague.length || texts.some(invented)) {
    res = await draft(`\n\nThese points in your previous draft can't be used, because they are too vague or contain a sum nobody named: ${texts.filter((v) => vague.includes(v) || invented(v)).map((v) => `"${v}"`).join("; ")}. Write all points again, each with who, what you could watch them do, and when.`);
  }
  const clean = (v: unknown) => keepAmounts(user, String(v ?? "").trim()).text.slice(0, 400);
  let changed = false;
  for (const raw of (Array.isArray(res.points) ? res.points : []).slice(0, 4)) {
    const text = clean(raw.text);
    if (!text || invented(text) || invented(String(raw.ifSlips ?? ""))) continue;
    const known = points.find((p) => p.id === raw.id);
    if (known?.finalAt || points.some((p) => p.text === text)) continue;
    if (known) {
      Object.assign(known, { text, ifSlips: clean(raw.ifSlips) || undefined, version: known.version + 1, answers: {} });
    } else if (points.length < 8) {
      points.push({ id: `ap_${nanoid(10)}`, text, ifSlips: clean(raw.ifSlips) || undefined, version: 1, voters: input.voters, answers: {} });
    } else continue;
    changed = true;
  }
  return changed;
}

const CHECK_SYSTEM = `Someone changed one point of an agreement. The other people will read the new wording exactly as it is. Return JSON:
{ "hostile": boolean, "vague": boolean }
"hostile": it insults, mocks, threatens or blames someone. A firm limit or a no is not hostile.
"vague": you could not tell afterwards whether it happened, because it doesn't say who does something you could watch, or when or how often. Vague: "be nicer", "communicate better", "have regular meetings", "set up a schedule", "explore options". Not vague: "Dan cooks on Mondays", "they talk every Sunday at 6".`;

export async function checkPointWording(text: string): Promise<{ hostile: boolean; vague: boolean }> {
  const r = await completeJson<{ hostile?: boolean; vague?: boolean }>(CHECK_SYSTEM, `New wording:\n${text}`, { model: guideModelName(), temperature: 0 });
  return { hostile: r.hostile === true, vague: r.vague === true };
}
