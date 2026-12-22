import { NextResponse } from "next/server";
import { currentAccount, linkParticipant } from "@/lib/accounts";
import { saveRoomAggregate } from "@/lib/store";
import { clientIp, rateLimited } from "@/lib/rate-limit";
import { joinRoom, resolveRoomIdFromCode } from "@/lib/room-service";

export async function POST(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  // Also stops anyone guessing invite codes.
  const limited = rateLimited(`join:${clientIp(request)}`, 20, 15);
  if (limited) return limited;
  try {
    const { roomId: raw } = await context.params;
    const codeOrId = resolveRoomIdFromCode(raw) ?? raw;
    const body = (await request.json()) as { displayName?: string };
    const displayName = (body.displayName ?? "").trim();
    if (!displayName) {
      return NextResponse.json({ error: "Display name is required." }, { status: 400 });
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
    const msg = e instanceof Error ? e.message : "Could not join.";
    const status = msg.includes("already") || msg.includes("full") ? 409 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
