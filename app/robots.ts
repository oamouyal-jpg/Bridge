import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** Marketing pages may be indexed; rooms and sign-in links never. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/room/", "/rooms", "/auth/", "/join", "/reminders/"] }, sitemap: `${SITE_URL}/sitemap.xml` };
}
