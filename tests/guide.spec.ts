import { expect, test } from "@playwright/test";
import { decide, newGuide, NOTHING_NOTICED, type Assessment, type Talk } from "../lib/guide/decide";
import { aiLog, TestRoom } from "./helpers";

/** Plays messages through the rules alone, without a server or an AI. */
function play(people = ["dan", "maya"]) {
  const s = newGuide();
  const talk: Talk = { people, messages: [] };
  const opening = decide(s, talk, NOTHING_NOTICED);
  const heard: Record<string, number[]> = {};
  return {
    s,
    opening,
    say(by: string, topics: number[] = [], extra: Partial<Assessment> = {}, text = "a normal sentence with enough words") {
      talk.messages.push({ by, text });
      heard[by] = [...(heard[by] ?? []), ...topics];
      return decide(s, talk, { ...NOTHING_NOTICED, heard, ...extra });
    },
  };
}

test("each stage waits until both have been heard, and understanding is checked both ways", () => {
  const p = play();
  expect(p.opening).toMatchObject({ action: "account", askId: "dan" });
  // Dan says everything at once: Maya still gets her turn on what happened.
  expect(p.say("dan", [1, 2, 3, 4])).toMatchObject({ action: "account", askId: "maya" });
  expect(p.say("maya", [1])).toMatchObject({ action: "impact", askId: "maya", movedTo: 2 });
  const m = p.say("maya", [2]);
  expect(m).toMatchObject({ action: "mirror", askId: "dan", aboutId: "maya" });
  expect(p.say("dan", [], { mirrors: true })).toMatchObject({ action: "confirm", askId: "maya", aboutId: "dan" });
  // Maya corrects him: he tries once more, then she confirms.
  expect(p.say("maya", [], { corrects: true })).toMatchObject({ action: "mirror", askId: "dan" });
  expect(p.say("dan", [], { mirrors: true })).toMatchObject({ action: "confirm", askId: "maya" });
  expect(p.say("maya")).toMatchObject({ action: "mirror", askId: "maya", aboutId: "dan" });
  expect(p.say("maya", [], { mirrors: true })).toMatchObject({ action: "confirm", askId: "dan" });
  expect(p.say("dan")).toMatchObject({ action: "need", askId: "maya", movedTo: 3 });
  // Their own ideas come before any suggestion.
  expect(p.say("maya", [3])).toMatchObject({ action: "idea", askId: "maya", movedTo: 4 });
  expect(p.say("maya", [4])).toMatchObject({ action: "options" });
  expect(p.say("dan")).toMatchObject({ action: "react", askId: "maya" });
  expect(p.say("maya")).toMatchObject({ action: "draft", movedTo: 5 });
});

test("a clear yes to the other's idea goes straight to writing it down, but never past the earlier stages", () => {
  const p = play();
  p.say("dan", [1, 2, 3, 4]);
  // An early yes doesn't skip what happened or how it felt.
  expect(p.say("maya", [], { accepts: true }).action).toBe("account");
  expect(p.s.stage).toBe(1);
  p.say("maya", [1, 2, 3]);
  let last = p.say("dan", [], { mirrors: true });
  for (let i = 0; i < 6 && last.action !== "draft"; i++) last = p.say(last.askId!, [], { mirrors: last.action === "mirror" });
  expect(last.action).toBe("draft");
  expect(p.s.optionsOffered).toBeUndefined();
});

test("one-word answers get easier questions and don't stop the conversation", () => {
  const p = play();
  p.say("dan", [1, 2, 3, 4]);
  let d = p.say("maya", [], {}, "dunno");
  expect(d).toMatchObject({ action: "account", askId: "maya", easy: true });
  const asked: string[] = [];
  for (let i = 0; i < 25 && d.action !== "draft"; i++) {
    asked.push(d.askId!);
    d = p.say(d.askId!, [], {}, d.askId === "maya" ? "fine" : "a normal sentence with enough words");
  }
  expect(d.action).toBe("draft");
  expect(new Set(asked).size).toBe(2);
});

test("a repeated argument, heat and vague promises each get their own response, without piling up", () => {
  const p = play();
  p.say("dan", [1]);
  expect(p.say("dan", [], { repeats: true }).action).not.toBe("loop");
  expect(p.say("dan", [], { repeats: true })).toMatchObject({ action: "loop", askId: "dan" });
  expect(p.say("maya", [], { heat: 3 })).toMatchObject({ action: "slow", askId: "maya" });
  // Still angry: the conversation goes on instead of the same remark again.
  expect(p.say("maya", [], { heat: 3 }).action).not.toBe("slow");
  const q = play();
  q.s.stage = 4;
  expect(q.say("dan", [4], { vague: true })).toMatchObject({ action: "specific", askId: "dan" });
  expect(play().say("dan", [], { wantsPause: true })).toMatchObject({ action: "pause" });
});

test("something new later on sends the room back, and the others can answer it", () => {
  const p = play();
  for (const n of [1, 2, 3]) p.s.heard[n] = ["dan", "maya"];
  p.s.stage = 4;
  expect(p.say("dan", [], { backTo: 1 })).toMatchObject({ action: "account", askId: "maya", wentBack: true });
  expect(p.s.stage).toBe(1);
  p.s.mirrors = { dan: { about: "maya", tries: 1, state: "ok" }, maya: { about: "dan", tries: 1, state: "ok" } };
  p.say("maya", [1]);
  expect(p.s.stage).toBe(4);
});

test("Bridge doesn't talk over someone who still owes an answer, and turns stay balanced in a group", () => {
  const p = play(["dan", "maya", "noa"]);
  expect(p.say("dan", [1]).askId).not.toBe("dan");
  const asked = p.s.asked!.id;
  expect(p.say("dan").action).toBe("quiet");
  expect(p.s.asked!.id).toBe(asked);
  const other = asked === "maya" ? "noa" : "maya";
  expect(p.say(asked, [1])).toMatchObject({ action: "account", askId: other });
});

test("agreement: private answers, edits need everyone again, only accepted points are final", async () => {
  test.setTimeout(90_000);
  const r = await TestRoom.started();
  const [a, b] = await r.toAgreement();
  let dan = (await r.view("Dan")).json;
  expect(dan.guide.stage).toBe(5);
  // Suggestions were offered, and marked as such, only after both gave their own idea.
  const moves = dan.facilitatorTurns.map((t: { move: string }) => t.move);
  expect(dan.facilitatorTurns[moves.indexOf("options")].options).toHaveLength(2);
  expect(moves.indexOf("options")).toBeGreaterThan(moves.lastIndexOf("mirror"));

  expect((await r.answer("Dan", a, "accept")).status).toBe(200);
  await r.answer("Dan", b, "decline");
  let maya = (await r.view("Maya")).json;
  // Maya can't tell that Dan has answered, let alone what.
  for (const p of maya.points) expect(p).toMatchObject({ status: "waiting" });
  expect(JSON.stringify(maya.points)).not.toContain(r.people.Dan.id);
  expect(maya.points[0].myAnswer).toBeUndefined();

  await r.answer("Maya", a, "accept");
  await r.answer("Maya", b, "accept");
  maya = (await r.view("Maya")).json;
  expect(maya.points.map((p: { status: string }) => p.status)).toEqual(["final", "open"]);
  await expect.poll(async () => (await r.lastTurn("Maya")).move).toBe("open_point");

  // New wording: insults are refused, vague words get a question first, and everyone answers again.
  expect((await r.answer("Maya", b, "edit", { text: "Dan stops being an idiot" })).json.problem).toBe("hostile");
  expect((await r.answer("Maya", b, "edit", { text: "Dan is nicer" })).json.problem).toBe("vague");
  expect((await r.answer("Maya", b, "edit", { text: "Dan books dinner every second Friday" })).json.ok).toBe(true);
  expect((await r.answer("Dan", b, "accept")).json.code).toBe("CHANGED");
  dan = (await r.view("Dan")).json;
  expect(dan.points[1]).toMatchObject({ status: "waiting", changed: true, text: "Dan books dinner every second Friday" });

  // They finish with one point open: the summary says so and claims nothing else.
  await r.post("Dan", "end", { action: "agree" });
  await r.post("Maya", "end", { action: "agree" });
  const { debrief } = (await r.view("Maya")).json;
  expect(debrief.agreed).toEqual(["Dan cooks dinner on Mondays, starting this week (They pick another evening)"]);
  expect(debrief.stillOpen).toContain("Dan books dinner every second Friday");
  expect(JSON.stringify(debrief)).not.toContain("INVENTED");
  expect(debrief.bestNextStep).toBeTruthy();

  // Check-in: each point, privately; what didn't happen can be reopened.
  expect((await r.post("Dan", "feedback", { type: "point_check", pointId: b.id, happened: "yes" })).status).toBe(400);
  expect((await r.post("Dan", "feedback", { type: "point_check", pointId: a.id, happened: "no" })).json.myFeedback.points[a.id]).toBe("no");
  expect((await r.view("Maya")).json.myFeedback.points).toBeUndefined();
  expect((await r.post("Dan", "reopen", { pointIds: [a.id] })).status).toBe(200);
  maya = (await r.view("Maya")).json;
  expect(maya.room.status).toBe("active");
  expect(maya.points[0].status).toBe("waiting");
  await expect.poll(async () => (await r.lastTurn("Maya")).text).toContain("Dan cooks dinner on Mondays");
});

test("the AI is never told who accepted or declined", async () => {
  const r = await TestRoom.started();
  const [a, b] = await r.toAgreement();
  await r.answer("Dan", a, "accept");
  await r.answer("Maya", a, "accept");
  await r.answer("Dan", b, "decline");
  await r.answer("Maya", b, "accept");
  await expect.poll(async () => (await r.lastTurn("Maya")).move).toBe("open_point");
  expect((await aiLog()).filter((l) => /"choice"|"decline"|Dan (declined|said no)/.test(l.user))).toEqual([]);
});

test("signs of fear: steering stops, only that person is offered support, and nothing on the other screen changes", async () => {
  const r = await TestRoom.started();
  await r.send("Dan", "ACCOUNT IMPACT NEED IDEA");
  const before = (await r.view("Dan")).json;
  await r.send("Maya", "FEAR ACCOUNT IMPACT NEED IDEA ACCEPTS");
  const maya = (await r.view("Maya")).json;
  expect(maya.mySafetySupport).toBe(true);
  for (let i = 0; i < 3; i++) {
    await r.send("Dan", "ACCOUNT IMPACT NEED IDEA ACCEPTS");
    await r.send("Maya", "ACCOUNT IMPACT NEED IDEA ACCEPTS");
  }
  const dan = await r.view("Dan");
  expect(dan.json.mySafetySupport).toBe(false);
  expect(dan.json.guide.stage).toBe(before.guide.stage);
  expect(dan.json.points).toEqual([]);
  expect(dan.json.riskLevel).toBeUndefined();
  expect(dan.text).not.toMatch(/"hold"|steeringStopped|safetyByParticipant|unsafe/i);
  // They can still finish; nothing is called agreed.
  await r.post("Dan", "end", { action: "agree" });
  await r.post("Maya", "end", { action: "agree" });
  const { debrief } = (await r.view("Dan")).json;
  expect(debrief.agreed).toEqual([]);
  expect(debrief.stillOpen).toEqual([]);
  // Written without the AI, and without a word about what either of them wants.
  expect(debrief.coreStruggle + debrief.whatEachSideNeeds.join()).toBe("");
  expect(debrief.bestNextStep).toContain("Nobody has to settle anything today");
});

test("with three people, two of them agreeing is not enough", () => {
  const p = play(["dan", "maya", "noa"]);
  for (const n of [1, 2, 3, 4]) p.s.heard[n] = ["dan", "maya", "noa"];
  p.s.stage = 4;
  expect(p.say("dan", [], { accepts: true }).action).toBe("options");
  expect(p.say("maya", [], { accepts: true }).action).toBe("react");
  expect(p.say("dan", [], { accepts: true }).action).not.toBe("draft");
  expect(p.say("noa").action).toBe("draft");
});

test("a heated draft offers a break to its writer only, and only privately", async () => {
  const r = await TestRoom.started();
  await r.send("Dan", "BOILING one");
  expect((await r.preview("Dan", "BOILING two")).json.warnings.map((w: { title: string }) => w.title)).toContain("It's okay to pause");
  const maya = await r.view("Maya");
  expect(maya.text).not.toMatch(/escalationRisk|okay to pause/);
});

test("fear that shows up after the points were written: nothing new becomes final", async () => {
  const r = await TestRoom.started();
  const [a, b] = await r.toAgreement();
  await r.answer("Dan", a, "accept");
  await r.answer("Maya", a, "accept");
  await r.send("Maya", "FEAR");
  await r.answer("Dan", b, "accept");
  await r.answer("Maya", b, "accept");
  const dan = (await r.view("Dan")).json;
  expect(dan.points.map((p: { status: string }) => p.status)).toEqual(["final", "waiting"]);
});
