import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { signJwt, getJwtSecret } from "@/lib/auth/jwt";

const AUTH_COOKIE_NAME = "banyuwangi-trip-auth";
const OAUTH_STATE_COOKIE = "banyuwangi-trip-oauth-state";
const COOKIE_AGE_SEC = 7 * 24 * 60 * 60;

/**
 * GET /api/auth/callback/google
 *
 * Menerima callback dari Google setelah user mengotorisasi akses.
 * Alur keamanan:
 * 1. Verifikasi parameter callback dan error
 * 2. Verifikasi state dari cookie vs parameter query (CSRF check dengan timingSafeEqual)
 * 3. Verifikasi HMAC SHA-256 lengkap dan masa berlaku timestamp (10 menit)
 * 4. Bersihkan state cookie dari browser
 * 5. Tukar code → access token → profil Google dari endpoint resmi UserInfo
 * 6. Verifikasi keaslian email Google (email_verified)
 * 7. Tolak akun ADMIN dari Google OAuth (wajib email/password)
 * 8. Tolak akun yang ditangguhkan (isSuspended)
 * 9. Buat akun BUYER baru jika belum ada
 * 10. Terbitkan cookie sesi HttpOnly BanyuwangiTrip
 */
export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;

  // ─── 1. Ambil dan validasi parameter callback ───────────────────────────────
  const code = searchParams.get("code");
  const stateParam = searchParams.get("state");
  const errorParam = searchParams.get("error");

  // Handle pembatalan oleh user atau error dari Google
  if (errorParam) {
    return redirectError(req, "oauth_cancelled");
  }

  if (!code || !stateParam) {
    return redirectError(req, "oauth_params_invalid");
  }

  // ─── 2. Verifikasi state cookie vs query param (Anti-CSRF) ─────────────────
  const storedState = req.cookies.get(OAUTH_STATE_COOKIE)?.value;
  if (!storedState || typeof storedState !== "string") {
    return redirectError(req, "oauth_invalid_state");
  }

  const storedBuf = Buffer.from(storedState, "utf8");
  const paramBuf = Buffer.from(stateParam, "utf8");

  if (
    storedBuf.length !== paramBuf.length ||
    !crypto.timingSafeEqual(storedBuf, paramBuf)
  ) {
    return redirectError(req, "oauth_invalid_state");
  }

  // ─── 3. Verifikasi tanda tangan kriptografis HMAC & masa berlaku ────────────
  if (!verifyState(stateParam)) {
    return redirectError(req, "oauth_invalid_state");
  }

  // ─── 4. Tukar authorization code dengan token Google ───────────────────────
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

  if (!clientId || !clientSecret) {
    return redirectError(req, "oauth_config_incomplete");
  }

  const redirectUri = buildRedirectUri(req);

  let googleProfile: GoogleProfile;
  try {
    googleProfile = await exchangeCodeForProfile(
      code,
      clientId,
      clientSecret,
      redirectUri,
    );
  } catch (err) {
    console.error(
      "[OAuth Callback] Gagal memverifikasi akun Google:",
      err instanceof Error ? err.message : "Unknown error",
    );
    return redirectError(req, "oauth_failed");
  }

  // ─── 5. Validasi email dari Google ─────────────────────────────────────────
  if (!googleProfile.email_verified) {
    return redirectError(req, "oauth_unverified_email");
  }

  const email = googleProfile.email.toLowerCase().trim();
  if (!email) {
    return redirectError(req, "oauth_no_email");
  }

  // ─── 6. Cari akun yang ada & tegakkan kebijakan role ───────────────────────
  let user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, name: true, role: true, isSuspended: true },
  });

  // Tolak ADMIN dari Google OAuth — admin harus login via email/password
  if (user && user.role === "ADMIN") {
    return redirectError(req, "oauth_admin_forbidden");
  }

  // Tolak akun yang ditangguhkan
  if (user && user.isSuspended) {
    return redirectError(req, "oauth_suspended");
  }

  // ─── 7. Buat akun baru jika belum terdaftar (Hanya BUYER) ──────────────────
  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        name: googleProfile.name || email.split("@")[0],
        passwordHash: "", // Akun Google tidak memiliki password lokal
        role: "BUYER",
        emailVerified: true,
        profileImage: googleProfile.picture ?? null,
      },
      select: { id: true, email: true, name: true, role: true, isSuspended: true },
    });
  }

  // ─── 8. Terbitkan JWT sesi BanyuwangiTrip ──────────────────────────────────
  const token = await signJwt({
    sub: user.id,
    email: user.email,
    role: user.role,
  });

  const base = getOAuthBaseUrl(req);
  const homeUrl = new URL("/", base);
  const response = NextResponse.redirect(homeUrl);

  // Set cookie sesi autentikasi
  response.cookies.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: COOKIE_AGE_SEC,
  });

  // Hapus cookie state OAuth setelah berhasil digunakan
  clearOAuthStateCookie(response);

  return response;
}

// ─── Helper: Redirect dengan kode error terstandarisasi ───────────────────────
function redirectError(req: NextRequest, errorCode: string): NextResponse {
  const base = getOAuthBaseUrl(req);
  const url = new URL("/login", base);
  url.searchParams.set("error", errorCode);

  const response = NextResponse.redirect(url);
  clearOAuthStateCookie(response);
  return response;
}

// ─── Helper: Bersihkan cookie state OAuth ─────────────────────────────────────
function clearOAuthStateCookie(response: NextResponse): void {
  response.cookies.set(OAUTH_STATE_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  });
}

// ─── Helper: Resolusi Base URL ────────────────────────────────────────────────
function getOAuthBaseUrl(req: NextRequest): string {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (siteUrl) {
    try {
      const parsed = new URL(siteUrl);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.origin;
      }
    } catch {
      // Abaikan jika tidak valid
    }
  }

  return req.nextUrl.origin;
}

// ─── Helper: Resolusi Redirect URI Callback ───────────────────────────────────
function buildRedirectUri(req: NextRequest): string {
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

  const base = getOAuthBaseUrl(req);
  return `${base}/api/auth/callback/google`;
}

// ─── Helper: Verifikasi HMAC dan format payload state ─────────────────────────
function verifyState(state: string): boolean {
  try {
    const parts = state.split(".");
    if (parts.length !== 2) return false;

    const [payloadB64, providedHmac] = parts;
    if (!payloadB64 || !providedHmac) return false;

    // HMAC SHA-256 dalam bentuk hex harus sepanjang 64 karakter
    if (providedHmac.length !== 64) return false;

    const payload = Buffer.from(payloadB64, "base64url").toString("utf8");
    const secret = getJwtSecret();
    const expectedHmac = crypto
      .createHmac("sha256", secret)
      .update(payload)
      .digest("hex");

    const providedBuf = Buffer.from(providedHmac, "utf8");
    const expectedBuf = Buffer.from(expectedHmac, "utf8");

    // Pastikan panjang sama sebelum memanggil timingSafeEqual
    if (providedBuf.length !== expectedBuf.length) {
      return false;
    }

    if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
      return false;
    }

    // Validasi struktur payload dan masa berlaku (10 menit)
    const parsed = JSON.parse(payload) as { nonce?: string; ts?: number };
    if (!parsed.nonce || typeof parsed.nonce !== "string" || parsed.nonce.length < 16) {
      return false;
    }

    if (!parsed.ts || typeof parsed.ts !== "number") {
      return false;
    }

    const age = Date.now() - parsed.ts;
    if (age < 0 || age > 10 * 60 * 1000) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

// ─── Helper: Tukar authorization code dengan profil Google ────────────────────
interface GoogleTokenResponse {
  access_token: string;
  id_token?: string;
  token_type: string;
}

interface GoogleProfile {
  sub: string;
  email: string;
  email_verified: boolean;
  name: string;
  picture?: string;
}

async function exchangeCodeForProfile(
  code: string,
  clientId: string,
  clientSecret: string,
  redirectUri: string,
): Promise<GoogleProfile> {
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });

  if (!tokenRes.ok) {
    const body = await tokenRes.text();
    throw new Error(`Token exchange gagal: ${tokenRes.status} ${body}`);
  }

  const tokenData = (await tokenRes.json()) as GoogleTokenResponse;
  const accessToken = tokenData.access_token;

  if (!accessToken) {
    throw new Error("access_token tidak diterima dari Google");
  }

  const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!profileRes.ok) {
    throw new Error(`Gagal mengambil profil Google: ${profileRes.status}`);
  }

  return (await profileRes.json()) as GoogleProfile;
}

