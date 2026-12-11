import type { MetadataRoute } from "next";
import { siteURL } from "@/lib/site";

// /lobby and /health stay crawlable: a crawler must fetch them to see their noindex.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${siteURL}/sitemap.xml`,
  };
}
