import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, formatAuthError } from "@/lib/auth";
import { TripScheduleCreateSchema } from "@/lib/trip-validators";
import { calculateH2BookingCutoff } from "@/lib/trip-service";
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

    const schedules = await prisma.tripSchedule.findMany({
      where: { tripId },
      orderBy: { departureDate: "asc" },
      include: {
        schedulePackages: {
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
                isActive: true,
              },
            },
          },
        },
        _count: {
          select: {
            bookings: true,
          },
        },
      },
    });

    return NextResponse.json({
      trip,
      data: schedules,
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
    const parsed = TripScheduleCreateSchema.safeParse({
      ...body,
      tripId,
    });

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validasi jadwal trip gagal",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const trip = await prisma.trip.findUnique({
      where: { id: tripId },
      include: {
        packageTiers: {
          where: { isActive: true },
        },
      },
    });

    if (!trip) {
      return NextResponse.json(
        { error: "Paket trip tidak ditemukan" },
        { status: 404 }
      );
    }

    if (trip.packageTiers.length === 0) {
      return NextResponse.json(
        {
          error:
            "Paket trip ini belum memiliki variasi tier harga aktif. Tambahkan tier harga terlebih dahulu sebelum membuka jadwal.",
        },
        { status: 400 }
      );
    }

    // Departure date & Cutoff logic (Kebijakan H-2)
    const depDate = parsed.data.departureDate;
    const cutoffDate = parsed.data.bookingCutoffAt ?? calculateH2BookingCutoff(depDate);

    // Departure date must be after bookingCutoffAt
    if (depDate <= cutoffDate) {
      return NextResponse.json(
        {
          error:
            "Batas waktu cutoff reservasi (bookingCutoffAt) harus sebelum waktu keberangkatan (departureDate)",
        },
        { status: 400 }
      );
    }

    if (parsed.data.returnDate && parsed.data.returnDate < depDate) {
      return NextResponse.json(
        {
          error:
            "Waktu kepulangan (returnDate) harus setelah atau sama dengan waktu keberangkatan (departureDate)",
        },
        { status: 400 }
      );
    }

    // Create schedule & schedule packages in a transaction
    const schedule = await prisma.$transaction(async (tx) => {
      const createdSchedule = await tx.tripSchedule.create({
        data: {
          tripId,
          departureDate: depDate,
          returnDate: parsed.data.returnDate ?? null,
          maxQuota: parsed.data.maxQuota,
          bookedCount: 0,
          heldCount: 0,
          bookingCutoffAt: cutoffDate,
          allowLastMinute: parsed.data.allowLastMinute ?? true,
          requiresApprovalIfLastMinute: parsed.data.requiresApprovalIfLastMinute ?? true,
          status: parsed.data.status,
          notes: parsed.data.notes ? parsed.data.notes.trim() || null : null,
        },
      });

      // Map tier overrides if provided, or default to all active tiers
      const overridesMap = new Map(
        parsed.data.packages?.map((p) => [p.packageTierId, p]) ?? []
      );

      const schedulePackagesData = trip.packageTiers.map((tier) => {
        const override = overridesMap.get(tier.id);
        return {
          scheduleId: createdSchedule.id,
          packageTierId: tier.id,
          priceOverride: override?.priceOverride
            ? new Prisma.Decimal(override.priceOverride)
            : null,
          isAvailable: override?.isAvailable ?? true,
        };
      });

      await tx.tripSchedulePackage.createMany({
        data: schedulePackagesData,
      });

      return tx.tripSchedule.findUnique({
        where: { id: createdSchedule.id },
        include: {
          schedulePackages: {
            include: { packageTier: true },
          },
        },
      });
    });

    return NextResponse.json(
      { message: "Jadwal keberangkatan berhasil dibuat", data: schedule },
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
