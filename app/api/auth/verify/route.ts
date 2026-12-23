import { NextResponse } from "next/server";
import { redeemLoginToken, sessionCookie, updateAccount } from "@/lib/accounts";
import { getRequestLocale } from "@/lib/i18n/server-locale";

/** Confirm a sign-in link (POST, so email link-scanners can't use it up). */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { token?: unknown };
  const account = redeemLoginToken(typeof body.token === "string" ? body.token : "");
  if (!account) return NextResponse.json({ error: "expired" }, { status: 400 });
  // Reminder emails go out in the language the person signed in with.
  updateAccount(account.id, { locale: await getRequestLocale() });
  const res = NextResponse.json({ ok: true, email: account.email });
  res.cookies.set(sessionCookie(account.id));
  return res;
}
