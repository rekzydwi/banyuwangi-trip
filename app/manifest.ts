import type { MetadataRoute } from "next";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/seo-config";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITE_NAME} — ${SITE_TAGLINE}`,
    short_name: SITE_NAME,
    description:
      "Aplikasi pemesanan paket wisata dan open trip terpercaya di Banyuwangi.",
    start_url: "/",
    display: "standalone",
    background_color: "#F3F8FA",
    theme_color: "#1B3A4B",
    lang: "id",
    icons: [
      {
        src: "/favicon.ico",
        sizes: "any",
        type: "image/x-icon",
      },
    ],
  };
}
