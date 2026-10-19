import { cookies } from "next/headers";
import { prisma } from "./prisma";
import { verifyJwt } from "./auth/jwt";

const AUTH_COOKIE_NAME = "homestay-auth-token";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: "ADMIN" | "OWNER" | "BUYER";
  phone?: string | null;
  profileImage?: string | null;
  isSuspended: boolean;
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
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
      role: user.role as "ADMIN" | "OWNER" | "BUYER",
      phone: user.phone,
      profileImage: user.profileImage,
      isSuspended: user.isSuspended,
    };
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("UNAUTHORIZED");
  }
  return user;
}

export async function requireBuyer(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "BUYER" && user.role !== "ADMIN") {
    throw new Error("FORBIDDEN_BUYER");
  }
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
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
