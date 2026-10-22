
import { NextResponse } from "next/server";
import { hash } from "bcryptjs";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const schemaRegistrasi = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(80),
  email: z.string().trim().email("Format email tidak valid.").max(254),
  password: z
    .string()
    .min(8, "Password minimal 8 karakter.")
    .max(72, "Password maksimal 72 karakter."),
});

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json().catch(() => null);
    const hasilValidasi = schemaRegistrasi.safeParse(body);

    if (!hasilValidasi.success) {
      return NextResponse.json(
        {
          message: "Data registrasi tidak valid.",
          errors: hasilValidasi.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const { name, password } = hasilValidasi.data;
    const email = hasilValidasi.data.email.toLowerCase();

    // bcrypt hanya memproses maksimal 72 byte password.
    if (Buffer.byteLength(password, "utf8") > 72) {
      return NextResponse.json(
        { message: "Password terlalu panjang." },
        { status: 400 },
      );
    }

    const penggunaAda = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (penggunaAda) {
      return NextResponse.json(
        { message: "Email sudah terdaftar." },
        { status: 409 },
      );
    }

    const passwordHash = await hash(password, 12);

    await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        role: "BUYER",
      },
      select: { id: true },
    });

    return NextResponse.json(
      { message: "Registrasi berhasil. Silakan masuk." },
      { status: 201 },
    );
  } catch (error) {
    // Menangani kemungkinan dua request mendaftarkan email yang sama.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { message: "Email sudah terdaftar." },
        { status: 409 },
      );
    }

    console.error("Kesalahan API registrasi.");

    return NextResponse.json(
      { message: "Terjadi kesalahan server. Silakan coba lagi." },
      { status: 500 },
    );
  }
}
