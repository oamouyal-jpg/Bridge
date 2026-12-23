import { NextResponse } from "next/server";
import { currentAccount, sessionCookie } from "@/lib/accounts";

export async function GET(request: Request) {
  const a = currentAccount(request);
  const res = NextResponse.json({ account: a ? { email: a.email } : null });
  // Each visit renews the sign-in, so people who come back stay signed in.
  if (a) res.cookies.set(sessionCookie(a.id));
  return res;
}
