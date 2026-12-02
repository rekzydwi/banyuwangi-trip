import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, formatAuthError } from "@/lib/auth";
import {
  uploadRefundProofImage,
  isCloudinaryConfigured,
  MAX_REFUND_PROOF_FILE_SIZE_BYTES,
  ALLOWED_IMAGE_MIME_TYPES,
  validateImageMagicBytes,
} from "@/lib/cloudinary";

export async function POST(request: NextRequest) {
  try {
    // 1. Otorisasi Ketat: Hanya pengguna dengan Role ADMIN yang diizinkan (mendukung cookie browser & Authorization header)
    const tokenHeader =
      request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
      request.cookies.get("banyuwangi-trip-auth")?.value;
    await requireAdmin(tokenHeader);

    // 2. Ketersediaan Layanan Cloudinary
    if (!isCloudinaryConfigured) {
      return NextResponse.json(
        {
          error:
            "Layanan penyimpanan gambar Cloudinary belum dikonfigurasi di environment variables server (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET).",
        },
        { status: 503 }
      );
    }

    // 3. Verifikasi Content-Type multipart/form-data
    const contentType = request.headers.get("content-type") || "";
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json(
        {
          error: "Request body harus berupa multipart/form-data dengan field 'file'.",
        },
        { status: 400 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");

    // 4. Verifikasi Keberadaan Berkas
    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        {
          error: "File bukti transfer tidak ditemukan dalam formulir upload (field: file).",
        },
        { status: 400 }
      );
    }

    // 5. Verifikasi Berkas Kosong (0 bytes)
    if (file.size === 0) {
      return NextResponse.json(
        {
          error: "File gambar bukti transfer tidak boleh kosong (0 bytes).",
        },
        { status: 400 }
      );
    }

    // 6. Verifikasi Batas Ukuran Berkas (Maksimal 5 MB)
    if (file.size > MAX_REFUND_PROOF_FILE_SIZE_BYTES) {
      return NextResponse.json(
        {
          error: `Ukuran file terlalu besar (${(file.size / 1024 / 1024).toFixed(2)} MB). Maksimum ukuran file bukti transfer adalah 5 MB.`,
        },
        { status: 400 }
      );
    }

    // 7. Verifikasi MIME Type Header
    if (!(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
      return NextResponse.json(
        {
          error: `Format file '${file.type}' tidak didukung. Harap gunakan format JPG, JPEG, PNG, atau WebP.`,
        },
        { status: 400 }
      );
    }

    // 8. Verifikasi Magic Bytes Biner (Anti Pemalsuan Ekstensi/MIME)
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const { valid } = validateImageMagicBytes(buffer);
    if (!valid) {
      return NextResponse.json(
        {
          error: "Format file gambar tidak valid. Hanya file biner JPEG, PNG, dan WebP yang diizinkan.",
        },
        { status: 400 }
      );
    }

    // 9. Sanitasi Nama Berkas untuk Prefix Aman (selalu diawali refund-proof-)
    const rawClean =
      file.name
        .replace(/\.[^/.]+$/, "")
        .replace(/[^a-zA-Z0-9_-]/g, "")
        .slice(0, 20);
    const cleanPrefix = rawClean ? `refund-proof-${rawClean}` : "refund-proof";

    // 10. Unggah ke Cloudinary di folder terisolasi
    const uploaded = await uploadRefundProofImage(buffer, cleanPrefix);

    // 11. Kembalikan Respons Bersih tanpa Membocorkan Kredensial
    return NextResponse.json(
      {
        message: "Bukti transfer refund berhasil diunggah ke Cloudinary",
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

    console.error("[POST /api/admin/refunds/upload error]:", error);
    const errorMsg =
      error instanceof Error ? error.message : "Gagal mengunggah bukti transfer ke server";
    return NextResponse.json(
      { error: errorMsg },
      { status: 500 }
    );
  }
}
