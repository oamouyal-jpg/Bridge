import { NextResponse } from "next/server";
import { findSeat } from "@/lib/participant-auth";
import { clientIp, rateLimited } from "@/lib/rate-limit";
import { getAggregate, resolveRoomIdFromCode } from "@/lib/room-service";

/**
 * "Am I already in this room?" Accepts an invite code or a room id. Someone
 * who holds a seat gets it back; anyone else learns only what the invite page
 * shows (first names), never ids or content.
 */
export async function GET(request: Request, context: { params: Promise<{ roomId: string }> }) {
  const raw = (await context.params).roomId.trim();
  const agg = getAggregate(resolveRoomIdFromCode(raw.toLowerCase()) ?? raw);
  const seatId = agg && findSeat(request, agg);
  if (!seatId) {
    const limited = rateLimited(`seat:${clientIp(request)}`, 60, 15);
    if (limited) return limited;
  }
  if (!agg) return NextResponse.json({ error: "Room not found." }, { status: 404 });
  const others = [...agg.participants.values()].filter((p) => p.id !== seatId).map((p) => p.displayName);
  if (!seatId) return NextResponse.json({ roomId: agg.room.id, seat: null, others });
  return NextResponse.json({
    roomId: agg.room.id,
    seat: { participantId: seatId, displayName: agg.participants.get(seatId)!.displayName },
    others,
    title: agg.room.title,
    status: agg.room.status,
    updatedAt: agg.room.updatedAt,
  });
}
