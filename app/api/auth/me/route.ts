import { NextResponse } from "next/server";
import { currentAccount } from "@/lib/accounts";

export async function GET(request: Request) {
  const a = currentAccount(request);
  return NextResponse.json({ account: a ? { email: a.email } : null });
}
