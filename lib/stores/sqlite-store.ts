import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { Room } from "../types";
import type { RoomAggregate, BridgeStore } from "../store";
import { fromSerializable, toSerializable, type SerializableAggregate } from "./serialize";

/**
 * SQLite-backed store. One row per room; the full `RoomAggregate` is
 * JSON-serialized into the `data` column. `invite_code` is denormalized onto a
 * unique column so the join-by-code path stays a single indexed lookup instead
 * of a full table scan.
 *
 * Why this shape (blob-per-aggregate) instead of normalized tables:
 *   - We always load/save the whole aggregate — every API route mutates Maps
 *     in memory and then calls `saveRoomAggregate`. Splitting into 8 tables
 *     would force a transactional rewrite of every save site for zero perf
 *     gain at our volume (small N of rooms, bursty writes).
 *   - Schema evolves fast (new AI outputs, credits fields, etc). A JSON blob
 *     costs nothing to migrate; column-level migrations would be churn.
 *   - If this ever outgrows SQLite, we swap to Postgres and mirror this same
 *     shape into a `jsonb` column as a stepping stone.
 *
 * Uses Node's built-in `node:sqlite` (Node >= 22.13), so nothing native has
 * to compile on install.
 *
 * Concurrency: `node:sqlite` is synchronous. Writes are serialized by the
 * single-threaded Node event loop inside one process. We additionally enable
 * WAL mode so read queries don't block the writer.
 */

function openDb(path: string): DatabaseSync {
  const dir = dirname(path);
  if (!existsSync(dir)) {
    try {
      mkdirSync(dir, { recursive: true });
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === "EACCES" || code === "EPERM") {
        // On Render (and most managed hosts) `/var/...` is owned by root and
        // a web-service process can't create it. This almost always means the
        // persistent disk is not actually attached at the directory referenced
        // by BRIDGE_DB_PATH. Fail loudly with a fixable message instead of
        // leaking the raw errno.
        throw new Error(
          `[bridge] Cannot create SQLite directory "${dir}" (${code}). ` +
            `This usually means BRIDGE_DB_PATH points at a path your host has not mounted ` +
            `as a persistent disk. On Render: add a Disk with Mount Path "${dir}", then redeploy. ` +
            `Original error: ${(err as Error).message}`
        );
      }
      throw err;
    }
  }
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS rooms (
      room_id      TEXT PRIMARY KEY,
      invite_code  TEXT NOT NULL,
      data         TEXT NOT NULL,
      updated_at   INTEGER NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS rooms_invite_code_unique
      ON rooms(invite_code);
  `);
  return db;
}

function emptyAggregate(room: Room): RoomAggregate {
  return {
    room,
    participants: new Map(),
    intakeMessages: new Map(),
    intakeAssistantTurns: new Map(),
    profiles: new Map(),
    privateRawMessages: [],
    sharedMessages: [],
    insightsByParticipant: new Map(),
    credits: {
      resolution: 0,
      insightReport: 0,
      prepareConversation: 0,
    },
    additionalMessageAllowance: 0,
    resolutionOutputs: [],
  };
}

/**
 * Rooms currently in use by any request, so everyone works on the SAME object.
 * Requests hold a room across slow AI calls; with separate copies, two people
 * writing at once would overwrite each other on save. Weak references keep an
 * entry exactly as long as some request still holds the room. On globalThis
 * because Next can load this module more than once per process.
 * (Requires a single server process, which SQLite on one disk implies anyway.)
 */
const LIVE_KEY = "__bridge_live_rooms_v1__";
function liveRooms(): Map<string, WeakRef<RoomAggregate>> {
  const g = globalThis as unknown as Record<string, Map<string, WeakRef<RoomAggregate>> | undefined>;
  return (g[LIVE_KEY] ??= new Map());
}

export function createSqliteStore(dbPath: string): BridgeStore {
  const db = openDb(dbPath);
  const live = liveRooms();
  const deleteById = db.prepare("DELETE FROM rooms WHERE room_id = @room_id");

  function remember(agg: RoomAggregate): RoomAggregate {
    if (live.size > 500) {
      for (const [id, ref] of live) if (!ref.deref()) live.delete(id);
    }
    live.set(agg.room.id, new WeakRef(agg));
    return agg;
  }

  const selectById = db.prepare(
    "SELECT data FROM rooms WHERE room_id = @room_id"
  );
  const selectIdByCode = db.prepare(
    "SELECT room_id FROM rooms WHERE invite_code = @invite_code"
  );
  const codeExists = db.prepare(
    "SELECT 1 AS one FROM rooms WHERE invite_code = @invite_code"
  );
  const upsert = db.prepare(`
    INSERT INTO rooms (room_id, invite_code, data, updated_at)
    VALUES (@room_id, @invite_code, @data, @updated_at)
    ON CONFLICT(room_id) DO UPDATE SET
      invite_code = excluded.invite_code,
      data        = excluded.data,
      updated_at  = excluded.updated_at
  `);

  function readAggregate(roomId: string): RoomAggregate | undefined {
    const held = live.get(roomId)?.deref();
    if (held) return held;
    const row = selectById.get({ room_id: roomId }) as { data: string } | undefined;
    if (!row) return undefined;
    try {
      const parsed = JSON.parse(row.data) as SerializableAggregate;
      return remember(fromSerializable(parsed));
    } catch (err) {
      console.error("[sqlite-store] failed to parse aggregate", roomId, err);
      return undefined;
    }
  }

  function writeAggregate(agg: RoomAggregate): void {
    // A slow request may finish after the room was deleted; don't bring it back.
    if (agg.deleted) return;
    const payload = JSON.stringify(toSerializable(agg));
    upsert.run({
      room_id: agg.room.id,
      invite_code: agg.room.inviteCode.toLowerCase(),
      data: payload,
      updated_at: Date.now(),
    });
  }

  return {
    kind: "sqlite",

    getAggregate(roomId) {
      return readAggregate(roomId);
    },

    saveAggregate(agg) {
      writeAggregate(agg);
    },

    registerNewRoom(room) {
      const agg = remember(emptyAggregate(room));
      writeAggregate(agg);
      return agg;
    },

    deleteAggregate(roomId) {
      const held = live.get(roomId)?.deref();
      if (held) held.deleted = true;
      live.delete(roomId);
      deleteById.run({ room_id: roomId });
    },

    resolveRoomIdFromInviteCode(codeLower) {
      const row = selectIdByCode.get({ invite_code: codeLower }) as
        | { room_id: string }
        | undefined;
      return row?.room_id;
    },

    hasInviteCode(codeLower) {
      return Boolean(codeExists.get({ invite_code: codeLower }));
    },
  };
}
