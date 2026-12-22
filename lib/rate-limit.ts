import { NextResponse } from "next/server";

/**
 * Small in-memory limits (Bridge runs as one process). They stop a script
 * from creating rooms, guessing invite codes or spending the AI budget.
 */
const KEY = "__bridge_rate_v1__";
function hits(): Map<string, number[]> {
  const g = globalThis as unknown as Record<string, Map<string, number[]> | undefined>;
  return (g[KEY] ??= new Map());
}

export function clientIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

/** Returns a 429 response when `key` was used more than `max` times in the window. */
export function rateLimited(key: string, max: number, windowMinutes: number): NextResponse | undefined {
  const now = Date.now();
  const windowMs = windowMinutes * 60_000;
  const map = hits();
  if (map.size > 5000) {
    for (const [k, list] of map) if (now - (list.at(-1) ?? 0) > 3_600_000) map.delete(k);
  }
  const recent = (map.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    map.set(key, recent);
    return NextResponse.json({ error: "Too many requests. Please wait a few minutes and try again." }, { status: 429 });
  }
  recent.push(now);
  map.set(key, recent);
  return undefined;
}
