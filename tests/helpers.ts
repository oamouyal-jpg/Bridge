import { expect, request as newRequest, type APIRequestContext } from "@playwright/test";

const BASE = "http://localhost:3012";
export type Person = { name: string; id: string; headers: Record<string, string> };

/** One room, used through the same requests the site makes. Every room comes from its own address, so limits don't mix. */
export class TestRoom {
  people: Record<string, Person> = {};
  private constructor(public api: APIRequestContext, public id: string, public code: string) {}

  static async create(creator: string, opts: { max?: number; category?: string } = {}) {
    const ip = Array.from({ length: 4 }, () => Math.floor(Math.random() * 250) + 1).join(".");
    const api = await newRequest.newContext({ baseURL: BASE, extraHTTPHeaders: { "x-forwarded-for": ip } });
    const res = await api.post("/api/rooms", {
      data: { title: "About last weekend", displayName: creator, category: opts.category ?? "family", maxParticipants: opts.max },
    });
    expect(res.status(), await res.text()).toBeLessThan(300);
    const j = await res.json();
    const room = new TestRoom(api, j.room.id, j.room.inviteCode);
    room.seat(creator, j);
    return room;
  }

  /** Two people, both ready, conversation started. */
  static async started(a = "Dan", b = "Maya") {
    const room = await TestRoom.create(a);
    await room.join(b);
    await room.privateChat(a);
    await room.privateChat(b);
    expect((await room.post(a, "begin")).status).toBe(200);
    await room.waitForTurns(a, 1);
    return room;
  }

  private seat(name: string, j: { participant: { id: string }; token: string }) {
    this.people[name] = { name, id: j.participant.id, headers: { "x-bridge-token": j.token, "x-bridge-participant": j.participant.id } };
  }

  async tryJoin(name: string) {
    const res = await this.api.post(`/api/rooms/${this.code}/join`, { data: { displayName: name } });
    return { status: res.status(), json: await res.json() };
  }

  async join(name: string) {
    const { status, json } = await this.tryJoin(name);
    expect(status, JSON.stringify(json)).toBeLessThan(300);
    this.seat(name, json);
  }

  async post(who: string, path: string, data: object = {}, locale = "en") {
    const p = this.people[who];
    const res = await this.api.post(`/api/rooms/${this.id}/${path}`, {
      data: { participantId: p.id, ...data },
      headers: { ...p.headers, cookie: `bridge_locale=${locale}` },
    });
    return { status: res.status(), json: await res.json().catch(() => ({})) };
  }

  /** Everything the site sends to this person's browser. */
  async view(who: string) {
    const p = this.people[who];
    const res = await this.api.get(`/api/rooms/${this.id}?participantId=${p.id}`, { headers: p.headers });
    expect(res.status()).toBe(200);
    const text = await res.text();
    return { text, json: JSON.parse(text) };
  }

  async privateChat(who: string, mark = "") {
    await this.post(who, "intake/start");
    for (const n of ["first", "second", "third", "fourth"]) {
      const r = await this.post(who, "intake/respond", { message: `${mark || "My"} ${n} answer about the weekend and what I want.` });
      expect(r.status, JSON.stringify(r.json)).toBe(200);
      if ((await this.view(who)).json.me.intakeCompleted) return;
    }
    throw new Error(`${who} never finished the private chat`);
  }

  async preview(who: string, content: string, locale = "en") {
    return this.post(who, "message", { content, preview: true }, locale);
  }

  /** Preview, approve and send, then wait for Bridge's next question. */
  async send(who: string, content: string, locale = "en") {
    const p = await this.preview(who, content, locale);
    expect(p.json.phase, JSON.stringify(p.json)).toBe("preview");
    const { mediated, analysis, detectedIntent, escalationRisk } = p.json.preview;
    const s = await this.post(who, "message", { content, overrideMediated: mediated, proposedMediated: mediated, analysis, detectedIntent, escalationRisk, deliveryMode: "mediated" }, locale);
    expect(s.json.phase, JSON.stringify(s.json)).toBe("mediated");
    // Bridge has dealt with it, whether or not it spoke.
    await expect.poll(async () => (await this.view(who)).json.guide?.after).toBe(s.json.sharedMessage.id);
    return s.json.sharedMessage;
  }

  async waitForTurns(who: string, n: number) {
    await expect.poll(async () => (await this.view(who)).json.facilitatorTurns.length).toBeGreaterThanOrEqual(n);
  }

  /** From the start to the agreement points, with everyone heard on every stage. */
  async toAgreement() {
    const all = "ACCOUNT IMPACT NEED IDEA";
    await this.send("Dan", all);
    await this.send("Maya", all);
    for (let i = 0; i < 12 && !(await this.view("Dan")).json.points.length; i++) {
      const t = await this.lastTurn("Dan");
      const asked = Object.values(this.people).find((p) => p.id === t.addressedTo)!;
      await this.send(asked.name, t.move === "mirror" ? "MIRROR" : "fine words");
    }
    const { points } = (await this.view("Dan")).json;
    expect(points).toHaveLength(2);
    return points as { id: string; version: number; status: string }[];
  }

  answer(who: string, point: { id: string; version: number }, action: string, extra: object = {}) {
    return this.post(who, "points", { pointId: point.id, version: point.version, action, ...extra });
  }

  async lastTurn(who: string) {
    return (await this.view(who)).json.facilitatorTurns.at(-1);
  }
}

export async function aiLog(): Promise<{ sys: string; user: string }[]> {
  return (await fetch("http://localhost:3998/log")).json();
}
