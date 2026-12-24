import { NextResponse } from "next/server";
import { currentAccount, linkParticipant } from "@/lib/accounts";
import { saveRoomAggregate } from "@/lib/store";
import { clientIp, rateLimited } from "@/lib/rate-limit";
import { findSeat } from "@/lib/participant-auth";
import { getAggregate, joinRoom, RoomEndedError, resolveRoomIdFromCode } from "@/lib/room-service";

export async function POST(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  // Also stops anyone guessing invite codes.
  const limited = rateLimited(`join:${clientIp(request)}`, 20, 15);
  if (limited) return limited;
  try {
    const { roomId: raw } = await context.params;
    const codeOrId = resolveRoomIdFromCode(raw.trim().toLowerCase()) ?? raw.trim();
    const existing = getAggregate(codeOrId);
    // Already in this room (this device, or this account): go back to your own
    // side. Never hand the same person a second seat.
    const seatId = existing && findSeat(request, existing);
    if (existing && seatId) {
      const { id, displayName } = existing.participants.get(seatId)!;
      return NextResponse.json({ room: existing.room, participant: { id, displayName }, rejoined: true });
    }
    const body = (await request.json()) as { displayName?: string };
    const displayName = (body.displayName ?? "").trim();
    if (!displayName) {
      return NextResponse.json({ error: "Display name is required." }, { status: 400 });
    }
    const same = (n: string) => n.trim().toLocaleLowerCase();
    if (existing && [...existing.participants.values()].some((p) => same(p.displayName) === same(displayName))) {
      return NextResponse.json({ error: "That name is already in this room.", code: "NAME_TAKEN" }, { status: 409 });
    }
    const { room, participant, token, aggregate } = joinRoom({
      inviteCode: codeOrId,
      displayName,
    });
    // Signed in: save this seat to the account so it opens on any device.
    const account = currentAccount(request);
    if (account && linkParticipant(aggregate, participant.id, account.id)) saveRoomAggregate(aggregate);
    const { accountId: _omit, ...publicParticipant } = participant;
    void _omit;
    return NextResponse.json({ room, participant: publicParticipant, token });
  } catch (e) {
    if (e instanceof RoomEndedError) return NextResponse.json({ error: e.message, code: "ENDED" }, { status: 409 });
    const msg = e instanceof Error ? e.message : "Could not join.";
    const status = msg.includes("already") || msg.includes("full") ? 409 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
