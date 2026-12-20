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
