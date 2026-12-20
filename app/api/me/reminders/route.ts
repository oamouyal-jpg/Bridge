import { NextResponse } from "next/server";
import { currentAccount, updateAccount } from "@/lib/accounts";

export async function GET(request: Request) {
  const a = currentAccount(request);
  if (!a) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  return NextResponse.json({ on: !a.remindersOff });
}

export async function POST(request: Request) {
  const a = currentAccount(request);
  if (!a) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { on?: unknown };
  if (typeof body.on !== "boolean") return NextResponse.json({ error: "Missing setting." }, { status: 400 });
  updateAccount(a.id, { remindersOff: !body.on });
  return NextResponse.json({ on: body.on });
}
