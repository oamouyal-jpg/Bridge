import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runReminderSweep } from "@/lib/reminders";

/** Run the reminder sweep now (for an external scheduler, or testing). Requires x-bridge-admin. */
export async function POST(request: Request) {
  const expected = process.env.BRIDGE_ADMIN_TOKEN?.trim() ?? "";
  const given = request.headers.get("x-bridge-admin")?.trim() ?? "";
  const ok = expected && given && expected.length === given.length && timingSafeEqual(Buffer.from(expected), Buffer.from(given));
  if (!ok) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return NextResponse.json(await runReminderSweep());
}
