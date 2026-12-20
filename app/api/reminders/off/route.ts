import { NextResponse } from "next/server";
import { accountFromOptOutToken, updateAccount } from "@/lib/accounts";

/** "Turn off email reminders" from the link in an email (no sign-in needed). */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { token?: unknown };
  const account = accountFromOptOutToken(typeof body.token === "string" ? body.token : "");
  if (!account) return NextResponse.json({ error: "invalid" }, { status: 400 });
  updateAccount(account.id, { remindersOff: true });
  return NextResponse.json({ ok: true });
}
