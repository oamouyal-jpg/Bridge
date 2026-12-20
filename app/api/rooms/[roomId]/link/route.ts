import { NextResponse } from "next/server";
import { currentAccount, linkParticipant } from "@/lib/accounts";
import { requireParticipant } from "@/lib/participant-auth";
import { getAggregate, resolveRoomIdFromCode } from "@/lib/room-service";
import { saveRoomAggregate } from "@/lib/store";

/** Save a room this device is already in to the signed-in account. */
export async function POST(request: Request, context: { params: Promise<{ roomId: string }> }) {
  const account = currentAccount(request);
  if (!account) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const { roomId: raw } = await context.params;
  const agg = getAggregate(resolveRoomIdFromCode(raw) ?? raw);
  if (!agg) return NextResponse.json({ error: "Room not found." }, { status: 404 });
  const auth = requireParticipant(request, agg);
  if (!auth.ok) return auth.response;
  if (!linkParticipant(agg, auth.participantId, account.id)) {
    return NextResponse.json({ error: "This seat is already saved to another account." }, { status: 409 });
  }
  saveRoomAggregate(agg);
  return NextResponse.json({ ok: true, email: account.email });
}
