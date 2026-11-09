import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, formatAuthError } from "@/lib/auth";
import { deleteCloudinaryImage } from "@/lib/cloudinary";
import { z } from "zod";

const BulkActionSchema = z.object({
  action: z.enum(["publish", "archive", "draft", "delete"]),
  ids: z.array(z.string().min(1)).min(1, "Minimal pilih 1 artikel"),
});

export async function POST(request: NextRequest) {
  try {
    await requireAdmin();

    const body = await request.json();
    const parsed = BulkActionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Format aksi massal tidak valid",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { action, ids } = parsed.data;

    if (action === "delete") {
      // 1. Ambil artikel yang akan dihapus beserta aset gambar cover dan konten inline
      const targetArticles = await prisma.article.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          coverImagePublicId: true,
          content: true,
        },
      });

      if (targetArticles.length === 0) {
        return NextResponse.json({
          message: "Tidak ada artikel yang cocok untuk dihapus",
          count: 0,
        });
      }

      const targetIds = targetArticles.map((a) => a.id);

      // 2. Kumpulkan seluruh kandidat Cloudinary publicId dari cover dan konten inline
      const candidatePublicIds = new Set<string>();
      for (const art of targetArticles) {
        if (
          art.coverImagePublicId &&
          typeof art.coverImagePublicId === "string" &&
          art.coverImagePublicId.startsWith("trip-banyuwangi/articles/")
        ) {
          candidatePublicIds.add(art.coverImagePublicId.trim());
        }

        if (Array.isArray(art.content)) {
          for (const block of art.content as Array<{ type?: unknown; publicId?: unknown }>) {
            if (
              block?.type === "image" &&
              typeof block?.publicId === "string" &&
              block.publicId.startsWith("trip-banyuwangi/articles/")
            ) {
              candidatePublicIds.add(block.publicId.trim());
            }
          }
        }
      }

      // 3. Eksekusi penghapusan database terlebih dahulu
      const result = await prisma.article.deleteMany({
        where: { id: { in: targetIds } },
      });

      // 4. Periksa referensi aset yang masih digunakan oleh artikel lain yang tersisa di database
      let cleanedCloudinaryCount = 0;
      let failedCloudinaryCount = 0;
      let skippedCloudinaryCount = 0;

      if (candidatePublicIds.size > 0) {
        try {
          const remainingArticles = await prisma.article.findMany({
            select: {
              coverImagePublicId: true,
              content: true,
            },
          });

          const inUsePublicIds = new Set<string>();
          for (const rem of remainingArticles) {
            if (rem.coverImagePublicId) {
              inUsePublicIds.add(rem.coverImagePublicId.trim());
            }
            if (Array.isArray(rem.content)) {
              for (const block of rem.content as Array<{ type?: unknown; publicId?: unknown }>) {
                if (block?.type === "image" && typeof block?.publicId === "string") {
                  inUsePublicIds.add(block.publicId.trim());
                }
              }
            }
          }

          // Filter aset yang aman dihapus (tidak digunakan oleh artikel manapun yang tersisa)
          const safeToDeletePublicIds: string[] = [];
          for (const pid of candidatePublicIds) {
            if (inUsePublicIds.has(pid)) {
              skippedCloudinaryCount++;
            } else {
              safeToDeletePublicIds.push(pid);
            }
          }

          // 5. Hapus aset dari Cloudinary secara aman & non-blocking
          if (safeToDeletePublicIds.length > 0) {
            const cleanupResults = await Promise.allSettled(
              safeToDeletePublicIds.map((pid) => deleteCloudinaryImage(pid))
            );

            for (const cr of cleanupResults) {
              if (cr.status === "fulfilled" && cr.value?.success) {
                cleanedCloudinaryCount++;
              } else {
                failedCloudinaryCount++;
              }
            }
          }
        } catch (cleanupErr) {
          // Kegagalan Cloudinary tidak boleh merusak atau membatalkan keberhasilan penghapusan database
          console.warn("[Bulk Delete Cloudinary Cleanup Warn]:", cleanupErr);
          failedCloudinaryCount += candidatePublicIds.size;
        }
      }

      return NextResponse.json({
        message: `Berhasil menghapus ${result.count} artikel`,
        count: result.count,
        cloudinary: {
          candidates: candidatePublicIds.size,
          cleaned: cleanedCloudinaryCount,
          skipped: skippedCloudinaryCount,
          failed: failedCloudinaryCount,
        },
      });
    }

    if (action === "publish") {
      const now = new Date();
      const result = await prisma.article.updateMany({
        where: { id: { in: ids } },
        data: {
          status: "PUBLISHED",
          publishedAt: now,
        },
      });

      return NextResponse.json({
        message: `Berhasil menerbitkan ${result.count} artikel`,
        count: result.count,
      });
    }

    if (action === "archive") {
      const result = await prisma.article.updateMany({
        where: { id: { in: ids } },
        data: {
          status: "ARCHIVED",
        },
      });

      return NextResponse.json({
        message: `Berhasil mengarsipkan ${result.count} artikel`,
        count: result.count,
      });
    }

    if (action === "draft") {
      const result = await prisma.article.updateMany({
        where: { id: { in: ids } },
        data: {
          status: "DRAFT",
        },
      });

      return NextResponse.json({
        message: `Berhasil mengembalikan ${result.count} artikel ke status DRAFT`,
        count: result.count,
      });
    }

    return NextResponse.json({ error: "Aksi tidak dikenali" }, { status: 400 });
  } catch (error) {
    const authErr = formatAuthError(error);
    if (authErr.status !== 500) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }

    console.error("[POST /api/admin/articles/bulk error]:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan server saat memproses aksi massal artikel" },
      { status: 500 }
    );
  }
}

