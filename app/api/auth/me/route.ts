import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const UpdateProfileSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(80).optional(),
  phone: z
    .string()
    .trim()
    .max(25, "Nomor telepon maksimal 25 karakter.")
    .nullable()
    .optional()
    .transform((val) => (val && val.trim() ? val.trim() : null)),
});

export async function GET() {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      { message: "Belum login." },
      { status: 401 },
    );
  }

  return NextResponse.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      profileImage: user.profileImage,
      isSuspended: user.isSuspended,
    },
  });
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { message: "Belum login." },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = UpdateProfileSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          message: "Data profil tidak valid.",
          errors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const updateData: { name?: string; phone?: string | null } = {};
    if (parsed.data.name !== undefined) {
      updateData.name = parsed.data.name;
    }
    if (parsed.data.phone !== undefined) {
      updateData.phone = parsed.data.phone;
    }

    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        phone: true,
        profileImage: true,
        isSuspended: true,
      },
    });

    return NextResponse.json({
      message: "Profil berhasil diperbarui.",
      user: updatedUser,
    });
  } catch (error) {
    console.error("[PATCH /api/auth/me error]:", error);
    return NextResponse.json(
      { message: "Terjadi kesalahan server saat memperbarui profil." },
      { status: 500 }
    );
  }
}
