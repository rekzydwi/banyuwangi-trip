/**
 * Konfigurasi Terpusat SEO & Brand — Banyuwangi Trip
 * Sumber kebenaran tunggal untuk metadata, Open Graph, Twitter Card, dan JSON-LD Structured Data.
 */

export const SITE_NAME = "Banyuwangi Trip";
export const SITE_LEGAL_NAME = "Banyuwangi Trip";
export const SITE_DOMAIN_DEFAULT = "https://banyuwangi-trip.vercel.app";
export const SITE_TAGLINE = "Paket Wisata & Open Trip Banyuwangi";
export const SITE_LOCALE = "id_ID";
export const SITE_LANG = "id";
export const DEFAULT_CURRENCY = "IDR";

// Alamat bisnis konsisten (NAP: Name, Address, Phone) dengan Footer dan Halaman Kontak
export const BUSINESS_ADDRESS = {
  streetAddress: "Jl. Kapten Waroka No.08, Tukangkayu",
  addressLocality: "Banyuwangi",
  addressRegion: "Jawa Timur",
  postalCode: "68416",
  addressCountry: "ID",
} as const;

/**
 * Menghasilkan basis URL situs resmi tanpa trailing slash.
 * Prioritas: NEXT_PUBLIC_SITE_URL -> VERCEL_PROJECT_PRODUCTION_URL -> fallback domain resmi banyuwangi-trip.vercel.app
 */
export function getSiteUrl(): string {
  const envUrl =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : SITE_DOMAIN_DEFAULT);

  return envUrl.replace(/\/+$/, "");
}

/**
 * Mengubah path relatif menjadi URL absolut berdomain resmi.
 */
export function absoluteUrl(path: string = "/"): string {
  const baseUrl = getSiteUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${baseUrl}${normalizedPath}`;
}

/**
 * Mengambil nomor WhatsApp resmi jika dikonfigurasi.
 * Menghindari pemakaian nomor placeholder di schema terstruktur.
 */
export function getWhatsappNumber(): string | null {
  const num = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.trim();
  if (!num || num === "6281234567890") return null;
  return num;
}

/**
 * Sanitasi aman untuk injeksi JSON-LD ke dalam tag script Next.js (mencegah XSS melalui tag penutup).
 */
export function jsonLdScript(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, "\\u003c");
}
