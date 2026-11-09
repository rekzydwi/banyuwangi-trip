import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { requireAdmin, formatAuthError } from "@/lib/auth";
import {
  ArticleUpdateSchema,
  calculateReadingTime,
  parseArticleDateTime,
  slugifyArticle,
} from "@/lib/article-cms";
import { getAdminArticleById } from "@/lib/article-db";
import { deleteCloudinaryImage } from "@/lib/cloudinary";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    await requireAdmin();
    const { id } = await params;

    const article = await getAdminArticleById(id);
    if (!article) {
      return NextResponse.json(
        { error: "Artikel tidak ditemukan" },
        { status: 404 }
      );
    }

    return NextResponse.json({ data: article });
  } catch (error) {
    const authErr = formatAuthError(error);
    return NextResponse.json(
      { error: authErr.message },
      { status: authErr.status }
    );
  }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    await requireAdmin();
    const { id } = await params;

    const existing = await prisma.article.findUnique({
      where: { id },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Artikel tidak ditemukan" },
        { status: 404 }
      );
    }

    const body = await request.json();
    const parsed = ArticleUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validasi pembaruan artikel gagal",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const input = parsed.data;

    // Jika slug diubah, pastikan unik dan tidak bentrok dengan artikel lain
    let finalSlug = existing.slug;
    if (input.slug && input.slug !== existing.slug) {
      finalSlug = slugifyArticle(input.slug);
      const duplicate = await prisma.article.findFirst({
        where: {
          slug: finalSlug,
          NOT: { id },
        },
        select: { id: true },
      });

      if (duplicate) {
        return NextResponse.json(
          { error: "Slug sudah digunakan oleh artikel lain. Silakan pilih slug berbeda." },
          { status: 409 }
        );
      }
    }

    // Hitung ulang reading time jika konten diperbarui
    let readingTimeMinutes = existing.readingTimeMinutes;
    if (input.content) {
      readingTimeMinutes =
        input.readingTimeMinutes && input.readingTimeMinutes > 0
          ? input.readingTimeMinutes
          : calculateReadingTime(input.content).minutes;
    }

    // Tangani jadwal dan status
    const scheduledDate =
      input.scheduledAt !== undefined
        ? parseArticleDateTime(input.scheduledAt)
        : existing.scheduledAt;

    let publishedDate =
      input.publishedAt !== undefined
        ? parseArticleDateTime(input.publishedAt)
        : existing.publishedAt;

    const nextStatus = input.status || existing.status;
    if (nextStatus === "SCHEDULED" && !scheduledDate) {
      return NextResponse.json(
        { error: "Jadwal publikasi (scheduledAt) wajib diisi untuk artikel dengan status Terjadwal (SCHEDULED)." },
        { status: 400 }
      );
    }

    if (nextStatus === "PUBLISHED" && !publishedDate) {
      publishedDate = new Date();
    }

    // Jika cover image diganti dan gambar lama memiliki publicId Cloudinary yang berbeda,
    // hapus gambar lama dari Cloudinary secara aman hanya jika tidak digunakan oleh artikel lain
    if (
      input.coverImagePublicId &&
      existing.coverImagePublicId &&
      input.coverImagePublicId !== existing.coverImagePublicId
    ) {
      const oldCoverId = existing.coverImagePublicId;
      prisma.article
        .count({
          where: {
            coverImagePublicId: oldCoverId,
            NOT: { id },
          },
        })
        .then((inUseCount) => {
          if (inUseCount === 0) {
            deleteCloudinaryImage(oldCoverId).catch((err) =>
              console.warn("[Cloudinary Old Cover Cleanup Warn]:", err)
            );
          } else {
            console.info(
              `[Cloudinary Cleanup Skipped] Cover ${oldCoverId} masih digunakan oleh ${inUseCount} artikel lain.`
            );
          }
        })
        .catch((err) =>
          console.warn("[Cloudinary Old Cover Usage Check Error]:", err)
        );
    }

    if (input.featured) {
      await prisma.article.updateMany({
        where: { featured: true, NOT: { id } },
        data: { featured: false },
      });
    }

    const updated = await prisma.article.update({
      where: { id },
      data: {
        ...(input.title !== undefined && { title: input.title }),
        slug: finalSlug,
        ...(input.excerpt !== undefined && { excerpt: input.excerpt }),
        ...(input.content !== undefined && { content: input.content as unknown as Prisma.InputJsonValue }),
        ...(input.coverImage !== undefined && { coverImage: input.coverImage }),
        ...(input.coverImagePublicId !== undefined && { coverImagePublicId: input.coverImagePublicId }),
        ...(input.coverImageAlt !== undefined && { coverImageAlt: input.coverImageAlt }),
        ...(input.category !== undefined && { category: input.category }),
        ...(input.tags !== undefined && { tags: input.tags }),
        status: nextStatus,
        ...(input.featured !== undefined && { featured: input.featured }),
        readingTimeMinutes,
        ...(input.seoTitle !== undefined && { seoTitle: input.seoTitle || null }),
        ...(input.seoDescription !== undefined && { seoDescription: input.seoDescription || null }),
        ...(input.canonicalUrl !== undefined && { canonicalUrl: input.canonicalUrl || null }),
        ...(input.authorName !== undefined && { authorName: input.authorName }),
        ...(input.authorRole !== undefined && { authorRole: input.authorRole }),
        ...(input.authorImage !== undefined && { authorImage: input.authorImage }),
        publishedAt: publishedDate,
        scheduledAt: scheduledDate,
      },
    });

    return NextResponse.json({
      message: "Artikel berhasil diperbarui",
      data: updated,
    });
  } catch (error) {
    const authErr = formatAuthError(error);
    if (authErr.status !== 500) {
      return NextResponse.json(
        { error: authErr.message },
        { status: authErr.status }
      );
    }

    console.error("[PUT /api/admin/articles/[id] error]:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan server saat memperbarui artikel." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    await requireAdmin();
    const { id } = await params;

    const existing = await prisma.article.findUnique({
      where: { id },
      select: { id: true, coverImagePublicId: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Artikel tidak ditemukan" },
        { status: 404 }
      );
    }

    // Hapus data artikel dari database
    await prisma.article.delete({
      where: { id },
    });

    // Jika artikel memiliki gambar cover Cloudinary, hapus aset dari cloud
    // hanya jika tidak digunakan oleh artikel lain
    if (existing.coverImagePublicId) {
      const coverId = existing.coverImagePublicId;
      prisma.article
        .count({
          where: {
            coverImagePublicId: coverId,
            NOT: { id },
          },
        })
        .then((inUseCount) => {
          if (inUseCount === 0) {
            deleteCloudinaryImage(coverId).catch((err) =>
              console.warn("[Cloudinary Image Delete Warn]:", err)
            );
          } else {
            console.info(
              `[Cloudinary Cleanup Skipped] Cover ${coverId} masih digunakan oleh ${inUseCount} artikel lain.`
            );
          }
        })
        .catch((err) =>
          console.warn("[Cloudinary Cover Usage Check Error]:", err)
        );
    }

    return NextResponse.json({
      message: "Artikel berhasil dihapus",
    });
  } catch (error) {
    const authErr = formatAuthError(error);
    if (authErr.status !== 500) {
      return NextResponse.json(
        { error: authErr.message },
        { status: authErr.status }
      );
    }

    console.error("[DELETE /api/admin/articles/[id] error]:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan server saat menghapus artikel." },
      { status: 500 }
    );
  }
}

