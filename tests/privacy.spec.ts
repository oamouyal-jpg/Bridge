import { expect, test } from "@playwright/test";
import { quotesFeedback } from "../lib/learning/lessons";
import type { LearningEvent } from "../lib/learning/store";
import { aiLog, TestRoom } from "./helpers";

/**
 * Private chats, original drafts and ratings never reach another participant:
 * not on their screen, and not through anything the AI is told when it writes
 * something they will read.
 */
test("nothing private reaches the other person, on screen or through the AI", async () => {
  const r = await TestRoom.create("Dan");
  await r.join("Maya");
  await r.privateChat("Dan", "PRIVDAN");
  await r.privateChat("Maya", "PRIVMAYA");
  await r.post("Dan", "begin");
  await r.waitForTurns("Dan", 1);
  const first = await r.send("Dan", "RAWDAN you never listen");
  await r.send("Maya", "RAWMAYA you never listen");
  await r.send("Dan", "RAWDAN again");

  // Maya uses everything that produces text for her or for both.
  expect((await r.post("Maya", "feedback", { type: "message_rating", rating: "missed", messageId: first.id })).status).toBe(200);
  expect((await r.post("Maya", `messages/${first.id}/perspective`, { readerParticipantId: r.people.Maya.id })).status).toBe(200);
  expect((await r.post("Maya", "rewrite", { draft: "RAWMAYA draft", kind: "deeper" })).status).toBe(200);
  expect((await r.post("Maya", "generate-resolution", { type: "closure" })).status).toBe(200);
  expect((await r.post("Maya", "prepare-conversation", { kind: "final_message" })).status).toBe(200);
  expect((await r.post("Maya", "insight-report")).status).toBe(200);
  await r.post("Dan", "end", { action: "agree" });
  await r.post("Maya", "end", { action: "agree" });
  expect((await r.post("Maya", "feedback", { type: "session_rating", stars: 2, comment: "COMMENTMAYA" })).status).toBe(200);

  const dan = await r.view("Dan");
  const maya = await r.view("Maya");
  expect(dan.text).toContain("PRIVDAN");
  expect(maya.text).toContain("PRIVMAYA");
  expect(dan.text).not.toMatch(/PRIVMAYA|RAWMAYA|COMMENTMAYA|"missed"|"sessionStars"|"ratings"/);
  expect(maya.text).not.toMatch(/PRIVDAN|RAWDAN/);
  // What Bridge read into a draft (feelings, fears, intent) stays with its writer.
  for (const [v, me] of [[dan, "Dan"], [maya, "Maya"]] as const) {
    const theirs = v.json.sharedMessages.filter((m: { sourceParticipantId: string }) => m.sourceParticipantId !== r.people[me].id);
    expect(theirs.length).toBeGreaterThan(0);
    expect(JSON.stringify(theirs)).not.toContain("READING");
  }
  expect(dan.json.resolutionOutputs).toHaveLength(0);
  expect(maya.json.resolutionOutputs.length).toBeGreaterThan(0);

  // Someone without a seat gets nothing from the conversation.
  const outsider = await (await r.api.get(`/api/rooms/${r.id}`)).text();
  expect(outsider).not.toMatch(/PRIV|RAW|READING|I always miss|endRequest/);

  const log = await aiLog();
  const all = log.map((l) => ({ ...l, text: `${l.sys}\n${l.user}` })).filter((l) => /(PRIV|RAW)(DAN|MAYA)\b|COMMENTMAYA|I always miss|About last weekend/.test(l.text));
  expect(all.filter((l) => /(PRIV|RAW)DAN\b/.test(l.text) && /(PRIV|RAW|COMMENT)MAYA\b/.test(l.text))).toEqual([]);
  // Text both people read is written from the shared conversation only.
  for (const kind of [/^You are Bridge, the guide/, /session debrief/, /advanced insight report/, /perspective-bridging/, /safety signal analyzer/, /^You read a guided conversation/]) {
    const used = all.filter((l) => kind.test(l.sys));
    expect(used.length, String(kind)).toBeGreaterThan(0);
    expect(used.filter((l) => /(PRIV|RAW|COMMENT)(DAN|MAYA)\b|READING/.test(l.text)), String(kind)).toEqual([]);
  }
  // The rewrite the other person reads never sees the writer's private chat.
  const rewrites = all.filter((l) => /^You are an AI mediator/.test(l.sys));
  expect(rewrites.length).toBeGreaterThan(0);
  expect(rewrites.filter((l) => /PRIV(DAN|MAYA)\b/.test(l.text))).toEqual([]);
});

test("a person can't open or act as someone else", async () => {
  const r = await TestRoom.started();
  const { Dan, Maya } = r.people;
  const asMaya = await r.api.get(`/api/rooms/${r.id}?participantId=${Maya.id}`, { headers: Dan.headers });
  expect(await asMaya.text()).not.toContain("My first answer about the weekend and what I want.\",\"createdAt\":\"x");
  if (asMaya.status() === 200) expect((await asMaya.json()).me?.id).not.toBe(Maya.id);
  const forged = await r.api.post(`/api/rooms/${r.id}/end`, { data: { participantId: Maya.id, action: "agree" }, headers: { "x-bridge-participant": Maya.id } });
  expect(forged.status()).toBe(403);
});

test("what Bridge learns never carries someone's own words", () => {
  const events = [{ type: "session_rating", stars: 2, comment: "He hid the money from my sister" }] as unknown as LearningEvent[];
  expect(quotesFeedback("When someone hid the money from my family, ask first.", events)).toBe(true);
  expect(quotesFeedback("Keep the sender's request specific.", events)).toBe(false);
});
