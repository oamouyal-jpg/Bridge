import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { RoomAggregate } from "./store";

/**
 * Email accounts with passwordless sign-in.
 *
 * Sign-in: we email a one-time link (token stored only as a SHA-256 hash,
 * valid 24 hours, single use). Confirming it sets an HMAC-signed,
 * httpOnly session cookie. No passwords are ever stored.
 *
 * Rooms: a participant can be linked to an account (`Participant.accountId`).
 * A signed-in account may then act as that participant from any device —
 * see `isAuthorizedParticipant` in participant-auth.ts. Linking is one-way:
 * a participant linked to one account can't be moved to another.
 */

export const SESSION_COOKIE = "bridge_account";
/** Renewed on every visit (see /api/auth/me), so regular users stay signed in. */
const SESSION_DAYS = 90;
/** Anyone who can read the inbox can request a new link anyway, so a day costs little. */
const LINK_MINUTES = 24 * 60;

export type Account = {
  id: string;
  email: string;
  createdAt: string;
  /** Language for emails, from the last sign-in. */
  locale?: string;
  /** True when the person turned email reminders off. */
  remindersOff?: boolean;
};
export type AccountRoom = { roomId: string; participantId: string; linkedAt: string };

interface AccountStore {
  findByEmail(email: string): Account | undefined;
  findById(id: string): Account | undefined;
  create(email: string): Account;
  saveLoginToken(hash: string, email: string, expiresAt: number): void;
  /** Atomically marks the token used; returns its email if it was valid. */
  consumeLoginToken(hash: string, now: number): string | undefined;
  linkRoom(accountId: string, roomId: string, participantId: string): void;
  rooms(accountId: string): AccountRoom[];
  update(accountId: string, patch: { locale?: string; remindersOff?: boolean }): void;
  /** Remove the account, its sign-in links and its list of rooms. */
  remove(accountId: string): void;
  /** Every saved seat, for the reminder sweep. */
  allLinks(): (AccountRoom & { accountId: string })[];
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const newId = () => `a_${randomBytes(9).toString("base64url")}`;

function memoryStore(): AccountStore {
  const KEY = "__bridge_accounts_v1__";
  type State = {
    accounts: Map<string, Account>;
    tokens: Map<string, { email: string; expiresAt: number; used: boolean }>;
    rooms: Map<string, AccountRoom[]>;
  };
  const g = globalThis as unknown as Record<string, State | undefined>;
  g[KEY] ??= { accounts: new Map(), tokens: new Map(), rooms: new Map() };
  const s = g[KEY]!;
  return {
    findByEmail: (email) => [...s.accounts.values()].find((a) => a.email === email),
    findById: (id) => s.accounts.get(id),
    create(email) {
      const a = { id: newId(), email, createdAt: new Date().toISOString() };
      s.accounts.set(a.id, a);
      return a;
    },
    saveLoginToken: (hash, email, expiresAt) => void s.tokens.set(hash, { email, expiresAt, used: false }),
    consumeLoginToken(hash, now) {
      const t = s.tokens.get(hash);
      if (!t || t.used || t.expiresAt < now) return undefined;
      t.used = true;
      return t.email;
    },
    linkRoom(accountId, roomId, participantId) {
      const list = s.rooms.get(accountId) ?? [];
      if (!list.some((r) => r.participantId === participantId)) {
        list.push({ roomId, participantId, linkedAt: new Date().toISOString() });
      }
      s.rooms.set(accountId, list);
    },
    rooms: (accountId) => s.rooms.get(accountId) ?? [],
    update(accountId, patch) {
      const a = s.accounts.get(accountId);
      if (a) s.accounts.set(accountId, { ...a, ...patch });
    },
    remove(accountId) {
      const a = s.accounts.get(accountId);
      for (const [h, t] of s.tokens) if (t.email === a?.email) s.tokens.delete(h);
      s.accounts.delete(accountId);
      s.rooms.delete(accountId);
    },
    allLinks: () => [...s.rooms.entries()].flatMap(([accountId, list]) => list.map((r) => ({ ...r, accountId }))),
  };
}

function sqliteStore(dbPath: string): AccountStore {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require("node:sqlite") as typeof import("node:sqlite");
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS accounts (
      id          TEXT PRIMARY KEY,
      email       TEXT NOT NULL UNIQUE,
      created_at  TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS login_tokens (
      hash        TEXT PRIMARY KEY,
      email       TEXT NOT NULL,
      expires_at  INTEGER NOT NULL,
      used        INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS account_rooms (
      account_id      TEXT NOT NULL,
      room_id         TEXT NOT NULL,
      participant_id  TEXT NOT NULL,
      linked_at       TEXT NOT NULL,
      PRIMARY KEY (account_id, participant_id)
    );
  `);
  for (const col of ["locale TEXT", "reminders_off INTEGER NOT NULL DEFAULT 0"]) {
    try {
      db.exec(`ALTER TABLE accounts ADD COLUMN ${col}`);
    } catch {
      /* column already exists */
    }
  }
  const cols = "id, email, created_at, locale, reminders_off";
  const byEmail = db.prepare(`SELECT ${cols} FROM accounts WHERE email = ?`);
  const byId = db.prepare(`SELECT ${cols} FROM accounts WHERE id = ?`);
  const setLocale = db.prepare("UPDATE accounts SET locale = ? WHERE id = ?");
  const setReminders = db.prepare("UPDATE accounts SET reminders_off = ? WHERE id = ?");
  const everyLink = db.prepare("SELECT account_id, room_id, participant_id, linked_at FROM account_rooms");
  const insertAccount = db.prepare("INSERT INTO accounts (id, email, created_at) VALUES (?, ?, ?)");
  const insertToken = db.prepare("INSERT INTO login_tokens (hash, email, expires_at) VALUES (?, ?, ?)");
  const useToken = db.prepare(
    "UPDATE login_tokens SET used = 1 WHERE hash = ? AND used = 0 AND expires_at >= ? RETURNING email"
  );
  const purge = db.prepare("DELETE FROM login_tokens WHERE expires_at < ?");
  const link = db.prepare(
    "INSERT OR IGNORE INTO account_rooms (account_id, room_id, participant_id, linked_at) VALUES (?, ?, ?, ?)"
  );
  const listRooms = db.prepare(
    "SELECT room_id, participant_id, linked_at FROM account_rooms WHERE account_id = ? ORDER BY linked_at DESC"
  );
  type Row = { id: string; email: string; created_at: string; locale: string | null; reminders_off: number };
  const toAccount = (r: Row | undefined): Account | undefined =>
    r
      ? { id: r.id, email: r.email, createdAt: r.created_at, locale: r.locale ?? undefined, remindersOff: r.reminders_off === 1 }
      : undefined;
  return {
    findByEmail: (email) => toAccount(byEmail.get(email) as Row | undefined),
    findById: (id) => toAccount(byId.get(id) as Row | undefined),
    create(email) {
      const a = { id: newId(), email, createdAt: new Date().toISOString() };
      insertAccount.run(a.id, a.email, a.createdAt);
      return a;
    },
    saveLoginToken(hash, email, expiresAt) {
      purge.run(Date.now() - 86_400_000);
      insertToken.run(hash, email, expiresAt);
    },
    consumeLoginToken(hash, now) {
      const row = useToken.get(hash, now) as { email: string } | undefined;
      return row?.email;
    },
    linkRoom: (accountId, roomId, participantId) => void link.run(accountId, roomId, participantId, new Date().toISOString()),
    rooms: (accountId) =>
      (listRooms.all(accountId) as { room_id: string; participant_id: string; linked_at: string }[]).map((r) => ({
        roomId: r.room_id,
        participantId: r.participant_id,
        linkedAt: r.linked_at,
      })),
    update(accountId, patch) {
      if (patch.locale !== undefined) setLocale.run(patch.locale, accountId);
      if (patch.remindersOff !== undefined) setReminders.run(patch.remindersOff ? 1 : 0, accountId);
    },
    remove(accountId) {
      const a = byId.get(accountId) as Row | undefined;
      if (a) db.prepare("DELETE FROM login_tokens WHERE email = ?").run(a.email);
      db.prepare("DELETE FROM account_rooms WHERE account_id = ?").run(accountId);
      db.prepare("DELETE FROM accounts WHERE id = ?").run(accountId);
    },
    allLinks: () =>
      (everyLink.all() as { account_id: string; room_id: string; participant_id: string; linked_at: string }[]).map((r) => ({
        accountId: r.account_id,
        roomId: r.room_id,
        participantId: r.participant_id,
        linkedAt: r.linked_at,
      })),
  };
}

let active: AccountStore | null = null;
function store(): AccountStore {
  if (active) return active;
  const dbPath = process.env.BRIDGE_DB_PATH?.trim();
  if (dbPath) {
    try {
      active = sqliteStore(dbPath);
      return active;
    } catch (err) {
      console.error("[bridge] accounts: SQLite unavailable, using memory", err);
    }
  }
  active = memoryStore();
  return active;
}

// ---------- Email + login links ----------

export function normalizeEmail(raw: unknown): string | undefined {
  const e = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : undefined;
}

/** Create a single-use sign-in token for `email`; returns the raw token to put in the link. */
export function createLoginToken(email: string): string {
  const token = randomBytes(32).toString("base64url");
  store().saveLoginToken(sha(token), email, Date.now() + LINK_MINUTES * 60_000);
  return token;
}

/** Consume a sign-in token. Creates the account on first sign-in. */
export function redeemLoginToken(token: string): Account | undefined {
  if (!token || token.length > 200) return undefined;
  const email = store().consumeLoginToken(sha(token), Date.now());
  if (!email) return undefined;
  return store().findByEmail(email) ?? store().create(email);
}

// ---------- Session cookie ----------

let devSecret: string | undefined;
function secret(): string {
  const s = process.env.BRIDGE_SESSION_SECRET?.trim();
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") {
    throw new Error("BRIDGE_SESSION_SECRET (32+ characters) must be set to use sign-in.");
  }
  // Dev only: a per-process secret (sign-ins reset when the server restarts).
  devSecret ??= randomBytes(32).toString("hex");
  return devSecret;
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export function sessionCookieValue(accountId: string): { value: string; maxAge: number } {
  const maxAge = SESSION_DAYS * 86_400;
  const payload = Buffer.from(JSON.stringify({ a: accountId, e: Date.now() + maxAge * 1000 })).toString("base64url");
  return { value: `${payload}.${sign(payload)}`, maxAge };
}

/** Options for the sign-in cookie. */
export function sessionCookie(accountId: string) {
  const { value, maxAge } = sessionCookieValue(accountId);
  return {
    name: SESSION_COOKIE,
    value,
    maxAge,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
}

function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return undefined;
}

/** The signed-in account for this request, if any. */
export function currentAccount(request: Request): Account | undefined {
  const raw = readCookie(request, SESSION_COOKIE);
  if (!raw) return undefined;
  const [payload, sig] = raw.split(".");
  if (!payload || !sig) return undefined;
  try {
    const expected = Buffer.from(sign(payload));
    const given = Buffer.from(sig);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return undefined;
    const { a, e } = JSON.parse(Buffer.from(payload, "base64url").toString()) as { a?: string; e?: number };
    if (!a || !e || e < Date.now()) return undefined;
    return store().findById(a);
  } catch {
    return undefined;
  }
}

// ---------- Rooms ----------

/**
 * Link a participant to an account. Returns false if the participant already
 * belongs to a different account. Caller saves the aggregate.
 */
export function linkParticipant(agg: RoomAggregate, participantId: string, accountId: string): boolean {
  const p = agg.participants.get(participantId);
  if (!p) return false;
  if (p.accountId && p.accountId !== accountId) return false;
  // One person, one side: an account can never hold two seats in the same room.
  for (const o of agg.participants.values()) if (o.id !== participantId && o.accountId === accountId) return false;
  p.accountId = accountId;
  store().linkRoom(accountId, agg.room.id, participantId);
  return true;
}

export function accountRooms(accountId: string): AccountRoom[] {
  return store().rooms(accountId);
}

export function deleteAccountRecord(accountId: string): void {
  store().remove(accountId);
}

// ---------- Reminders ----------

export function findAccount(id: string): Account | undefined {
  return store().findById(id);
}

export function updateAccount(id: string, patch: { locale?: string; remindersOff?: boolean }): void {
  store().update(id, patch);
}

export function allSavedSeats() {
  return store().allLinks();
}

/** Signed token for the "turn off reminders" link in emails (no expiry; only turns reminders off). */
export function reminderOptOutToken(accountId: string): string {
  const payload = Buffer.from(JSON.stringify({ r: accountId })).toString("base64url");
  return `${payload}.${sign(`optout:${payload}`)}`;
}

export function accountFromOptOutToken(token: string): Account | undefined {
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return undefined;
  try {
    const expected = Buffer.from(sign(`optout:${payload}`));
    const given = Buffer.from(sig);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return undefined;
    const { r } = JSON.parse(Buffer.from(payload, "base64url").toString()) as { r?: string };
    return r ? store().findById(r) : undefined;
  } catch {
    return undefined;
  }
}
