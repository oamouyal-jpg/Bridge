import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { deleteRoom } from "@/lib/delete-data";
import { getAggregate, resolveRoomIdFromCode } from "@/lib/room-service";

/** For deletion requests by email from people without an account. Body: { room: "<id or invite code>" } */
export async function POST(request: Request) {
  if (!isAdmin(request)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const { room } = (await request.json().catch(() => ({}))) as { room?: unknown };
  const raw = typeof room === "string" ? room.trim() : "";
  const agg = raw ? getAggregate(resolveRoomIdFromCode(raw) ?? raw) : undefined;
  if (!agg) return NextResponse.json({ error: "Room not found." }, { status: 404 });
  deleteRoom(agg.room.id);
  return NextResponse.json({ ok: true });
}
