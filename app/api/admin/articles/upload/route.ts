import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, formatAuthError } from "@/lib/auth";
import {
  uploadArticleImage,
  deleteCloudinaryImage,
  isCloudinaryConfigured,
  MAX_IMAGE_FILE_SIZE_BYTES,
  ALLOWED_IMAGE_MIME_TYPES,
} from "@/lib/cloudinary";

export async function POST(request: NextRequest) {
  try {
    await requireAdmin();

    if (!isCloudinaryConfigured) {
      return NextResponse.json(
        {
          error:
            "Layanan penyimpanan gambar Cloudinary belum dikonfigurasi di environment variables server (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET).",
        },
        { status: 503 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "File gambar tidak ditemukan dalam formulir upload (field: file)" },
        { status: 400 }
      );
    }

    if (!(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
      return NextResponse.json(
        {
          error: `Format gambar '${file.type}' tidak didukung. Harap gunakan format JPG, PNG, atau WebP.`,
        },
        { status: 400 }
      );
    }

    if (file.size > MAX_IMAGE_FILE_SIZE_BYTES) {
      return NextResponse.json(
        {
          error: `Ukuran file terlalu besar (${(file.size / 1024 / 1024).toFixed(2)} MB). Maksimum ukuran file adalah 8 MB.`,
        },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const prefix = file.name.replace(/\.[^/.]+$/, "").slice(0, 30) || "article";
    const uploaded = await uploadArticleImage(buffer, prefix);

    return NextResponse.json(
      {
        message: "Gambar berhasil diunggah ke Cloudinary",
        data: {
          url: uploaded.secureUrl,
          publicId: uploaded.publicId,
          width: uploaded.width,
          height: uploaded.height,
          format: uploaded.format,
          bytes: uploaded.bytes,
        },
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const authErr = formatAuthError(error);
    if (authErr.status !== 500) {
      return NextResponse.json(
        { error: authErr.message },
        { status: authErr.status }
      );
    }

    console.error("[POST /api/admin/articles/upload error]:", error);
    const errorMsg = error instanceof Error ? error.message : "Gagal mengunggah gambar ke server";
    return NextResponse.json(
      { error: errorMsg },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireAdmin();

    const { searchParams } = new URL(request.url);
    const publicId = searchParams.get("publicId")?.trim();

    if (!publicId) {
      return NextResponse.json(
        { error: "Parameter 'publicId' wajib disertakan untuk menghapus aset gambar." },
        { status: 400 }
      );
    }

    if (!publicId.startsWith("trip-banyuwangi/articles/")) {
      return NextResponse.json(
        { error: "Namespace publicId tidak valid atau berada di luar folder artikel yang diizinkan." },
        { status: 403 }
      );
    }

    // Keamanan integritas data: Tolak penghapusan jika gambar masih digunakan sebagai cover artikel
    const inUseCount = await prisma.article.count({
      where: { coverImagePublicId: publicId },
    });

    if (inUseCount > 0) {
      return NextResponse.json(
        {
          error: `Gambar tidak dapat dihapus karena masih digunakan sebagai cover oleh ${inUseCount} artikel.`,
        },
        { status: 409 }
      );
    }

    const res = await deleteCloudinaryImage(publicId);
    if (!res.success) {
      return NextResponse.json(
        { error: `Gagal menghapus gambar: ${res.result}` },
        { status: 400 }
      );
    }

    return NextResponse.json({
      message: "Aset gambar berhasil dihapus dari Cloudinary",
    });
  } catch (error) {
    const authErr = formatAuthError(error);
    return NextResponse.json(
      { error: authErr.message },
      { status: authErr.status }
    );
  }
}

