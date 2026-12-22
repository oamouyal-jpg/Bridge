import type { MetadataRoute } from "next";

/** Marketing pages may be indexed; rooms and sign-in links never. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/room/", "/rooms", "/auth/", "/join", "/reminders/"] } };
}
