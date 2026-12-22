import { timingSafeEqual } from "node:crypto";

/** Operator-only endpoints: the x-bridge-admin header must match BRIDGE_ADMIN_TOKEN. */
export function isAdmin(request: Request): boolean {
  const expected = Buffer.from(process.env.BRIDGE_ADMIN_TOKEN?.trim() ?? "");
  const given = Buffer.from(request.headers.get("x-bridge-admin")?.trim() ?? "");
  return expected.length > 0 && expected.length === given.length && timingSafeEqual(expected, given);
}
