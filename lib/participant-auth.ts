import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import type { RoomAggregate } from "./store";
import { currentAccount } from "./accounts";

/**
 * Per-participant secrets.
 *
 * A participant id is visible to everyone in the room (it appears in the room
 * payload and on shared messages), so it cannot double as a credential. On
 * create/join the server issues a random token, returns it once, and stores
 * only its SHA-256 hash. Every participant-scoped API call must send the
 * matching token in `x-bridge-token`.
 *
 * Rooms created before tokens existed have no hash for their participants;
 * those participants keep working without a token so live rooms don't break.
 */

export const TOKEN_HEADER = "x-bridge-token";
export const PARTICIPANT_HEADER = "x-bridge-participant";

/** Stands in for a hash after someone deleted their data: no token can match it. */
export const REVOKED_TOKEN_HASH = "0".repeat(64);

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function issueParticipantToken(agg: RoomAggregate, participantId: string): string {
  const token = randomBytes(24).toString("base64url");
  agg.participantTokenHashes = {
    ...(agg.participantTokenHashes ?? {}),
    [participantId]: hashToken(token),
  };
  return token;
}

function tokenMatches(expectedHash: string, token: string): boolean {
  const a = Buffer.from(expectedHash, "hex");
  const b = Buffer.from(hashToken(token), "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** True when the request proves it speaks for `participantId`. */
export function isAuthorizedParticipant(
  request: Request,
  agg: RoomAggregate,
  participantId: string
): boolean {
  if (!participantId || !agg.participants.has(participantId)) return false;
  const expected = agg.participantTokenHashes?.[participantId];
  // Rooms created before tokens existed: only ever in local development data.
  if (!expected) return process.env.NODE_ENV !== "production";
  const token = request.headers.get(TOKEN_HEADER) ?? "";
  if (token && tokenMatches(expected, token)) return true;
  // Signed in on another device: the account this seat is saved to may act for it.
  const linked = agg.participants.get(participantId)?.accountId;
  return Boolean(linked && currentAccount(request)?.id === linked);
}

/**
 * The seat this request already holds in the room, by device token or by
 * signed-in account. Used so that nobody can end up on someone else's side
 * by entering the invite code of a room they are already in.
 */
export function findSeat(request: Request, agg: RoomAggregate): string | undefined {
  const headerId = request.headers.get(PARTICIPANT_HEADER) ?? "";
  if (headerId && isAuthorizedParticipant(request, agg, headerId)) return headerId;
  const account = currentAccount(request);
  if (!account) return undefined;
  return agg.room.participantIds.find((id) => agg.participants.get(id)?.accountId === account.id);
}

export type ParticipantAuth =
  | { ok: true; participantId: string }
  | { ok: false; response: NextResponse };

/**
 * Resolve and verify the calling participant. `claimedId` is the id the route
 * received in its body or query (older clients); otherwise the
 * `x-bridge-participant` header is used. A mismatch between the two is refused.
 */
export function requireParticipant(
  request: Request,
  agg: RoomAggregate,
  claimedId?: string | null
): ParticipantAuth {
  const headerId = request.headers.get(PARTICIPANT_HEADER) ?? "";
  const participantId = (claimedId ?? "").trim() || headerId;
  if (headerId && claimedId && headerId !== claimedId) {
    return deny();
  }
  if (!isAuthorizedParticipant(request, agg, participantId)) {
    return deny();
  }
  return { ok: true, participantId };
}

function deny(): { ok: false; response: NextResponse } {
  return {
    ok: false,
    response: NextResponse.json(
      { error: "You are not a participant in this room on this device.", code: "NOT_PARTICIPANT" },
      { status: 403 }
    ),
  };
}
