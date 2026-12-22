import { NextResponse } from "next/server";
import { currentAccount, linkParticipant } from "@/lib/accounts";
import { saveRoomAggregate } from "@/lib/store";
import { clientIp, rateLimited } from "@/lib/rate-limit";
import { createRoom } from "@/lib/room-service";
import type { RoomCategory } from "@/lib/types";

export async function POST(request: Request) {
  const limited = rateLimited(`create:${clientIp(request)}`, 20, 60);
  if (limited) return limited;
  try {
    const body = (await request.json()) as {
      title?: string;
      displayName?: string;
      category?: RoomCategory;
      maxParticipants?: unknown;
    };
    const title = (body.title ?? "").trim();
    const displayName = (body.displayName ?? "").trim();
    if (!displayName) {
      return NextResponse.json({ error: "Display name is required." }, { status: 400 });
    }
    const category = body.category ?? "other";
    const { room, participant, token, aggregate } = createRoom({
      title: title || "Conversation",
      displayName,
      category,
      maxParticipants: body.maxParticipants,
    });
    // Signed in: save this seat to the account so it opens on any device.
    const account = currentAccount(request);
    if (account && linkParticipant(aggregate, participant.id, account.id)) saveRoomAggregate(aggregate);
    const { accountId: _omit, ...publicParticipant } = participant;
    void _omit;
    return NextResponse.json({ room, participant: publicParticipant, token });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Could not create room.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
