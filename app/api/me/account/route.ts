import { NextResponse } from "next/server";
import { currentAccount, SESSION_COOKIE } from "@/lib/accounts";
import { deleteAccountAndData } from "@/lib/delete-data";

/** Permanently delete the signed-in person's account and private data. */
export async function DELETE(request: Request) {
  const account = currentAccount(request);
  if (!account) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  deleteAccountAndData(account.id);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  return res;
}
