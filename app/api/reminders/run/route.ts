import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { runReminderSweep } from "@/lib/reminders";

/** Run the reminder sweep now (for an external scheduler, or testing). Requires x-bridge-admin. */
export async function POST(request: Request) {
  if (!isAdmin(request)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return NextResponse.json(await runReminderSweep());
}
