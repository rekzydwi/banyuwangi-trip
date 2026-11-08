import { NextRequest, NextResponse } from "next/server";
import { getArticleBySlugFromDb, getRelatedArticlesFromDb } from "@/lib/article-db";

interface RouteParams {
  params: Promise<{ slug: string }>;
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { slug } = await params;
    const { searchParams } = new URL(request.url);

    // Ambil artikel utama untuk mengetahui kategorinya jika tidak di-passing lewat searchParams
    let category = searchParams.get("category");
    if (!category) {
      const article = await getArticleBySlugFromDb(slug);
      if (!article) {
        return NextResponse.json(
          { error: "Artikel acuan tidak ditemukan atau belum dipublikasikan" },
          { status: 404 }
        );
      }
      category = article.category;
    }

    const limit = Math.min(6, Math.max(1, parseInt(searchParams.get("limit") || "3", 10)));
    const related = await getRelatedArticlesFromDb(slug, category, limit);

    return NextResponse.json({
      data: related,
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "digest" in error &&
      ((error as { digest?: string }).digest === "NEXT_PRERENDER_INTERRUPTED" ||
        (error as { digest?: string }).digest === "HANGING_PROMISE_REJECTION")
    ) {
      throw error;
    }
    console.error("[GET /api/articles/[slug]/related error]:", error);
    return NextResponse.json(
      { error: "Gagal memuat artikel terkait" },
      { status: 500 }
    );
  }
}

