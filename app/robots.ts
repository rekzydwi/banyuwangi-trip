import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/seo-config";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getSiteUrl();

  // Jika di lingkungan Vercel preview deployment, blokir indexing secara menyeluruh
  if (process.env.VERCEL_ENV === "preview") {
    return {
      rules: [
        {
          userAgent: "*",
          disallow: "/",
        },
      ],
      sitemap: `${baseUrl}/sitemap.xml`,
    };
  }

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/admin/",
          "/account",
          "/account/",
          "/api/admin/",
          "/api/cron/",
          "/api/auth/",
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
