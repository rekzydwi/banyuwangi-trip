import { NextRequest, NextResponse } from "next/server";
import { incrementArticleViews } from "@/lib/article-db";

interface RouteParams {
  params: Promise<{ slug: string }>;
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { slug } = await params;
    if (!slug) {
      return NextResponse.json({ error: "Slug wajib disertakan" }, { status: 400 });
    }

    const cookieName = `viewed_article_${slug}`;
    const alreadyViewed = request.cookies.has(cookieName);

    if (alreadyViewed) {
      return NextResponse.json(
        { message: "Kunjungan sudah tercatat untuk sesi ini", counted: false },
        { status: 200 }
      );
    }

    const views = await incrementArticleViews(slug);

    if (views === null) {
      return NextResponse.json(
        { error: "Artikel tidak ditemukan atau belum dipublikasikan" },
        { status: 404 }
      );
    }

    const response = NextResponse.json(
      { success: true, views, counted: true },
      { status: 200 }
    );

    // Pasang cookie deduplikasi sesi 24 jam
    response.cookies.set({
      name: cookieName,
      value: "1",
      path: "/",
      maxAge: 60 * 60 * 24, // 24 jam
      httpOnly: true,
      sameSite: "lax",
    });

    return response;
  } catch (error) {
    console.error("[POST /api/articles/[slug]/view error]:", error);
    return NextResponse.json(
      { error: "Gagal mencatat statistik kunjungan" },
      { status: 500 }
    );
  }
}

