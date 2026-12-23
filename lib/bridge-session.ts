import type { RoomStatus } from "./types";

export type BridgeSession = {
  participantId: string;
  displayName: string;
  /**
   * Secret issued by the server on create/join. Proves this device speaks
   * for `participantId`. Missing only for sessions saved before tokens existed.
   */
  token?: string;
};

export function sessionKey(roomId: string) {
  return `bridge_v2_${roomId}`;
}

export function loadSession(roomId: string): BridgeSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(sessionKey(roomId));
    if (!raw) return null;
    const s = JSON.parse(raw) as BridgeSession;
    if (!s.participantId || !s.displayName) return null;
    return s;
  } catch {
    return null;
  }
}

export function saveSession(roomId: string, session: BridgeSession) {
  localStorage.setItem(sessionKey(roomId), JSON.stringify(session));
}

export function clearSession(roomId: string) {
  localStorage.removeItem(sessionKey(roomId));
}

/** Headers that identify this device's participant to the room APIs. */
export function roomAuthHeaders(roomId: string): Record<string, string> {
  const s = loadSession(roomId);
  if (!s) return {};
  const h: Record<string, string> = { "x-bridge-participant": s.participantId };
  if (s.token) h["x-bridge-token"] = s.token;
  return h;
}

/** `fetch` for participant-scoped endpoints: adds this device's room credentials. */
export function roomFetch(roomId: string, input: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  for (const [k, v] of Object.entries(roomAuthHeaders(roomId))) headers.set(k, v);
  return fetch(input, { ...init, headers });
}

export type SeatInfo = {
  roomId: string;
  seat: { participantId: string; displayName: string } | null;
  others: string[];
  title?: string;
  status?: RoomStatus;
  updatedAt?: string;
};

/**
 * Ask the server whether this person already has a seat in a room, by this
 * device's saved token or by the signed-in account. Accepts an invite code
 * or room id. Returns null when the room doesn't exist (or offline).
 */
export async function fetchSeat(codeOrId: string): Promise<SeatInfo | null> {
  const get = async (id: string) => {
    const res = await roomFetch(id, `/api/rooms/${encodeURIComponent(id)}/seat`, { cache: "no-store" }).catch(() => null);
    return res?.ok ? ((await res.json()) as SeatInfo) : null;
  };
  const info = await get(codeOrId);
  // An invite code doesn't tell us which saved session to send; the room id does.
  if (info && !info.seat && info.roomId !== codeOrId && loadSession(info.roomId)) return (await get(info.roomId)) ?? info;
  return info;
}

/** Remember a seat the server confirmed. Keeps this device's token if it has one. */
export function adoptSeat(info: SeatInfo): BridgeSession | null {
  if (!info.seat) return null;
  const current = loadSession(info.roomId);
  if (current?.participantId === info.seat.participantId) return current;
  saveSession(info.roomId, info.seat);
  return loadSession(info.roomId);
}

/** Ids of the rooms saved on this device. */
export function deviceRoomIds(): string[] {
  try {
    const prefix = sessionKey("");
    return Object.keys(localStorage)
      .filter((k) => k.startsWith(prefix))
      .map((k) => k.slice(prefix.length));
  } catch {
    return [];
  }
}
