import { NextRequest, NextResponse } from "next/server";
import { getPublishedTripBySlug } from "@/lib/trip-service";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    if (!slug) {
      return NextResponse.json({ error: "Slug wajib diisi" }, { status: 400 });
    }

    const trip = await getPublishedTripBySlug(slug, { incrementView: true });

    if (!trip) {
      return NextResponse.json(
        { error: "Paket trip tidak ditemukan atau belum dipublikasikan" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      data: trip,
    });
  } catch (error) {
    console.error("[GET /api/trips/[slug] error]:", error);
    return NextResponse.json(
      { error: "Gagal mengambil detail paket trip" },
      { status: 500 }
    );
  }
}
