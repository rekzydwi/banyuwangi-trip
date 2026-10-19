import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category");
    const search = searchParams.get("search")?.trim();
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const perPage = Math.min(50, Math.max(1, parseInt(searchParams.get("perPage") || "12", 10)));
    const sort = searchParams.get("sort") || "newest";

    const where: Prisma.TripWhereInput = {
      status: "PUBLISHED",
    };

    if (category) {
      where.category = {
        equals: category,
        mode: "insensitive",
      };
    }

    if (search) {
      where.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { tagline: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
        { category: { contains: search, mode: "insensitive" } },
      ];
    }

    let orderBy: Prisma.TripOrderByWithRelationInput = { createdAt: "desc" };
    if (sort === "rating") {
      orderBy = { rating: "desc" };
    } else if (sort === "sort_order") {
      orderBy = { sortOrder: "asc" };
    }

    const [total, trips] = await Promise.all([
      prisma.trip.count({ where }),
      prisma.trip.findMany({
        where,
        orderBy,
        skip: (page - 1) * perPage,
        take: perPage,
        include: {
          images: {
            where: { isPrimary: true },
            take: 1,
            select: { imageUrl: true, altText: true },
          },
          packageTiers: {
            where: { isActive: true },
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              name: true,
              pricingType: true,
              basePrice: true,
              minParticipants: true,
              seatsPerUnit: true,
            },
          },
          schedules: {
            where: {
              status: "OPEN",
              departureDate: { gte: new Date() },
            },
            orderBy: { departureDate: "asc" },
            take: 5,
            select: {
              id: true,
              departureDate: true,
              returnDate: true,
              maxQuota: true,
              bookedCount: true,
              heldCount: true,
              bookingCutoffAt: true,
              allowLastMinute: true,
            },
          },
        },
      }),
    ]);

    const formattedTrips = trips.map((t) => {
      const prices = t.packageTiers.map((p) => Number(p.basePrice));
      const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
      const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;

      return {
        id: t.id,
        slug: t.slug,
        title: t.title,
        tagline: t.tagline,
        category: t.category,
        coverImage: t.coverImage,
        durationDays: t.durationDays,
        durationNights: t.durationNights,
        durationLabel: t.durationLabel,
        rating: t.rating,
        reviewCount: t.reviewCount,
        minPrice,
        maxPrice,
        packageTiers: t.packageTiers,
        upcomingSchedules: t.schedules.map((s) => ({
          ...s,
          availableSeats: Math.max(0, s.maxQuota - (s.bookedCount + s.heldCount)),
        })),
        createdAt: t.createdAt,
      };
    });

    return NextResponse.json({
      data: formattedTrips,
      pagination: {
        page,
        perPage,
        total,
        totalPages: Math.ceil(total / perPage),
      },
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "digest" in error &&
      (error as { digest?: string }).digest === "NEXT_PRERENDER_INTERRUPTED"
    ) {
      throw error;
    }
    console.error("[GET /api/trips error]:", error);
    return NextResponse.json(
      { error: "Gagal mengambil daftar paket wisata trip" },
      { status: 500 }
    );
  }
}
