import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { learningStats, maybeDistill, rollbackLessons } from "@/lib/learning/lessons";
import { learningStore } from "@/lib/learning/store";

/**
 * Operator view of what Bridge has learned. Requires the `x-bridge-admin`
 * header to equal BRIDGE_ADMIN_TOKEN; disabled entirely when that is unset.
 *
 *   GET  → live guidelines, their history, and before/after stats per version
 *   POST { action: "distill" }             → learn now from the latest feedback
 *   POST { action: "rollback", version: n } → restore an earlier version (0 = none)
 */

function authorized(request: Request): boolean {
  const expected = process.env.BRIDGE_ADMIN_TOKEN?.trim();
  const given = request.headers.get("x-bridge-admin")?.trim() ?? "";
  if (!expected || !given) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

function deny() {
  return NextResponse.json({ error: "Not found." }, { status: 404 });
}

export async function GET(request: Request) {
  if (!authorized(request)) return deny();
  const state = learningStore().getState();
  return NextResponse.json({
    guidelines: state ? { version: state.version, lessons: state.lessons, notes: state.notes, updatedAt: state.updatedAt } : null,
    history: state?.history ?? [],
    stats: learningStats(),
  });
}

export async function POST(request: Request) {
  if (!authorized(request)) return deny();
  const body = (await request.json().catch(() => ({}))) as { action?: string; version?: number };
  if (body.action === "distill") {
    const next = await maybeDistill(true);
    return NextResponse.json({ ok: Boolean(next), guidelines: next ?? null });
  }
  if (body.action === "rollback" && typeof body.version === "number") {
    const next = rollbackLessons(body.version);
    if (!next) return NextResponse.json({ error: "Unknown version." }, { status: 400 });
    return NextResponse.json({ ok: true, guidelines: next });
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
