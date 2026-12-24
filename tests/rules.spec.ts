import { expect, test } from "@playwright/test";
import { TestRoom } from "./helpers";

for (const category of ["relationship", "family", "friendship", "workplace", "other"]) {
  test(`${category}: starts only with two people who finished their private chats`, async () => {
    const r = await TestRoom.create("Dan", { category });
    expect((await r.view("Dan")).json.room.maxParticipants).toBe(2);
    expect((await r.post("Dan", "begin")).status).toBeGreaterThanOrEqual(400);
    await r.privateChat("Dan");
    let b = await r.post("Dan", "begin");
    expect([b.status, b.json.code]).toEqual([400, "NOT_ENOUGH_PEOPLE"]);
    await r.join("Maya");
    b = await r.post("Dan", "begin");
    expect([b.status, b.json.code]).toEqual([400, "NOT_ENOUGH_PEOPLE"]);
    expect((await r.post("Dan", "message", { content: "hello", preview: true })).status).toBe(400);
    await r.privateChat("Maya");
    expect((await r.post("Maya", "begin")).status).toBe(200);
  });
}

test("bigger room: the creator starts with two ready, and a late joiner gets a private chat", async () => {
  const r = await TestRoom.create("Dan", { max: 4 });
  await r.join("Maya");
  await r.privateChat("Dan");
  await r.privateChat("Maya");
  const no = await r.post("Maya", "begin");
  expect([no.status, no.json.code]).toEqual([403, "NOT_HOST"]);
  expect((await r.view("Maya")).json.canBegin).toBe(false);
  expect((await r.view("Dan")).json.canBegin).toBe(true);
  expect((await r.post("Dan", "begin")).status).toBe(200);

  await r.join("Noa");
  expect((await r.view("Dan")).json.room.status).toBe("active");
  expect((await r.preview("Noa", "hello")).status).toBe(400);
  await r.privateChat("Noa");
  expect((await r.view("Dan")).json.room.status).toBe("active");
  expect((await r.preview("Noa", "hello")).json.phase).toBe("preview");
});

test("finishing needs everyone still here; declining keeps the talk going", async () => {
  const r = await TestRoom.started();
  await r.send("Dan", "one");
  await r.send("Maya", "two");
  expect((await r.post("Dan", "end", { action: "agree" })).json.ended).toBe(false);
  await r.post("Maya", "end", { action: "decline" });
  let v = (await r.view("Dan")).json;
  expect(v.room.status).toBe("active");
  expect(v.room.endRequest.declinedBy).toBe(r.people.Maya.id);
  // Asking twice yourself doesn't count as two people.
  await r.post("Dan", "end", { action: "agree" });
  expect((await r.post("Dan", "end", { action: "agree" })).json.ended).toBe(false);
  expect((await r.post("Maya", "end", { action: "agree" })).json.ended).toBe(true);
  v = (await r.view("Dan")).json;
  // Nobody accepted any points, so nothing is called agreed.
  expect(v.debrief.agreed).toEqual([]);
  expect(v.debrief.stillOpen).toHaveLength(1);

  // A finished room stays finished.
  const late = await r.tryJoin("Noa");
  expect(late.status).toBeGreaterThanOrEqual(400);
  expect((await r.view("Dan")).json.room.status).toBe("completed");
});

test("joining a finished room with free seats is refused and doesn't reopen it", async () => {
  const r = await TestRoom.create("Dan", { max: 4 });
  await r.join("Maya");
  await r.privateChat("Dan");
  await r.privateChat("Maya");
  await r.post("Dan", "begin");
  await r.post("Dan", "end", { action: "agree" });
  await r.post("Maya", "end", { action: "agree" });
  const late = await r.tryJoin("Noa");
  expect([late.status, late.json.code]).toEqual([409, "ENDED"]);
  expect((await r.view("Dan")).json.room.status).toBe("completed");
});

test("anyone can leave at once, come back, and the one who stays can finish alone", async () => {
  const r = await TestRoom.started();
  await r.send("Dan", "one");
  expect((await r.post("Maya", "leave")).status).toBe(200);
  expect((await r.view("Dan")).json.others[0].left).toBe(true);
  expect((await r.preview("Dan", "hello?")).status).toBe(409);
  expect((await r.preview("Maya", "hello?")).status).toBe(403);
  await r.post("Maya", "leave", { back: true });
  expect((await r.preview("Dan", "hello")).json.phase).toBe("preview");
  await r.post("Maya", "leave");
  expect((await r.post("Dan", "end", { action: "agree" })).json.ended).toBe(true);
});

test("no two-sided summary or report unless two people wrote", async () => {
  const r = await TestRoom.started();
  await r.send("Dan", "one");
  await r.send("Dan", "two");
  const rep = await r.post("Dan", "insight-report");
  expect([rep.status, rep.json.code]).toEqual([400, "NEED_TWO_WRITERS"]);
  await r.post("Dan", "end", { action: "agree" });
  await r.post("Maya", "end", { action: "agree" });
  const { debrief } = (await r.view("Maya")).json;
  expect(debrief.oneSided).toBe(true);
  expect(debrief.whatEachSideNeeds).toEqual([]);
  expect(debrief.coreStruggle).toBe("");
});

test("questions go to the right person, by name", async () => {
  const r = await TestRoom.started();
  await r.send("Dan", "one");
  let t = await r.lastTurn("Dan");
  expect(t.addressedTo).toBe(r.people.Maya.id);
  expect(t.text).toContain("Maya");
  // The AI words a question to the wrong person: it is thrown away and the right one is asked.
  await r.send("Maya", "MIXEDUP");
  t = await r.lastTurn("Dan");
  expect(t.text.startsWith(r.people.Dan.id === t.addressedTo ? "Dan," : "Maya,")).toBe(true);
  expect(t.text).not.toContain("Saturday");
  // "Can the other person share...": thrown away, a clear question is asked instead, in the room's language.
  await r.send(t.addressedTo === r.people.Dan.id ? "Dan" : "Maya", "WRONGPERSON", "he");
  t = await r.lastTurn("Dan");
  expect(t.text).toMatch(/^(Dan|Maya), .*[א-ת]/);
});

test("amounts stay as written, and warnings are only about the rewritten text", async () => {
  const r = await TestRoom.started();
  const a = (await r.preview("Dan", "you idiot, you spent 4000 on it")).json;
  expect(a.preview.mediated).toContain("4000");
  expect(a.preview.mediated).not.toContain("$");
  expect(a.warnings.map((w: { title: string }) => w.title)).toEqual(["A big word"]);
});

test("words typed over the rewrite are checked for safety too", async () => {
  const r = await TestRoom.started();
  const s = await r.post("Dan", "message", { content: "fine words", overrideMediated: "UNSAFEWORDS", deliveryMode: "mediated_edited" });
  expect([s.json.ok, s.json.phase]).toEqual([false, "safety"]);
  expect((await r.view("Maya")).json.sharedMessages).toHaveLength(0);
});
