import { prisma } from "@/lib/prisma";
import type { TripCardData } from "@/components/TripCard";
import type { Prisma } from "@prisma/client";

// ─── Transformer from Prisma Trip to TripCardData ────────────────────────────
function transformTripToCard(trip: {
  id: string;
  slug: string;
  title: string;
  tagline: string | null;
  category: string;
  durationLabel: string;
  meetingPointName: string;
  coverImage: string;
  rating: number;
  reviewCount: number;
  highlights: string[];
  packageTiers: Array<{
    basePrice: Prisma.Decimal | number;
    pricingType: string;
  }>;
  schedules: Array<{
    departureDate: Date;
    maxQuota: number;
    bookedCount: number;
    heldCount: number;
  }>;
}): TripCardData {
  const cheapestTier = trip.packageTiers[0];
  const lowestPrice = cheapestTier ? Number(cheapestTier.basePrice) : 0;
  const pricingType = cheapestTier
    ? (cheapestTier.pricingType as "PER_PERSON" | "PER_GROUP")
    : "PER_PERSON";

  const nextSchedule = trip.schedules[0];
  const availableSeats = nextSchedule
    ? Math.max(0, nextSchedule.maxQuota - (nextSchedule.bookedCount + nextSchedule.heldCount))
    : undefined;

  return {
    id: trip.id,
    slug: trip.slug,
    title: trip.title,
    tagline: trip.tagline,
    category: trip.category,
    durationLabel: trip.durationLabel,
    meetingPointName: trip.meetingPointName,
    coverImage: trip.coverImage,
    rating: trip.rating,
    reviewCount: trip.reviewCount,
    highlights: trip.highlights,
    lowestPrice,
    pricingType,
    nextDepartureDate: nextSchedule ? nextSchedule.departureDate.toISOString() : null,
    availableSeats,
  };
}

// ─── Query Base Config ───────────────────────────────────────────────────────
const TRIP_INCLUDE_CONFIG = {
  packageTiers: {
    where: { isActive: true },
    orderBy: { basePrice: "asc" as const },
  },
  schedules: {
    where: {
      status: "OPEN" as const,
      departureDate: { gte: new Date() },
    },
    orderBy: { departureDate: "asc" as const },
    take: 1,
  },
};

// ─── 1. Semua Paket (/packages) ─────────────────────────────────────────────
export async function getAllPackages(): Promise<TripCardData[]> {
  try {
    const trips = await prisma.trip.findMany({
      where: { status: "PUBLISHED" },
      include: TRIP_INCLUDE_CONFIG,
      orderBy: [{ isFeatured: "desc" }, { sortOrder: "asc" }],
    });
    return trips.map(transformTripToCard);
  } catch (err) {
    console.error("Gagal mengambil semua paket wisata:", err);
    return [];
  }
}

// ─── 2. One Day Trip (/packages/one-day) ─────────────────────────────────────
export async function getOneDayPackages(): Promise<TripCardData[]> {
  try {
    const trips = await prisma.trip.findMany({
      where: {
        status: "PUBLISHED",
        OR: [
          { durationDays: 1, durationNights: 0 },
          { durationLabel: { contains: "1 Hari", mode: "insensitive" } },
          { durationLabel: { contains: "1 Day", mode: "insensitive" } },
          { durationLabel: { contains: "One Day", mode: "insensitive" } },
          { durationLabel: { contains: "Midnight", mode: "insensitive" } },
        ],
      },
      include: TRIP_INCLUDE_CONFIG,
      orderBy: [{ isFeatured: "desc" }, { sortOrder: "asc" }],
    });
    return trips.map(transformTripToCard);
  } catch (err) {
    console.error("Gagal mengambil paket One Day Trip:", err);
    return [];
  }
}

// ─── 3. 2 Hari 1 Malam (/packages/2d1n) ─────────────────────────────────────
export async function get2D1NPackages(): Promise<TripCardData[]> {
  try {
    const trips = await prisma.trip.findMany({
      where: {
        status: "PUBLISHED",
        OR: [
          { durationDays: 2, durationNights: 1 },
          { durationLabel: { contains: "2D1N", mode: "insensitive" } },
          { durationLabel: { contains: "2 Hari 1 Malam", mode: "insensitive" } },
          { durationLabel: { contains: "2 Hari", mode: "insensitive" } },
        ],
      },
      include: TRIP_INCLUDE_CONFIG,
      orderBy: [{ isFeatured: "desc" }, { sortOrder: "asc" }],
    });
    return trips.map(transformTripToCard);
  } catch (err) {
    console.error("Gagal mengambil paket 2D1N:", err);
    return [];
  }
}

// ─── 4. 3 Hari 2 Malam (/packages/3d2n) ─────────────────────────────────────
export async function get3D2NPackages(): Promise<TripCardData[]> {
  try {
    const trips = await prisma.trip.findMany({
      where: {
        status: "PUBLISHED",
        OR: [
          { durationDays: 3, durationNights: 2 },
          { durationLabel: { contains: "3D2N", mode: "insensitive" } },
          { durationLabel: { contains: "3 Hari 2 Malam", mode: "insensitive" } },
          { durationLabel: { contains: "3 Hari", mode: "insensitive" } },
        ],
      },
      include: TRIP_INCLUDE_CONFIG,
      orderBy: [{ isFeatured: "desc" }, { sortOrder: "asc" }],
    });
    return trips.map(transformTripToCard);
  } catch (err) {
    console.error("Gagal mengambil paket 3D2N:", err);
    return [];
  }
}

// ─── 5. Open Trip (/packages/open-trip) ──────────────────────────────────────
export async function getOpenTripPackages(): Promise<TripCardData[]> {
  try {
    const trips = await prisma.trip.findMany({
      where: {
        status: "PUBLISHED",
        OR: [
          { category: { contains: "Open", mode: "insensitive" } },
          { title: { contains: "Open Trip", mode: "insensitive" } },
          {
            packageTiers: {
              some: {
                OR: [
                  { name: { contains: "Open", mode: "insensitive" } },
                  { name: { contains: "Sharing", mode: "insensitive" } },
                ],
              },
            },
          },
        ],
      },
      include: TRIP_INCLUDE_CONFIG,
      orderBy: [{ isFeatured: "desc" }, { sortOrder: "asc" }],
    });
    return trips.map(transformTripToCard);
  } catch (err) {
    console.error("Gagal mengambil paket Open Trip:", err);
    return [];
  }
}

