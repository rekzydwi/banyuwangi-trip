
import { NextResponse } from "next/server";
import { compare } from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { signJwt } from "@/lib/auth/jwt";

const schemaLogin = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(72),
});

const NAMA_COOKIE = "banyuwangi-trip-auth";
const MASA_BERLAKU_COOKIE = 7 * 24 * 60 * 60;

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json().catch(() => null);
    const hasilValidasi = schemaLogin.safeParse(body);

    if (!hasilValidasi.success) {
      return NextResponse.json(
        { message: "Email atau password tidak valid." },
        { status: 400 },
      );
    }

    const { password } = hasilValidasi.data;
    const email = hasilValidasi.data.email.toLowerCase();

    // Bcrypt hanya memproses maksimal 72 byte.
    if (Buffer.byteLength(password, "utf8") > 72) {
      return NextResponse.json(
        { message: "Email atau password salah." },
        { status: 401 },
      );
    }

    const pengguna = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        name: true,
        passwordHash: true,
        role: true,
        isSuspended: true,
      },
    });

    // Gunakan pesan yang sama untuk email tidak ditemukan
    // maupun password yang salah.
    if (!pengguna) {
      return NextResponse.json(
        { message: "Email atau password salah." },
        { status: 401 },
      );
    }

    // Jika akun terdaftar melalui Google OAuth (tanpa passwordHash lokal),
    // tolak secara konsisten dengan pesan yang sama untuk mencegah user enumeration.
    if (!pengguna.passwordHash || typeof pengguna.passwordHash !== "string") {
      return NextResponse.json(
        { message: "Email atau password salah." },
        { status: 401 },
      );
    }

    const passwordCocok = await compare(
      password,
      pengguna.passwordHash,
    );

    if (!passwordCocok) {
      return NextResponse.json(
        { message: "Email atau password salah." },
        { status: 401 },
      );
    }

    if (pengguna.isSuspended) {
      return NextResponse.json(
        { message: "Akun tidak dapat digunakan." },
        { status: 403 },
      );
    }

    const token = await signJwt({
      sub: pengguna.id,
      email: pengguna.email,
      role: pengguna.role,
    });

    const redirectByRole: Record<string, string> = {
      ADMIN: "/admin",
      BUYER: "/",
    };

    const response = NextResponse.json(
      {
        message: "Login berhasil.",
        user: {
          id: pengguna.id,
          name: pengguna.name,
          email: pengguna.email,
          role: pengguna.role,
        },
        redirectTo: redirectByRole[pengguna.role] ?? "/",
      },
      { status: 200 },
    );

    response.cookies.set(NAMA_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: MASA_BERLAKU_COOKIE,
    });

    return response;
  } catch (error) {
    console.error(
      "Kesalahan API login:",
      error instanceof Error ? error.message : "Unknown error",
    );

    return NextResponse.json(
      { message: "Terjadi kesalahan server. Silakan coba lagi." },
      { status: 500 },
    );
  }
}
