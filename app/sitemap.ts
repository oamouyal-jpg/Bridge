import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** The public pages, so search engines can find them. */
export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/create", "/demo", "/download", "/privacy", "/terms"].map((path) => ({ url: SITE_URL + path }));
}
