import type { GuideAction, GuideStage, GuideState } from "../types";

/**
 * How Bridge leads. The AI only reads the conversation (assess.ts) and words
 * the question (facilitator-service.ts). Which stage the room is on, who is
 * asked and what for is decided here, in plain code, so that nobody can be
 * skipped and no agreement can be rushed.
 */

/** What the AI noticed. Everything here comes from the shared conversation only. */
export type Assessment = {
  /** Person -> the stages (1-4) they have really said something about. */
  heard: Record<string, number[]>;
  /** The latest message says back what someone else meant. */
  mirrors: boolean;
  /** The latest message says that such a summary of them was wrong or incomplete. */
  corrects: boolean;
  /** The same argument its writer made before, with nothing new. */
  repeats: boolean;
  heat: number;
  /** A promise without a clear action. */
  vague: boolean;
  /** Offers or asks for a specific action. */
  proposes: boolean;
  /** Says yes to someone else's specific proposal. */
  accepts: boolean;
  /** Something new that changes the picture: 1 a fact, 2 how it affected them, 0 nothing. */
  backTo: 0 | 1 | 2;
  wantsPause: boolean;
  /** They are talking to each other well: a question from Bridge would interrupt. */
  flowing: boolean;
  professional: boolean;
};

export const NOTHING_NOTICED: Assessment = {
  heard: {}, mirrors: false, corrects: false, repeats: false, heat: 0, vague: false, proposes: false,
  accepts: false, backTo: 0, wantsPause: false, flowing: false, professional: false,
};

export type Decision = {
  action: GuideAction;
  askId?: string;
  /** Whose words the question is about. */
  aboutId?: string;
  /** Set when the room has just reached this stage. */
  movedTo?: GuideStage;
  wentBack?: boolean;
  /** This person answers in a word or two: make the question easy to answer. */
  easy?: boolean;
};

export const newGuide = (): GuideState => ({
  stage: 1, heard: {}, attempts: {}, mirrors: {}, owe: [], backs: 0, heat: [], sinceSlow: 9, sinceLoop: 9, repeats: {},
  slowed: 0, specifics: 0, quiet: 0, reacted: [], openRounds: 0,
});

const TOPIC: Record<1 | 2 | 3 | 4, GuideAction> = { 1: "account", 2: "impact", 3: "need", 4: "idea" };
const add = (list: string[], id: string) => (list.includes(id) ? list : [...list, id]);

export type Talk = { people: string[]; messages: { by: string; text: string }[] };

/** Whose turn it is: not the last writer if possible, then whoever has said least. */
export function fairPick(candidates: string[], talk: Talk): string | undefined {
  const last = talk.messages.at(-1)?.by;
  const count = (id: string) => talk.messages.filter((m) => m.by === id).length;
  return [...candidates].sort((a, b) => Number(a === last) - Number(b === last) || count(a) - count(b))[0];
}

function isShort(text: string): boolean {
  const cjk = /[\u3040-\u30ff\u4e00-\u9fff]/.test(text);
  return cjk ? text.length <= 6 : text.trim().split(/\s+/).length <= 4;
}

/** Decide Bridge's next step after the latest message. Updates `s`. */
export function decide(s: GuideState, talk: Talk, a: Assessment, hasPoints = false): Decision {
  const { people } = talk;
  const writer = talk.messages.at(-1)?.by;
  const done = (d: Decision): Decision => {
    s.quiet = d.action === "quiet" ? s.quiet + 1 : 0;
    if (d.askId) {
      s.asked = { id: d.askId, action: d.action, stage: s.stage };
      const theirs = talk.messages.filter((m) => m.by === d.askId).slice(-2);
      d.easy = theirs.length > 0 && theirs.every((m) => isShort(m.text));
    }
    return d;
  };
  if (!writer) return done({ action: "account", askId: people[0] });

  const asked = s.asked;
  const answered = asked?.id === writer;
  if (answered) s.asked = undefined;
  s.sinceSlow += 1;
  s.sinceLoop += 1;
  s.heat = [...s.heat, a.heat].slice(-3);
  if (a.professional) s.professional = true;

  // Who has been heard on what.
  const mark = (stage: number, id: string) => (s.heard[stage] = add(s.heard[stage] ?? [], id));
  for (const id of people) for (const n of a.heard[id] ?? []) mark(n, id);
  if (a.accepts) {
    s.deal = true;
    mark(4, writer);
  }
  s.owe = s.owe.filter((id) => id !== writer);
  if (answered && asked.stage <= 4 && asked.action === TOPIC[asked.stage as 1 | 2 | 3 | 4]) {
    // Two answers, however short, is being heard: nobody is questioned forever.
    const key = `${asked.stage}:${writer}`;
    s.attempts[key] = (s.attempts[key] ?? 0) + 1;
    if (s.attempts[key] >= 2) mark(asked.stage, writer);
  }
  if (s.optionsOffered) s.reacted = add(s.reacted, writer);
  if (s.stage === 2) trackMirrors(s, writer, a);

  if (a.wantsPause && asked?.action !== "pause") return done({ action: "pause" });

  const [before = 0, now = 0] = s.heat.slice(-2);
  const hot = a.heat >= 3 || (s.heat.length > 1 && before >= 2 && now >= 2);
  if (hot && s.sinceSlow > 3) {
    s.sinceSlow = 0;
    s.slowed += 1;
    return done(s.slowed > 2 ? { action: "pause" } : { action: "slow", askId: writer });
  }
  if (a.repeats && !a.proposes && !a.accepts && !a.mirrors && !isShort(talk.messages.at(-1)!.text)) s.repeats[writer] = (s.repeats[writer] ?? 0) + 1;
  if (s.repeats[writer] >= 2 && s.sinceLoop > 3 && !hasPoints) {
    s.sinceLoop = 0;
    s.repeats[writer] = 0;
    return done({ action: "loop", askId: writer });
  }

  // Something new came up: go back for it, but not again and again.
  if (a.backTo && s.stage >= 3 && s.stage > a.backTo && !hasPoints && s.backs < 2) {
    s.backs += 1;
    s.stage = a.backTo;
    s.owe = people.filter((id) => id !== writer);
    return done({ action: TOPIC[a.backTo], askId: fairPick(s.owe, talk), aboutId: writer, wentBack: true });
  }

  if (a.vague && s.stage === 4 && s.specifics < 3) {
    s.specifics += 1;
    return done({ action: "specific", askId: writer });
  }

  const from = s.stage;
  while (s.stage < 5 && stageDone(s, people)) s.stage = (s.stage + 1) as GuideStage;
  const movedTo = s.stage !== from ? s.stage : undefined;
  if (movedTo) s.asked = undefined;

  if (s.stage === 5) {
    if (!hasPoints || a.proposes || a.accepts) return done({ action: "draft", movedTo });
    return done({ action: "quiet" });
  }

  const next = stageAction(s, talk);
  if (!movedTo && s.quiet < 2) {
    // Someone else still owes an answer to Bridge's question: don't pile on.
    if (asked && !answered && next.askId === asked.id) {
      s.quiet += 1;
      return { action: "quiet" };
    }
    if (a.flowing && s.quiet < 1 && next.askId !== writer && next.action === TOPIC[s.stage as 1 | 2 | 3 | 4]) {
      return done({ action: "quiet" });
    }
  }
  return done({ ...next, movedTo });
}

function heardAll(s: GuideState, people: string[], stage: number) {
  return people.every((id) => s.heard[stage]?.includes(id));
}

function stageDone(s: GuideState, people: string[]): boolean {
  if (s.owe.some((id) => people.includes(id)) || !heardAll(s, people, s.stage)) return false;
  if (s.stage === 2) return people.every((id) => s.mirrors[id]?.state === "ok");
  if (s.stage === 4) {
    // Once suggestions are on the table, or with more than two people, everyone has a say first.
    if (!s.optionsOffered) return Boolean(s.deal) && people.length === 2;
    return people.every((id) => s.reacted.includes(id));
  }
  return true;
}

/** Before leaving stage 2: each person says what they understood, and the other confirms or corrects it. */
function trackMirrors(s: GuideState, writer: string, a: Assessment) {
  for (const m of Object.values(s.mirrors)) {
    if (m.state !== "said" || m.about !== writer) continue;
    if (a.corrects && m.tries < 2) m.state = "asked";
    else m.state = "ok";
  }
  const mine = s.mirrors[writer];
  if (mine?.state === "asked") {
    mine.tries += 1;
    if (a.mirrors) mine.state = "said";
    else if (mine.tries >= 2) mine.state = "ok";
  }
}

function stageAction(s: GuideState, talk: Talk): Decision {
  const { people } = talk;
  const stage = s.stage as 1 | 2 | 3 | 4;
  const owing = s.owe.filter((id) => people.includes(id));
  const silent = owing.length ? owing : people.filter((id) => !s.heard[stage]?.includes(id));
  if (silent.length) return { action: TOPIC[stage], askId: fairPick(silent, talk) };

  if (stage === 2) {
    // Finish one exchange before starting the next.
    const said = people.find((id) => s.mirrors[id]?.state === "said" && people.includes(s.mirrors[id].about));
    if (said) return { action: "confirm", askId: s.mirrors[said].about, aboutId: said };
    const open = people.filter((id) => s.mirrors[id]?.state !== "ok");
    const id = open.find((x) => s.mirrors[x]?.state === "asked") ?? fairPick(open, talk)!;
    const about = s.mirrors[id]?.about && people.includes(s.mirrors[id].about) ? s.mirrors[id].about : people[(people.indexOf(id) + 1) % people.length];
    s.mirrors[id] = { about, tries: s.mirrors[id]?.tries ?? 0, state: "asked" };
    return { action: "mirror", askId: id, aboutId: about };
  }

  if (!s.optionsOffered) {
    s.optionsOffered = true;
    s.reacted = [];
    return { action: "options", askId: fairPick(people, talk) };
  }
  return { action: "react", askId: fairPick(people.filter((id) => !s.reacted.includes(id)), talk) };
}
