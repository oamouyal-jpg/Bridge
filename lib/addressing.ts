/**
 * Who is Bridge asking? The model names someone, but it can name one person
 * and then write a question meant for another ("Can the other person
 * share..."). So the wording itself is checked before anyone sees it.
 */
export type Person = { id: string; name: string };

/** "The other person" instead of a name: nobody can tell who should answer. */
const UNNAMED =
  /\b(?:the |your )?other (?:person|side|participant|party|one)\b|\byour partner\b|הצד השני|האדם השני|בן הזוג|בת הזוג|الطرف الآخر|الشخص الآخر|l['’]autre (?:personne|partie|côté)|la otra (?:persona|parte)|对方|另一方|相手の?方|もう一方/iu;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** People spoken to directly at the start of a sentence: "Rachel, what ...?" */
function calledOn(text: string, people: Person[]): string[] {
  return people
    .filter((p) => new RegExp(`(?:^|[.!?。！？…]["”’)]?\\s*)${escape(p.name.trim())}(?:さん|様)?\\s*[,，،、:：]`, "iu").test(text))
    .map((p) => p.id);
}

export type Addressing = { ok: true; askedId?: string } | { ok: false; why: string };

export function checkAddressing(input: {
  text: string;
  /** The name the model says it is asking, or "everyone". */
  addressedTo?: string;
  /** Everyone in the shared conversation right now. */
  people: Person[];
  /** Moves that may speak to the whole room. */
  mayAskEveryone: boolean;
}): Addressing {
  const { text, people } = input;
  if (UNNAMED.test(text)) return { ok: false, why: `it says "the other person" instead of using a name` };

  const called = calledOn(text, people);
  if (called.length === 1) return { ok: true, askedId: called[0] };
  if (called.length > 1) {
    return input.mayAskEveryone ? { ok: true } : { ok: false, why: "it asks more than one person; ask exactly one" };
  }

  const wanted = (input.addressedTo ?? "").trim().toLocaleLowerCase();
  const person = people.find((p) => p.name.trim().toLocaleLowerCase() === wanted);
  if (person) {
    return text.toLocaleLowerCase().includes(person.name.trim().toLocaleLowerCase())
      ? { ok: true, askedId: person.id }
      : { ok: false, why: `it never says the name ${person.name}; begin the question with it` };
  }
  return input.mayAskEveryone ? { ok: true } : { ok: false, why: "it is not clear who should answer; begin the question with one person's name" };
}
