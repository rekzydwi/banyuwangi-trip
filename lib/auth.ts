import { cookies } from "next/headers";
import { prisma } from "./prisma";
import { verifyJwt } from "./auth/jwt";

const AUTH_COOKIE_NAME = "banyuwangi-trip-auth";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: "ADMIN" | "BUYER";
  phone?: string | null;
  profileImage?: string | null;
  isSuspended: boolean;
}

/**
 * Mengekstrak token JWT dari header Authorization (Bearer) atau cookie autentikasi.
 */
export function extractAuthToken(request?: {
  headers?: { get(name: string): string | null };
  cookies?: { get(name: string): { value: string } | undefined };
}): string | undefined {
  if (!request) return undefined;
  const authHeader = request.headers?.get("authorization");
  if (authHeader) {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (match?.[1]) {
      return match[1].trim();
    }
  }
  return request.cookies?.get(AUTH_COOKIE_NAME)?.value;
}

export async function getCurrentUser(tokenOverride?: string): Promise<SessionUser | null> {
  try {
    let token = tokenOverride;
    if (!token) {
      try {
        const cookieStore = await cookies();
        token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
      } catch {
        token = undefined;
      }
    }
    if (!token) return null;

    const decoded = await verifyJwt(token);
    if (!decoded?.sub) return null;

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isSuspended: true,
        phone: true,
        profileImage: true,
      },
    });

    if (!user || user.isSuspended) return null;

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role as "ADMIN" | "BUYER",
      phone: user.phone,
      profileImage: user.profileImage,
      isSuspended: user.isSuspended,
    };
  } catch {
    return null;
  }
}

export async function requireUser(tokenOverride?: string): Promise<SessionUser> {
  const user = await getCurrentUser(tokenOverride);
  if (!user) {
    throw new Error("UNAUTHORIZED");
  }
  return user;
}

export async function requireBuyer(tokenOverride?: string): Promise<SessionUser> {
  const user = await requireUser(tokenOverride);
  if (user.role !== "BUYER" && user.role !== "ADMIN") {
    throw new Error("FORBIDDEN_BUYER");
  }
  return user;
}

export async function requireAdmin(tokenOverride?: string): Promise<SessionUser> {
  const user = await requireUser(tokenOverride);
  if (user.role !== "ADMIN") {
    throw new Error("FORBIDDEN_ADMIN");
  }
  return user;
}

export function formatAuthError(error: unknown): {
  status: number;
  message: string;
} {
  if (error instanceof Error) {
    switch (error.message) {
      case "UNAUTHORIZED":
        return { status: 401, message: "Silakan login terlebih dahulu." };
      case "FORBIDDEN_BUYER":
        return {
          status: 403,
          message: "Hanya pembeli yang dapat mengakses.",
        };
      case "FORBIDDEN_ADMIN":
        return {
          status: 403,
          message: "Hanya admin yang dapat mengakses.",
        };
      default:
        return {
          status: 500,
          message: error.message || "Terjadi kesalahan server.",
        };
    }
  }
  return { status: 500, message: "Terjadi kesalahan server." };
}
