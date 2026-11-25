import { ImageResponse } from "next/og";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/seo-config";

export const runtime = "edge";
export const alt = `${SITE_NAME} — ${SITE_TAGLINE}`;
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          justifyContent: "space-between",
          backgroundColor: "#1B3A4B",
          padding: "80px",
          color: "#FFFFFF",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div
            style={{
              width: "48px",
              height: "48px",
              borderRadius: "12px",
              backgroundColor: "#3B9ECF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "24px",
              fontWeight: 800,
              color: "#FFFFFF",
            }}
          >
            BT
          </div>
          <span
            style={{
              fontSize: "28px",
              fontWeight: 700,
              letterSpacing: "0.05em",
              color: "#E2EAF0",
              textTransform: "uppercase",
            }}
          >
            The Sunrise of Java
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <h1
            style={{
              fontSize: "64px",
              fontWeight: 900,
              lineHeight: 1.1,
              letterSpacing: "-0.03em",
              margin: 0,
              color: "#FFFFFF",
            }}
          >
            {SITE_NAME}
          </h1>
          <p
            style={{
              fontSize: "30px",
              fontWeight: 500,
              color: "#3B9ECF",
              margin: 0,
            }}
          >
            {SITE_TAGLINE}
          </p>
          <p
            style={{
              fontSize: "20px",
              color: "#8299A5",
              margin: 0,
              maxWidth: "800px",
              lineHeight: 1.4,
            }}
          >
            Kawah Ijen • Baluran • Pulau Merah • Teluk Hijau • Djawatan
          </p>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            borderTop: "1px solid #274454",
            paddingTop: "24px",
            color: "#8299A5",
            fontSize: "18px",
          }}
        >
          <span>banyuwangi-trip.vercel.app</span>
          <span>Pemandu Lokal Berpengalaman</span>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
