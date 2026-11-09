import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, formatAuthError } from "@/lib/auth";
import { parseDocxBuffer } from "@/lib/word-importer";

export async function POST(request: NextRequest) {
  try {
    await requireAdmin();

    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "File dokumen Word tidak ditemukan dalam formulir (field: file)" },
        { status: 400 }
      );
    }

    const MAX_DOCX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
    if (file.size > MAX_DOCX_FILE_SIZE) {
      return NextResponse.json(
        {
          error: `Ukuran file dokumen Word terlalu besar (${(file.size / 1024 / 1024).toFixed(2)} MB). Batas maksimum adalah 10 MB.`,
        },
        { status: 400 }
      );
    }

    if (!file.name.toLowerCase().endsWith(".docx")) {
      return NextResponse.json(
        { error: "Format file tidak didukung. Harap unggah file dokumen Word dengan ekstensi .docx" },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Validasi magic bytes dokumen DOCX (Format OpenXML adalah arsip ZIP dengan header PK\x03\x04: 50 4B 03 04)
    if (
      buffer.length < 4 ||
      buffer[0] !== 0x50 ||
      buffer[1] !== 0x4b ||
      buffer[2] !== 0x03 ||
      buffer[3] !== 0x04
    ) {
      return NextResponse.json(
        { error: "Format biner file tidak valid. File bukan merupakan dokumen Word .docx (arsip OpenXML) yang sah." },
        { status: 400 }
      );
    }

    const parsed = await parseDocxBuffer(buffer);

    return NextResponse.json({
      message: "Dokumen Word berhasil diurai menjadi blok artikel",
      data: parsed,
    });
  } catch (error: unknown) {
    const authErr = formatAuthError(error);
    if (authErr.status !== 500) {
      return NextResponse.json(
        { error: authErr.message },
        { status: authErr.status }
      );
    }

    console.error("[POST /api/admin/articles/import error]:", error);
    const errorMsg = error instanceof Error ? error.message : "Gagal mengurai dokumen Word .docx";
    return NextResponse.json(
      { error: errorMsg },
      { status: 500 }
    );
  }
}

