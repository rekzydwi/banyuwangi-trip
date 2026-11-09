import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { requireAdmin, formatAuthError } from "@/lib/auth";
import {
  ArticleCreateSchema,
  calculateReadingTime,
  parseArticleDateTime,
  slugifyArticle,
} from "@/lib/article-cms";
import { getAdminArticles } from "@/lib/article-db";

export async function GET(request: NextRequest) {
  try {
    await requireAdmin();

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search")?.trim() || "";
    const status = searchParams.get("status") || "";
    const category = searchParams.get("category") || "";
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const perPage = Math.min(50, Math.max(1, parseInt(searchParams.get("perPage") || "15", 10)));

    const result = await getAdminArticles({
      search,
      status,
      category,
      page,
      perPage,
    });

    return NextResponse.json({
      data: result.articles,
      pagination: result.pagination,
      counts: result.counts,
    });
  } catch (error) {
    const authErr = formatAuthError(error);
    return NextResponse.json(
      { error: authErr.message },
      { status: authErr.status }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin();

    const body = await request.json();
    const parsed = ArticleCreateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validasi data artikel gagal",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const input = parsed.data;

    // Pastikan slug bersih dan unik
    const baseSlug = slugifyArticle(input.slug || input.title);
    if (!baseSlug) {
      return NextResponse.json(
        { error: "Slug artikel tidak valid atau kosong" },
        { status: 400 }
      );
    }

    const existing = await prisma.article.findUnique({
      where: { slug: baseSlug },
      select: { id: true },
    });

    if (existing) {
      return NextResponse.json(
        { error: "Slug sudah digunakan oleh artikel lain. Silakan gunakan judul atau slug yang berbeda." },
        { status: 409 }
      );
    }

    // Estimasi waktu baca otomatis jika tidak ditentukan
    const readingTimeMinutes =
      input.readingTimeMinutes && input.readingTimeMinutes > 0
        ? input.readingTimeMinutes
        : calculateReadingTime(input.content).minutes;

    // Tangani jadwal dan status publikasi
    const scheduledDate = parseArticleDateTime(input.scheduledAt);
    let publishedDate = parseArticleDateTime(input.publishedAt);

    if (input.status === "SCHEDULED" && !scheduledDate) {
      return NextResponse.json(
        { error: "Jadwal publikasi (scheduledAt) wajib diisi untuk artikel dengan status Terjadwal (SCHEDULED)." },
        { status: 400 }
      );
    }

    if (input.status === "PUBLISHED" && !publishedDate) {
      publishedDate = new Date();
    }

    // Jika artikel ini dijadikan featured, opsi untuk mereset artikel featured lainnya jika perlu
    if (input.featured) {
      await prisma.article.updateMany({
        where: { featured: true },
        data: { featured: false },
      });
    }

    const article = await prisma.article.create({
      data: {
        title: input.title,
        slug: baseSlug,
        excerpt: input.excerpt,
        content: input.content as unknown as Prisma.InputJsonValue,
        coverImage: input.coverImage,
        coverImagePublicId: input.coverImagePublicId || null,
        coverImageAlt: input.coverImageAlt || null,
        category: input.category,
        tags: input.tags || [],
        status: input.status || "DRAFT",
        featured: Boolean(input.featured),
        readingTimeMinutes,
        seoTitle: input.seoTitle || null,
        seoDescription: input.seoDescription || null,
        canonicalUrl: input.canonicalUrl || null,
        authorId: admin.id,
        authorName: input.authorName?.trim() || admin.name || "Tim Trip Banyuwangi",
        authorRole: input.authorRole?.trim() || (admin.role === "ADMIN" ? "Administrator" : "Penulis"),
        authorImage: input.authorImage || admin.profileImage || null,
        publishedAt: publishedDate,
        scheduledAt: scheduledDate,
      },
    });

    return NextResponse.json(
      {
        message: "Artikel berhasil dibuat",
        data: article,
      },
      { status: 201 }
    );
  } catch (error) {
    const authErr = formatAuthError(error);
    if (authErr.status !== 500) {
      return NextResponse.json(
        { error: authErr.message },
        { status: authErr.status }
      );
    }

    console.error("[POST /api/admin/articles error]:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan server saat membuat artikel." },
      { status: 500 }
    );
  }
}

