import { SignJWT, jwtVerify } from "jose";

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  iat?: number;
  exp?: number;
}

const JWT_SECRET = process.env.JWT_SECRET ?? "default-dev-jwt-secret-change-me";
const secretKey = new TextEncoder().encode(JWT_SECRET);
const AUTH_TOKEN_EXPIRES_IN = "7d";

export async function signJwt(
  payload: Omit<JwtPayload, "iat" | "exp">
): Promise<string> {
  return await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(AUTH_TOKEN_EXPIRES_IN)
    .sign(secretKey);
}

export async function verifyJwt(token: string): Promise<JwtPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey);
    return payload as unknown as JwtPayload;
  } catch (err) {
    console.error("[verifyJwt error]:", err);
    return null;
  }
}
