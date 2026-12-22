import { NextResponse } from "next/server";
import { storeKind } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Used by the host to decide whether a new version is safe to switch to. */
export async function GET() {
  try {
    const store = storeKind();
    const missing = ["OPENAI_API_KEY", "BRIDGE_SESSION_SECRET"].filter((k) => !process.env[k]?.trim());
    const prod = process.env.NODE_ENV === "production";
    const ok = !prod || (store === "sqlite" && missing.length === 0);
    if (!ok) console.error("[bridge] not healthy", { store, missing });
    return NextResponse.json({ ok }, { status: ok ? 200 : 503 });
  } catch (err) {
    console.error("[bridge] health check failed", err);
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
