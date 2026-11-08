import { NextRequest, NextResponse } from "next/server";
import { getPublishedArticles, getPublishedCategories } from "@/lib/article-db";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category") || "";
    const tag = searchParams.get("tag") || "";
    const search = searchParams.get("search")?.trim() || "";
    const sort = searchParams.get("sort") || "newest";
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const perPage = Math.min(50, Math.max(1, parseInt(searchParams.get("perPage") || "12", 10)));

    const [result, categories] = await Promise.all([
      getPublishedArticles({
        category,
        tag,
        search,
        sort,
        page,
        perPage,
      }),
      getPublishedCategories(),
    ]);

    return NextResponse.json({
      data: result.articles,
      pagination: result.pagination,
      categories,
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
    console.error("[GET /api/articles error]:", error);
    return NextResponse.json(
      { error: "Gagal memuat daftar artikel publik" },
      { status: 500 }
    );
  }
}

