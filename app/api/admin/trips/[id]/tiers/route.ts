import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, formatAuthError } from "@/lib/auth";
import { TripPackageTierCreateSchema } from "@/lib/trip-validators";
import { Prisma } from "@prisma/client";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id: tripId } = await params;

    const trip = await prisma.trip.findUnique({
      where: { id: tripId },
      select: {
        id: true,
        title: true,
        slug: true,
        category: true,
        durationLabel: true,
        status: true,
      },
    });

    if (!trip) {
      return NextResponse.json(
        { error: "Paket trip tidak ditemukan" },
        { status: 404 }
      );
    }

    const tiers = await prisma.tripPackageTier.findMany({
      where: { tripId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      include: {
        _count: {
          select: {
            bookingItems: true,
            schedulePackages: true,
          },
        },
      },
    });

    return NextResponse.json({
      trip,
      data: tiers,
    });
  } catch (error) {
    const authErr = formatAuthError(error);
    return NextResponse.json(
      { error: authErr.message },
      { status: authErr.status }
    );
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id: tripId } = await params;

    const body = await request.json();
    const parsed = TripPackageTierCreateSchema.safeParse({
      ...body,
      tripId,
    });

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validasi variasi paket tier gagal",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const trip = await prisma.trip.findUnique({ where: { id: tripId } });
    if (!trip) {
      return NextResponse.json(
        { error: "Paket trip tidak ditemukan" },
        { status: 404 }
      );
    }

    const tier = await prisma.$transaction(async (tx) => {
      const createdTier = await tx.tripPackageTier.create({
        data: {
          tripId,
          name: parsed.data.name,
          description: parsed.data.description || null,
          pricingType: parsed.data.pricingType,
          basePrice: new Prisma.Decimal(parsed.data.basePrice),
          minParticipants: parsed.data.minParticipants,
          maxParticipants: parsed.data.maxParticipants ?? null,
          seatsPerUnit: parsed.data.seatsPerUnit,
          facilities: parsed.data.facilities,
          sortOrder: parsed.data.sortOrder,
          isActive: parsed.data.isActive,
        },
      });

      // Also link to any existing OPEN schedules for convenience
      const openSchedules = await tx.tripSchedule.findMany({
        where: { tripId, status: "OPEN" },
        select: { id: true },
      });

      if (openSchedules.length > 0) {
        await tx.tripSchedulePackage.createMany({
          data: openSchedules.map((s) => ({
            scheduleId: s.id,
            packageTierId: createdTier.id,
            isAvailable: true,
          })),
          skipDuplicates: true,
        });
      }

      return createdTier;
    });

    return NextResponse.json(
      { message: "Variasi paket tier berhasil dibuat", data: tier },
      { status: 201 }
    );
  } catch (error) {
    const authErr = formatAuthError(error);
    return NextResponse.json(
      { error: authErr.message },
      { status: authErr.status }
    );
  }
}
