import { NextRequest, NextResponse } from "next/server";
import { getPopularArticlesFromDb } from "@/lib/article-db";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = Math.min(12, Math.max(1, parseInt(searchParams.get("limit") || "4", 10)));

    const articles = await getPopularArticlesFromDb(limit);

    return NextResponse.json({
      data: articles,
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
    console.error("[GET /api/articles/popular error]:", error);
    return NextResponse.json(
      { error: "Gagal memuat artikel populer" },
      { status: 500 }
    );
  }
}

