import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getJwtSecret } from "@/lib/auth/jwt";

/**
 * GET /api/auth/google
 *
 * Memulai alur Google OAuth 2.0.
 * - Hanya untuk BUYER (admin wajib login via email/password)
 * - Menggunakan state dengan HMAC SHA-256 lengkap untuk mencegah CSRF
 * - Mengikat state ke cookie httpOnly pada browser yang memulai alur
 */
export async function GET(req: NextRequest) {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();

  if (!clientId) {
    const loginUrl = new URL("/login", getOAuthBaseUrl(req));
    loginUrl.searchParams.set("error", "oauth_not_configured");
    return NextResponse.redirect(loginUrl);
  }

  const redirectUri = buildRedirectUri(req);

  // Buat state yang tidak bisa dipalsukan: random nonce 32 byte + timestamp + HMAC
  const nonce = crypto.randomBytes(32).toString("hex");
  const statePayload = JSON.stringify({ nonce, ts: Date.now() });
  const hmac = signState(statePayload);
  const state = `${Buffer.from(statePayload).toString("base64url")}.${hmac}`;

  const googleUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  googleUrl.searchParams.set("client_id", clientId);
  googleUrl.searchParams.set("redirect_uri", redirectUri);
  googleUrl.searchParams.set("response_type", "code");
  googleUrl.searchParams.set("scope", "openid email profile");
  googleUrl.searchParams.set("access_type", "offline");
  googleUrl.searchParams.set("prompt", "select_account");
  googleUrl.searchParams.set("state", state);

  const response = NextResponse.redirect(googleUrl.toString());

  // Simpan state di cookie httpOnly agar terikat ke browser pengguna saat callback
  response.cookies.set("banyuwangi-trip-oauth-state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 10, // 10 menit
  });

  return response;
}

function getOAuthBaseUrl(req: NextRequest): string {
  // 1. Cek NEXT_PUBLIC_SITE_URL yang divalidasi
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (siteUrl) {
    try {
      const parsed = new URL(siteUrl);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.origin;
      }
    } catch {
      // Format invalid, gunakan fallback
    }
  }

  // 2. Fallback ke origin internal Next.js
  return req.nextUrl.origin;
}

function buildRedirectUri(req: NextRequest): string {
  // 1. Prioritas utama: override eksplisit via GOOGLE_REDIRECT_URI
  const explicit = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (explicit) {
    try {
      const parsed = new URL(explicit);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.href;
      }
    } catch {
      // Abaikan jika tidak valid
    }
  }

  // 2. Gunakan base URL terverifikasi
  const base = getOAuthBaseUrl(req);
  return `${base}/api/auth/callback/google`;
}

function signState(payload: string): string {
  const secret = getJwtSecret();
  return crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("hex");
}

