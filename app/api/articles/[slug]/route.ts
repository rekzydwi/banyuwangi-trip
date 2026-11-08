import { NextRequest, NextResponse } from "next/server";
import { getArticleBySlugFromDb } from "@/lib/article-db";

interface RouteParams {
  params: Promise<{ slug: string }>;
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { slug } = await params;

    const article = await getArticleBySlugFromDb(slug);

    // Keamanan: Jika artikel tidak berstatus PUBLISHED atau waktu tayangnya belum tiba,
    // getArticleBySlugFromDb akan mengembalikan null sehingga mengembalikan respons 404
    if (!article) {
      return NextResponse.json(
        { error: "Artikel tidak ditemukan atau belum dipublikasikan untuk publik" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      data: article,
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
    console.error("[GET /api/articles/[slug] error]:", error);
    return NextResponse.json(
      { error: "Gagal memuat detail artikel" },
      { status: 500 }
    );
  }
}

