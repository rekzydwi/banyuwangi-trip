import { SignJWT, jwtVerify } from "jose";

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  iat?: number;
  exp?: number;
}

const DEFAULT_DEV_SECRET = "default-dev-jwt-secret-change-me";

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  const isProduction = process.env.NODE_ENV === "production";

  if (isProduction) {
    if (!secret || secret === DEFAULT_DEV_SECRET) {
      throw new Error(
        "FATAL: JWT_SECRET wajib dikonfigurasi dengan aman di lingkungan produksi dan tidak boleh menggunakan nilai default."
      );
    }
    return secret;
  }

  return secret || DEFAULT_DEV_SECRET;
}

function getSecretKey(): Uint8Array {
  return new TextEncoder().encode(getJwtSecret());
}

const AUTH_TOKEN_EXPIRES_IN = "7d";

export async function signJwt(
  payload: Omit<JwtPayload, "iat" | "exp">
): Promise<string> {
  const secretKey = getSecretKey();
  return await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(AUTH_TOKEN_EXPIRES_IN)
    .sign(secretKey);
}

export async function verifyJwt(token: string): Promise<JwtPayload | null> {
  try {
    const secretKey = getSecretKey();
    const { payload } = await jwtVerify(token, secretKey);
    return payload as unknown as JwtPayload;
  } catch (err) {
    console.error("[verifyJwt error]:", err);
    return null;
  }
}
