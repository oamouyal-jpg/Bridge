import type { FollowUpOutcome, MessageRating } from "../types";

/**
 * Cross-room learning log. Every signal about how well Bridge's rewording
 * worked lands here, and `lessons.ts` periodically distills it into short,
 * general guidelines the mediator follows.
 *
 * Privacy: we store only what Bridge proposed and what was finally shared
 * (both meant for the other person's eyes anyway) — never the private draft
 * or intake answers. Events carry the room id for de-duplication and
 * auditing; nothing here is ever shown to another participant.
 */

export type RewriteOutcome = "accepted" | "edited" | "original" | "discarded";

export type LearningEventInput =
  | {
      type: "rewrite";
      outcome: RewriteOutcome;
      /** What Bridge proposed. */
      proposed: string;
      /** What was actually shared, when the sender edited the proposal. */
      final?: string;
      mode?: string;
      locale?: string;
      category?: string;
    }
  | { type: "message_rating"; rating: MessageRating; text: string; deliveryMode?: string }
  | { type: "session_rating"; stars: number; comment?: string }
  | { type: "follow_up"; outcome: FollowUpOutcome; note?: string };

export type LearningEvent = LearningEventInput & {
  id: number;
  at: string;
  roomId: string;
  /** Which version of the learned guidelines was live when this happened. */
  lessonsVersion: number;
};

export type LessonsVersion = {
  version: number;
  lessons: string[];
  notes?: string;
  updatedAt: string;
  /** Highest event id the distiller had seen when producing this version. */
  basedOnEventId: number;
};

export type LessonsState = LessonsVersion & {
  history: LessonsVersion[];
};

export interface LearningStore {
  add(roomId: string, e: LearningEventInput, lessonsVersion: number): LearningEvent;
  recent(limit: number): LearningEvent[];
  lastId(): number;
  deleteRoom(roomId: string): void;
  getState(): LessonsState | undefined;
  setState(s: LessonsState): void;
}

const MAX_TEXT = 1200;

function clip(e: LearningEventInput): LearningEventInput {
  const c = (s: string | undefined) => (s === undefined ? undefined : s.slice(0, MAX_TEXT));
  switch (e.type) {
    case "rewrite":
      return { ...e, proposed: c(e.proposed)!, final: c(e.final) };
    case "message_rating":
      return { ...e, text: c(e.text)! };
    case "session_rating":
      return { ...e, comment: c(e.comment) };
    case "follow_up":
      return { ...e, note: c(e.note) };
  }
}

function createMemoryLearningStore(): LearningStore {
  const KEY = "__bridge_learning_v1__";
  const g = globalThis as unknown as Record<string, { events: LearningEvent[]; state?: LessonsState } | undefined>;
  if (!g[KEY]) g[KEY] = { events: [] };
  const mem = g[KEY]!;
  return {
    add(roomId, e, lessonsVersion) {
      const ev = { ...clip(e), id: (mem.events.at(-1)?.id ?? 0) + 1, at: new Date().toISOString(), roomId, lessonsVersion } as LearningEvent;
      mem.events.push(ev);
      if (mem.events.length > 5000) mem.events.splice(0, mem.events.length - 5000);
      return ev;
    },
    recent(limit) {
      return mem.events.slice(-limit);
    },
    lastId() {
      return mem.events.at(-1)?.id ?? 0;
    },
    deleteRoom(roomId) {
      mem.events = mem.events.filter((e) => e.roomId !== roomId);
    },
    getState() {
      return mem.state;
    },
    setState(s) {
      mem.state = s;
    },
  };
}

function createSqliteLearningStore(dbPath: string): LearningStore {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require("node:sqlite") as typeof import("node:sqlite");
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS learning_events (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id   TEXT NOT NULL,
      type      TEXT NOT NULL,
      at        TEXT NOT NULL,
      version   INTEGER NOT NULL,
      data      TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS learning_state (
      key   TEXT PRIMARY KEY,
      data  TEXT NOT NULL
    );
  `);
  const insert = db.prepare(
    "INSERT INTO learning_events (room_id, type, at, version, data) VALUES (@room_id, @type, @at, @version, @data)"
  );
  const selectRecent = db.prepare(
    "SELECT id, room_id, at, version, data FROM learning_events ORDER BY id DESC LIMIT @limit"
  );
  const deleteForRoom = db.prepare("DELETE FROM learning_events WHERE room_id = ?");
  const selectLast = db.prepare("SELECT MAX(id) AS id FROM learning_events");
  const selectState = db.prepare("SELECT data FROM learning_state WHERE key = 'lessons'");
  const upsertState = db.prepare(
    "INSERT INTO learning_state (key, data) VALUES ('lessons', @data) ON CONFLICT(key) DO UPDATE SET data = excluded.data"
  );

  return {
    add(roomId, e, lessonsVersion) {
      const clipped = clip(e);
      const at = new Date().toISOString();
      const r = insert.run({ room_id: roomId, type: clipped.type, at, version: lessonsVersion, data: JSON.stringify(clipped) });
      return { ...clipped, id: Number(r.lastInsertRowid), at, roomId, lessonsVersion } as LearningEvent;
    },
    recent(limit) {
      const rows = selectRecent.all({ limit }) as { id: number; room_id: string; at: string; version: number; data: string }[];
      return rows
        .reverse()
        .map((r) => ({ ...(JSON.parse(r.data) as LearningEventInput), id: r.id, at: r.at, roomId: r.room_id, lessonsVersion: r.version }) as LearningEvent);
    },
    lastId() {
      return Number((selectLast.get() as { id: number | null } | undefined)?.id ?? 0);
    },
    deleteRoom(roomId) {
      deleteForRoom.run(roomId);
    },
    getState() {
      const row = selectState.get() as { data: string } | undefined;
      return row ? (JSON.parse(row.data) as LessonsState) : undefined;
    },
    setState(s) {
      upsertState.run({ data: JSON.stringify(s) });
    },
  };
}

export function deleteLearningEventsForRoom(roomId: string): void {
  learningStore().deleteRoom(roomId);
}

let active: LearningStore | null = null;

export function learningStore(): LearningStore {
  if (active) return active;
  const dbPath = process.env.BRIDGE_DB_PATH?.trim();
  if (dbPath) {
    try {
      active = createSqliteLearningStore(dbPath);
      return active;
    } catch (err) {
      console.error("[bridge] learning store: SQLite unavailable, using memory", err);
    }
  }
  active = createMemoryLearningStore();
  return active;
}
