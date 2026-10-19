import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    if (!slug) {
      return NextResponse.json({ error: "Slug wajib diisi" }, { status: 400 });
    }

    const trip = await prisma.trip.findUnique({
      where: { slug },
      include: {
        images: {
          orderBy: { sortOrder: "asc" },
        },
        itineraries: {
          orderBy: [{ dayNumber: "asc" }, { sortOrder: "asc" }],
        },
        packageTiers: {
          where: { isActive: true },
          orderBy: { sortOrder: "asc" },
        },
        schedules: {
          where: {
            status: "OPEN",
            departureDate: { gte: new Date() },
          },
          orderBy: { departureDate: "asc" },
          include: {
            schedulePackages: {
              where: { isAvailable: true },
              include: {
                packageTier: {
                  select: {
                    id: true,
                    name: true,
                    pricingType: true,
                    basePrice: true,
                    minParticipants: true,
                    maxParticipants: true,
                    seatsPerUnit: true,
                    facilities: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!trip || trip.status !== "PUBLISHED") {
      return NextResponse.json(
        { error: "Paket trip tidak ditemukan atau belum dipublikasikan" },
        { status: 404 }
      );
    }

    // Proactively increment view count
    prisma.trip
      .update({
        where: { id: trip.id },
        data: { viewCount: { increment: 1 } },
      })
      .catch((err) => console.error("[increment viewCount error]:", err));

    const formattedSchedules = trip.schedules.map((s) => {
      const remainingQuota = Math.max(0, s.maxQuota - (s.bookedCount + s.heldCount));
      const now = new Date();
      const cutoff = new Date(s.bookingCutoffAt);
      const isPastCutoff = now > cutoff;

      return {
        id: s.id,
        departureDate: s.departureDate,
        returnDate: s.returnDate,
        maxQuota: s.maxQuota,
        bookedCount: s.bookedCount,
        heldCount: s.heldCount,
        availableSeats: remainingQuota,
        bookingCutoffAt: s.bookingCutoffAt,
        isPastCutoff,
        allowLastMinute: s.allowLastMinute,
        requiresApprovalIfLastMinute: s.requiresApprovalIfLastMinute,
        isBookable: remainingQuota > 0 && (!isPastCutoff || s.allowLastMinute),
        packages: s.schedulePackages.map((sp) => ({
          schedulePackageId: sp.id,
          packageTierId: sp.packageTierId,
          tierName: sp.packageTier.name,
          pricingType: sp.packageTier.pricingType,
          effectivePrice:
            sp.priceOverride !== null
              ? Number(sp.priceOverride)
              : Number(sp.packageTier.basePrice),
          basePrice: Number(sp.packageTier.basePrice),
          priceOverride: sp.priceOverride ? Number(sp.priceOverride) : null,
          minParticipants: sp.packageTier.minParticipants,
          maxParticipants: sp.packageTier.maxParticipants,
          seatsPerUnit: sp.packageTier.seatsPerUnit,
          facilities: sp.packageTier.facilities,
        })),
      };
    });

    return NextResponse.json({
      data: {
        id: trip.id,
        slug: trip.slug,
        title: trip.title,
        tagline: trip.tagline,
        description: trip.description,
        category: trip.category,
        durationDays: trip.durationDays,
        durationNights: trip.durationNights,
        durationLabel: trip.durationLabel,
        meetingPointName: trip.meetingPointName,
        meetingPointAddress: trip.meetingPointAddress,
        meetingPointLat: trip.meetingPointLat ? Number(trip.meetingPointLat) : null,
        meetingPointLng: trip.meetingPointLng ? Number(trip.meetingPointLng) : null,
        includes: trip.includes,
        excludes: trip.excludes,
        highlights: trip.highlights,
        termsAndConditions: trip.termsAndConditions,
        cancellationPolicy: trip.cancellationPolicy,
        coverImage: trip.coverImage,
        rating: trip.rating,
        reviewCount: trip.reviewCount,
        images: trip.images,
        itineraries: trip.itineraries,
        packageTiers: trip.packageTiers,
        schedules: formattedSchedules,
        createdAt: trip.createdAt,
      },
    });
  } catch (error) {
    console.error("[GET /api/trips/[slug] error]:", error);
    return NextResponse.json(
      { error: "Gagal mengambil detail paket trip" },
      { status: 500 }
    );
  }
}
